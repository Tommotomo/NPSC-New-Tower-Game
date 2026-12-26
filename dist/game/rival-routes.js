// NPC 혐관 · 라이벌 루트 (Rival & Hostile Relationship Arcs).
// 호감도 음수 구간(-1 ~ -100)을 단순 차단이 아닌 3단계 대립·불편한 협력·맞수/화해 서사로 개방한다.

import {characterAffinities} from './affinity.js';
import {castPerson, speechRegister} from './cast-library.js';
import {partyRoster} from './party.js';

export const RIVAL_STATE_VERSION = 1;

// 8대 핵심 대립 인물 전용 원고 (나머지 고정 NPC 20명은 역할·말투 기반 맞춤 원고 자동 생성)
const CUSTOM_RIVAL_SCRIPTS = Object.freeze({
  사현서: Object.freeze({
    step1Invite: '사현서가 팔짱을 낀 채 길목에 서 있다. 눈빛이 매섭다. 지난 마찰의 앙금이 아직 가시지 않았다.',
    step1ClashLine: '말만 앞세우는 놈은 딱 질색이야. 네 방식이 맞는지, 다음 층에서 직접 증명해 봐.',
    step1ColdLine: '좋아. 서로 선 넘지 말고 각자 길이나 가자. 내 뒤에서 걸리적거리지만 마.',
    step2Invite: '무너진 돌다리에 짐수레가 걸쳤다. 마침 맞은편에서 달려온 사현서와 눈이 마주쳤다. 싫든 좋든 둘이 동시에 받쳐야 한다.',
    step2Prose: '사현서가 화염으로 부러진 버팀목을 지져 고정하는 사이, 네가 반대편 바퀴를 들어 올린다. 말 한마디 섞지 않았지만 호흡만큼은 거짓말처럼 딱 맞아떨어진다.',
    step2DebtLine: '착각하지 마. 수레가 떨어지면 아래층 사람들 다치니까 손 보탠 것뿐이야.',
    step2ThawLine: '⋯네가 생각보다 쉽게 물러서는 쪽은 아니더군. 오늘 건 고마웠다.',
    step3RivalLine: '억지로 친한 척할 필요 없어. 네가 앞에서 뛰면 난 더 빨리 갈 뿐이니까. 맞수로 두지.',
    step3ReconcileLine: '⋯내가 먼저 너무 날을 세웠다. 동생 일만 엮이면 시야가 좁아져. 오늘부터는 제대로 봐 줄게.',
  }),
  모세: Object.freeze({
    step1Invite: '종루 그늘 아래 모세가 조용히 서 있다. 미소는 온화하지만, 서로 다른 진영의 냉기가 공기를 가른다.',
    step1ClashLine: '흥미롭군요. 체제의 편에서 끝까지 버텨 보시겠다는 건가요? 좋습니다, 누가 옳은지 끝까지 지켜보지요.',
    step1ColdLine: '서로 바라보는 방향이 다르다면 굳이 같은 탁자에 앉을 필요는 없겠지요. 길 비켜 드리겠습니다.',
    step2Invite: '폐구역 가장자리에서 침식 연기가 뿜어져 나와 행인이 쓰러졌다. 모세와 동시에 달려들 수밖에 없는 상황이다.',
    step2Prose: '모세가 낮은 목소리로 패닉에 빠진 주민을 진정시키는 동안, 네가 무너진 판자를 치우고 대피로를 연다. 적대하는 사이인데도 사람을 살리는 손발만큼은 엇갈리지 않았다.',
    step2DebtLine: '오늘 일로 내 뜻이 바뀌지는 않습니다. 다만 당신이 사람 버리는 쪽은 아니라는 건 기억해 두지요.',
    step2ThawLine: '⋯당신과 같은 편이었다면, 이 탑을 바꾸는 일이 조금 덜 외로웠겠군요.',
    step3RivalLine: '좋습니다. 당신은 당신의 방식대로, 나는 내 방식대로 탑의 끝을 증명해 봅시다.',
    step3ReconcileLine: '칼끝을 거두어 주시니 고맙군요. 서로 다른 길이라도, 같은 사람을 지키려는 마음만큼은 같으니까요.',
  }),
  사공묵: Object.freeze({
    step1Invite: '사공묵이 방패를 고쳐 쥐며 무겁게 시선을 던진다. 지난 불신이 아직 어깨 너머에 짙게 남았다.',
    step1ClashLine: '좋아, 눈 피하지 않는 건 마음에 드네. 네가 진짜 등 맡길 만한 놈인지 내 눈으로 직접 확인하지.',
    step1ColdLine: '알았어. 내 등 뒤엔 서지 마. 네가 가는 길은 네 힘으로 지켜.',
    step2Invite: '좁은 계단참에서 낙석이 쏟아진다. 사공묵이 몸으로 행인을 막아선 찰나, 네가 틈을 뚫어 퇴로를 열어야 한다.',
    step2Prose: '사공묵의 방패 위로 돌무더기가 떨어지는 동안 네가 밧줄을 걸어 행인들을 끌어올린다. 먼지를 털고 일어선 사공묵이 짧게 숨을 몰아쉰다.',
    step2DebtLine: '오늘 빚은 걸어 두지. 그렇다고 지난 일까지 없던 셈 칠 생각은 없어.',
    step2ThawLine: '⋯적어도 사람 앞에서는 도망 안 치는 놈이었군. 아까 건 내가 사과할게.',
    step3RivalLine: '됐다, 친한 척은 체질에 안 맞아. 대신 누가 먼저 쓰러지나 끝까지 겨뤄 보자고.',
    step3ReconcileLine: '하, 내가 사람 보는 눈이 좀 녹슬었나 보네. 자, 오늘 국밥은 내가 살게. 털고 가자.',
  }),
  위새봄: Object.freeze({
    step1Invite: '위새봄이 서판을 꼭 쥔 채 냉정한 시선으로 바라본다. 규정 밖의 행보에 대한 경계가 뚜렷하다.',
    step1ClashLine: '원칙을 어기면서까지 옳다고 주장하신다면, 그 결과를 제가 끝까지 기록으로 지켜보겠습니다.',
    step1ColdLine: '공적인 용무 외에는 말을 섞지 않겠습니다. 각자 맡은 자리만 지키지요.',
    step2Invite: '갑작스러운 수문 누수로 주민회 서고가 침수될 위기다. 위새봄과 둘이서 급히 문서 상자를 옮겨야 한다.',
    step2Prose: '위새봄이 중요한 청원서를 분류하는 족족 네가 마른 선반 위로 끌어올린다. 물에 젖은 장부 한 권 없이 위기를 넘기고 나자 어색한 정적이 흐른다.',
    step2DebtLine: '도움은 감사히 적겠습니다. 하지만 지난 건에 대한 제 평가는 변함없습니다.',
    step2ThawLine: '⋯제가 서류만 보고 사람을 너무 단정 지었나 봅니다. 오늘 도와주셔서 감사합니다.',
    step3RivalLine: '좋습니다. 등반자님의 현장 방식과 제 기록 가운데 어느 쪽이 사람을 더 지킬지 두고 봅시다.',
    step3ReconcileLine: '지난번에는 제가 너무 날을 세웠습니다. 앞으로는 장부 바깥의 사정도 함께 듣겠습니다.',
  }),
  주연호: Object.freeze({
    step1Invite: '주연호가 수첩을 닫지 않은 채 차갑게 시선을 맞춘다. 지난 불화의 사실관계가 아직 정리되지 않았다.',
    step1ClashLine: '서로 다른 해석을 품고 있다면, 결국 다음 사건의 결과가 어느 쪽이 맞았는지 말해 주겠지요.',
    step1ColdLine: '이해했습니다. 앞으로는 증언이 필요한 자리가 아니면 마주치지 않도록 하겠습니다.',
    step2Invite: '시장 한복판에서 상단과 짐꾼 사이의 다툼이 험악해졌다. 주연호와 함께 양측을 떼어 놓고 진술을 받아야 한다.',
    step2Prose: '네가 거친 몸싸움을 막아 세우는 사이, 주연호가 차분히 목격자들의 진술을 정리한다. 소동이 가라앉자 두 사람은 말없이 수첩을 덮는다.',
    step2DebtLine: '현장 정리에 힘써 주신 점은 기록해 두겠습니다. 개인적인 거리는 그대로 두지요.',
    step2ThawLine: '⋯직접 곁에서 보니 제가 놓친 문맥이 많았습니다. 제 편견을 정정하겠습니다.',
    step3RivalLine: '서로 견제하는 편이 기록의 정확도를 높이기도 합니다. 긴장감 있는 맞수로 남지요.',
    step3ReconcileLine: '지난 기록의 모난 줄은 여기서 닫겠습니다. 이제는 한 방향을 보고 걸어도 좋겠습니다.',
  }),
  권파도: Object.freeze({
    step1Invite: '권파도가 순찰봉을 쥔 채 길목을 가로막듯 서 있다. 눈빛에 노골적인 경계가 어렸다.',
    step1ClashLine: '허, 배짱 하나는 두둑하네. 어디 내 순찰 구역에서 사고 안 치고 버티나 똑똑히 지켜보마.',
    step1ColdLine: '볼일 없으면 퍼뜩 지나가라. 내 눈앞에서 수상한 짓만 안 하면 된다.',
    step2Invite: '격리 구역 바깥에서 폭주 기미를 보인 짐승이 행인을 덮치려 한다. 권파도와 동시에 뛰어들어야 한다.',
    step2Prose: '권파도가 정면에서 들이받히는 사이 네가 옆구리를 끊어 짐승을 몰아낸다. 숨을 고르던 권파도가 혀를 차며 너를 흘겨본다.',
    step2DebtLine: '쓸데없이 몸 잘 쓰네. 오늘 신세는 갚을 테니 다음엔 내 구역에서 설치지 마라.',
    step2ThawLine: '⋯니, 내가 생각했던 것만큼 막 돼먹은 놈은 아니구나. 아까 고마웠다.',
    step3RivalLine: '친한 척은 간지러워 못 하겠다. 대신 서로 뒤통수 칠 일 없는 팽팽한 맞수로 두자고.',
    step3ReconcileLine: '에이, 내 성질머리가 좀 급했다. 지나간 일은 물에 흘려보내고 밥이나 한 끼 같이 묵자.',
  }),
  카인: Object.freeze({
    step1Invite: '카인이 손가락 관절을 뚝뚝 꺾으며 비딱하게 웃는다. 틀어진 감정이 불꽃처럼 튄다.',
    step1ClashLine: '오, 눈 안 깔고 받아치네? 재밌다. 누가 먼저 벽을 뚫고 올라가나 한 번 제대로 붙어 보자고.',
    step1ColdLine: '재미없게 구네. 그럼 내 작업 구역 근처엔 얼씬도 하지 마. 날아가기 싫으면.',
    step2Invite: '낡은 갱도 천장이 갈라지며 광차가 기울었다. 카인과 동시에 버팀목을 받치지 않으면 통로가 무너진다.',
    step2Prose: '카인이 강철 버팀목을 박아 넣는 박자에 맞춰 네가 쐐기를 두드린다. 먼지 구름 속에서 둘 다 씩씩거리며 서로를 노려본다.',
    step2DebtLine: '흥, 손발은 좀 맞네. 그렇다고 지난 일 봐줄 생각은 없으니까 기대 마.',
    step2ThawLine: '야, 너 보기보다 제법이네? ⋯아까 건 좀 인정해 주마.',
    step3RivalLine: '화해? 웃기지 마. 너랑은 계속 으르렁대며 겨루는 게 훨씬 재밌어. 맞수로 받아 주마.',
    step3ReconcileLine: '아, 알았어, 내가 좀 과했다! 화약 냄새 좀 빼고 오늘은 그냥 같이 한잔하자고.',
  }),
  백해든: Object.freeze({
    step1Invite: '백해든이 망치를 내려놓지도 않은 채 차갑게 눈을 든다. 작업장 공기가 쇠처럼 서늘하다.',
    step1ClashLine: '결론부터 말씀하시죠. 제 방식이 못마땅하시면, 직접 더 나은 결과로 증명해 보이십시오.',
    step1ColdLine: '할 말 없으시면 공방 문 닫아 주십시오. 제 일에 끼어들지만 마시죠.',
    step2Invite: '권양기 주축이 과열돼 불꽃이 튄다. 백해든이 전류를 낮추는 동안 네가 보조 제동 레버를 끝까지 버텨야 한다.',
    step2Prose: '열기 속에서 백해든이 전류를 끊고 네가 제동 레버를 잠그자 거친 쇳소리가 멎는다. 백해든이 이마의 땀을 닦으며 짧게 숨을 내쉰다.',
    step2DebtLine: '손은 빠르시군요. 공방 설비 지켜 주신 몫만 정확히 정산하겠습니다.',
    step2ThawLine: '⋯아까 레버 놓지 않은 건 대단했습니다. 제가 좀 좁게 봤군요.',
    step3RivalLine: '굳이 억지로 웃을 필요 있습니까. 서로 실력으로 견제하는 관계가 오히려 깔끔합니다.',
    step3ReconcileLine: '지난번엔 제가 말이 너무 거칠었습니다. 다음번에 장비 손볼 일 있으면 편히 들르십시오.',
  }),
});

