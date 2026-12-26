// 등반 서약. 제약 하나와 보상 하나를 한 쌍으로 맺는다. 한 번에 하나만 맺는다.
// 수치는 이 표 한 곳에서 정하고, 전투·직업·물품 모듈은 vowEffects()만 읽는다.
// 이 파일은 다른 게임 모듈을 불러오지 않는다(직업·전투 모듈이 서로 물리지 않게).
// 기획: 프로젝트 문서 claude/VOW-PLAN.md

export const VOW_VERSION=1;
// 서약을 내려놓은 뒤 새 서약을 맺기까지 기다리는 모험 시간(분). 30일.
export const VOW_REST_MINUTES=30*24*60;

const vow=(id,name,line,limit,reward,fx)=>Object.freeze({id,name,line,limit,reward,fx:Object.freeze(fx)});

export const VOWS=Object.freeze([
  vow('solo','홀몸의 서약','싸움은 혼자 치른다.',
    '교전에 동료가 끼어들지 않는다 (동행과 대화는 그대로, 동행 동물은 함께 싸운다)',
    '등반자 피해 +35% · 등반자가 받는 피해 −25%',
    {soloCombat:true,playerDamagePct:35,takenPct:-25}),
  vow('single','외길의 서약','한 직업만 판다.',
    '직업을 하나만 배운다 (직업 칸 1개)',
    '직업 기술 계수 +0.3 · 회복 기술은 회복률 +6%p',
    {jobSlots:1,skillBonus:0.3}),
  vow('vanguard','선봉의 서약','맨 앞에서 먼저 맞고 먼저 친다.',
    '방어 태세를 취하지 않는다 · 등반자가 받는 피해 +30%',
    '등반자 피해 +25%',
    {noDefend:true,playerDamagePct:25,takenPct:30}),
  vow('command','지휘의 서약','칼보다 깃발을 든다.',
    '등반자 직접 피해 −20%',
    '동료 피해 +100% · 동료가 함께 싸우는 라운드마다 연계 게이지 +10',
    {playerDamagePct:-20,companionPct:100,gaugePerRound:10}),
  vow('ascetic','절제의 서약','가진 것에 기대지 않는다.',
    '교전 중 회복 물품을 쓰지 않는다',
    '방어 태세를 취한 라운드 끝에 최대 체력의 10% 회복',
    {noCombatItems:true,defendHealPct:10}),
]);

const byId=new Map(VOWS.map(row=>[row.id,row]));
const NONE=Object.freeze({soloCombat:false,noDefend:false,jobSlots:null,skillBonus:0,playerDamagePct:0,takenPct:0,companionPct:0,
  gaugePerRound:0,noCombatItems:false,defendHealPct:0});

export const vowById=id=>byId.get(id) || null;

// 지금 맺고 있는 서약. 맺은 적이 없거나 내려놓았으면 null.
export function activeVow(career) {
  return vowById(career?.vow?.id);
}

// 서약이 바꾸는 값. 서약이 없으면 모두 0·false라서 예전 계산과 같다.
export function vowEffects(career) {
  const row=activeVow(career);
  return row ? {...NONE,...row.fx,id:row.id,name:row.name} : NONE;
}

// 직업 칸 상한. 외길의 서약이면 1, 아니면 제한 없음(null).
export function vowJobSlotCap(career) {
  return vowEffects(career).jobSlots;
}

const whole=n=>Number.isSafeInteger(n) && n>=0;

// career.vow 모양
//   맺음:     {id:'solo', since:<모험 경과 분>}
//   내려놓음: {id:null, last:'solo', brokenAt:<모험 경과 분>}
//   맺은 적 없음: 값 없음
export function validVowRecord(record,jobCount=0) {
  if (record===undefined) return true;
  if (!record || typeof record!=='object' || Array.isArray(record)) return false;
  const keys=Object.keys(record);
  if (record.id===null) {
    return keys.length===3 && byId.has(record.last) && whole(record.brokenAt);
  }
  if (!byId.has(record.id) || keys.length!==2 || !whole(record.since)) return false;
  const cap=byId.get(record.id).fx.jobSlots;
  return cap==null || jobCount<=cap;
}
