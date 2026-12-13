import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createGame, validateRecord} from '../dist/game/engine.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {changeParty} from '../dist/game/party.js';
import {performFieldAction} from '../dist/game/field-kit.js';
import {giftBlockForTarget, giftShopItems} from '../dist/game/gift-system.js';
import {patronageStatus, patronageRefundAmount} from '../dist/game/companion-patronage.js';
import {gazetteIssue} from '../dist/game/guild-gazette.js';
import {guildWindowView} from '../dist/ui/guild.js';
import {playerEditor} from '../dist/ui/player-editor.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';
import {advanceWorldClock} from '../dist/game/world-clock.js';
import {rewindToBeforeTurn, turnRewindTarget, captureTurnDomain, recordTurnCheckpoint} from '../dist/game/turn-rewind.js';
import {openCloudGameStore} from '../dist/game/cloud-game-store.js';
import {
  accountWorldTimelinePreview,
  createWorldScope,
  linkWorldStates,
  setActiveWorldScope,
  sharedGuildBoardEntries,
  syncWorldFootprint,
} from '../dist/game/account-world.js';

const DAY = 24 * 60;

function stageAct(state, text) {
  advanceScene(state, {kind: 'act', text, expectedTurn: state.turn}, true);
  const req = buildSceneRequest(state, state.pendingReply.id);
  return {...req, scene: JSON.parse(req.prompt)};
}

function marryNpc(state, person) {
  changeParty(state, 'meet', person);
  state.affinityCheckpoint = {throughTurn: state.turn, scores: {[person]: 98}};
  for (const giftId of ['item.gift.crescent-necklace', 'item.gift.moon-ring']) {
    state.items[giftId] = 1;
    performFieldAction(state, {type: 'gift', id: giftId, person, expectedRevision: state.field.revision});
  }
  advanceWorldClock(state, DAY);
  state.items['item.gift.gold-rings'] = 1;
  performFieldAction(state, {type: 'gift', id: 'item.gift.gold-rings', person, expectedRevision: state.field.revision});
}

test('1. timeline inheritance (continue / today / custom / isolated) and creation UI preview prevent time reversal', () => {
  const scope = createWorldScope();
  setActiveWorldScope(scope);

  const elder = createGame({name: '여울'}, {
    firstMeeting: '모세',
    travelTogether: true,
    worldStartMode: 'custom',
    worldStartDate: '2026-12-01',
    worldScope: scope,
  });
  advanceWorldClock(elder, 40 * DAY + 6 * 60); // 2027-01-10 14:00
  advanceScene(elder, {kind: 'act', text: '모세와 함께 성문을 나선다.', expectedTurn: elder.turn}, false);

  const preview = accountWorldTimelinePreview({scope});
  assert.equal(preview.hasSiblings, true);
  assert.equal(preview.recommendedStartDate, '2027-01-11', 'next morning after 2027-01-10 is 2027-01-11');

  const formHtml = playerEditor({player: {name: '하진'}, mode: 'create'});
  assert.match(formHtml, /세계선 · 시작 시점/);
  assert.match(formHtml, /2027-01-11 아침 시작/);

  // Default 'continue' inherits 2027-01-11 08:00
  const junior = createGame({name: '하진'}, {
    firstMeeting: '남라온',
    worldStartMode: 'continue',
    worldScope: scope,
  });
  assert.equal(junior.clock.startDate, '2027-01-11');
  assert.equal(junior.field.worldFootprint.isolated, false);

  // 'isolated' opts out of shared world completely
  const loner = createGame({name: '단독자'}, {
    firstMeeting: null,
    worldStartMode: 'isolated',
    worldScope: scope,
  });
  assert.equal(loner.field.worldFootprint.isolated, true);
  assert.deepEqual(sharedGuildBoardEntries(loner), []);

  // Same-name backup/fork slot never collides with itself
  const fork = createGame({name: '여울'}, {
    firstMeeting: '모세',
    worldStartMode: 'continue',
    worldScope: scope,
  });
  assert.ok(!sharedGuildBoardEntries(fork).some(e => e.name === '여울'));
});