const plain = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const whole = n => Number.isSafeInteger(n) && n >= 0;

// ------------------------------------------------------------------ 저장 · 검증 · 복원

export function validRivalState(rec) {
  if (rec === undefined) return true;
  if (!plain(rec) || rec.version !== RIVAL_STATE_VERSION || !plain(rec.entries)) return false;
  for (const [name, row] of Object.entries(rec.entries)) {
    if (typeof name !== 'string' || !name || name.length > 30 || !plain(row)) return false;
    if (!whole(row.stage) || row.stage > 3) return false;
    if (!['hostile', 'rival', 'reconciled'].includes(row.stance)) return false;
  }
  return true;
}

export function rivalEntries(state) {
  const rec = state?.field?.rivals;
  return plain(rec) && validRivalState(rec) ? rec.entries : {};
}

function ensureRivalEntries(state) {
  if (!plain(state?.field)) return null;
  if (!plain(state.field.rivals) || !validRivalState(state.field.rivals)) {
    state.field.rivals = {version: RIVAL_STATE_VERSION, entries: {}};
  }
  return state.field.rivals.entries;
}

export function rivalRecord(state, name) {
  return rivalEntries(state)[name] || null;
}

export function activeRivals(state) {
  return Object.entries(rivalEntries(state))
    .filter(([, row]) => row.stance === 'rival')
    .map(([name, row]) => ({name, stage: row.stage, mastered: row.stage >= 3}));
}

