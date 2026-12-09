// 뒤뜰 8번째 갈피 「별채」 — 연인 · 약혼자 · 부부 전용 공간 데이터 · 슬롯 · 소품 · 상태 검증.
// yard.js와의 순환 참조를 피하기 위해 정적 정의와 순수 검증 함수만 둔다.

export const ROMANTIC_STAGES = Object.freeze(['연인', '약혼자', '부부']);
export const ROMANTIC_STAGE_SET = new Set(ROMANTIC_STAGES);
export const ANNEX_MEMORY_LIMIT = 30;
export const ANNEX_MEMO_MAX_LEN = 120;

// 별채 맵(552×336, 1× 원본 픽셀) 위의 5개 꾸미기 슬롯. 소품은 1×(24×24px)로 배치한다.
export const ANNEX_SLOTS = Object.freeze([
  {id:'crate',   label:'상자 위',   x:98,  y:294, shadow:true,  hint:'왼쪽 나무 상자 위 자리'},
  {id:'wall',    label:'벽면 액자', x:332, y:68,  shadow:false, hint:'선반 옆 벽지 자리'},
  {id:'shelf',   label:'음악 코너', x:284, y:146, shadow:true,  hint:'벽 선반 아래 마루 자리'},
  {id:'rug',     label:'러그 옆',   x:412, y:272, shadow:true,  hint:'거실 러그 귀퉁이 자리'},
  {id:'bedside', label:'방석 옆',   x:512, y:232, shadow:true,  hint:'멍냥이 방석 옆 자리'},
]);
export const ANNEX_SLOT_IDS = Object.freeze(ANNEX_SLOTS.map(s=>s.id));
export const ANNEX_SLOT_SET = new Set(ANNEX_SLOT_IDS);

// 12종 소품(props-24, 1× = 24×24px). 기본 6종 + 자연 활동 해금 6종.
export const ANNEX_PROPS = Object.freeze([
  {id:'glow-vase',            name:'야광 유리 꽃병',      file:'glow-vase.png',            unlock:'base',     unlockLabel:'기본 소품',         note:'밤에도 은은하게 빛이 감도는 작은 유리 꽃병.'},
  {id:'wildflower-vase',      name:'들꽃 토기 물병',      file:'wildflower-vase.png',      unlock:'base',     unlockLabel:'기본 소품',         note:'아침 이슬을 머금은 들꽃을 꽂아 둔 투박한 물병.'},
  {id:'porcelain-pair',       name:'금테 백자 찻잔 한 쌍', file:'porcelain-pair.png',       unlock:'base',     unlockLabel:'기본 소품',         note:'둘이 나란히 앉아 마시려고 맞춰 둔 백자 찻잔.'},
  {id:'candle-stand',         name:'황동 2구 촛대',       file:'candle-stand.png',         unlock:'base',     unlockLabel:'기본 소품',         note:'저녁이면 따스한 불빛을 드리우는 황동 촛대.'},
  {id:'journal-stack',        name:'함께 쓴 일지 묶음',   file:'journal-stack.png',        unlock:'base',     unlockLabel:'기본 소품',         note:'여정 중간중간 적어 둔 짧은 기록이 쌓인 공책.'},
  {id:'yarn-basket',          name:'털실 바구니',         file:'yarn-basket.png',          unlock:'base',     unlockLabel:'기본 소품',         note:'포근한 색 털실과 뜨개 바늘이 담긴 작은 바구니.'},
  {id:'vow-frame',            name:'서약 리본 액자',      file:'vow-frame.png',            unlock:'routine1', unlockLabel:'별채 일상 1회 또는 약혼·부부', note:'붉은 리본을 묶어 둔 둘만의 작은 기념 액자.'},
  {id:'sailport-frame',       name:'돛나루 노을 액자',    file:'sailport-frame.png',       unlock:'sailport', unlockLabel:'돛나루 방문 시 해금', note:'바다 너머 노을빛을 담아 둔 소박한 풍경 액자.'},
  {id:'pressed-flower-frame', name:'압화 액자',           file:'pressed-flower-frame.png', unlock:'garden',   unlockLabel:'텃밭 재배 경험 시 해금', note:'뒤뜰에서 키운 꽃과 잎을 눌러 말려 둔 액자.'},
  {id:'pocket-watch',         name:'황동 회중시계',       file:'pocket-watch.png',         unlock:'days3',    unlockLabel:'함께한 날 D+3 또는 일상 2회', note:'만나기로 한 시각을 맞춰 두곤 하는 낡은 회중시계.'},
  {id:'bell-horn-mini',       name:'청동 종뿔 축음기',    file:'bell-horn-mini.png',       unlock:'lab',      unlockLabel:'20층 돌파(연구실 개방) 시 해금', note:'작은 태엽을 감으면 잔잔한 선율이 흐르는 축음기.'},
  {id:'keepsake-box',         name:'나무 증표함',         file:'keepsake-box.png',         unlock:'token',    unlockLabel:'관계 증표 보유 시 해금', note:'주고받은 반지와 편지를 소중히 넣어 두는 나무 상자.'},
]);
export const ANNEX_PROP_BY_ID = new Map(ANNEX_PROPS.map(p=>[p.id,p]));