test('2. canon marriage & patronage project lock across siblings, anti-paradox date filtering, and turn-rewind cleanup', () => {
  const scope = createWorldScope();
  const charA = createGame({name: '여울'}, {
    firstMeeting: '모세',
    travelTogether: true,
    worldStartMode: 'custom',
    worldStartDate: '2027-01-01',
    worldScope: scope,
  });
  charA.field.coins = 500_000;

  // Turn 1 before marriage (checkpoint anchor for rewind test)
  advanceScene(charA, {kind: 'act', text: '종문성 거리를 둘러본다.', expectedTurn: charA.turn}, false);

  // Advance to 2027-01-15 and marry 모세 + complete 백해든's 3-tier patronage project + clear Floor 12 + submit Gazette article
  const beforeMarriageDomain = captureTurnDomain(charA);
  charA.turn += 1;
  charA.log.push({id: crypto.randomUUID(), role: 'player', place: charA.place, turn: charA.turn, text: '시간을 보내며 인연을 다진다.'});
  charA.log.push({id: crypto.randomUUID(), role: 'gm', place: charA.place, turn: charA.turn, text: '보름이 흘렀다.'});
  advanceWorldClock(charA, 13 * DAY);
  marryNpc(charA, '모세');

  changeParty(charA, 'meet', '백해든');
  charA.log.push({
    id: crypto.randomUUID(), role: 'system', place: charA.place, turn: charA.turn,
    text: '신뢰 · 백해든 +95', affinityShift: [{person: '백해든', points: 95}],
  });
  charA.affinityCheckpoint = {throughTurn: charA.turn, scores: {모세: 100, 백해든: 95}};
  while (!patronageStatus(charA, '백해든').ownProjectDone) {
    performFieldAction(charA, {
      type: 'patron-project',
      id: 'proj.haedeun',
      person: '백해든',
      expectedRevision: charA.field.revision,
    });
  }
  charA.tower.clearedFloors = [1, 5, 12];
  charA.tower.exploredFloors = [1, 5, 12];
  charA.tower.highestFloor = 12;
  charA.field.guild ??= {gazette: {articles: []}};
  charA.field.guild.gazette = {
    articles: [{
      issue: 1, topic: 'gear', angle: 'fact', person: '모세', tier: 'name',
      say: '모루 불씨는 꺼지지 않습니다.', title: '노을쇠 모루의 불씨', status: 'submitted',
    }],
  };
  syncWorldFootprint(charA, {scope});
  recordTurnCheckpoint(charA, beforeMarriageDomain, charA.turn);

  // --- Character B starts AFTER Character A (2027-01-17 via 'continue') ---
  const charB = createGame({name: '하진'}, {
    firstMeeting: '남라온',
    travelTogether: true,
    worldStartMode: 'continue',
    worldScope: scope,
  });
  assert.equal(charB.clock.startDate, '2027-01-16');
  changeParty(charB, 'meet', '모세');
  changeParty(charB, 'meet', '백해든');
  charB.affinityCheckpoint = {throughTurn: charB.turn, scores: {모세: 96, 백해든: 95, 남라온: 20}};

  const confessGift = giftShopItems.find(i => i.giftKind === 'confess');
  const engageGift = giftShopItems.find(i => i.giftKind === 'engage');
  const marryGift = giftShopItems.find(i => i.giftKind === 'marry');
  const dateGift = giftShopItems.find(i => i.giftKind === 'date');
  const friendGift = giftShopItems.find(i => i.giftKind === 'friendship');

  assert.match(giftBlockForTarget(charB, confessGift, '모세'), /등반자 여울.*부부의 연을 맺은 사이/);
  assert.match(giftBlockForTarget(charB, engageGift, '모세'), /등반자 여울.*부부의 연을 맺은 사이/);
  assert.match(giftBlockForTarget(charB, marryGift, '모세'), /등반자 여울.*부부의 연을 맺은 사이/);
  assert.match(giftBlockForTarget(charB, dateGift, '모세'), /등반자 여울.*부부의 연을 맺은 사이/);
  assert.equal(giftBlockForTarget(charB, friendGift, '모세'), '', 'friendship gift remains allowed');

  // AI prose relationship update cannot overwrite 모세's canon marriage to 여울
  advanceScene(charB, {kind: 'act', text: '모세에게 마음을 고백한다.', expectedTurn: charB.turn}, true);
  finishScene(charB, charB.pendingReply.id, {
    provider: 'test', model: 'test',
    text: JSON.stringify({
      gm: '하진과 모세는 연인이 되었다.',
      updates: [{field: 'relationship', person: '모세', value: '연인', evidence: '하진과 모세는 연인이 되었다.'}],
    }),
  });
  assert.ok(!charB.log.some(l => l.rpChange?.field === 'relationship' && l.rpChange.person === '모세'), 'AI romance override is blocked');

  // 백해든's unique patronage project is settled & locked, with zero cross-refund leak
  const pStatus = patronageStatus(charB, '백해든');
  assert.equal(pStatus.projectDone, true);
  assert.equal(pStatus.ownProjectDone, false);
  assert.equal(pStatus.sharedProjectPatron, '여울');
  assert.match(pStatus.projectBlock, /등반자 여울의 후원으로 이루어진 숙원/);
  assert.equal(patronageRefundAmount(charB, '백해든'), 0, 'cannot refund another character’s patronage coins');

  // --- Character C plays at an EARLIER calendar date (2026-12-20, before 여울 entered/married!) ---
  const charC = createGame({name: '서연'}, {
    firstMeeting: '모세',
    worldStartMode: 'custom',
    worldStartDate: '2026-12-20',
    worldScope: scope,
  });
  charC.affinityCheckpoint = {throughTurn: charC.turn, scores: {모세: 90}};

  // Future deeds must NOT leak backward in time!
  assert.deepEqual(sharedGuildBoardEntries(charC), [], 'future climber 여울 is not on the 2026-12-20 guild board');
  const earlyChat = stageAct(charC, '모세, 요즘 공방 일은 어때?');
  assert.equal(earlyChat.scene.sharedWorld, undefined, 'future marriage is not spoiled on 2026-12-20');
  finishScene(charC, charC.pendingReply.id);

  // Yet trying to romance 모세 on 2026-12-20 is politely declined without spoiling future spouse 여울!
  const earlyConfessBlock = giftBlockForTarget(charC, confessGift, '모세');
  assert.match(earlyConfessBlock, /정중히 사양/);
  assert.doesNotMatch(earlyConfessBlock, /여울/, 'must not spoil future spouse name before marriage date');

  const earlyProposal = stageAct(charC, '모세, 좋아해. 나와 사귀어 줄래?');
  assert.ok(earlyProposal.scene.sharedWorld?.romanceGuards?.some(line => line.includes('모세') && !line.includes('여울')));
  finishScene(charC, charC.pendingReply.id);

  // Once 서연's clock advances past 2027-01-17, 여울's marriage and deeds become known!
  advanceWorldClock(charC, 30 * DAY);
  assert.ok(sharedGuildBoardEntries(charC).some(e => e.name === '여울' && e.highestFloor === 12));
  assert.match(giftBlockForTarget(charC, confessGift, '모세'), /등반자 여울.*부부/);

  // --- Rewinding 여울 before Turn 2 immediately lifts the marriage & patronage locks ---
  const rewindTarget = turnRewindTarget(charA, 2);
  assert.ok(rewindTarget);
  rewindToBeforeTurn(charA, rewindTarget);
  assert.equal(giftBlockForTarget(charB, confessGift, '모세'), '', 'rewinding 여울 releases 모세 marriage lock');
  assert.equal(patronageStatus(charB, '백해든').sharedProjectPatron, null, 'rewinding 여울 releases patronage project lock');
});