export function hasRivalTensionHere(state) {
  const present = new Set(partyRoster(state).present || []);
  return activeRivals(state).some(r => r.mastered && present.has(r.name));
}

// ------------------------------------------------------------------ 맞춤 원고 빌더

function scriptFor(name) {
  if (Object.hasOwn(CUSTOM_RIVAL_SCRIPTS, name)) return CUSTOM_RIVAL_SCRIPTS[name];
  const person = castPerson(name);
  const reg = person ? speechRegister(person) : 'polite';
  const role = person?.role || '등반자';
  if (reg === 'banmal') {
    return {
      step1Invite: `${name}(${role})이 날 선 눈빛으로 이쪽을 쳐다본다. 지난 마찰 때문에 공기가 팽팽하다.`,
      step1ClashLine: '눈 안 피하는 건 인정해 주지. 네가 그렇게 당당하면 다음 현장에서 실력으로 보여 줘.',
      step1ColdLine: '됐어. 서로 신경 긁지 말고 각자 갈 길이나 가자고.',
      step2Invite: `현장에서 갑작스러운 사고가 벌어졌다. 하필 가장 껄끄러운 ${name}과(와) 등을 맞대고 수습해야 한다.`,
      step2Prose: `${name}과(와) 눈빛만 주고받은 채 각자 맡은 쪽을 동시에 틀어막는다. 감정은 여전히 껄끄럽지만 현장 호흡만큼은 빈틈없었다.`,
      step2DebtLine: '오늘 건 일은 일이라서 도운 거야. 지난 일까지 잊은 건 아니니까 착각하지 마.',
      step2ThawLine: '⋯뭐, 생각했던 것만큼 답답한 사람은 아니네. 아까 건 고마웠어.',
      step3RivalLine: '억지로 친해질 필요 뭐 있어. 서로 지지 않으려 버티는 맞수가 딱 어울려.',
      step3ReconcileLine: '지난번엔 내가 좀 지나쳤어. 이제 앙금 털고 제대로 손잡아 보자.',
    };
  }
  if (reg === 'formal') {
    return {
      step1Invite: `${name}(${role})이 단단히 굳은 표정으로 거리를 둔다. 지난 대립의 잔향이 남아 있다.`,
      step1ClashLine: '서로의 기준이 다르다면, 결국 현장의 결과로 증명할 수밖에 없겠습니다.',
      step1ColdLine: '알겠습니다. 공적인 선을 넘지 않고 각자의 일을 보도록 하겠습니다.',
      step2Invite: `예기치 못한 현장 위기가 터졌다. 마침 곁에 있던 ${name}과(와) 어쩔 수 없이 협력해 막아 내야 한다.`,
      step2Prose: `${name}이(가) 차분히 한쪽을 지탱하는 사이, 네가 다른 쪽 매듭을 마무리한다. 어색하지만 깔끔하게 위기를 넘겼다.`,
      step2DebtLine: '오늘의 협력은 정확히 기억하겠습니다. 다만 이전 일에 대한 제 판단은 유지합니다.',
      step2ThawLine: '⋯직접 함께 움직여 보니 제가 너무 좁게 판단했습니다. 감사드립니다.',
      step3RivalLine: '서로 날을 세우고 견제하는 편이 오히려 흐트러지지 않겠군요. 맞수로 남겠습니다.',
      step3ReconcileLine: '그동안의 앙금은 여기서 접겠습니다. 앞으로는 서로 믿고 맡길 수 있기를 바랍니다.',
    };
  }
  return {
    step1Invite: `${name}(${role})이 불편한 기색으로 걸음을 멈춘다. 아직 풀리지 않은 갈등이 둘 사이에 놓여 있다.`,
    step1ClashLine: '그렇게 물러서지 않으실 거라면 좋아요. 어느 쪽 방식이 맞는지 끝까지 겨뤄 보지요.',
    step1ColdLine: '서로 불편할 뿐이니, 당분간은 각자 길만 걷는 편이 낫겠어요.',
    step2Invite: `눈앞에서 벌어진 현장 사고를 막으려면, 지금 가장 서먹한 ${name}과(와) 손을 맞출 수밖에 없다.`,
    step2Prose: `${name}과(와) 짧은 신호를 주고받으며 동시에 움직인다. 감정의 골은 남아 있지만 위기 앞에서는 묘하게 박자가 맞았다.`,
    step2DebtLine: '오늘 일은 오늘 일이에요. 이걸로 지난 앙금까지 다 풀렸다고 보긴 어렵겠네요.',
    step2ThawLine: '⋯곁에서 지켜보니 제가 오해한 부분이 있었나 봐요. 오늘 정말 고마웠어요.',
    step3RivalLine: '억지로 웃으며 지내는 것보다, 서로 긴장하며 겨루는 맞수가 우리한텐 더 잘 맞네요.',
    step3ReconcileLine: '지난 일은 이제 그만 털어 내요. 다음부터는 조금 더 편하게 마주 볼 수 있겠어요.',
  };
}

