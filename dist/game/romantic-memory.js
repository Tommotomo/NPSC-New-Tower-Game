// 연인 이상(연인 · 약혼자 · 부부) 관계 캐릭터 전용 장기 기억 원장 및 회상 엔진.
// 940턴 이상의 장기 세이브에서도 기존 state.log · chronicle.chapters · mail · patronage · annex · gateNotes에서
// ① 약혼/결혼 반지 및 서약 증표 유무, ② 선물한 모든 물건(메뉴·RP·편지·평상·후원), ③ 함께 여행한 도시·마을·구역·탑 층계,
// ④ 전 구간 누적 장별 기억 쪽지를 손실 없이 역추적·집계한다(derivedView 캐시로 렌더 간 재계산 0ms).
import {placeById} from './data.js';
import {TOWER_FLOORS} from './tower-db-data.js';
import {districtById, EVENT_DISTRICTS} from './districts.js';
import {outerDungeonById} from './outer-dungeon-data.js';
import {characterAffinities} from './affinity.js';
import {perkSpecForRecord} from './affinity-perks.js';
import {isRomanticStage} from './relationship-value.js';
import {rosterPersonCheck, validPartyName} from './party.js';
import {recallWords, sceneSpeaker, turnWitnessesByTurn} from './scene-memory.js';
import {porchMemoryEvents} from './porch-memory.js';
import {COMPANION_PATRONAGE_DATA} from './companion-patronage-data.js';
import {adventureDay} from './world-clock.js';
import {derivedView} from './derived-cache.js';