test('3. zero idle tokens on unrelated turns vs conditional injection, Guild UI board, Gazette guest column, and settings toggle', () => {
  const scope = createWorldScope();
  const charA = createGame({name: '여울', sheet: {job: '수문 측량사'}}, {
    firstMeeting: '모세',
    worldStartMode: 'custom',
    worldStartDate: '2027-01-01',
    worldScope: scope,
  });
  advanceScene(charA, {kind: 'act', text: '종문성 거리를 걷는다.', expectedTurn: charA.turn}, false);
  advanceWorldClock(charA, 14 * DAY);
  marryNpc(charA, '모세');
  charA.tower.clearedFloors = [1, 10, 25];
  charA.tower.exploredFloors = [1, 10, 25];
  charA.tower.highestFloor = 25;
  charA.tower.routeBook = {outcomes: {10: {routeId: 'bypass'}}};
  charA.field.guild = {
    gazette: {
      articles: [{
        issue: 1, topic: 'gear', angle: 'fact', person: '모세', tier: 'name',
        say: '모루 불씨는 꺼지지 않습니다.', title: '노을쇠 모루의 불씨', status: 'submitted',
      }],
    },
  };
  syncWorldFootprint(charA, {scope});

  const charB = createGame({name: '하진'}, {
    firstMeeting: '남라온',
    travelTogether: true,
    worldStartMode: 'continue',
    worldScope: scope,
  });

  // 1) Unrelated conversation with 남라온 (no direct tie to 여울): 0 extra tokens!
  const idleReq = stageAct(charB, '라온아, 오늘 아침 공기가 상쾌하네.');
  assert.equal(idleReq.scene.sharedWorld, undefined, 'idle turn sends zero sharedWorld data');
  assert.doesNotMatch(idleReq.system, /sharedWorld는/, 'idle turn sends zero sharedWorld instructions');
  assert.ok(idleReq.system.length < 3500, 'normal system length stays well under 3500');
  finishScene(charB, charB.pendingReply.id);

  // 2) Direct question about other climbers / 여울 injects compact publicRecords
  const rumorReq = stageAct(charB, '라온아, 혹시 길드 명부에 오른 여울이라는 등반자 소문 들었어?');
  assert.ok(rumorReq.scene.sharedWorld?.publicRecords?.some(r => r.includes('여울') && r.includes('25층') && r.includes('모세과(와) 부부')));
  assert.match(rumorReq.system, /sharedWorld는 같은 세계관을 살아가는 다른 등반자/);
  finishScene(charB, charB.pendingReply.id);

  // 3) Meeting 모세 injects 모세's 1-line marriage bond even on casual chat
  changeParty(charB, 'meet', '모세');
  const mosesReq = stageAct(charB, '모세 씨, 안녕하세요.');
  assert.ok(mosesReq.scene.sharedWorld?.npcBonds?.some(b => b.includes('모세: 등반자 여울') && b.includes('부부')));
  finishScene(charB, charB.pendingReply.id);

  // 4) Guild Ledger UI & Gazette Issue #1 include 여울's records and guest article
  advanceWorldClock(charB, 11 * DAY);
  const issue1 = gazetteIssue(charB, 1);
  assert.ok(issue1.columns.find(c => c.id === 'bets')?.lines.some(line => line.includes('여울') && line.includes('25층')));
  assert.ok(issue1.columns.find(c => c.id === 'peers')?.lines.some(line => line.includes('노을쇠 모루의 불씨') && line.includes('여울 기고')));

  const ledgerHtml = guildWindowView(charB, {tab: 'ledger'});
  assert.match(ledgerHtml, /길드 명부에 오른 등반자/);
  assert.match(ledgerHtml, /여울/);

  // 5) Settings toggle cleanly switches charB to isolated and back
  const settingsHtml = gameSettingsView({state: charB, activeTab: 'saves'});
  assert.match(settingsHtml, /계정 공유 세계선/);
  assert.match(settingsHtml, /toggle-world-link/);

  performFieldAction(charB, {type: 'toggle-world-link', id: 'world-link', expectedRevision: charB.field.revision});
  assert.equal(charB.field.worldFootprint.isolated, true);
  assert.deepEqual(sharedGuildBoardEntries(charB), []);
  validateRecord(charB);

  performFieldAction(charB, {type: 'toggle-world-link', id: 'world-link', expectedRevision: charB.field.revision});
  assert.equal(charB.field.worldFootprint.isolated, false);
  assert.equal(sharedGuildBoardEntries(charB).length, 1);
});