// ------------------------------------------------------------------ 현장 행동 카드 생성

function addCoinsSafe(state, amount) {
  if (!(amount > 0)) return;
  if (Number.isSafeInteger((state.field?.coins ?? 0) + amount)) {
    state.field.coins = (state.field?.coins ?? 0) + amount;
  }
}

function candidateRivalsHere(state) {
  if (!state?.place) return [];
  const affs = characterAffinities(state);
  const entries = rivalEntries(state);
  const present = new Set(partyRoster(state).present || []);
  const selfName = state.player?.name || '';
  const list = [];

  for (const [name, rec] of affs.entries()) {
    if (name === selfName) continue;
    const person = castPerson(name);
    if (!person || person.group === '비공식 랜덤 NPC') continue;
    const row = entries[name] || {stage: 0, stance: 'hostile'};
    if (row.stage >= 3) continue;
    const isNegative = (rec?.score ?? 0) < 0;
    const inProgress = row.stage > 0 && row.stance !== 'reconciled';
    if (!isNegative && !inProgress) continue;

    const isHere = present.has(name);
    const haunts = Array.isArray(person.haunts) ? person.haunts : [];
    const atHaunt = haunts.includes(state.place)
      || (person.group === '가나안' && (state.place === 'bellgate' || state.place === 'redforge' || state.place === 'promisehold'));
    if (!isHere && !atHaunt) continue;

    list.push({name, score: rec?.score ?? 0, row, isHere});
  }
  list.sort((a, b) => Number(b.isHere) - Number(a.isHere) || a.score - b.score || a.name.localeCompare(b.name, 'ko'));
  return list.slice(0, 2);
}

