import {characterAffinities} from './affinity.js';
import {placeById} from './data.js';
import {CANAAN_POSTS} from './affiliation-data.js';

// 가나안의 성소 「약속의 땅」. 종문성과 노을쇠 경계의 재개발 폐구역, 허물다 만 예배당 지하에 숨어 있어 열리기 전에는 지도와 길 목록에 나타나지 않는다.
// 열리는 길은 둘이다. 등반자 만들기에서 가나안 간부로 시작하거나, 세 간부(모세·미리암·카인)의 호감이 모두 60을 넘긴 뒤 초대를 받는다.
// 한 번 열리면 계속 열려 있지만, 세 간부 가운데 누군가와 적대(-60 이하)가 되면 성소 문지기가 들이지 않는다.
export const CANAAN_PLACE = 'promisehold';
export const CANAAN_EXECUTIVES = Object.freeze(['모세','미리암','카인']);
export const CANAAN_TOKEN = 'item.town.canaan-waymark';
export const CANAAN_INVITE_SCORE = 60;
export const CANAAN_BAR_SCORE = -60;
const POST_ITEMS = Object.freeze({greenhouse:'item.town.antidote-brew', newroad:'item.field.mine-prop'});
const SECRET_EVENTS = Object.freeze(['ledger-copy','abbess-soup','spoken-ledger','ice-room']);

export function canaanPost(state) {
  const a = state?.player?.affiliation;
  if (state?.field?.affiliation?.left === true) return null;
  return a?.group === 'canaan' && Object.hasOwn(CANAAN_POSTS,a.post) ? a.post : null;
}

function seenEvents(state) {
  return new Set((state?.log || []).filter(line => line.role === 'system' && line.cityEvent).map(line => line.cityEvent));
}

export function canaanUnlocked(state) {
  return Boolean(canaanPost(state)) || seenEvents(state).has('canaan-invitation');
}

function executiveScores(state) {
  const affinities = characterAffinities(state);
  return CANAAN_EXECUTIVES.map(name => affinities.get(name)?.score ?? 0);
}

export function canaanBarred(state) {
  return canaanUnlocked(state) && executiveScores(state).some(score => score <= CANAAN_BAR_SCORE);
}

export function canaanOpen(state) {
  return canaanUnlocked(state) && !canaanBarred(state);
}

// 경로 B: 세 간부 모두 친구(60) 이상이면 초대 사건이 열린다(종루·주민회 현직은 75 이상 필요).
export function canaanInvitationReady(state) {
  const threshold = state?.player?.affiliation?.group === 'bellwatch' && state?.field?.affiliation?.left !== true
    ? 75
    : CANAAN_INVITE_SCORE;
  return !canaanUnlocked(state) && executiveScores(state).every(score => score >= threshold);
}

export function canaanBarredMessage() {
  return '성소 어귀의 문지기가 철창 너머에서 성소 신표를 가리고 고개를 젓는다. 모세·미리암·카인 가운데 누군가와 틀어진 사이로는 약속의 땅에 들일 수 없어.';
}

// 숨은 장소를 뺀 출구. 지도·발견·이동 목록이 모두 이것을 쓴다.
export function visibleExits(state,placeId=state?.place) {
  const exits = placeById[placeId]?.exits || [];
  return exits.includes(CANAAN_PLACE) && !canaanOpen(state) ? exits.filter(id => id !== CANAAN_PLACE) : exits;
}

export function hiddenPlace(state,placeId) {
  return placeId === CANAAN_PLACE && !canaanOpen(state);
}

// 숨은 설정은 단계별로 잠가 두고, 열린 단계까지만 장면 서술에 넘긴다.
export function canaanSecretStage(state) {
  if (!canaanUnlocked(state)) return 0;
  const seen = seenEvents(state);
  let stage = 1;
  for (const id of SECRET_EVENTS) {
    if (!seen.has(id)) break;
    stage += 1;
  }
  return stage;
}