test('4. Supabase PostgreSQL cloud store persists worldFootprint across an owner’s characters without leaking across accounts', async t => {
  const alice = '11111111-1111-4111-8111-111111111111';
  const bob = '22222222-2222-4222-8222-222222222222';
  const mem = () => {
    const map = new Map();
    return {getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: k => map.delete(k)};
  };
  const migrations = (await Promise.all([
    '202612110001_player_characters.sql',
    '202612110002_large_player_records.sql',
    '202612110003_character_delta_saves.sql',
    '202612110004_interaction_saves.sql',
  ].map(name => readFile(new URL('../supabase/migrations/' + name, import.meta.url), 'utf8')))).join('\n');

  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values('${alice}'),('${bob}');
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;`);
  await db.exec(migrations);

  async function asUser(id, work) {
    return db.transaction(async tx => {
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [id || '']);
      await tx.exec('set local role ' + (id ? 'authenticated' : 'anon'));
      return work(tx);
    });
  }
  function makeAccount(id) {
    return {
      user: {id},
      client: {
        async rpc(name, args) {
          try {
            const data = await asUser(id, async tx => {
              const keys = Object.keys(args);
              const sql = `select public.${name}(${keys.map((k, i) => k + '=> $' + (i + 1)).join(',')}) as value`;
              const vals = Object.values(args).map((v, i) => keys[i] === 'p_remove' ? v : (typeof v === 'object' && v !== null ? JSON.stringify(v) : v));
              return (await tx.query(sql, vals)).rows[0].value;
            });
            return {data, error: null};
          } catch (error) {
            return {data: null, error};
          }
        },
      },
    };
  }

  const aliceStore = await openCloudGameStore(makeAccount(alice), {storage: mem()});
  const bobStore = await openCloudGameStore(makeAccount(bob), {storage: mem()});

  const aliceChar1 = createGame({name: '여울'}, {firstMeeting: '모세', worldStartMode: 'custom', worldStartDate: '2027-02-01', worldScope: aliceStore.worldScope});
  advanceWorldClock(aliceChar1, 5 * DAY);
  marryNpc(aliceChar1, '모세');
  await aliceStore.save(aliceChar1);

  const aliceChar2 = createGame({name: '하진'}, {firstMeeting: '모세', worldStartMode: 'continue', worldScope: aliceStore.worldScope});
  assert.equal(aliceChar2.clock.startDate, '2027-02-08');
  await aliceStore.save(aliceChar2);

  const confessGift = giftShopItems.find(i => i.giftKind === 'confess');
  assert.match(giftBlockForTarget(aliceChar2, confessGift, '모세'), /등반자 여울.*부부/);

  // Bob's account is completely independent from Alice's world!
  const bobChar = createGame({name: '민준'}, {firstMeeting: '모세', worldStartMode: 'continue', worldScope: bobStore.worldScope});
  bobChar.affinityCheckpoint = {throughTurn: bobChar.turn, scores: {모세: 80}};
  await bobStore.save(bobChar);
  assert.equal(giftBlockForTarget(bobChar, confessGift, '모세'), '');

  // Deleting Alice's first character from Alice's cloud store releases the marriage lock for Alice's second character
  await aliceStore.deleteSlot(aliceChar1.id, {expectedRevision: aliceChar1.revision});
  aliceChar2.affinityCheckpoint = {throughTurn: aliceChar2.turn, scores: {모세: 80}};
  assert.equal(giftBlockForTarget(aliceChar2, confessGift, '모세'), '');
});