export function rivalRouteActions(state) {
  if (!state || state.pendingReply) return [];
  const targets = candidateRivalsHere(state);
  const actions = [];

  for (const {name, score, row} of targets) {
    const s = scriptFor(name);
    const stage = row.stage;

    if (stage === 0) {
      actions.push({
        id: `rival:${name}:step1:clash`,
        place: state.place,
        label: `[혐관·라이벌 1/3] ${name}의 경계에 맞받아쳐 맞수로 선다 (집중 +1)`,
        invitation: s.step1Invite,
        people: [name],
        prose: `${name}의 날 선 시선을 피하지 않고 정면으로 받아친다. 어색한 화해 대신 팽팽한 긴장이 둘 사이에 자리 잡으며 정신이 또렷해진다.`,
        dialogue: [{speaker: name, text: s.step1ClashLine}],
        receipt: `[라이벌 1/3 · ${name}] 정면으로 맞받아쳐 맞수 구도를 열었다 · 집중(+1) · 원정 +40 XP.`,
        applyField(st) {
          const map = ensureRivalEntries(st);
          if (map) map[name] = {stage: 1, stance: 'rival'};
          if (st.field) st.field.focused = true;
          if (st.career) st.career.bonusXp = (st.career.bonusXp || 0) + 40;
        },
      });
      actions.push({
        id: `rival:${name}:step1:cold`,
        place: state.place,
        label: `[혐관·대립 1/3] ${name}과(와) 분명히 선을 긋고 냉정히 돌아선다 (호감 −5)`,
        invitation: s.step1Invite,
        people: [name],
        affinityShift: [{person: name, points: -5}],
        prose: `굳이 변명하거나 달래지 않고 서로의 선을 분명히 긋는다. 공기는 더 차가워졌지만, 너 나름의 입장을 굽히지 않았다.`,
        dialogue: [{speaker: name, text: s.step1ColdLine}],
        receipt: `[혐관 1/3 · ${name}] 선을 긋고 냉정한 대립을 이어 가기로 했다 (${name} 호감 −5 · 원정 +40 XP).`,
        applyField(st) {
          const map = ensureRivalEntries(st);
          if (map) map[name] = {stage: 1, stance: 'hostile'};
          if (st.career) st.career.bonusXp = (st.career.bonusXp || 0) + 40;
        },
      });
    } else if (stage === 1) {
      actions.push({
        id: `rival:${name}:step2:debt`,
        place: state.place,
        label: `[불편한 협력 2/3] ${name}과(와) 위기를 넘긴 뒤 “빚만 청산했다”며 맞수로 남는다 (+12닢)`,
        invitation: s.step2Invite,
        people: [name],
        prose: s.step2Prose + ' 위기를 넘긴 뒤에도 감정은 굽히지 않고, 각자 몫을 해냈을 뿐이라며 등을 돌린다.',
        dialogue: [{speaker: name, text: s.step2DebtLine}],
        receipt: `[라이벌 2/3 · ${name}] 불편한 공동 임무를 마치고 맞수 긴장을 유지했다 · 동화 12닢 · 집중(+1) · 원정 +60 XP.`,
        applyField(st) {
          const map = ensureRivalEntries(st);
          if (map) map[name] = {stage: 2, stance: 'rival'};
          addCoinsSafe(st, 12);
          if (st.field) st.field.focused = true;
          if (st.career) st.career.bonusXp = (st.career.bonusXp || 0) + 60;
        },
      });
      actions.push({
        id: `rival:${name}:step2:thaw`,
        place: state.place,
        label: `[불편한 협력 2/3] ${name}과(와) 등을 맞댄 뒤 솔직히 인정한다 (호감 +25 · +10닢)`,
        invitation: s.step2Invite,
        people: [name],
        affinityShift: [{person: name, points: 25}],
        prose: s.step2Prose + ' 거친 숨을 고르며 방금 전의 호흡만은 솔직히 인정한다고 건넨다. 얼어붙어 있던 표정이 조금 누그러진다.',
        dialogue: [{speaker: name, text: s.step2ThawLine}],
        receipt: `[혐관 2/3 · ${name}] 불편한 공동 임무를 계기로 화해의 물꼬를 텄다 (${name} 호감 +25 · 동화 10닢 · 원정 +60 XP).`,
        applyField(st) {
          const map = ensureRivalEntries(st);
          if (map) map[name] = {stage: 2, stance: 'hostile'};
          addCoinsSafe(st, 10);
          if (st.career) st.career.bonusXp = (st.career.bonusXp || 0) + 60;
        },
      });
    } else if (stage === 2) {
      const healNeeded = Math.max(20, 15 - score);
      actions.push({
        id: `rival:${name}:step3:rival`,
        place: state.place,
        label: `[끝장 담판 3/3] ${name}과(와) 억지 화해 대신 「공인된 맞수」로 확정한다 (+15닢)`,
        invitation: `${name}과(와) 다시 마주 섰다. 이제 둘 사이의 관계를 어떤 이름으로 부를지 정할 순간이다.`,
        people: [name],
        prose: `억지로 친한 척하는 대신 서로의 실력과 고집을 정면으로 인정한다. 날 선 긴장감이 오히려 서로를 끌어올리는 「공인된 맞수」가 되었다.`,
        dialogue: [{speaker: name, text: s.step3RivalLine}],
        receipt: `[라이벌 3/3 · 완결] ${name}과(와) 「공인된 맞수」가 되었다 · 동화 15닢 · 영구 전술 보정 「맞수의 긴장」 획득.`,
        applyField(st) {
          const map = ensureRivalEntries(st);
          if (map) map[name] = {stage: 3, stance: 'rival'};
          addCoinsSafe(st, 15);
          if (st.field) st.field.focused = true;
          if (st.career) st.career.bonusXp = (st.career.bonusXp || 0) + 80;
        },
      });
      actions.push({
        id: `rival:${name}:step3:reconcile`,
        place: state.place,
        label: `[끝장 담판 3/3] ${name}과(와) 앙금을 털고 화해한다 (아는 사이 이상 회복 · +12닢)`,
        invitation: `${name}과(와) 다시 마주 섰다. 쌓였던 오해와 날 선 감정을 이제 내려놓고 손을 내밀 수 있다.`,
        people: [name],
        affinityShift: [{person: name, points: healNeeded}],
        prose: `서로 어긋났던 첫 단추와 속내를 솔직하게 꺼내어 털어 낸다. 칼끝 너머로 건넨 악수가 묵직하고 따뜻하다.`,
        dialogue: [{speaker: name, text: s.step3ReconcileLine}],
        receipt: `[화해 3/3 · 완결] ${name}과(와) 칼끝 너머의 악수로 앙금을 청산했다 (${name} 관계 회복 · 동화 12닢).`,
        applyField(st) {
          const map = ensureRivalEntries(st);
          if (map) map[name] = {stage: 3, stance: 'reconciled'};
          addCoinsSafe(st, 12);
          if (st.career) st.career.bonusXp = (st.career.bonusXp || 0) + 80;
        },
      });
    }
  }

  return actions;
}