const TUTORIAL_PLACES = new Set(['prep', 'hall', 'gate']);
const FLOOR_BY_NUM = new Map(TOWER_FLOORS.map(entry => [entry.floor, entry]));
const QUOTED_RE = /“[^”]*(?:”|$)|‘[^’]*(?:’|$)|「[^」]*(?:」|$)|『[^』]*(?:』|$)|"[^"]*(?:"|$)/gu;

const SHOP_OR_LOSS_RE = /(?:팔았|팔았다|판다|되팔았|되판다|매각했|버렸|잃어버렸|잃었|분실했|부서졌|깨졌|망가졌|사라졌|녹아\s*없어졌|소비했|소모했|마셨|먹었|태웠)/u;
const GIFT_HANDOVER_RE = /(?:선물|건네|끼워|걸어|채워|안겨|내밀|챙겨\s*주|달아\s*주|매어\s*주|주었|줬|준다|주고|받았|받아\s*들|품에\s*넣었|소중히\s*챙겼)/u;
const RING_ITEM_RE = /(?:반지|가락지|예물함|약혼\s*예물|결혼\s*예물)/u;
const NARRATIVE_RING_RE = /(?:반지|가락지)/u;
const NARRATIVE_RING_ACTION_RE = /(?:끼워\s*주|끼웠|약지에\s*끼|손가락에\s*끼|네\s*번째\s*손가락에|나눠\s*끼|맞춰\s*끼|건네받아\s*끼|반지를\s*건네며\s*(?:청혼|고백|약속|서약)|가락지를\s*나누며)/u;
const NEGATED_OR_UNCERTAIN_RE = /(?:않았|못했|없었|거절|사양|무산|취소|돌려주었|돌려보냈|빼\s*버렸|만지작거리기만|[?？])/u;
const SALIENT_NOTE_RE = /(?:약속|맹세|서약|고백|연인|약혼|결혼|청혼|부부|반지|가락지|선물|건네|받았|여행|함께|바다|온천|축제|기념일|거처|우리\s*방|처음|소중)/u;
const MEMORY_RECALL_CUE_RE = /(?:기억|예전|전에|옛날|그때|처음|추억|선물|건네|받았|반지|가락지|약혼|청혼|결혼|고백|서약|증표|여행|다녀온|갔던|가\s*봤던|약속|맹세|편지|일기|화첩|각인)/u;

/**
 * 플레이어 발화가 과거 추억·선물·반지·여행·약속 등을 직접 회상·질문하는 턴인지 판별한다.
 * 일상 잡담 턴에서는 불필요한 과거 아카이브/장면 과적재를 피하고, 회상 턴에만 깊은 기억을 온디맨드로 끌어올린다.
 */
export function isMemoryRecallQuery(text) {
  return typeof text === 'string' && MEMORY_RECALL_CUE_RE.test(text);
}

function clip(text, max = 160) {
  const clean = String(text ?? '').replace(/\s+/gu, ' ').trim();
  if (!Number.isFinite(max) || clean.length <= max) return clean;
  return clean.slice(0, Math.max(16, max - 1)).trimEnd() + '…';
}

function splitNarrativeSentences(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  return (text.replace(QUOTED_RE, ' ').match(/[^.!?…。！？\n]+[.!?…。！？]*/gu) || [])
    .map(line => line.replace(/\s+/gu, ' ').trim())
    .filter(Boolean);
}

function mentionsPerson(text, person) {
  if (!text || !person) return false;
  if (text.includes(person)) return true;
  if (person.length === 3 && /^[가-힣]{3}$/u.test(person)) {
    const given = person.slice(1);
    if (text.includes(given)) return true;
  }
  return false;
}

function condensedText(text) {
  return String(text ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

/**
 * 현재 세이브에서 연인 이상(연인 · 약혼자 · 부부) 관계인 인물 맵을 반환한다.
 * 이번 턴에 막 입력된 `/관계` 명령(sameTurnCommand)도 즉시 반영한다.
 */
export function activeRomanticPartners(state, {sameTurnCommand = null} = {}) {
  const partners = new Map();
  if (!state) return partners;
  const affinities = characterAffinities(state);
  for (const [name, rec] of affinities.entries()) {
    const spec = perkSpecForRecord(rec);
    if (!spec.isRomantic) continue;
    const stage = isRomanticStage(rec.confirmed) ? rec.confirmed : rec.stage;
    partners.set(name, {
      person: name,
      stage,
      score: rec.score ?? 0,
      ...(rec.trust !== undefined ? {trust: rec.trust} : {}),
    });
  }
  if (sameTurnCommand?.person && typeof sameTurnCommand.value === 'string') {
    const {person, value} = sameTurnCommand;
    if (isRomanticStage(value)) {
      const existing = affinities.get(person);
      partners.set(person, {
        person,
        stage: value,
        score: existing?.score ?? 80,
        ...(existing?.trust !== undefined ? {trust: existing.trust} : {}),
      });
    } else {
      partners.delete(person);
    }
  }
  return partners;
}

export function isRomanticPartner(state, person, options) {
  if (!person || typeof person !== 'string') return false;
  return activeRomanticPartners(state, options).has(person);
}

function ensurePersonBucket(buckets, person) {
  let bucket = buckets.get(person);
  if (!bucket) {
    bucket = {
      milestones: [],
      vowTokens: [],
      gifts: [],
      placeVisits: [],
      districtVisits: [],
      outerDungeonVisits: [],
      floorVisits: [],
      bossClears: [],
      cityEvents: [],
      hasPorchActivity: false,
    };
    buckets.set(person, bucket);
  }
  return bucket;
}

function computeRomanticLedger(state) {
  const buckets = new Map();
  const log = Array.isArray(state?.log) ? state.log : [];
  const pendingTurn = state?.pendingReply?.turn ?? Infinity;
  let commitLimit = log.length;
  for (let i = 0; i < log.length; i++) {
    if ((log[i]?.turn ?? 0) >= pendingTurn) {
      commitLimit = i;
      break;
    }
  }

  const playerName = state?.player?.name || '';
  const isTracked = rosterPersonCheck(state);
  const witnessMap = turnWitnessesByTurn(state, commitLimit, {isTrackedVisitor: isTracked});

  // 사전 인연(탑 입탑 전 관계)
  for (const bond of state?.player?.priorBonds || []) {
    if (!bond?.person || bond.person === playerName || !validPartyName(bond.person)) continue;
    ensurePersonBucket(buckets, bond.person).milestones.push({
      turn: 0,
      kind: 'prior',
      stage: bond.relation,
      place: '입탑 전',
      summary: `탑에 오르기 전 인연: ${bond.relation}`,
    });
  }

  // 턴 단위로 묶어 현장 동행·선물·반지·장소·사건을 정확히 스캔한다
  let idx = 0;
  while (idx < commitLimit) {
    const turn = log[idx]?.turn ?? 0;
    let end = idx + 1;
    while (end < commitLimit && (log[end]?.turn ?? 0) === turn) end++;
    const slice = log.slice(idx, end);
    idx = end;

    const rawWitnesses = (witnessMap.get(turn) || []).filter(name => name && name !== playerName && validPartyName(name));
    const witnessSet = new Set(rawWitnesses);

    // 각 턴에서 대표 장소(이동 도착지가 있으면 마지막 유효 place 우선)
    let turnPlaceId = slice[0]?.place || '';
    for (const line of slice) {
      if (line?.place && placeById[line.place]) turnPlaceId = line.place;
    }
    const turnPlace = placeById[turnPlaceId];
    const turnPlaceName = turnPlace?.name || turnPlaceId || '';

    // 1) 동행/현장 출석 인물의 방문 장소 & 탑 층계 기록
    if (turnPlace && !TUTORIAL_PLACES.has(turnPlace.id)) {
      const isFloor = Number.isInteger(turnPlace.towerFloor) && turnPlace.towerFloor > 0;
      const hadVictory = isFloor && slice.some(line =>
        line.combatRound?.victory ||
        (line.role === 'system' && /(?:보스.*격퇴|보스.*처치|층\s*돌파|구역\s*주파|클리어)/u.test(line.text || ''))
      );
      for (const person of witnessSet) {
        const bucket = ensurePersonBucket(buckets, person);
        if (isFloor) {
          bucket.floorVisits.push({turn, floor: turnPlace.towerFloor, placeId: turnPlace.id, placeName: turnPlace.name});
          if (hadVictory) {
            const floorMeta = FLOOR_BY_NUM.get(turnPlace.towerFloor);
            bucket.bossClears.push({
              turn,
              floor: turnPlace.towerFloor,
              isZoneBoss: Boolean(floorMeta?.isZoneBoss),
              label: floorMeta?.isZoneBoss ? `${floorMeta.zoneName} ${turnPlace.towerFloor}층 보스` : `${turnPlace.towerFloor}층`,
            });
          }
        } else {
          bucket.placeVisits.push({
            turn,
            placeId: turnPlace.id,
            placeName: turnPlace.name,
            region: turnPlace.region || '',
          });
        }
      }
    }

    // 2) 구역(district)·바깥 던전·도시 사건·선물·관계 확정 스캔
    const turnCoinGain = slice.some(line => line.role === 'system' && line.coinChange?.action === 'gain');
    const playerText = slice.filter(line => line.role === 'player' && !line.answerDeleted && line.audience !== 'player').map(line => line.text).join(' ');
    const gmText = slice.filter(line => line.role === 'gm' && line.audience !== 'player').map(line => line.text).join(' ');
    const companionLines = slice.filter(line => line.role === 'companion' && line.audience !== 'player');
    const hasRingTokenThisTurn = new Set();

    for (const line of slice) {
      if (!line) continue;
      if (line.gateAction?.person && line.gateAction.person !== playerName && validPartyName(line.gateAction.person)) {
        ensurePersonBucket(buckets, line.gateAction.person).hasPorchActivity = true;
      }
      if (line.audience === 'player') continue;

      if (line.district?.id && (line.district.action === 'enter' || line.district.action === 'trip')) {
        const dist = districtById(line.district.id);
        if (dist) {
          const townLabel = placeById[dist.town]?.name || dist.town;
          for (const person of witnessSet) {
            ensurePersonBucket(buckets, person).districtVisits.push({
              turn,
              townId: dist.town,
              townName: townLabel,
              districtId: dist.id,
              districtName: dist.name,
            });
          }
        }
      }

      const odId = line.odRoom?.dungeon || line.odBoss?.dungeon || line.odEnd?.dungeon || (typeof line.odRoom === 'string' ? line.odRoom.split(':')[0] : null);
      if (odId) {
        const od = outerDungeonById(odId);
        if (od) {
          for (const person of witnessSet) {
            ensurePersonBucket(buckets, person).outerDungeonVisits.push({
              turn,
              dungeonId: od.id,
              dungeonName: od.name,
              townName: placeById[od.town]?.name || turnPlaceName,
            });
          }
        }
      }

      if (line.role === 'system' && line.cityEvent) {
        const eventPeople = new Set([
          ...witnessSet,
          ...(Array.isArray(line.people) ? line.people.filter(name => name && name !== playerName && validPartyName(name)) : []),
        ]);
        const distId = EVENT_DISTRICTS[line.cityEvent];
        const dist = distId ? districtById(distId) : null;
        for (const person of eventPeople) {
          const bucket = ensurePersonBucket(buckets, person);
          bucket.cityEvents.push({
            turn,
            placeId: line.place || turnPlaceId,
            placeName: placeById[line.place]?.name || turnPlaceName,
            eventId: line.cityEvent,
            text: clip(line.text, 110),
          });
          if (dist) {
            bucket.districtVisits.push({
              turn,
              townId: dist.town,
              townName: placeById[dist.town]?.name || dist.town,
              districtId: dist.id,
              districtName: dist.name,
            });
          }
        }
      }

      // 메뉴 선물 및 의식 증표(고백·약혼·결혼·우정·수호·기념일·일반 취향 선물)
      if (line.role === 'system' && line.giftAction?.person) {
        const g = line.giftAction;
        const person = g.person;
        if (person !== playerName && validPartyName(person)) {
          const bucket = ensurePersonBucket(buckets, person);
          const placeLabel = g.token?.place || placeById[line.place]?.name || turnPlaceName;
          const day = Number.isInteger(g.token?.day) ? g.token.day : (Number.isInteger(g.day) ? g.day + 1 : null);
          const itemName = g.itemName || g.token?.itemName || '';

          if (g.relationSet) {
            bucket.milestones.push({
              turn,
              day,
              kind: g.kind || 'ceremony',
              stage: g.relationSet,
              place: placeLabel,
              itemName,
              tokenLabel: g.token?.label || '',
            });
          } else if (g.reconcile) {
            bucket.milestones.push({
              turn,
              day,
              kind: 'reconcile',
              stage: '갈등 회복',
              place: placeLabel,
              itemName,
            });
          }

          if (g.token) {
            const isRing = RING_ITEM_RE.test(itemName) || g.token.kind === 'engage' || g.token.kind === 'marry';
            if (isRing) hasRingTokenThisTurn.add(person);
            bucket.vowTokens.push({
              turn,
              day,
              place: placeLabel,
              kind: g.token.kind,
              label: g.token.label,
              itemName,
              isRing,
              source: 'gift-token',
            });
          }

          if (itemName) {
            bucket.gifts.push({
              turn,
              day,
              place: placeLabel,
              direction: 'given',
              source: 'menu',
              kind: g.kind || 'ordinary',
              itemName,
              reaction: g.reaction || null,
              tokenLabel: g.token?.label || '',
            });
          }
        }
      }

      // RP 또는 `/관계` 명령으로 확정된 관계 이정표
      if (line.role === 'system' && line.rpChange?.field === 'relationship' && line.rpChange.person) {
        const {person, value} = line.rpChange;
        if (person !== playerName && validPartyName(person) && typeof value === 'string' && value.trim()) {
          ensurePersonBucket(buckets, person).milestones.push({
            turn,
            kind: line.relationshipCommand ? 'command' : 'rp',
            stage: value.trim(),
            place: placeById[line.place]?.name || turnPlaceName,
          });
        }
      }
    }

    // 3) 자유 롤플레이 중 가방 소지품을 건네 선물한 기록(itemChange: remove) 역추적
    const removedItems = slice.filter(line => line?.role === 'system' && line.itemChange?.action === 'remove' && line.itemChange.name);
    if (removedItems.length && witnessSet.size && !turnCoinGain) {
      const unquotedGm = gmText.replace(QUOTED_RE, ' ');
      const unquotedPlayer = playerText.replace(QUOTED_RE, ' ');
      const combinedNarrative = `${unquotedPlayer} ${unquotedGm}`;
      if (GIFT_HANDOVER_RE.test(combinedNarrative) && !NEGATED_OR_UNCERTAIN_RE.test(unquotedGm)) {
        for (const rmLine of removedItems) {
          const item = rmLine.itemChange;
          // 같은 문장에서 판매·분실·단순 본인 섭취로만 쓰인 경우 제외
          const itemSentences = [
            ...splitNarrativeSentences(playerText),
            ...splitNarrativeSentences(gmText),
          ].filter(s => s.includes(item.name));
          if (itemSentences.length && itemSentences.every(s => SHOP_OR_LOSS_RE.test(s) && !/선물|건네|끼워|걸어|주었|줬/u.test(s))) {
            continue;
          }
          // 수령인 판별: 현장에 1명만 있었으면 그 인물, 여럿이면 문장/턴에 언급되거나 대사로 응답한 인물
          let recipients = [];
          if (witnessSet.size === 1) {
            recipients = [...witnessSet];
          } else {
            const matchedInSentence = [...witnessSet].filter(p => itemSentences.some(s => mentionsPerson(s, p)));
            if (matchedInSentence.length === 1) {
              recipients = matchedInSentence;
            } else {
              const matchedInTurn = [...witnessSet].filter(p =>
                mentionsPerson(playerText, p) ||
                mentionsPerson(unquotedGm, p) ||
                companionLines.some(c => (c.speaker || sceneSpeaker(c, state)) === p && c.text?.includes(item.name))
              );
              if (matchedInTurn.length === 1) recipients = matchedInTurn;
            }
          }
          for (const person of recipients) {
            const bucket = ensurePersonBucket(buckets, person);
            const isRing = RING_ITEM_RE.test(item.name);
            if (isRing) {
              hasRingTokenThisTurn.add(person);
              bucket.vowTokens.push({
                turn,
                place: turnPlaceName,
                kind: 'rp-ring',
                label: 'RP 전달 반지·예물',
                itemName: item.name,
                isRing: true,
                source: 'rp-item',
              });
            }
            bucket.gifts.push({
              turn,
              place: turnPlaceName,
              direction: 'given',
              source: 'rp',
              kind: isRing ? 'engage' : 'rp-gift',
              itemName: item.name,
              quantity: item.quantity || 1,
            });
          }
        }
      }
    }

    // 4) 순수 서술형 RP 반지 교환(아이템 장부 소비 없이 지문으로 확정된 반지 착용·전달)
    if (gmText && witnessSet.size && NARRATIVE_RING_RE.test(gmText)) {
      for (const sentence of splitNarrativeSentences(gmText)) {
        if (!NARRATIVE_RING_RE.test(sentence) || !NARRATIVE_RING_ACTION_RE.test(sentence)) continue;
        if (NEGATED_OR_UNCERTAIN_RE.test(sentence)) continue;
        const candidates = witnessSet.size === 1
          ? [...witnessSet]
          : [...witnessSet].filter(p => mentionsPerson(sentence, p) || mentionsPerson(playerText, p));
        if (candidates.length === 1) {
          const person = candidates[0];
          if (!hasRingTokenThisTurn.has(person)) {
            hasRingTokenThisTurn.add(person);
            ensurePersonBucket(buckets, person).vowTokens.push({
              turn,
              place: turnPlaceName,
              kind: 'rp-narrative-ring',
              label: 'RP 서술 반지 기록',
              itemName: '',
              excerpt: clip(sentence, 110),
              isRing: true,
              source: 'rp-narrative',
            });
          }
        }
      }
    }
  }

  return buckets;
}

export function romanticLedger(state) {
  return derivedView(state, 'romantic-memory-ledger', computeRomanticLedger);
}

function collectMailGiftsAndAppointments(state, person, beforeTurn) {
  const mail = state?.field?.mail;
  if (!mail) return {mailGifts: [], mailAppointments: []};
  const now = state?.clock?.elapsedMinutes ?? 0;
  const sendTurnByOutbox = new Map();
  const openTurnByInbox = new Map();
  for (const line of state?.log || []) {
    if ((line?.turn ?? 0) >= beforeTurn) break;
    if (line?.role !== 'system' || !line.letter) continue;
    if (line.letter.action === 'send' && line.letter.id) sendTurnByOutbox.set(line.letter.id, line.turn);
    else if (line.letter.action === 'open' && line.letter.id) openTurnByInbox.set(line.letter.id, line.turn);
  }

  const mailGifts = [];
  for (const out of mail.outbox || []) {
    if (!out || out.to !== person || !out.extras?.item?.name) continue;
    const sTurn = sendTurnByOutbox.get(out.id);
    if (sTurn !== undefined && sTurn >= beforeTurn) continue;
    const delivered = out.status === 'delivered' || out.status === 'replied'
      || (out.status === 'transit' && Number.isSafeInteger(out.arriveAt) && out.arriveAt <= now);
    if (!delivered) continue;
    mailGifts.push({
      turn: sTurn ?? 0,
      direction: 'given',
      source: 'mail',
      itemName: out.extras.item.name,
      isRing: RING_ITEM_RE.test(out.extras.item.name),
    });
  }

  for (const inb of mail.inbox || []) {
    if (!inb || inb.from !== person || inb.openedAt == null) continue;
    const oTurn = openTurnByInbox.get(inb.id);
    if (oTurn !== undefined && oTurn >= beforeTurn) continue;
    const itemName = inb.enclosed?.name || '';
    if (!itemName) continue;
    mailGifts.push({
      turn: oTurn ?? 0,
      direction: 'received',
      source: 'mail',
      itemName,
      isRing: RING_ITEM_RE.test(itemName),
    });
  }

  const mailAppointments = (mail.appointments || [])
    .filter(a => a?.with === person && (a.status === 'done' || a.status === 'confirmed'))
    .slice(-8)
    .map(a => ({
      placeName: placeById[a.place]?.name || a.place,
      slot: a.slot || '',
      status: a.status,
    }));

  return {mailGifts, mailAppointments};
}

function summarizeRingAndVows(stage, milestones, vowTokens, mailGifts, patronageStored, person, compact = false) {
  const ringEntries = [
    ...vowTokens.filter(v => v.isRing),
    ...mailGifts.filter(g => g.isRing).map(g => ({
      turn: g.turn,
      place: '편지 동봉',
      kind: 'mail-ring',
      label: g.direction === 'given' ? '편지로 보낸 반지' : `${person}이(가) 편지로 보낸 반지`,
      itemName: g.itemName,
      isRing: true,
    })),
  ];

  let ringStatus;
  if (ringEntries.length) {
    const formatted = ringEntries.map(r => {
      if (compact) {
        const where = r.place ? `(${r.place})` : '';
        if (r.itemName) return `${r.label || '서약 반지'}: 「${r.itemName}」${where}`;
        return `${r.label || '서약 반지'}: ${clip(r.excerpt, 80)}${where}`;
      }
      const whenWhere = [
        r.turn > 0 ? `${r.turn}턴` : '',
        Number.isInteger(r.day) ? `${r.day}일차` : '',
        r.place || '',
      ].filter(Boolean).join(' · ');
      if (r.itemName) return `${r.label || '서약 반지'}: 「${r.itemName}」${whenWhere ? ` (${whenWhere})` : ''}`;
      return `${r.label || '서약 반지'}: ${r.excerpt}${whenWhere ? ` (${whenWhere})` : ''}`;
    });
    ringStatus = `반지 있음 — ${[...new Set(formatted)].slice(compact ? -2 : -4).join(' / ')}`;
  } else if (stage === '약혼자' || stage === '부부') {
    ringStatus = compact
      ? `반지 전달 기록 없음 — 현재 확정 관계는 「${stage}」이나 반지 기록 없음(새로 건네기 전까지 착용 단정 금지)`
      : `반지 전달 기록 없음 — 현재 확정 관계는 「${stage}」이나 아직 반지·가락지를 주고받은 확정 기록은 없음(새로 건네기 전까지 이미 반지를 끼고 있다고 임의로 단정하지 않는다)`;
  } else {
    ringStatus = compact ? '약혼·결혼 반지 없음(연인)' : '약혼·결혼 반지 없음(현재 연인 단계)';
  }

  const vowLines = [];
  const seenStageKeys = new Set();
  for (const m of milestones) {
    if (!m.stage) continue;
    const key = compact ? `${m.kind === 'prior' ? 'prior:' : ''}${m.stage}` : `${m.stage}:${m.turn}`;
    if (seenStageKeys.has(key)) continue;
    seenStageKeys.add(key);
    if (m.kind === 'prior') {
      vowLines.push(m.summary);
      continue;
    }
    if (compact) {
      const detail = [m.place || '', m.itemName || ''].filter(Boolean).join(', ');
      vowLines.push(`${m.stage} 확정${detail ? `(${detail})` : ''}`);
      continue;
    }
    const meta = [
      m.turn > 0 ? `${m.turn}턴` : '',
      Number.isInteger(m.day) ? `${m.day}일차` : '',
      m.place || '',
    ].filter(Boolean).join(' · ');
    const itemNote = m.itemName ? ` (증표: ${m.itemName})` : '';
    vowLines.push(`${m.stage} 확정${meta ? ` (${meta})` : ''}${itemNote}`);
  }

  for (const token of vowTokens) {
    if (token.isRing) continue;
    if (!token.itemName) continue;
    if (compact) {
      if (vowLines.some(line => line.includes(token.itemName))) continue;
      vowLines.push(`${token.label}: 「${token.itemName}」${token.place ? `(${token.place})` : ''}`);
      continue;
    }
    const meta = [
      token.turn > 0 ? `${token.turn}턴` : '',
      Number.isInteger(token.day) ? `${token.day}일차` : '',
      token.place || '',
    ].filter(Boolean).join(' · ');
    vowLines.push(`${token.label}: 「${token.itemName}」${meta ? ` (${meta})` : ''}`);
  }

  const engraved = patronageStored?.engraved?.[person];
  if (engraved?.text) {
    vowLines.push(`각인: “${clip(engraved.text, compact ? 50 : 80)}”`);
  }

  return {
    ringStatus,
    vowsAndMilestones: [...new Set(vowLines)].slice(compact ? -6 : -10),
  };
}

const GIFT_KIND_PRIORITY = {
  marry: 6,
  engage: 6,
  confess: 5,
  'rp-gift': 4,
  date: 4,
  friendship: 4,
  'companion-hp': 3,
  reconcile: 3,
  mail: 3,
  porch: 2,
  ordinary: 1,
};

const REACTION_LABEL = {
  love: '매우 기뻐함',
  like: '좋아함',
  dislike: '취향 아님',
  neutral: '수령',
};

function summarizeGifts(state, person, rawGifts, mailGifts, beforeTurn, patronageStored, hasPorchActivity = false, compact = false) {
  const aggregated = new Map();

  const recordGift = entry => {
    const dir = entry.direction || 'given';
    const key = `${dir}:${entry.itemName}`;
    const basePriority = GIFT_KIND_PRIORITY[entry.kind || entry.source] || 1;
    const reactBoost = entry.reaction === 'love' ? 3 : entry.reaction === 'like' ? 2 : 0;
    const priority = basePriority + reactBoost;
    const prev = aggregated.get(key);
    if (!prev) {
      aggregated.set(key, {
        direction: dir,
        itemName: entry.itemName,
        count: entry.quantity || 1,
        firstTurn: entry.turn ?? 0,
        lastTurn: entry.turn ?? 0,
        place: entry.place || '',
        reaction: entry.reaction || null,
        kind: entry.kind || entry.source || 'ordinary',
        tokenLabel: entry.tokenLabel || '',
        note: entry.note || '',
        priority,
      });
    } else {
      prev.count += entry.quantity || 1;
      if ((entry.turn ?? 0) >= prev.lastTurn) {
        prev.lastTurn = entry.turn ?? prev.lastTurn;
        if (entry.place) prev.place = entry.place;
      }
      if (entry.reaction && !prev.reaction) prev.reaction = entry.reaction;
      if (entry.tokenLabel && !prev.tokenLabel) prev.tokenLabel = entry.tokenLabel;
      if (priority > prev.priority) prev.priority = priority;
    }
  };

  for (const g of rawGifts) recordGift(g);
  for (const mg of mailGifts) {
    recordGift({
      ...mg,
      place: '편지 동봉',
      kind: 'mail',
    });
  }

  // 평상(쪽지함)에서 건넨 물건·나눈 다과·답례품
  const hasGateState = hasPorchActivity
    || Boolean(state?.tower?.yard?.gate?.steps?.[person])
    || Boolean(state?.tower?.yard?.gate?.log?.some?.(entry => entry?.person === person));
  const porchEvents = hasGateState ? porchMemoryEvents(state, {person, beforeTurn}) : [];
  for (const ev of porchEvents) {
    if (ev.givenItem) {
      recordGift({turn: ev.turn ?? 0, direction: 'given', source: 'porch', kind: 'porch', itemName: ev.givenItem, place: '평상', note: '부탁 물품'});
    }
    if (ev.kind === 'tea-share' && ev.item) {
      recordGift({
        turn: ev.turn ?? 0,
        direction: 'given',
        source: 'porch',
        kind: 'porch',
        itemName: ev.item,
        place: '평상 다과',
        reaction: ev.reaction === 'love' || ev.reaction === 'like' ? ev.reaction : null,
      });
    }
    const reward = ev.rewardItem || ev.gift;
    if (reward) {
      recordGift({turn: ev.turn ?? 0, direction: 'received', source: 'porch', kind: 'porch', itemName: reward, place: '평상 답례'});
    }
  }

  // 동료 후원(생활 애장품 · 숙원 기념품 · 여정 화첩) — beforeTurn에 종속되지 않도록 고정 turn: 0 사용(프롬프트 캐시 안정성 보장)
  const spec = COMPANION_PATRONAGE_DATA[person];
  if (spec && patronageStored) {
    const kTier = patronageStored.keepsakes?.[person] || 0;
    if (kTier > 0) {
      const kName = spec.keepsake.tiers[kTier - 1];
      recordGift({turn: 0, direction: 'given', kind: 'confess', itemName: kName, note: `맞춤 생활 애장품 ${kTier}단계`});
    }
    const pDone = patronageStored.projects?.includes(spec.project.id) || (patronageStored.projectStages?.[person] || 0) >= 3;
    const pStage = patronageStored.projectStages?.[person] || 0;
    if (pDone) {
      recordGift({turn: 0, direction: 'given', kind: 'confess', itemName: `${spec.project.title} 후원 완공 (${spec.project.rewardName})`, note: '숙원 후원'});
    } else if (pStage > 0) {
      recordGift({turn: 0, direction: 'given', kind: 'friendship', itemName: `${spec.project.title} ${pStage}/3단계 후원`, note: '숙원 후원'});
    }
    const album = (patronageStored.albums || []).find(a => a.person === person);
    if (album) {
      recordGift({turn: 0, direction: 'given', kind: 'date', itemName: album.title, note: '여정 양장 화첩'});
    }
  }

  // 우리 방 교환일기에서 수령한 깜짝 선물
  const today = state?.clock ? adventureDay(state.clock) : Infinity;
  const diaryEntries = state?.tower?.yard?.annex?.diary || [];
  for (const d of diaryEntries) {
    if (d?.partner === person && d.claimed && d.giftLabel && (d.day ?? 0) <= today) {
      recordGift({turn: 0, direction: 'received', kind: 'porch', itemName: d.giftLabel, place: '우리 방 교환일기'});
    }
  }

  const sorted = [...aggregated.values()].sort((a, b) =>
    b.priority - a.priority || b.lastTurn - a.lastTurn || a.itemName.localeCompare(b.itemName, 'ko')
  );

  // 우선순위가 높은 선물(반지·의식·RP·편지·후원·최애/호감)을 먼저 확보하되 최대 24개까지 시간순 정렬해 반환
  const picked = sorted.slice(0, 24).sort((a, b) => (a.firstTurn - b.firstTurn) || (b.priority - a.priority) || a.itemName.localeCompare(b.itemName, 'ko'));

  if (compact) {
    return picked.map(g => {
      const qty = g.count > 1 ? `×${g.count}` : '';
      const prefix = g.direction === 'received' ? '받음:' : '';
      return `${prefix}${g.itemName}${qty}`;
    }).join(', ');
  }

  return picked.map(g => {
    const qty = g.count > 1 ? ` ×${g.count}` : '';
    const prefix = g.direction === 'received' ? `${person}에게서 받음: ` : '';
    const badgeParts = [];
    if (g.tokenLabel) badgeParts.push(g.tokenLabel);
    else if (g.kind === 'date') badgeParts.push('기념일 선물');
    else if (g.kind === 'rp-gift') badgeParts.push('RP 선물');
    if (g.note) badgeParts.push(g.note);
    if (g.reaction && REACTION_LABEL[g.reaction]) badgeParts.push(REACTION_LABEL[g.reaction]);
    if (g.place) badgeParts.push(g.place);
    if (g.lastTurn > 0 && g.lastTurn < Infinity) {
      badgeParts.push(g.firstTurn > 0 && g.firstTurn !== g.lastTurn ? `${g.firstTurn}~${g.lastTurn}턴` : `${g.lastTurn}턴`);
    }
    const meta = badgeParts.length ? ` (${badgeParts.join(' · ')})` : '';
    return `${prefix}${g.itemName}${qty}${meta}`;
  });
}

function summarizeSharedTravel(bucket, milestones, rawGifts, mailAppointments, compact = false) {
  const byPlace = new Map();
  const routeOrder = [];
  let lastRoutePlace = '';

  for (const v of bucket.placeVisits) {
    if (v.placeName !== lastRoutePlace) {
      routeOrder.push(v.placeName);
      lastRoutePlace = v.placeName;
    }
    let rec = byPlace.get(v.placeId);
    if (!rec) {
      rec = {
        placeId: v.placeId,
        placeName: v.placeName,
        firstTurn: v.turn,
        lastTurn: v.turn,
        turns: 1,
        trips: 1,
        prevTurnSeen: v.turn,
        districts: new Set(),
        dungeons: new Set(),
        milestoneTags: [],
        notes: [],
      };
      byPlace.set(v.placeId, rec);
    } else {
      if (v.turn - rec.prevTurnSeen > 3) rec.trips += 1;
      rec.lastTurn = v.turn;
      rec.prevTurnSeen = v.turn;
      rec.turns += 1;
    }
  }

  for (const d of bucket.districtVisits) {
    const rec = byPlace.get(d.townId);
    if (rec) rec.districts.add(d.districtName);
  }
  for (const od of bucket.outerDungeonVisits) {
    const match = [...byPlace.values()].find(r => r.placeName === od.townName);
    if (match) match.dungeons.add(od.dungeonName);
  }

  // 장소별 기억 포인트(관계 확정·반지/증표 선물·함께 겪은 마을 사건) 연결
  for (const m of milestones) {
    if (!m.place || m.kind === 'prior') continue;
    const match = [...byPlace.values()].find(r => r.placeName === m.place);
    if (match) {
      if (!match.milestoneTags.includes(m.stage)) match.milestoneTags.push(m.stage);
      if (match.notes.length < 3) match.notes.push(`${m.stage} 추억`);
    }
  }
  for (const g of rawGifts) {
    if (!g.place || (g.kind === 'ordinary' && g.reaction !== 'love')) continue;
    const match = [...byPlace.values()].find(r => r.placeName === g.place);
    if (match && match.notes.length < 3) {
      match.notes.push(`${g.itemName} 선물`);
    }
  }
  for (const ev of bucket.cityEvents) {
    const rec = byPlace.get(ev.placeId);
    if (rec && rec.notes.length < 3 && ev.text) {
      const brief = clip(ev.text.replace(/^[^·]+·\s*/u, ''), 38);
      if (brief) rec.notes.push(brief);
    }
  }

  const orderedPlaces = [...byPlace.values()].sort((a, b) => a.firstTurn - b.firstTurn);

  // 탑 동반 등반 집계
  const floorNums = [...new Set(bucket.floorVisits.map(f => f.floor))].sort((a, b) => a - b);
  const ranges = [];
  if (floorNums.length) {
    let start = floorNums[0], prev = floorNums[0];
    for (let i = 1; i < floorNums.length; i++) {
      if (floorNums[i] === prev + 1) {
        prev = floorNums[i];
      } else {
        ranges.push(start === prev ? `${start}층` : `${start}~${prev}층`);
        start = prev = floorNums[i];
      }
    }
    ranges.push(start === prev ? `${start}층` : `${start}~${prev}층`);
  }
  const bossLabels = [...new Set(bucket.bossClears.filter(b => b.isZoneBoss).map(b => b.label))].slice(-6);

  // 장면 프롬프트용 초압축 불변 앵커: 턴 수·방문 횟수 같은 매 턴 변하는 숫자를 제거해 프롬프트 캐시를 100% 유지한다.
  if (compact) {
    const towns = orderedPlaces.map(rec => {
      const tags = [
        ...rec.milestoneTags.slice(0, 2),
        ...[...rec.districts].slice(0, 2),
        ...[...rec.dungeons].slice(0, 1),
      ];
      return tags.length ? `${rec.placeName}(${tags.join('·')})` : rec.placeName;
    });
    const parts = [];
    if (towns.length) parts.push(towns.join(', '));
    if (ranges.length) {
      const bossSuffix = bossLabels.length ? ` [보스: ${bossLabels.slice(-4).join(', ')}]` : '';
      parts.push(`탑 ${ranges.slice(0, 8).join(', ')}${bossSuffix}`);
    }
    return parts.join(' / ');
  }

  const citiesAndVillages = orderedPlaces.map(rec => {
    const span = rec.firstTurn === rec.lastTurn ? `${rec.firstTurn}턴` : `${rec.firstTurn}~${rec.lastTurn}턴`;
    const details = [
      `${span} · 함께 ${rec.turns}턴`,
      rec.districts.size ? `구역: ${[...rec.districts].slice(0, 4).join(', ')}` : '',
      rec.dungeons.size ? `던전: ${[...rec.dungeons].slice(0, 2).join(', ')}` : '',
      ...[...new Set(rec.notes)].slice(0, 2),
    ].filter(Boolean).join(' · ');
    return `${rec.placeName} (${details})`;
  });

  const towerJourney = ranges.length
    ? `함께 오른 탑 총 ${floorNums.length}개 층 (${ranges.slice(0, 10).join(', ')})${bossLabels.length ? ` · 함께 넘은 보스: ${bossLabels.join(', ')}` : ''}`
    : '';

  // 왕복 노이즈를 줄인 주요 여행 발자취
  const distinctRoute = [];
  for (const name of routeOrder) {
    if (distinctRoute.at(-1) !== name) distinctRoute.push(name);
  }
  const routePreview = distinctRoute.length <= 14
    ? distinctRoute.join(' → ')
    : [...distinctRoute.slice(0, 6), '…', ...distinctRoute.slice(-7)].join(' → ');

  const fulfilledAppts = mailAppointments
    .filter(a => a.status === 'done')
    .map(a => `${a.placeName}${a.slot ? ` ${a.slot}` : ''} 만남`)
    .slice(-4);

  return {
    citiesAndVillages,
    ...(towerJourney ? {towerJourney} : {}),
    ...(routePreview ? {sharedRoute: routePreview} : {}),
    ...(fulfilledAppts.length ? {fulfilledAppointments: fulfilledAppts} : {}),
  };
}

function collectHistoricalChronicleNotes(state, person, {beforeTurn = Infinity, query = '', maxLines = 12, onDemand = false} = {}) {
  const chapters = (state?.field?.chronicle?.chapters || [])
    .filter(ch => ch && ch.toTurn < beforeTurn && Array.isArray(ch.characterNotes?.[person]) && ch.characterNotes[person].length);
  if (chapters.length < 2) return [];

  const latestChapter = chapters.at(-1);
  const latestCondensed = new Set((latestChapter.characterNotes[person] || []).map(condensedText));
  const rawTerms = [...new Set(recallWords(String(query ?? '').normalize('NFKC').toLowerCase()))].slice(0, 14);
  const ignoreNames = onDemand ? new Set([
    person.normalize('NFKC').toLowerCase(),
    ...(person.length === 3 && /^[가-힣]{3}$/u.test(person) ? [person.slice(1).normalize('NFKC').toLowerCase()] : []),
    ...(state?.player?.name ? [state.player.name.normalize('NFKC').toLowerCase()] : []),
  ]) : null;
  const terms = ignoreNames ? rawTerms.filter(t => !ignoreNames.has(t)) : rawTerms;
  const recallCue = onDemand ? isMemoryRecallQuery(query) : true;

  const candidates = [];
  for (let cIdx = 0; cIdx < chapters.length - 1; cIdx++) {
    const ch = chapters[cIdx];
    const placeTag = ch.places?.length ? ` · ${ch.places.slice(0, 2).join('→')}` : '';
    for (const rawLine of ch.characterNotes[person]) {
      const norm = condensedText(rawLine);
      if (!norm || norm.length < 6) continue;
      // 최신 장 쪽지에 이미 그대로 포함된 문장은 중복 전송하지 않는다
      let duplicate = false;
      for (const recentNorm of latestCondensed) {
        if (recentNorm.includes(norm) || (norm.length >= 16 && recentNorm.includes(norm.slice(0, 16)))) {
          duplicate = true;
          break;
        }
      }
      if (duplicate) continue;
      const lower = `${ch.title} ${(ch.places || []).join(' ')} ${rawLine}`.normalize('NFKC').toLowerCase();
      const queryHits = terms.filter(term => lower.includes(term)).length;
      const salient = SALIENT_NOTE_RE.test(rawLine) ? 1 : 0;
      candidates.push({
        chapterIndex: ch.index,
        fromTurn: ch.fromTurn,
        toTurn: ch.toTurn,
        eraRatio: chapters.length > 2 ? cIdx / (chapters.length - 2) : 0,
        queryHits,
        salient,
        norm,
        formatted: onDemand
          ? `[제${ch.index}장${placeTag}] ${clip(rawLine, 180)}`
          : `[제${ch.index}장 · ${ch.fromTurn}~${ch.toTurn}턴${placeTag}] ${clip(rawLine, 200)}`,
      });
    }
  }

  if (!candidates.length) return [];

  const matched = candidates
    .filter(c => c.queryHits > 0)
    .sort((a, b) => b.queryHits - a.queryHits || b.salient - a.salient || a.fromTurn - b.fromTurn);

  // 온디맨드 회상 모드: 현재 대화가 과거 키워드에도 안 걸리고 회상 단서도 없으면 0줄 반환(일상 턴 지연 0)
  if (onDemand && !matched.length && !recallCue) return [];

  const chosen = [];
  const seenNormPrefixes = new Set();
  const tryPick = item => {
    if (!item || chosen.length >= maxLines) return false;
    const prefix = item.norm.slice(0, 18);
    if (seenNormPrefixes.has(prefix)) return false;
    seenNormPrefixes.add(prefix);
    chosen.push(item);
    return true;
  };

  // 1순위: 현재 대화 키워드와 맞닿은 옛 장 기억
  const queryQuota = onDemand ? (recallCue ? Math.max(2, maxLines - 1) : maxLines) : Math.ceil(maxLines / 2);
  for (const item of matched) {
    tryPick(item);
    if (chosen.length >= queryQuota) break;
  }

  if (onDemand && !recallCue) {
    chosen.sort((a, b) => a.fromTurn - b.fromTurn || a.chapterIndex - b.chapterIndex);
    return chosen.map(c => c.formatted);
  }

  // 2순위: 초기·중기·후기 전 구간에서 약속·반지·선물·여행 등 핵심 기억을 시대별로 고르게 보존
  const bucketsByEra = [[], [], []];
  for (const item of candidates) {
    const era = item.eraRatio < 0.34 ? 0 : item.eraRatio < 0.67 ? 1 : 2;
    bucketsByEra[era].push(item);
  }
  for (const list of bucketsByEra) {
    list.sort((a, b) => b.queryHits - a.queryHits || b.salient - a.salient || a.fromTurn - b.fromTurn);
  }
  let progressed = true;
  while (chosen.length < maxLines && progressed) {
    progressed = false;
    for (const list of bucketsByEra) {
      while (list.length) {
        const next = list.shift();
        if (tryPick(next)) {
          progressed = true;
          break;
        }
      }
      if (chosen.length >= maxLines) break;
    }
  }

  chosen.sort((a, b) => a.fromTurn - b.fromTurn || a.chapterIndex - b.chapterIndex);
  return chosen.map(c => c.formatted);
}

function collectAnnexSharedMemories(state, person, compact = false) {
  const memories = state?.tower?.yard?.annex?.memories;
  if (!Array.isArray(memories) || !memories.length) return [];
  const mine = memories.filter(m => m?.partner === person && typeof m.text === 'string' && m.text.trim());
  if (!mine.length) return [];
  const memos = mine.filter(m => m.kind === 'memo');
  if (compact) {
    return memos.slice(-3).map(m => clip(m.text, 90));
  }
  const others = mine.filter(m => m.kind !== 'memo');
  const picked = [...memos.slice(-4), ...others.slice(-3)].slice(-6);
  return picked.map(m => `[우리 방 D+${m.day ?? 1}] ${clip(m.text, 130)}`);
}

/**
 * 특정 연인·약혼자·부부 인물 1명의 구조화 장기 기억 원장을 조립한다.
 * compact: true는 매 턴 장면 프롬프트의 캐시 prefix 전용(턴 수·쿼리에 따라 변하지 않는 초압축 불변 앵커).
 */
export function buildRomanticMemoryDossier(state, person, {
  beforeTurn = Infinity,
  query = '',
  sameTurnCommand = null,
  maxArchiveLines = 12,
  compact = false,
} = {}) {
  const partners = activeRomanticPartners(state, {sameTurnCommand});
  const partnerMeta = partners.get(person);
  if (!partnerMeta) return null;

  const ledger = romanticLedger(state);
  const raw = ledger.get(person) || {
    milestones: [],
    vowTokens: [],
    gifts: [],
    placeVisits: [],
    districtVisits: [],
    outerDungeonVisits: [],
    floorVisits: [],
    bossClears: [],
    cityEvents: [],
  };

  const filterTurn = list => list.filter(entry => (entry.turn ?? 0) < beforeTurn);
  const milestones = filterTurn(raw.milestones);
  if (sameTurnCommand?.person === person && isRomanticStage(sameTurnCommand.value)) {
    milestones.push({
      turn: Number.isFinite(beforeTurn) ? beforeTurn : (state?.turn ?? 0),
      kind: 'command',
      stage: sameTurnCommand.value,
      place: placeById[state?.place]?.name || '',
    });
  }
  const vowTokens = filterTurn(raw.vowTokens);
  const gifts = filterTurn(raw.gifts);
  const filteredBucket = {
    placeVisits: filterTurn(raw.placeVisits),
    districtVisits: filterTurn(raw.districtVisits),
    outerDungeonVisits: filterTurn(raw.outerDungeonVisits),
    floorVisits: filterTurn(raw.floorVisits),
    bossClears: filterTurn(raw.bossClears),
    cityEvents: filterTurn(raw.cityEvents),
  };

  const {mailGifts, mailAppointments} = collectMailGiftsAndAppointments(state, person, beforeTurn);
  const patronageStored = state?.field?.patronage || null;

  const {ringStatus, vowsAndMilestones} = summarizeRingAndVows(
    partnerMeta.stage,
    milestones,
    vowTokens,
    mailGifts,
    patronageStored,
    person,
    compact,
  );
  const giftsExchanged = summarizeGifts(state, person, gifts, mailGifts, beforeTurn, patronageStored, Boolean(raw.hasPorchActivity), compact);
  const placesTraveledTogether = summarizeSharedTravel(filteredBucket, milestones, gifts, mailAppointments, compact);
  const sharedRoomMemories = collectAnnexSharedMemories(state, person, compact);

  if (compact) {
    return {
      person,
      stage: partnerMeta.stage,
      ringStatus,
      ...(vowsAndMilestones.length ? {vows: vowsAndMilestones} : {}),
      ...(giftsExchanged ? {gifts: giftsExchanged} : {}),
      ...(placesTraveledTogether ? {places: placesTraveledTogether} : {}),
      ...(sharedRoomMemories.length ? {roomMemos: sharedRoomMemories} : {}),
    };
  }

  const chronicleArchive = collectHistoricalChronicleNotes(state, person, {beforeTurn, query, maxLines: maxArchiveLines});

  return {
    person,
    stage: partnerMeta.stage,
    ringStatus,
    ...(vowsAndMilestones.length ? {vowsAndMilestones} : {}),
    ...(giftsExchanged.length ? {giftsExchanged} : {}),
    ...(placesTraveledTogether.citiesAndVillages.length || placesTraveledTogether.towerJourney
      ? {placesTraveledTogether}
      : {}),
    ...(sharedRoomMemories.length ? {sharedRoomMemories} : {}),
    ...(chronicleArchive.length ? {chronicleArchive} : {}),
  };
}

/**
 * 장면(narration.js) 프롬프트 꼬리(volatile tail) 전용 온디맨드 옛 장 아카이브 회상.
 * 현재 대화가 과거 키워드나 회상 단서에 닿을 때만 필요한 옛 장 기억 쪽지를 반환해,
 * 프롬프트 앞부분 캐시를 깨뜨리지 않고 일상 턴의 응답 지연도 없앤다.
 */
export function recallRomanticArchiveForPrompt(state, candidateNames = [], {
  beforeTurn = Infinity,
  query = '',
  sameTurnCommand = null,
  maxLines = 4,
} = {}) {
  if (!Array.isArray(candidateNames) || !candidateNames.length || typeof query !== 'string' || !query.trim()) return [];
  const partners = activeRomanticPartners(state, {sameTurnCommand});
  if (!partners.size) return [];
  const seen = new Set();
  const out = [];
  for (const name of candidateNames) {
    if (typeof name !== 'string' || !name || seen.has(name) || !partners.has(name)) continue;
    seen.add(name);
    const notes = collectHistoricalChronicleNotes(state, name, {
      beforeTurn,
      query,
      maxLines,
      onDemand: true,
    });
    if (notes.length) out.push({person: name, notes});
    if (out.length >= 4) break;
  }
  return out;
}

/**
 * 장면(narration.js) 프롬프트용: 현장에 있거나 직접 호명된 연인·약혼자·부부 인물의 장기 기억 원장을 반환한다.
 * 지식 경계 엄수: 해당 인물 본인과 등반자가 직접 함께 겪거나 주고받은 사실만 담긴다.
 */
export function romanticMemoriesForPrompt(state, candidateNames = [], options = {}) {
  if (!Array.isArray(candidateNames) || !candidateNames.length) return [];
  const partners = activeRomanticPartners(state, {sameTurnCommand: options.sameTurnCommand});
  if (!partners.size) return [];
  const seen = new Set();
  const out = [];
  for (const name of candidateNames) {
    if (typeof name !== 'string' || !name || seen.has(name) || !partners.has(name)) continue;
    seen.add(name);
    const dossier = buildRomanticMemoryDossier(state, name, options);
    if (dossier) out.push(dossier);
    if (out.length >= 4) break;
  }
  return out;
}

/**
 * 편지(mail-request.js) · 우리 방 대화(annex-voice.js) · 장 요약(chapter-memory.js) 보조용 텍스트 요약 줄.
 */
export function romanticMemoryLinesForPerson(state, person, options = {}) {
  const dossier = buildRomanticMemoryDossier(state, person, options);
  if (!dossier) return [];
  const lines = [
    `[확정 연인 관계] ${dossier.stage} · ${dossier.ringStatus}`,
  ];
  if (dossier.vowsAndMilestones?.length) {
    lines.push(`[서약·이정표] ${dossier.vowsAndMilestones.join(' / ')}`);
  }
  if (dossier.giftsExchanged?.length) {
    lines.push(`[주고받은 선물] ${dossier.giftsExchanged.join(' / ')}`);
  }
  if (dossier.placesTraveledTogether) {
    const t = dossier.placesTraveledTogether;
    if (t.citiesAndVillages?.length) {
      lines.push(`[함께 여행·방문한 곳] ${t.citiesAndVillages.join(' / ')}`);
    }
    if (t.towerJourney) {
      lines.push(`[함께 오른 탑] ${t.towerJourney}`);
    }
  }
  if (dossier.sharedRoomMemories?.length) {
    lines.push(`[우리 방 추억] ${dossier.sharedRoomMemories.join(' / ')}`);
  }
  if (dossier.chronicleArchive?.length) {
    for (const chLine of dossier.chronicleArchive) {
      lines.push(`[지난 장 기억] ${chLine}`);
    }
  }
  return lines;
}