const STAGE_FACTS = Object.freeze([
  '약속의 땅은 종문성과 노을쇠 경계, 재개발로 버려진 폐구역의 허물다 만 예배당 지하 성소다. 부서진 석조 제단 발치에는 종루가 폐기한 구역 문패와 끊어진 출정 인식표들이 촛농에 잠겨 있고, 색유리 채광창 아래 독초원과 노을쇠로 뚫은 봉쇄 파쇄갱이 있다. 지상 종루의 종이 울려도 성소 사람들은 위를 올려다보지 않고 모세의 설교 아래 모인다. 바깥에서는 가나안을 사람을 홀리고 봉쇄벽을 부수는 위험한 사이비 교단이자 반체제 범죄 조직으로 수배한다.',
  '제단 뒤 성구실의 서약 명부에는 성소로 내려온 이들이 제 손으로 쓴 떨리는 이름과 모세가 고른 글씨로 대신 적은 이름이 섞여 있다. 폐구역에서 망설이던 이들의 이름이다. 가나안 사람들은 그 차이를 입에 올리지 않는다.',
  '종루와 상층 체제는 층 붕괴와 침식 사상자를 관리 범위 내 손실로 고쳐 적고 폐구역에 방치했다. 옛 예배당을 지키던 구호원이 밤마다 성소 봉쇄문 앞에 약재와 국 솥, 삭제된 사상자 명부 사본을 몰래 두고 간다. 종루도 폐구역 밑에 가나안이 숨어든 기척을 어렴풋이 알지만, 은폐한 폐구역 기록이 들춰질까 봐 섣불리 들추지 못한 채 테러·이단 수배령만 내걸고 있다.',
  '모세는 「남긴 말 장부」에 누구의 마음에 어떤 말을 심어 기억과 소원을 덮었는지 적어 둔다. 기억을 잃은 미리암의 마음을 덮어 자신을 친오빠라 부르며 독초원을 맡게 했고, 성소의 지하 맥을 처음 눈치챈 기사를 사공묵이 제 손으로 죽이게 했다. 장부에 등반자의 이름은 없다. 모세는 등반자가 장부를 읽은 것을 알고, 다음에 만나면 먼저 그 이야기를 꺼낸다. 미리암은 자기 기억이 덮인 것을 모른다.',
  '모세는 십여 년 전 기단 심층 봉인실에서 탑의 검은 기단 원석에 새겨진 옛 원정대의 잔류 사념과 봉인 기록을 끝까지 읽고, "50층마다 탑이 소원을 들어준다"는 소문과 등반 체제 자체가 등반자들의 목숨과 마력을 탑의 연료로 태워 상층만 지탱하는 거대한 기만임을 알았다. 연료가 타오른 대가인 침식과 마물, 붕괴는 언제나 하층과 버려진 구역으로 쏟아진다. 말로 밝혀 봐야 체제가 지우거나 사람들이 절망해 무너질 뿐이라 여긴 모세는 스스로 이단 교주가 되어 체제와 탑의 착취 법칙을 뿌리째 전복하려 한다. 서두르느라 정신 감응 목소리를 무리하게 써 사흘씩 말을 잃기도 한다. 카인은 "위에서부터 썩은 탑의 사슬을 끊어야 한다"는 말만 듣고 벽을 뚫어 왔다.',
]);

export function canaanSceneRule(state) {
  const people = new Set([state?.encounter,...(state?.scenePeople || []),...(state?.partyMembers || [])].filter(Boolean));
  const involved = state?.place === CANAAN_PLACE || CANAAN_EXECUTIVES.some(name => people.has(name));
  const post = canaanPost(state);
  if (!involved && !post) return null;
  const rules = [];
  if (post) {
    const {name,superior} = CANAAN_POSTS[post];
    rules.push(`등반자는 가나안 간부다. 직책은 ${name}, 직속 윗사람은 ${superior}다. 장면 속 인물은 등반자가 밝히거나 장면에서 드러났을 때만 이 사실을 안다.`);
  }
  const stage = canaanSecretStage(state);
  if (!stage) {
    if (involved) rules.push('가나안의 예배당 지하 성소 「약속의 땅」과 내부 진실은 아직 등반자에게 드러나지 않았다. 바깥세상에 알려진 반체제 교단·수배 집단으로서의 풍문 너머로 성소의 위치나 모세의 숨은 내막을 쓰거나 암시하지 않는다.');
  } else if (involved) {
    rules.push(`가나안의 숨은 설정은 ${stage}/5단계까지 열렸다. 다음 사실까지만 쓴다: `+STAGE_FACTS.slice(0,stage).join(' ')
      +(stage < 5 ? ' 여기 적히지 않은 가나안과 모세의 내막은 만들어 내거나 암시하지 않는다.' : ''));
  }
  return rules.join(' ');
}

// 간부 시작: 세 간부와 동료(30), 직속 윗사람과 40. 가나안 성소 신표와 직책 물품을 지니고, 약속의 땅과 양쪽 연결 거점을 안다.
export function startCanaanExecutive(state,addLine) {
  const post = canaanPost(state);
  if (!post) return;
  const {name,superior} = CANAAN_POSTS[post];
  state.items[CANAAN_TOKEN] = (state.items[CANAAN_TOKEN] || 0) + 1;
  if (POST_ITEMS[post]) state.items[POST_ITEMS[post]] = (state.items[POST_ITEMS[post]] || 0) + 1;
  for (const id of [CANAAN_PLACE,'bellgate','redforge']) if (!state.discovered.includes(id)) state.discovered.push(id);
  addLine(state,'system',`가나안 간부 · ${name} · 윗사람 ${superior} · 가나안 성소 신표를 지니고 약속의 땅으로 가는 길을 안다`,{
    openingChoice:true,
    canaanStart:post,
    affinityShift:CANAAN_EXECUTIVES.map(person => ({person,points:person === superior ? 40 : 30})),
  });
}

// 초대 사건: 가나안 성소 신표를 건네받고 약속의 땅이 지도에 나타난다.
export function openCanaanWay(state) {
  state.items[CANAAN_TOKEN] = Math.max(1,state.items[CANAAN_TOKEN] || 0);
  if (!state.discovered.includes(CANAAN_PLACE)) state.discovered.push(CANAAN_PLACE);
}
