import {JOB_CATALOG} from './job-catalog.js';
import {placeById} from './data.js';
import {uncertaintyFor} from './rp-evidence.js';
import {addDynamicQuest, cancelActiveQuest, fieldView, removeDynamicQuest} from './field-kit.js';
import {travellingParty} from './party.js';
import {applyWorldEventModelStep,isWorldEventId} from './world-events.js';
import {
  atJobStepPlace, isJobQuestId, JOB_QUESTS, jobQuestById, jobQuestProgress,
  jobQuestPurpose, jobQuestSkill, jobQuestUnlock, matchJobQuestChoice, settleJobQuest,
} from './job-quests.js';
import {promoteAfterJobQuest} from './job-system.js';
import {shareNpcExperience} from './npc-rewards.js';

const quoted = /“[^”]*(?:”|$)|‘[^’]*(?:’|$)|「[^」]*(?:」|$)|『[^』]*(?:』|$)|"[^"]*(?:"|$)|'[^']*(?:'|$)/gu;
const uncertain=uncertaintyFor('quest');
const offerUncertain = /만약|어쩌면|언젠가|예전에|지난번|소문|상상|꿈속|가정해|(?:다면|라면|이면|으면)(?:\s|$)|(?:지도\s*모르|듯\s*싶)|거절|무산|취소|철회|하지\s*않았|부탁하지\s*않/u;
const cancelUncertain = /[?？]|만약|어쩌면|언젠가|예전에|지난번|소문|상상|꿈속|가정해|(?:다면|라면|이면|으면)(?:\s|$)|(?:지도\s*모르|듯\s*싶)|(?:취소|중단|포기|철회)하지\s*않/u;
const playerDeclined = /(?:거절|사양|안\s*할|하지\s*않|못\s*하|다음에|나중에|생각해\s*볼)/u;
const playerAgreed = /(?:수락|받아들|맡겠|맡을|해\s*보겠|해\s*볼|도와줄|도와드릴|알겠|그러겠|좋아|할게|하겠다|해보자|가져다\s*줄|구해\s*올|찾아\s*보겠)/u;
const completionVerb = /(?:완료|완수|마쳤|마침|마무리|끝냈|끝마쳤|끝났|달성|해결|수행했|보고했|보고를\s*마쳤|전해\s*주었|전했다|전달했|성공했|확인했|마쳤다|잘\s*받았|장부에\s*(?:적|기록|표시|옮겨))/u;

const STEP_RULES = {
  tracing: [
    {place:'prep', match:t => /도면|설계도|양피지/u.test(t) && /읽|확인|펼|봤|보았|살폈|파악|대조/u.test(t)},
    {place:'gate', match:t => /탁본/u.test(t) && /떴|뜨|남겼|남았|찍었|완성|완료|마쳤|확인|사용|옮겼|베꼈/u.test(t)},
  ],
  echo: [
    {place:'gate', match:t => /양초|촛불|불꽃/u.test(t) && /통풍구|바람길|기울|찾았|찾아|확인|발견|켜|세웠/u.test(t)},
    {place:'gate', match:t => /방울|신호음/u.test(t) && /울렸|울린|울려|기록|흔들|울린다/u.test(t)},
    {place:'hall', match:t => /방울|응답음|메아리/u.test(t) && /울렸|울린|울려|기록|맞췄|확인|울린다/u.test(t)},
  ],
  rivets: [
    {place:'prep', match:t => /리벳|광석/u.test(t) && /가공|만들|두드|완성|제작/u.test(t)},
    {place:'hall', match:t => /길표/u.test(t) && /수리|고쳤|고친|고정|박았|단단/u.test(t)},
  ],
  hatch: [
    {place:'prep', match:t => /약초/u.test(t) && /받침|엮|깔/u.test(t)},
    {place:'prep', match:t => /물약/u.test(t) && /데웠|데운|적셨|적셔|온기|따뜻|부었/u.test(t)},
    {place:'prep', match:t => /(?:무늬\s*)?알|껍질|도마뱀/u.test(t) && /깨어났|깨웠|부화|벌어졌|품었|나왔/u.test(t)},
  ],
  'oven-shift': [
    {place:'bellgate', match:t =>
      (/(?:야간\s*)?짐꾼/u.test(t) && /빵|교대|나눴|나누|건넸|받았|만났|이야기|몫|알려/u.test(t)) ||
      (/제분공/u.test(t) && /국병|교대|맡았|맡기|건넸|받았|만났|이야기|몫/u.test(t))},
  ],
  'oven-mark': [
    {place:'bellgate', match:t => /(?:겨울\s*)?밀가루/u.test(t) && /반죽|묻혔|묻혀|시험|확인|표|사용|발랐/u.test(t)},
    {place:'bellgate', match:t => /(?:반달표?\s*)?빵/u.test(t) && /갈랐|갈라|비교|시험|확인|껍질|사용|쪼갰/u.test(t)},
  ],
  'hinge-order': [
    {place:'redforge', match:t => /경첩|죽그릇|한\s*손|수리\s*선반/u.test(t) && /들었|이야기|까닭|사정|주민|만났|알아냈|파악/u.test(t)},
  ],
  'forge-test': [
    {place:'redforge', match:t => /석탄|불자리/u.test(t) && /화로|얹었|달궜|달구|찾았|표시|시험|사용|넣었/u.test(t)},
    {place:'redforge', match:t => /(?:경첩\s*)?기름/u.test(t) && /떨어뜨|발랐|고리|풀렸|시험|확인|사용|칠했/u.test(t)},
  ],
  'sail-signal': [
    {place:'sailport', match:t => /손\s*그림자|새\s*그림자|그림자/u.test(t) && /배웠|익혔|띄웠|만들었|따라\s*했|아이|성공/u.test(t)},
  ],
  'bottle-rack': [
    {place:'sailport', match:t => /바구니/u.test(t) && /국병|담았|확인|정리|쏠리|자리|사용|넣었/u.test(t)},
    {place:'sailport', match:t => /표시실|매듭/u.test(t) && /국병|병목|묶었|만들었|정리|사용/u.test(t)},
  ],
  'garden-lines': [
    {place:'floodgarden', match:t => /사공|뱃사공/u.test(t) && /물밑|물속|반원|모자이크|그림|배/u.test(t) && /봤|보았|살폈|확인|보여|알아봤/u.test(t)},
    {place:'floodgarden', match:t => /아이/u.test(t) && /마른\s*뜰|돌담|공깃돌|홈|굽은\s*길/u.test(t) && /물었|들었|봤|보았|보여|확인|알려/u.test(t)},
  ],
  'garden-gauge': [
    {place:'floodgarden', match:t => /수심\s*막대|막대/u.test(t) && /재었|쟀|높이|물깊이|표시|눈금|내렸|사용|측정/u.test(t)},
    {place:'floodgarden', match:t => /점토/u.test(t) && /본을\s*떴|눌렀|홈|떴다|남겼|사용|찍었/u.test(t)},
  ],
};

const QUEST_KEYWORDS = {
  tracing:/도면|탁본|문지방/u,
  courier:/배달|꾸러미|인계함/u,
  echo:/메아리|통풍구|양초|방울/u,
  rivets:/길표|리벳|광석/u,
  hatch:/무늬\s*알|약초\s*받침|도마뱀|껍질/u,
  'oven-shift':/화덕|교대|짐꾼|제분공|국병|빵/u,
  'oven-mark':/빵\s*표|밀가루|반달표?\s*빵|반죽/u,
  'hinge-order':/경첩|한\s*손|죽그릇|수리\s*선반/u,
  'forge-test':/경첩|석탄|기름|불자리/u,
  'sail-signal':/손\s*그림자|새\s*그림자|잔교\s*아이/u,
  'bottle-rack':/국병|바구니|표시실|매듭/u,
  'garden-lines':/물밑|모자이크|반원|마른\s*뜰|돌담/u,
  'garden-gauge':/눈금|수심|막대|점토|물깊이/u,
};

function positiveSentences(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  const raw = text.match(/[^.!?…。！？\n]+[.!?…。！？]*/gu) || [];
  return raw
    .map(sentence => sentence.trim())
    .filter(sentence => {
      if (!sentence) return false;
      const narrative = sentence.replace(quoted, ' ').trim() || sentence;
      return !uncertain.test(narrative) && !/[?？]/u.test(sentence);
    });
}

// 전직 시험의 각오·답은 「붙들겠노라 답했다」「긋겠다고 말했다」처럼 다짐(겠)을 옮겨 적는 문장이다.
// 일반 의뢰 판정은 「겠」을 미래·추측으로 보고 빼지만, 시험 단계에서는 다짐을 전한 문장을 확정 서술로 읽는다.
const PLEDGE = /겠(?:다고|노라|다며|다는|습니다|어요|다\.|다$)/gu;
function pledgeSentences(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  const raw = text.match(/[^.!?…。！？\n]+[.!?…。！？]*/gu) || [];
  return raw.map(sentence => sentence.trim()).filter(sentence => {
    if (!sentence || /[?？]/u.test(sentence)) return false;
    const narrative = (sentence.replace(quoted, ' ').trim() || sentence).replace(PLEDGE, '다고');
    return !uncertain.test(narrative);
  });
}

function gmRejectsCompletion(gm) {
  if (typeof gm !== 'string' || !gm.trim()) return false;
  const narrative = gm.replace(quoted, ' ');
  return /(?:의뢰|목표|시험|작업|보고)(?:를|는|가|이)?\s*(?:아직\s*)?(?:완료하지|마치지|끝내지|달성하지|성공하지)\s*못했|아직\s*(?:부족하|남아\s*있|끝나지\s*않)/u.test(narrative);
}

function hasValidEvidence(gm, gmLines, evidence) {
  if (typeof evidence !== 'string') return false;
  const trimmed = evidence.trim();
  if (trimmed.length < 3 || trimmed.length > 600 || !gm.includes(trimmed)) return false;
  return gmLines.some(line => line.includes(trimmed) || trimmed.includes(line));
}

// 전직 시험 단계의 근거 문장. 모델이 띄어쓰기·따옴표·끝 문장부호를 조금 바꿔 옮겨도 받아 주고,
// gm(서술)이나 인물 대사 가운데 긍정 문장과 낱말이 대부분 겹치면 인정한다.
const evidenceNorm = text => String(text ?? '').replace(/[“”"‘’'「」『』]/gu, '').replace(/[\s.,!?…。！？~·]+/gu, '').toLowerCase();
const evidenceWords = text => [...new Set(String(text ?? '').match(/[가-힣A-Za-z0-9]{2,}/gu) || [])];
function hasJobStepEvidence(gm, gmLines, dialogueLines, evidence) {
  if (hasValidEvidence(gm, gmLines, evidence)) return true;
  const target = evidenceNorm(evidence);
  if (target.length < 4) return false;
  const lines = [...gmLines, ...dialogueLines];
  if (lines.some(line => evidenceNorm(line).includes(target) || (evidenceNorm(line).length >= 6 && target.includes(evidenceNorm(line))))) return true;
  const words = evidenceWords(evidence);
  if (words.length < 3) return false;
  return lines.some(line => words.filter(word => line.includes(word)).length / words.length >= 0.7);
}

const CHOICE_STOP = new Set(['한다','둔다','준다','답한다','고른다','선택','방식','사람','하나','것을','에서','으로','까지','함께','먼저','다시']);
const choiceWords = label => [...new Set((String(label).match(/[가-힣A-Za-z0-9]{2,}/gu) || []).filter(word => !CHOICE_STOP.has(word)))];
const branchNameOf = (quest, branchId) => JOB_CATALOG.find(job => job.id === quest.job)?.branches.find(branch => branch.id === branchId)?.name || '';

function resolveQuest(activeQuests, idOrName) {
  if (typeof idOrName !== 'string') return null;
  const key = idOrName.trim();
  return activeQuests.find(q => q.id === key || q.name === key) || null;
}

function matchStepIndices(quest, stepSpec) {
  if (Number.isInteger(stepSpec) && stepSpec >= 0 && stepSpec < quest.steps.length) return [stepSpec];
  if (typeof stepSpec === 'string' && stepSpec.trim()) {
    const needle = stepSpec.trim();
    const index = quest.steps.findIndex(step => step.label === needle || step.label.includes(needle) || needle.includes(step.label));
    if (index >= 0) return [index];
  }
  return [];
}

function offerSentences(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  const raw = text.match(/[^.!?…。！？\n]+[.!?…。！？]*/gu) || [];
  return raw.map(s => s.trim()).filter(sentence => {
    if (!sentence) return false;
    const narrative = sentence.replace(quoted, ' ').trim();
    if (!narrative) return false;
    return !offerUncertain.test(narrative) && !/[?？]/u.test(narrative);
  });
}

function cancelSentences(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  const raw = text.match(/[^.!?…。！？\n]+[.!?…。！？]*/gu) || [];
  return raw.map(s => s.trim()).filter(sentence => {
    if (!sentence) return false;
    const narrative = sentence.replace(quoted, ' ').trim() || sentence;
    return !cancelUncertain.test(narrative) && !/[?？]/u.test(narrative);
  });
}

function dynamicKeywords(quest) {
  const words = [quest.name, ...(quest.steps || []).map(s => s.label)]
    .join(' ')
    .match(/[가-힣A-Za-z0-9]{2,}/gu) || [];
  const stop = new Set(['의뢰','목표','완료','진행','사용','확인','보고','달성','단계','현장','장소']);
  return [...new Set(words.filter(w => !stop.has(w)))];
}

// 「/퀘스트」 명령의 오프라인·폴백 등록기: 직전 대화 맥락(최근 장면·화자·메모)에서 실제 동적 의뢰 초안을 만든다.
function buildContextQuestSpec(state, {declaration = '', gm = '', dialogue = '', note = '', turn = state.turn, id = null} = {}) {
  const placeName = placeById[state.place]?.name || '현장';
  const playerName = state.player?.name || '';
  const allLog = Array.isArray(state.log) ? state.log : [];
  const cutIndex = id ? allLog.findIndex(line => line && line.id === id) : -1;
  const priorLog = cutIndex >= 0
    ? allLog.slice(0, cutIndex)
    : allLog.filter(line => line && (!Number.isInteger(turn) || line.turn < turn));
  const recentAll = priorLog
    .filter(line => line && (line.role === 'companion' || line.role === 'gm' || line.role === 'player') && typeof line.text === 'string' && line.text.trim())
    .slice(-8);
  const recentHere = recentAll.filter(line => line.place === state.place);
  const recent = recentHere.length ? recentHere : recentAll;

  // 가장 최근 대화 상대를 의뢰인 후보로 추정한다.
  const speakerPrefix = text => /^([가-힣A-Za-z0-9· ]{2,20})\s*[:：]/u.exec(String(text || '').trim())?.[1] || '';
  let issuer = '';
  const speakerLines = [
    ...recent
      .filter(line => (line.role === 'companion' || line.role === 'gm'))
      .map(line => line.speaker || speakerPrefix(line.text)),
    ...String(dialogue || '').split('\n').map(line => speakerPrefix(line)),
  ].filter(name => name && name !== playerName && name !== '진행자');
  if (speakerLines.length) issuer = speakerLines.at(-1);
  else if (state.encounter && state.encounter !== playerName) issuer = state.encounter;
  else if (Array.isArray(state.scenePeople) && state.scenePeople.length) {
    issuer = state.scenePeople.find(name => name && name !== playerName) || '';
  } else if (state.companion && state.companion !== playerName) {
    issuer = state.companion;
  }

  // 직전 대화(동료/인물 대사 → 직전 장면 서술·발화 → 이번 턴 선언 → 이번 턴 응답) 순으로 핵심 문장을 고른다.
  const stripNoise = raw => String(raw || '')
    .replace(/\*[^*]*\*/gu, ' ')
    .replace(/^[가-힣A-Za-z0-9· ]{1,20}\s*[:：]\s*/u, '')
    .replace(/[“”"「」『』]/gu, '')
    .replace(/\s+/gu, ' ')
    .trim();
  const isGenericFallback = t => !t
    || /^지금 나누고 있는 일을 의뢰로 맡기로 한다\.?$/u.test(t)
    || /^장면을 이어 간다\.?$/u.test(t);
  const hasSpeechQuote = t => /[“"「『][^”"」』]{4,}[”"」』]/u.test(String(t || ''));

  const cleanNote = stripNoise(note);
  const speechCandidates = [];
  const contextCandidates = [];
  for (const line of [...recent].reverse()) {
    if (line.role === 'player' && isGenericFallback(line.text.trim())) continue;
    const body = stripNoise(line.text);
    if (body.length < 6) continue;
    if (line.role === 'companion' || (line.role === 'gm' && (line.speaker || hasSpeechQuote(line.text)))) {
      speechCandidates.push({role: line.role, text: body});
    } else {
      contextCandidates.push({role: line.role, text: body});
    }
  }
  const cleanDecl = stripNoise(declaration);
  if (!isGenericFallback(cleanDecl) && cleanDecl.length >= 6) {
    contextCandidates.push({role: 'player', text: cleanDecl});
  }
  const fallbackCandidates = [];
  const cleanDlg = stripNoise(dialogue);
  if (cleanDlg.length >= 6) fallbackCandidates.push({role: 'companion', text: cleanDlg});
  const cleanGm = stripNoise(gm);
  if (cleanGm.length >= 6 && !/기본 서술/u.test(cleanGm)) fallbackCandidates.push({role: 'gm', text: cleanGm});

  const candidates = [...speechCandidates, ...contextCandidates, ...fallbackCandidates];

  const firstSentence = text => {
    const parts = String(text || '').match(/[^.!?…。！？\n]+/gu) || [];
    const pick = parts.map(p => p.trim()).find(p => p.length >= 6) || String(text || '').trim();
    return pick;
  };
  const contextLine = candidates.length ? firstSentence(candidates[0].text) : '';
  const objective = cleanNote && contextLine && !contextLine.includes(cleanNote)
    ? (cleanNote + ' — ' + contextLine).slice(0, 200)
    : (cleanNote || contextLine || (issuer ? issuer + '와 나눈 일을 해결한다.' : placeName + '에서 나눈 일을 해결한다.')).slice(0, 200);

  let name = cleanNote ? cleanNote.slice(0, 48) : '';
  if (!name) {
    const base = contextLine
      .replace(/(?:해\s*줘|해\s*주세요|부탁해|부탁해요|부탁드립니다|찾아\s*줘|알아봐\s*줘|도와줘|도와주세요)[.!?~]*$/u, '')
      .trim();
    if (base.length >= 4 && base.length <= 36) name = base;
    else if (base.length > 36) name = base.slice(0, 34).trim() + '…';
    else name = issuer ? issuer + '의 부탁' : placeName + '의 의뢰';
  }
  const stepLabel = objective.length <= 80 ? objective : objective.slice(0, 78).trim() + '…';
  return {
    name,
    objective,
    description: objective,
    steps: [stepLabel],
    place: state.place,
    returnTo: state.place,
    coins: 0,
    ...(issuer ? {issuer} : {}),
  };
}

export function applyQuestProgress(state, {declaration = '', gm = '', dialogue = '', questUpdates = [], turn = state.turn, id, source = 'local', structured = false, questCommand = null} = {}) {
  if (!id || turn !== state.turn || state.log.some(entry => entry.rpQuestOf === id)) return [];

  const gmLines = positiveSentences(gm);
  const gmOfferLines = offerSentences(gm);
  const gmCancelLines = cancelSentences(gm);
  const dialogueLines = positiveSentences(dialogue);
  const replyLines = [...gmLines, ...dialogueLines];
  const declLines = positiveSentences(declaration);
  const rejected = source === 'ai' && gmRejectsCompletion(gm);
  const recorded = [];
  const markedSteps = new Set();
  const commandedQuest = typeof questCommand === 'string';
  let registeredByCommand = false;

  function currentView() {
    const view = fieldView({...state, pendingReply: null});
    // Bond tasks have a specific field action and a persistent offer from the pair.
    return {...view, quests:view.quests.filter(quest => !quest.bond && !quest.job)};
  }

  function recordStep(quest, stepIndex, label) {
    const key = quest.id + ':' + stepIndex;
    if (quest.steps[stepIndex]?.done || markedSteps.has(key)) return;
    markedSteps.add(key);
    const stepLabel = label || quest.steps[stepIndex]?.label || '목표 달성';
    state.log.push({
      id: crypto.randomUUID(),
      role: 'system',
      place: state.place,
      turn,
      text: '의뢰 진행 · ' + quest.name + ' (' + stepLabel + ')',
      rpQuestOf: id,
      questProgress: {questId: quest.id, stepIndex},
      ...(state.career?.npcGrowth ? {npcParticipants:[...travellingParty(state)]} : {}),
      source,
    });
    recorded.push({questId: quest.id, stepIndex, label: stepLabel});
  }

  function recordAllRemaining(quest) {
    for (let i = 0; i < quest.steps.length; i++) {
      if (!quest.steps[i].done) recordStep(quest, i, quest.steps[i].label);
    }
  }

  // 1. Model-reported structured quest updates: offer/accept new dynamic quests,
  // cancel/remove obsolete quests, and progress/complete active quests.
  const advancedJobQuests = new Set();
  const jobGmLines = pledgeSentences(gm), jobDeclLines = pledgeSentences(declaration), jobDialogueLines = pledgeSentences(dialogue);

  // 한 턴에 시험 하나는 한 단계만. 직업 수첩으로 끝낸 기술 시연 영수증(jobSkill)은 다음 롤플레이 단계를 막지 않는다.
  function jobStepTakenThisTurn(jobQuest) {
    return advancedJobQuests.has(jobQuest.id) ||
      state.log.some(entry => entry.turn === turn && entry.jobQuest?.id === jobQuest.id && !entry.jobSkill);
  }

  // 서술(gm)의 긍정 문장이 선택지 하나만 분명히 가리키면 그 답을 고른 것으로 본다.
  // 두 선택지를 함께 꺼내는 문장(스승의 질문 등)은 세지 않고, 등반자 선언이 다른 답을 가리키면 고르지 않는다.
  function narratedJobChoice(jobQuest, step) {
    const options = step.choose
      ? step.options.map(o => ({key: o.branch, label: o.label, extra: branchNameOf(jobQuest, o.branch)}))
      : step.choices.map(c => ({key: c.key, label: c.label, extra: ''}));
    const words = options.map(o => [...choiceWords(o.label), ...(o.extra ? [o.extra] : [])]);
    const pick = lines => {
      const hits = new Set();
      for (const line of lines) {
        if (line.replace(/\s+/gu, '').length < 10) continue;
        const scores = words.map(list => list.filter(word => line.includes(word)).length);
        const best = Math.max(...scores), index = scores.indexOf(best);
        if (best >= 2 && scores.every((n, i) => i === index || n === 0)) hits.add(index);
      }
      return hits;
    };
    const fromGm = pick(jobGmLines), fromPlayer = pick(jobDeclLines);
    if (fromGm.size !== 1) return null;
    const [index] = fromGm;
    if (fromPlayer.size && !(fromPlayer.size === 1 && fromPlayer.has(index))) return null;
    return {key: options[index].key, label: options[index].label};
  }

  function advanceJobStep(jobQuest, step, done, picked) {
    const choice = picked ? picked.key : null;
    const leadText = '「' + jobQuest.title + '」 · ' + (picked ? picked.label : (step.action || '단계 완료')) + '.';
    advancedJobQuests.add(jobQuest.id);
    const isLast = done === jobQuest.steps.length - 1;
    const jobQuestMeta = {id: jobQuest.id, step: done, ...(choice ? {choice} : {})};
    state.field.revision++;
    if (isLast) {
      const settled = settleJobQuest(state, jobQuest, leadText);
      const promo = promoteAfterJobQuest(state, jobQuest);
      if (promo.promoted) {
        jobQuestMeta.promoted = {
          stage: promo.stage, title: promo.title, jobId: promo.jobId,
          ...(promo.branchId ? {branchId: promo.branchId} : {}),
        };
      }
      const text = [settled.text, promo.text].filter(Boolean).join(' ');
      const participants = [...travellingParty(state)];
      state.log.push({
        id: crypto.randomUUID(),
        role: 'system',
        place: state.place,
        turn,
        text,
        fieldId: jobQuest.id,
        rpQuestOf: id,
        jobQuest: {...jobQuestMeta, settled: true},
        ...settled.extra,
        ...(promo.promoted ? {jobStage: promo.stage, ...(promo.kind === 'base' && !promo.first ? {jobLearn: promo.jobId} : {})} : {}),
        npcParticipants: participants,
        source,
      });
      shareNpcExperience(state, {id: 'quest:' + jobQuest.id, xp: 100, names: participants, reason: text, kind: 'quest'});
      recorded.push({questId: jobQuest.id, stepIndex: done, settled: true, ...(promo.promoted ? {promoted: promo.title} : {})});
    } else {
      state.log.push({
        id: crypto.randomUUID(),
        role: 'system',
        place: state.place,
        turn,
        text: jobQuestPurpose(jobQuest.part) + ' 진행 · 「' + jobQuest.title + '」 (' + (done + 1) + '/' + jobQuest.steps.length + ' · ' + (step.action || picked?.label || '') + ')',
        rpQuestOf: id,
        jobQuest: jobQuestMeta,
        ...(state.career?.npcGrowth ? {npcParticipants: [...travellingParty(state)]} : {}),
        source,
      });
      recorded.push({questId: jobQuest.id, stepIndex: done, label: step.action || picked?.label || ''});
    }
  }

  if (source === 'ai' && Array.isArray(questUpdates)) {
    for (const update of questUpdates.slice(0, 16)) {
      if (!update || typeof update !== 'object') continue;
      const action = typeof update.action === 'string' ? update.action.trim().toLowerCase() : '';

      // 종루 소식 사건의 수락·결말은 소식판에서만 정한다. 모델은 근거와 함께 이번 단계를 마쳤다고만 알린다.
      if (isWorldEventId(update.questId)) {
        if ((action === 'step' || action === 'complete' || update.completed === true) && !rejected && hasValidEvidence(gm, gmLines, update.evidence)) {
          const step = applyWorldEventModelStep(state, {questId: update.questId, step: update.step, replyId: id, source});
          if (step) recorded.push(step);
        }
        continue;
      }

      // 전직·각성 시험: 수락·비기술 단계·분기 선택·결말·자동 승급까지 롤플레이로 완결한다.
      // 단, 기술 시연 단계(step.skill)는 직업 수첩 버튼(useJobSkill) 정본으로만 통과시킨다.
      const namedTitle = String(update.name || update.quest || '').trim();
      const jobQuest = isJobQuestId(update.questId)
        ? jobQuestById.get(update.questId)
        : (namedTitle ? JOB_QUESTS.find(q => q.title === namedTitle && (state.field?.quests?.[q.id] === 'active' ||
            (['accept', 'offer', 'add'].includes(action) && !state.field?.quests?.[q.id] && atJobStepPlace(state, q.steps[0])))) : null);
      if (jobQuest) {
        if (action === 'accept' || action === 'offer' || action === 'add') {
          const playerText = String(declaration || '').trim();
          const consented = action === 'accept' && !playerDeclined.test(playerText) &&
            (playerAgreed.test(playerText) || !/[?？]/u.test(playerText));
          if (consented && !state.field.quests[jobQuest.id] && hasValidEvidence(gm, gmOfferLines, update.evidence) &&
              jobQuestUnlock(state, jobQuest).open && atJobStepPlace(state, jobQuest.steps[0])) {
            state.field.quests[jobQuest.id] = 'active';
            state.field.revision++;
            state.log.push({
              id: crypto.randomUUID(),
              role: 'system',
              place: state.place,
              turn,
              text: jobQuestPurpose(jobQuest.part) + ' 「' + jobQuest.title + '」 수락 · ' + jobQuest.offer,
              fieldAction: 'accept',
              fieldId: jobQuest.id,
              rpQuestOf: id,
              questEvent: {action: 'accept', questId: jobQuest.id, name: jobQuest.title},
              source,
            });
            recorded.push({questId: jobQuest.id, action: 'accept', name: jobQuest.title});
          }
          continue;
        }
        if (action === 'cancel' || action === 'remove' || action === 'expire' || action === 'fail') {
          if (state.field.quests[jobQuest.id] === 'active' && hasValidEvidence(gm, gmCancelLines, update.evidence)) {
            delete state.field.quests[jobQuest.id];
            state.field.revision++;
            state.log.push({
              id: crypto.randomUUID(),
              role: 'system',
              place: state.place,
              turn,
              text: '「' + jobQuest.title + '」 시험을 중단했다.',
              fieldAction: 'cancel',
              fieldId: jobQuest.id,
              rpQuestOf: id,
              questEvent: {action: 'cancel', questId: jobQuest.id, name: jobQuest.title},
              source,
            });
            recorded.push({questId: jobQuest.id, action: 'cancel', name: jobQuest.title});
          }
          continue;
        }
        if ((action === 'step' || action === 'complete' || update.completed === true) && !rejected &&
            state.field.quests[jobQuest.id] === 'active' && !advancedJobQuests.has(jobQuest.id) &&
            !jobStepTakenThisTurn(jobQuest) &&
            hasJobStepEvidence(gm, jobGmLines, jobDialogueLines, update.evidence)) {
          const {done} = jobQuestProgress(state, jobQuest);
          const step = jobQuest.steps[done];
          // 기술 시연 단계는 모델이 말만으로 건너뛸 수 없다.
          if (!step || jobQuestSkill(jobQuest, step) || !atJobStepPlace(state, step)) continue;
          let picked = null;
          if (step.choose || step.choices) {
            picked = matchJobQuestChoice(jobQuest, step, update.step) ||
              matchJobQuestChoice(jobQuest, step, update.evidence) ||
              matchJobQuestChoice(jobQuest, step, declaration) ||
              narratedJobChoice(jobQuest, step);
            if (!picked) continue;
          }
          advanceJobStep(jobQuest, step, done, picked);
        }
        continue;
      }

      if (action === 'offer' || action === 'add' || action === 'accept') {
        const evidenceOk = hasValidEvidence(gm, gmOfferLines, update.evidence) ||
          (commandedQuest && typeof update.name === 'string' && update.name.trim() && typeof (update.objective || update.description) === 'string' && (update.objective || update.description).trim());
        if (!evidenceOk) continue;
        const playerText = String(declaration || '').trim();
        const consented = commandedQuest || (action === 'accept' && !playerDeclined.test(playerText) &&
          (playerAgreed.test(playerText) || !/[?？]/u.test(playerText)));
        const result = addDynamicQuest(state, update, {accept: consented});
        if (!result || (!result.created && !result.accepted)) {
          if (commandedQuest && result?.quest) {
            registeredByCommand = true;
            state.log.push({
              id: crypto.randomUUID(),
              role: 'system',
              place: state.place,
              turn,
              text: '의뢰 등록 건너뜀 · 이미 같은 이름의 의뢰가 진행 중이다 (' + result.quest.name + ').',
              rpQuestOf: id,
              source,
            });
          }
          continue;
        }
        if (commandedQuest) registeredByCommand = true;
        state.field.revision++;
        const mode = result.accepted ? 'accept' : 'offer';
        const text = result.accepted
          ? '새 의뢰 수락 · ' + result.quest.name
          : '새 의뢰 등록 · ' + result.quest.name;
        state.log.push({
          id: crypto.randomUUID(),
          role: 'system',
          place: state.place,
          turn,
          text,
          rpQuestOf: id,
          questEvent: {action: mode, questId: result.quest.id, name: result.quest.name},
          source,
        });
        recorded.push({questId: result.quest.id, action: mode, name: result.quest.name});
        continue;
      }

      if (action === 'cancel' || action === 'remove' || action === 'expire' || action === 'fail') {
        if (!hasValidEvidence(gm, gmCancelLines, update.evidence)) continue;
        const allVisible = currentView().quests.filter(q => q.status !== 'claimed');
        const target = resolveQuest(allVisible, update.questId || update.quest || update.name);
        if (!target) continue;
        if (target.dynamic && (action === 'remove' || action === 'expire' || target.status === 'offered')) {
          const removed = removeDynamicQuest(state, target.id);
          if (!removed) continue;
          state.field.revision++;
          state.log.push({
            id: crypto.randomUUID(),
            role: 'system',
            place: state.place,
            turn,
            text: '의뢰 철회 · ' + removed.name,
            rpQuestOf: id,
            questEvent: {action: 'remove', questId: removed.id, name: removed.name},
            source,
          });
          recorded.push({questId: removed.id, action: 'remove', name: removed.name});
        } else if (state.field.quests[target.id] === 'active') {
          cancelActiveQuest(state,target);
          state.field.revision++;
          state.log.push({
            id: crypto.randomUUID(),
            role: 'system',
            place: state.place,
            turn,
            text: target.name + ' 의뢰를 중단했다.',
            fieldAction: 'cancel',
            fieldId: target.id,
            rpQuestOf: id,
            questEvent: {action: 'cancel', questId: target.id, name: target.name},
            source,
          });
          recorded.push({questId: target.id, action: 'cancel', name: target.name});
        }
        continue;
      }

      if (rejected) continue;
      const activeQuests = currentView().quests.filter(q => q.status === 'active');
      const quest = resolveQuest(activeQuests, update.questId || update.quest || update.name);
      if (!quest) continue;
      if (!hasValidEvidence(gm, gmLines, update.evidence)) continue;
      if (update.completed === true || action === 'complete') {
        recordAllRemaining(quest);
        continue;
      }
      const indices = matchStepIndices(quest, update.step ?? update.stepIndex);
      if (indices.length) {
        for (const index of indices) recordStep(quest, index);
      } else {
        const nextIndex = quest.steps.findIndex(step => !step.done);
        if (nextIndex >= 0) recordStep(quest, nextIndex);
      }
    }
  }

  // 1-2. 전직 시험 선택 단계: 모델이 questUpdates를 빠뜨려도, 서술이 등반자가 선택지 하나를 고른 것을 분명히 보여 주면 진행한다.
  if (source === 'ai' && !rejected && jobGmLines.length) {
    for (const jobQuest of JOB_QUESTS) {
      if (state.field.quests?.[jobQuest.id] !== 'active' || jobStepTakenThisTurn(jobQuest)) continue;
      const {done} = jobQuestProgress(state, jobQuest);
      const step = jobQuest.steps[done];
      if (!step || !(step.choose || step.choices) || jobQuestSkill(jobQuest, step) || !atJobStepPlace(state, step)) continue;
      const picked = narratedJobChoice(jobQuest, step);
      if (picked) advanceJobStep(jobQuest, step, done, picked);
    }
  }

  // 1-3. 「/퀘스트」 명령 폴백: AI가 questUpdates를 누락했거나 오프라인 모드일 때도 직전 대화 맥락으로 실제 의뢰를 등록한다.
  if (commandedQuest && !registeredByCommand) {
    const spec = buildContextQuestSpec(state, {declaration, gm, dialogue, note: questCommand, turn, id});
    const result = addDynamicQuest(state, spec, {accept: true});
    if (result && (result.created || result.accepted)) {
      state.field.revision++;
      state.log.push({
        id: crypto.randomUUID(),
        role: 'system',
        place: state.place,
        turn,
        text: '새 의뢰 수락 · ' + result.quest.name,
        rpQuestOf: id,
        questEvent: {action: 'accept', questId: result.quest.id, name: result.quest.name},
        source,
      });
      recorded.push({questId: result.quest.id, action: 'accept', name: result.quest.name});
    } else {
      state.log.push({
        id: crypto.randomUUID(),
        role: 'system',
        place: state.place,
        turn,
        text: '의뢰 등록 건너뜀 · 이미 같은 이름의 의뢰가 있거나 장면 의뢰 한도에 도달했다.',
        rpQuestOf: id,
        source,
      });
    }
  }

  // 2. Deterministic RP step & completion matching from confirmed positive prose.
  const activeQuests = currentView().quests.filter(q => q.status === 'active');
  if (!structured && !rejected && activeQuests.length) {
    const replyBody = replyLines.join('\n');
    const combined = source === 'ai'
      ? (replyLines.length ? [replyBody, ...declLines].join('\n') : '')
      : [...declLines, ...replyLines].join('\n');
    if (combined) {
      const localActive = activeQuests.filter(q => q.origin === state.place || q.returnTo === state.place);
      for (const quest of activeQuests) {
        const rules = STEP_RULES[quest.id] || [];
        for (let i = 0; i < quest.steps.length; i++) {
          if (quest.steps[i].done) continue;
          const rule = rules[i];
          if (!rule) continue;
          if (rule.place && rule.place !== state.place) continue;
          // In AI mode, require GM/NPC reply (or combined when reply references the subject) to confirm.
          const subjectInReply = source !== 'ai' || rule.match(replyBody) || (QUEST_KEYWORDS[quest.id]?.test(replyBody) && rule.match(combined));
          if (subjectInReply && rule.match(combined)) recordStep(quest, i);
        }

        // General explicit RP quest completion at the quest's district/return point.
        if (quest.origin === state.place || quest.returnTo === state.place) {
          const checkText = combined;
          const named = checkText.includes(quest.name);
          const dynWords = quest.dynamic ? dynamicKeywords(quest) : [];
          const keyword = QUEST_KEYWORDS[quest.id]?.test(checkText) ||
            (dynWords.length > 0 && dynWords.some(w => checkText.includes(w)));
          const replyHasKeyword = Boolean(QUEST_KEYWORDS[quest.id]?.test(replyBody)) ||
            (dynWords.length > 0 && dynWords.some(w => replyBody.includes(w)));
          const replyConfirms = source !== 'ai' || completionVerb.test(replyBody) || (replyHasKeyword && replyLines.length > 0);
          const explicitReport = replyConfirms && completionVerb.test(checkText) &&
            (named || (/의뢰/u.test(checkText) && (keyword || localActive.length === 1)));
          if (explicitReport) recordAllRemaining(quest);
        }
      }
    }
  }

  return recorded;
}