export const ANNEX_ROUTINES = Object.freeze([
  {
    id:'tea',
    label:'차 한 잔 나누기',
    sub:'호감 +2 (1일 1회) · 0턴',
    desc:'창가 탁자에 마주 앉아 따뜻한 차를 한 잔씩 나누며 숨을 고른다.',
    memoryLine:(partner)=>`별채 창가에서 ${partner}과(와) 따뜻한 차를 한 잔 나누며 조용한 시간을 보냈다.`,
  },
  {
    id:'hearth',
    label:'벽난로 앞 이야기',
    sub:'호감 +2 (1일 1회) · 0턴',
    desc:'타닥거리는 벽난로 불빛 앞에서 오늘 있었던 소소한 이야기를 주고받는다.',
    memoryLine:(partner)=>`벽난로 불빛 아래에서 ${partner}과(와) 사소한 하루 이야기를 길게 나누었다.`,
  },
  {
    id:'scene',
    label:'둘만의 시간 보내기',
    sub:'장면 턴 열기 · 0층 · 거처 도시',
    desc:'별채 안으로 들어가 직접 대화를 나누는 장면을 시작한다.',
    memoryLine:(partner)=>`별채에서 ${partner}과(와) 단둘이 마주 앉아 깊은 이야기를 나누었다.`,
  },
]);
export const ANNEX_ROUTINE_BY_ID = new Map(ANNEX_ROUTINES.map(r=>[r.id,r]));

// ------------------------------------------------------------------ 저장 상태 · 검증 (순수 함수)

const plain = v=>Boolean(v) && typeof v==='object' && !Array.isArray(v);
const whole = n=>Number.isSafeInteger(n) && n>=0;

export function initialAnnex() {
  return {
    v:1,
    partner:null,
    slots:{
      crate:'glow-vase',
      wall:null,
      shelf:null,
      rug:'journal-stack',
      bedside:'wildflower-vase',
    },
    lastRoutineDay:-1,
    lastRoutineId:null,
    routineCount:0,
    memories:[],
  };
}

export function restoreAnnex(yard) {
  if (!plain(yard)) return;
  if (!Object.hasOwn(yard,'annex') || !plain(yard.annex)) yard.annex=initialAnnex();
  const a=yard.annex;
  if (!plain(a.slots)) a.slots=initialAnnex().slots;
  for (const id of ANNEX_SLOT_IDS) {
    if (!Object.hasOwn(a.slots,id)) a.slots[id]=null;
  }
  if (!Number.isSafeInteger(a.lastRoutineDay)) a.lastRoutineDay=-1;
  if (a.lastRoutineId!==null && !ANNEX_ROUTINE_BY_ID.has(a.lastRoutineId)) a.lastRoutineId=null;
  if (!whole(a.routineCount)) a.routineCount=0;
  if (!Array.isArray(a.memories)) a.memories=[];
}

function validMemory(m) {
  if (!plain(m)) return false;
  return typeof m.id==='string' && m.id.length>0 && m.id.length<=80 &&
    Number.isSafeInteger(m.day) && m.day>=0 &&
    typeof m.partner==='string' && m.partner.length>0 && m.partner.length<=40 &&
    ['tea','hearth','scene','memo'].includes(m.kind) &&
    typeof m.text==='string' && m.text.length>0 && m.text.length<=240;
}

export function validAnnex(a) {
  if (a===undefined) return true;
  if (!plain(a) || a.v!==1) return false;
  if (a.partner!==null && (typeof a.partner!=='string' || !a.partner.trim() || a.partner.length>40)) return false;
  if (!plain(a.slots)) return false;
  for (const [k,v] of Object.entries(a.slots)) {
    if (!ANNEX_SLOT_SET.has(k)) return false;
    if (v!==null && !ANNEX_PROP_BY_ID.has(v)) return false;
  }
  if (!Number.isSafeInteger(a.lastRoutineDay) || a.lastRoutineDay<-1) return false;
  if (a.lastRoutineId!==null && !ANNEX_ROUTINE_BY_ID.has(a.lastRoutineId)) return false;
  if (!whole(a.routineCount)) return false;
  if (!Array.isArray(a.memories) || a.memories.length>ANNEX_MEMORY_LIMIT || !a.memories.every(validMemory)) return false;
  return true;
}