// ------------------------------------------------------------------ 수첩 UI 뷰 모델 & AI 문맥

export function rivalSummaryView(state) {
  const entries = rivalEntries(state);
  const rows = Object.entries(entries).map(([name, row]) => ({
    name,
    stage: row.stage,
    stance: row.stance,
    label: row.stance === 'rival'
      ? (row.stage >= 3 ? `${name} (공인된 맞수)` : `${name} (맞수 ${row.stage}/3)`)
      : row.stance === 'reconciled'
        ? `${name} (화해 완결)`
        : `${name} (대립 ${row.stage}/3)`,
  }));
  return rows.length ? rows : null;
}

export function rivalSceneRule(state) {
  const present = partyRoster(state).present || [];
  if (!present.length) return null;
  const affs = characterAffinities(state);
  const entries = rivalEntries(state);
  const notes = [];

  for (const name of present) {
    const row = entries[name];
    const score = affs.get(name)?.score ?? 0;
    if (row?.stance === 'rival') {
      notes.push(`${name}은(는) 등반자의 ${row.stage >= 3 ? '공인된 맞수' : '날 선 라이벌'}다. 억지로 친절하게 굴거나 급히 화해하지 말고, 팽팽한 긴장과 마지못한 실력 인정을 살려 응대한다.`);
    } else if (score <= -30) {
      notes.push(`${name}은(는) 현재 등반자를 강하게 경계·적대하고 있다(호감 ${score}). 쉽게 마음을 열지 않고 냉정하거나 방어적인 태도를 유지한다.`);
    }
  }
  return notes.length ? notes.join(' ') : null;
}
