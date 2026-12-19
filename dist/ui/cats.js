// 고양이·강아지 화면. 동물 방 창과 페이지 바깥 동행을 그린다. 그림은 32px 프레임 시트를 CSS로 잘라 쓴다.
import {escapeHTML as h, actionButton, dsEmpty, dsIcon, dsQtyAction, dsStatusBar, formatDuration, dsStatusChip} from './shared.js';
import {formatCompactMoney} from './money.js';
import {sfx} from './sfx.js';
import {cityActions} from '../game/city-exploration.js';
import {listPartyNames} from '../game/party.js';
import {
  activeCat,animalEntry,BOND_MAX,BOND_STAGES,catDuties,catNestState,catRoster,catSceneMood,catsHere,DUTY_TEXT,josa,nestFeedAllState,nestFeedState,nestPlayState,SPECIES,talentLeft,talentLimit,
  adoptWait,adoptWaitText,sendHomeState,companionState,CAT_FAMILIES,VISIT_SLOT,animalFamilyView,
  SNACK_BUY_MAX,SNACK_BUY_STEP,petCareActionState,petCodexSummary,
} from '../game/cats.js';
import {CAT_TREAT_ID} from '../game/lab-data.js';
import {petRoomDecorView} from '../game/pet-room.js';
import {PET_ROOM_COZY_MAX} from '../game/pet-room-data.js';
import {petCombatStats,petCombatSummary} from '../game/pet-combat.js';
import {petRanchStatus} from '../game/ranch.js';
import {backyardMinutes} from '../game/world-clock.js';

// 그림 주소는 CSS 변수로 넘기므로, 스타일시트 기준이 아니라 문서 기준의 완전한 주소로 만든다.
const SHEET_PATH = new URL('../assets/animals/',import.meta.url).href;
const ROOM_PATH = './assets/cats/';
const PROP_ART_VER = '?v=3';
const BOND_PIPS = 10;
const bondFilled = bond=>Math.floor(Math.max(0,Math.min(BOND_MAX,bond))*BOND_PIPS/BOND_MAX);

// 시트: 32px 프레임, 가로 4칸. 0~3줄은 아래·오른쪽·위·왼쪽으로 걷기.
// 고양이 4 앞으로 앉기 · 5 앉아 몸단장 · 6 오른쪽으로 엎드리기 · 7 웅크려 자기(0·1) + 옆으로 앉기(2·3)
// 강아지 4 앞으로 앉기 · 5 옆으로 앉기 · 6 옆으로 앉아 헥헥(0~2) + 앞 앉기(3) · 7 엎드려 자기(0·1) · 8 오른쪽으로 뛰기(0~2)
// 방향 0 아래 · 1 왼아래 · 2 왼쪽 · 3 왼위 · 4 위 · 5 오른위 · 6 오른쪽 · 7 오른아래 — 시트에 맞춰 네 방향으로 접는다.
const facing = dir=>['down','left','left','left','up','right','right','right'][((dir%8)+8)%8];
const WALK_ROW = {down:0,right:1,up:2,left:3};
export function animalPose(sheet,pose='sit',dir=0) {
  const dog=String(sheet).startsWith('dog/'), face=facing(dir), side=face==='left' || face==='right';
  const flip=side && face==='left';
  const pick=(row,col=0,frames=1,mirror=flip)=>({row,col,frames,flip:mirror});
  switch (pose) {
    case 'walk': return pick(WALK_ROW[face],0,4,false);
    case 'stand': return pick(WALK_ROW[face],0,1,false);
    case 'look': return dog ? (side ? pick(6,0,3) : pick(4,3)) : pick(5,0,4,false);
    case 'crouch': return dog ? pick(5,1,1,face==='left') : pick(6,1,1,face==='left');
    case 'pounce': return dog ? pick(8,0,3,face==='left') : pick(face==='left' ? 3 : 1,0,4,false);
    case 'sleep': return pick(7,0,2,face==='left');
    case 'lie': return dog ? pick(7,0,1,face==='left') : pick(6,3,1,face==='left');
    default: return side ? (dog ? pick(6,0) : pick(7,2)) : pick(4,3,1,false);
  }
}
function poseStyle(sheet,pose,dir) {
  const p=animalPose(sheet,pose,dir);
  const rows=String(sheet).startsWith('dog/') ? SPECIES.dog.rows : SPECIES.cat.rows;
  return {p,vars:{'--cat-row':p.row,'--cat-col':p.col,'--cat-frames':p.frames,'--cat-rows':rows}};
}
// 크기(size)는 예전 16px 그림을 2배로 보이던 칸이다. 새 그림은 그 칸의 두 배 프레임을 발밑에 맞춰 그린다.
export function catSprite(sheet,{size=32,pose='sit',dir=0,className='',label=''}={}) {
  const {p,vars}=poseStyle(sheet,pose,dir);
  const role=label ? ` role="img" aria-label="${h(label)}"` : ' aria-hidden="true"';
  const style=Object.entries(vars).map(([k,v])=>k+':'+v).join(';');
  return `<span class="cat-sprite is-${h(pose)}${p.frames>1 ? ' is-anim' : ''}${p.flip ? ' is-flip' : ''}${className ? ' '+h(className) : ''}" data-sheet="${h(sheet)}"${role} style="--cat-size:${size}px;${style};--cat-sheet:url('${SHEET_PATH}${h(sheet)}.png')"></span>`;
}
// 16px 얼굴 아이콘(*Icon.png). 상태 띠·작은 버튼 등 좁은 자리에 쓴다.
// 픽셀 그림이라 원본(16px)의 정수배로만 쓴다. 목록은 2배(32px). 24px·28px처럼 어중간한 크기는 점이 뭉개진다.
export function animalIcon(sheet,{size=16,className='',label=''}={}) {
  const role=label ? ` role="img" aria-label="${h(label)}"` : ' aria-hidden="true"';
  return `<span class="cat-sprite is-icon${className ? ' '+h(className) : ''}" data-sheet="${h(sheet)}"${role} style="--cat-size:${size}px;--cat-sheet:url('${SHEET_PATH}${h(sheet)}Icon.png')"></span>`;
}
// 이미 그려진 동물의 자세만 바꾼다.
export function setAnimalPose(sprite,pose,dir) {
  if (!sprite) return;
  const sheet=sprite.dataset.sheet || '';
  const {p,vars}=poseStyle(sheet,pose,dir);
  for (const [k,v] of Object.entries(vars)) sprite.style.setProperty(k,String(v));
  const keep=[...sprite.classList].filter(name=>!/^is-(?:sit|stand|walk|look|crouch|pounce|sleep|lie|anim|flip)$/u.test(name));
  sprite.className=[...keep,'is-'+pose,...(p.frames>1 ? ['is-anim'] : []),...(p.flip ? ['is-flip'] : [])].join(' ');
}
export function setAnimalSheet(sprite,sheet) {
  sprite.dataset.sheet=sheet;
  sprite.style.setProperty('--cat-sheet',`url('${SHEET_PATH}${sheet}.png')`);
}

function bondPips(bond) {
  const filled=bondFilled(bond);
  return `<span class="cat-pips" aria-hidden="true">${Array.from({length:BOND_PIPS},(_,n)=>`<i${n<filled ? ' class="is-on"' : ''}></i>`).join('')}</span>`;
}

// 상단 메뉴 배지: 오늘 쓸 수 있는 재주가 남아 있으면 남은 횟수.
export function catNavBadge(state) {
  const cat=activeCat(state);
  if (!cat || talentLimit(state,cat.id)===null) return '';
  const left=talentLeft(state,cat.id);
  return left>0 ? `<span class="top-sup-badge dossier-mono" data-game-number="yard:talent" data-game-value="${left}" data-game-pad="2" data-d3-track="talent" data-d3-kind="roll" data-d3-value="${left}" aria-label="오늘 남은 재주 ${left}회"><span data-number-visual>${String(left).padStart(2,'0')}</span></span>` : '';
}

export function catNavVisible(state) {
  return catNestState(state).open;
}

// ---------------------------------------------------------------- 동물 방 창 (A안 시안 pet-room-ui-mockup.html을 그대로 옮긴 구조)
// 상태 띠 → 좌측(552×336 방 장면 + 가로형 보유 카드) | 우측(다크 상세 카드 + 서브 탭 3개: 방문·가족 / 뒤뜰·목장 일 / 명부·도감).
const SNACK_VERB = {cat:'buy',dog:'buy-jerky'};
const leftIn = (state,slot)=>{
  const now=backyardMinutes(state.clock);
  return slot-(now%slot);
};
const hours = minutes => formatDuration(minutes,{days:false});
function bondBar(bond) {
  const filled=bondFilled(bond);
  return `<span class="yard-bond" aria-hidden="true">${Array.from({length:BOND_PIPS},(_,n)=>`<i${n<filled ? ' class="is-on"' : ''}></i>`).join('')}</span>`;
}
function animalOptions(state) {
  return state.pendingReply ? [] : cityActions(state).filter(option=>option.id.includes('-cat-'));
}
function actionVerb(option) {
  return option.catAction || option.id.split('-cat-')[1] || '';
}
const RECRUIT = /^(?:adopt|treat|watch|ally)-/u;
const isTalent = verb=>!RECRUIT.test(verb) && !/^(?:feed|leave|take-|buy)/u.test(verb);
// 행동이 어느 방(고양이·강아지)에 속하는지. 대상 동물이 없으면 동행 동물을 따른다.
function optionSpecies(state,option) {
  const verb=actionVerb(option);
  if (verb==='buy') return 'cat';
  if (verb==='buy-jerky') return 'dog';
  const match=/^(?:adopt|treat|watch|ally|take)-(.+)$/u.exec(verb);
  const id=match ? match[1] : activeCat(state)?.id;
  return animalEntry(state,id)?.species || 'cat';
}
// 원래 문장에서 괄호 안의 시간·조건만 떼어 작은 글씨로 쓴다.
function splitLabel(label) {
  const match=/^(.*?)\s*\(([^()]*)\)\s*$/u.exec(label);
  return match ? [match[1],match[2]] : [label,''];
}
function actButton(state,option,{label,meta,tone=''}={}) {
  const [text,inner]=splitLabel(option.label);
  const small=option.blocked || meta || inner;
  const dsVariant=tone==='primary' ? 'ds-btn--primary' : tone==='danger' ? 'ds-btn--danger' : 'ds-btn--secondary';
  return `<button type="button" class="ds-btn ${dsVariant} ds-btn--sm cat-btn${tone ? ' is-'+tone : ''}${option.blocked ? ' is-blocked' : ''}" data-act="discover-city" data-id="${h(option.id)}" data-turn="${h(state.turn)}"${option.blocked ? ` disabled title="${h(option.blocked)}"` : ` title="${h(option.label)}"`}>
    <span>${h(label || text)}</span>${small ? `<small>${h(small)}</small>` : ''}</button>`;
}
// v2.4: 상태 칩은 다른 뒤뜰 화면과 같은 DS 상태 배지(dsStatusChip)를 쓴다.
const chip = (text,tone='')=>dsStatusChip(text,tone);

// 상태 배지(시안 A안): 동행 · 당번 · 파견 · 분양 · 둥지. 보유 타일과 상세 카드 얼굴 칸이 같은 배지를 쓴다.
function petState(state,row) {
  if (!row.owned && row.recipient) return {kind:'rehomed',short:'분양',label:'새 가족과 지내는 중'};
  if (row.active) return {kind:'active',short:'동행',label:'동행 중'};
  const ranch=row.owned ? petRanchStatus(state,row.id) : null;
  if (ranch) return {kind:ranch.kind,short:ranch.short,label:ranch.label};
  return {kind:'nest',short:'둥지',label:'방에서 쉬는 중'};
}
const petBadge = st=>`<span class="ds-badge ds-badge--status yard-pet-badge" data-kind="${h(st.kind)}">${h(st.short)}</span>`;
// 좁은 줄에 놓는 작은 행동 단추. 걸리는 시간·막힌 까닭은 풍선 도움말로 보인다.
function optButton(state,option,label,tone='') {
  const isPrimary=tone==='primary' && !option.blocked;
  return `<button type="button" class="ds-btn ${isPrimary ? 'ds-btn--primary is-primary' : 'ds-btn--secondary'} ds-btn--sm cat-btn is-mini${tone && tone!=='primary' ? ' is-'+tone : ''}${option.blocked ? ' is-blocked' : ''}" data-act="discover-city" data-id="${h(option.id)}" data-turn="${h(state.turn)}"${option.blocked ? ` disabled title="${h(option.blocked)}"` : ` title="${h(option.label)}"`}><span>${h(label)}</span></button>`;
}

// 상단 상태 띠: 동행 동물 | 방 포근함 | 간식·수제 간식 수량 | [간식 사기 5/10/30] [모두 먹이] [놀기]
function statusStrip(state,species,options,decor) {
  const active=activeCat(state), nest=catNestState(state), snack=SPECIES[species].snack;
  const count=species==='dog' ? nest.jerky : nest.anchovies;
  const treats=state.items?.[CAT_TREAT_ID] || 0;
  const buy=options.find(option=>actionVerb(option)===SNACK_VERB[species]);
  const limit=active ? talentLimit(state,active.id) : null;
  const play=nestPlayState(state);
  const who=active ? `<button type="button" class="yard-chip yard-status-who" data-act="cat-select" data-id="${h(active.id)}" title="${h(active.name)} 보기">${animalIcon(active.sheet,{size:16})}<span>동행 중</span><b>${h(active.name)}</b><span>(${h(CAT_FAMILIES[active.family].label+(limit===null ? '' : ' · 오늘 재주 '+talentLeft(state,active.id)+'/'+limit))})</span></button>`
    : '<span class="yard-chip yard-status-who is-none"><span>함께 다니는 동물이 없다</span></span>';
  const cozyPill=decor ? `<button type="button" class="ds-chip ds-chip--sm yard-pet-cozy-pill"${decor.cozy.combatBonusPct ? ' data-tone="ok"' : ''} data-act="cat-sub" data-id="decor" title="${h(SPECIES[species].room+' 포근함 '+decor.cozy.score+'/'+PET_ROOM_COZY_MAX+' ('+decor.cozy.label+') · 방 꾸미기 열기')}"><span>포근함</span><b class="dossier-mono">${decor.cozy.score}/${PET_ROOM_COZY_MAX}</b>${decor.cozy.combatBonusPct ? `<i>전투 +${decor.cozy.combatBonusPct}%</i>` : ''}</button>` : '';
  const coins=state.field?.coins ?? 0;
  const buyLock=!buy
    ? (state.pendingReply ? '진행 중인 장면을 먼저 마쳐 주세요.' : '둥지가 있는 곳에서 살 수 있다.')
    : (buy.blocked && !/^동화 \d+닢이 필요해\.$/u.test(buy.blocked) && !/^가방 보유 수량이/u.test(buy.blocked) ? buy.blocked : '');
  // v2.5 C12: 5 · 10 · 30 고정 묶음 단추 대신 수량 결합(5개 단위 · 살 수 있는 만큼까지). 단가는 이름표에 둔다.
  const affordable=Math.floor(coins/snack.price);
  const maxBuy=Math.min(SNACK_BUY_MAX,affordable-affordable%SNACK_BUY_STEP);
  const buyReason=buyLock
    || (maxBuy<SNACK_BUY_STEP ? '동화 '+snack.price*SNACK_BUY_STEP+'닢이 필요해.' : '')
    || (!Number.isSafeInteger(count+SNACK_BUY_STEP) ? '가방 보유 수량이 한도에 도달했어.' : '');
  const buyQty=dsQtyAction({
    size:'xs',
    className:'yard-buy-pack__qty',
    stepper:{value:SNACK_BUY_STEP,min:SNACK_BUY_STEP,max:Math.max(SNACK_BUY_STEP,maxBuy),step:SNACK_BUY_STEP,disabled:Boolean(buyReason),label:`${snack.name} 살 개수`,inputLabel:`${snack.name} 살 개수 입력`},
    button:{label:'사기',variant:'secondary',action:buy ? 'discover-city' : '',id:buy?.id || '',disabled:Boolean(buyReason),
      attrs:`${buy ? `data-turn="${h(state.turn)}" data-count="${SNACK_BUY_STEP}" ` : ''}title="${h(buyReason || '둥지 관리인에게 '+snack.name+'을(를) 산다 (개당 동화 '+snack.price+'닢 · 턴 없음)')}"`},
  });
  const buyGroup=`<span class="yard-buy-pack" role="group" aria-label="${h(snack.name)} 구매"><span class="yard-buy-pack__label">${h(snack.name)} · 개당 ${h(formatCompactMoney(snack.price))}</span>${buyQty}</span>`;
  const feedAll=nestFeedAllState(state,species);
  const feedAllLabel=feedAll.ok ? `모두 먹이 (${feedAll.count})` : '모두 먹이';
  const feedAllButton=`<button type="button" class="ds-btn ds-btn--secondary ds-btn--xs cat-btn is-mini" data-act="cat-feed-all" data-id="${species}"${feedAll.ok ? ` title="오늘 안 먹은 ${h(SPECIES[species].label)}에게 한 번에 먹이 주기 · 턴을 쓰지 않음"` : ` disabled title="${h(feedAll.reason)}"`}><span>${h(feedAllLabel)}</span></button>`;
  const playLabel=(play.duty ? josa(play.duty.name,'과','와')+' 놀기' : '놀기')+' · 정 +'+(play.gain || 1);
  const playButton=`<button type="button" class="ds-btn ds-btn--secondary ds-btn--xs cat-btn is-mini is-play" data-act="cat-nest-play"${play.ok ? ' title="하루 한 번 · 턴을 쓰지 않음"' : ` disabled title="${h(play.reason)}"`}><span>${h(playLabel)}</span></button>`;
  return dsStatusBar({className:'yard-status yard-pet-status',
    start:`${who}${cozyPill}<span class="yard-chip yard-status-stock">${h(snack.name)} <b data-empty="${count===0}">${count}</b> · 수제 간식 <b data-empty="${treats===0}">${treats}</b></span>`,
    end:`${buyGroup}<div class="ds-btn-group" data-layout="hug">${feedAllButton}${playButton}</div>`});
}

// 고른 동물과 동행하거나, 곁에 있는 동물을 방으로 돌려보낸다. 턴을 쓰지 않는다.
function homeButton(state,row) {
  if (!row.active) {
    const check=companionState(state,row.id);
    return `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn cat-take is-primary" data-act="cat-take" data-id="${h(row.id)}"${check.ok ? ' title="함께 다닌다 · 턴을 쓰지 않음"' : ` disabled title="${h(check.reason)}"`}><span>${h(josa(row.name,'과','와'))} 동행하기</span></button>`;
  }
  const check=sendHomeState(state);
  return `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn cat-home" data-act="cat-home" data-id="${h(row.id)}"${check.ok ? ` title="화면의 ${h(row.speciesLabel)}를 눌러 메뉴에서도 보낼 수 있다"` : ` disabled title="${h(check.reason)}"`}><span>${h(SPECIES[row.species].room)}으로 돌려보내기</span></button>`;
}
// 동행 동물은 어디서나, 방 동물은 0층에서 창 버튼으로 먹이를 준다. 턴을 쓰지 않는다.
function feedButton(state,row) {
  const check=nestFeedState(state,row.id);
  const label='먹이 주기 ('+(!check.ok ? SPECIES[row.species].snack.name : check.food.id===CAT_TREAT_ID ? '수제 간식' : check.food.name)+')';
  return `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn" data-act="cat-feed-nest" data-id="${h(row.id)}"${check.ok ? ` title="${h(check.food.name)} · 정 +${check.gain} · 턴을 쓰지 않음"` : ` disabled title="${h(check.reason)}"`}><span>${h(label)}</span></button>`;
}

const knownAnimal = row=>Boolean(row.owned || row.collected || row.recipient);
function familyTime(minutes) {
  const total=Math.max(0,Math.ceil(minutes || 0)), days=Math.floor(total/1440), rest=total%1440;
  return days ? days+'일'+(rest ? ' '+hours(rest) : '') : hours(total);
}
function lineageText(state,row) {
  if (!row.parents?.length) return '';
  const roster=catRoster(state);
  return (row.parents || []).map(id=>{
    const parent=roster.find(entry=>entry.id===id);
    return parent?.name || animalEntry(state,id)?.name || '이름 미상';
  }).join(' · ');
}
function recipientForm(state,{id,action='cat-rehome',check={ok:true},birth=false}) {
  const formKey=action+'-'+id, listId=formKey+'-names';
  const blocked=state.pendingReply ? '진행 중인 장면을 먼저 마쳐 주세요.' : check.ok ? '' : check.reason;
  return `<form class="yard-recipient-form" ${birth ? 'data-cat-birth-rehome' : 'data-cat-rehome'}="${h(id)}">
    <div class="yard-recipient-fields">
      <label for="${h(formKey)}-kind">받는 사람
        <select class="ds-select ds-select--sm" id="${h(formKey)}-kind" name="recipient-kind"><option value="character">도시록 인물</option><option value="extra">마을 사람·엑스트라</option></select>
      </label>
      <label for="${h(formKey)}-name">이름 또는 역할
        <input class="ds-input ds-input--sm" id="${h(formKey)}-name" name="recipient-name" list="${h(listId)}" maxlength="40" required placeholder="예: 남라온 / 종문성 제빵사" autocomplete="off">
      </label>
    </div>
    <datalist id="${h(listId)}">${listPartyNames(state.player.name).map(name=>`<option value="${h(name)}"></option>`).join('')}</datalist>
    <p class="yard-animal-note">도시록 인물은 목록에서 고르고, 마을 사람은 이름이나 역할을 적어 주세요. 분양 후에도 수집기록에 남으며 다시 데려올 수 있어요.</p>
    <div class="yard-animal-form-foot"><button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-primary" data-act="${action}" data-id="${h(id)}"${blocked ? ' disabled' : ''}><span>분양하기</span></button>${blocked ? `<p class="yard-animal-note" role="status">${h(blocked)}</p>` : ''}</div>
  </form>`;
}

// 정 진행 바 (.ds-metric 통일) + 「단계 · 정 N / 최대」
function bondBlock(row) {
  const pct=Math.max(0,Math.min(100,Math.round((row.bond/BOND_MAX)*100)));
  return `<div class="ds-metric yard-entity-metric yard-pet-bond" data-tone="accent" style="--ds-metric-pct:${pct}%">
      <div class="ds-metric__head"><span class="ds-metric__label">정 · <b>${h(row.stage.label)}</b></span><span class="ds-metric__value dossier-mono">${row.bond} / ${BOND_MAX}</span></div>
      <div class="ds-metric__track" role="progressbar" aria-label="정 ${h(row.stage.label)}" aria-valuenow="${row.bond}" aria-valuemin="0" aria-valuemax="${BOND_MAX}"><span class="ds-metric__fill"></span></div>
    </div>`;
}
// 상세 카드 윗줄: 64px 무테두리 프레임(48px 3× 아이콘) | 이름·성향·기분 최고·위치 | 털빛·성격 | 정(.ds-metric)
function heroTop(row,st,{sub,bond=true}) {
  const happyChip=row.owned && row.happy
    ? `<span class="ds-badge ds-badge--status yard-pet-happy" data-tone="danger" title="기분 최고 상태 · 전투 참여 배율 +25% (${h(hours(row.happyMinutes || 60))} 남음)">${dsIcon('heart-filled', {size: 'xs'})}기분 최고</span>`
    : '';
  return `<div class="yard-entity-top yard-pet-hero-top">
      <div class="ds-thumb ds-thumb--lg ds-thumb--pixel yard-entity-thumb yard-pet-face">${animalIcon(row.sheet,{size:48,label:row.name+' · '+row.coat+' '+row.speciesLabel})}${petBadge(st)}</div>
      <div class="yard-entity-id yard-pet-id">
        <div class="yard-entity-nameline yard-pet-nameline"><span class="yard-entity-nameset yard-pet-nameset"><strong>${h(row.name)}</strong><span class="yard-entity-tag yard-pet-family">${h(row.familyLabel)}</span>${happyChip}</span><span class="yard-entity-state yard-pet-state">${h(st.label)}</span></div>
        <p class="yard-entity-sub yard-pet-sub">${sub}</p>
        ${bond ? bondBlock(row) : ''}
      </div>
    </div>`;
}
function rehomedHero(state,row) {
  const check=row.reclaim || {ok:false,reason:'수집기록에서 다시 확인해 주세요.'};
  const blocked=state.pendingReply ? '진행 중인 장면을 먼저 마쳐 주세요.' : check.ok ? '' : check.reason;
  const parents=lineageText(state,row);
  return `<section class="ds-card yard-entity-card yard-pet-hero is-rehomed" data-surface="parchment" aria-label="${h(row.name)}의 수집기록">
    ${heroTop(row,petState(state,row),{sub:h(row.coat+' '+row.speciesLabel+' · '+row.temper)})}
    <dl class="yard-entity-facts yard-pet-facts">
      <dt>받는 사람</dt><dd><b>${h(row.recipient?.name || '새 가족')}</b> <span>(${row.recipient?.kind==='extra' ? '마을 사람' : '도시록 인물'})</span></dd>
      ${row.birthdayLabel ? `<dt>생일</dt><dd><b>${h(row.birthdayLabel)}</b>${row.bornDate ? ' <span>· 둥지 출생</span>' : ''}${row.birthdayToday ? ' <span>· 오늘 생일!</span>' : ''}</dd>` : ''}
      ${row.adoptedDateLabel ? `<dt>입양 보낸 날</dt><dd><b>${h(row.adoptedDateLabel)}</b></dd>` : ''}
      ${parents ? `<dt>부모</dt><dd>${h(parents)}</dd>` : ''}
      <dt>상태</dt><dd><span>방에 있는 동물 수에는 포함되지 않아요.</span></dd>
    </dl>
    <div class="yard-entity-acts yard-pet-acts"><div class="ds-btn-group" data-layout="hug"><button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-primary" data-act="cat-reclaim" data-id="${h(row.id)}"${blocked ? ` disabled title="${h(blocked)}"` : ''}><span>다시 데려오기</span></button></div>${blocked ? `<span class="yard-pet-hint" role="status">${h(blocked)}</span>` : ''}</div>
  </section>`;
}
// 고른 동물 상세 카드(DS v2.2 통합 양피지 카드). 이름 바꾸기·분양·놓아주기는 [관리 ∨] .ds-popover 뒤에 둔다.
function heroCard(state,row,options,more,family) {
  if (!row) return `<section class="ds-card yard-entity-card yard-pet-hero is-empty" data-surface="parchment" aria-label="고른 동물">${dsEmpty({iconName:'paw', title:'아직 데려온 동물이 없다', description:'방에 들른 동물을 「방문 · 가족」에서 만나 보자.'})}</section>`;
  const known=knownAnimal(row);
  const word=row.speciesLabel;
  if (!row.owned && row.recipient) return rehomedHero(state,row);
  if (!known) {
    return `<section class="ds-card yard-entity-card yard-pet-hero is-unknown" data-surface="parchment" aria-label="아직 못 만난 ${h(word)}">
      <div class="yard-entity-top yard-pet-hero-top">
        <div class="ds-thumb ds-thumb--lg ds-thumb--pixel yard-entity-thumb yard-pet-face is-unknown">${animalIcon(row.sheet,{size:48,className:'is-silhouette'})}</div>
        <div class="yard-entity-id yard-pet-id">
          <div class="yard-entity-nameline yard-pet-nameline"><span class="yard-entity-nameset yard-pet-nameset"><strong>???</strong></span><span class="yard-entity-state yard-pet-state">아직 못 만남</span></div>
          <p class="yard-entity-sub yard-pet-sub">${h(row.where)}</p>
        </div>
      </div>
      <dl class="yard-entity-facts yard-pet-facts"><dt>선호 먹이</dt><dd><b>${h(row.food.name)}</b></dd></dl>
    </section>`;
  }
  const st=petState(state,row);
  const parents=lineageText(state,row);
  const origin=row.parents?.length || row.bornAt!==null && row.bornAt!==undefined ? '둥지에서 태어남' : row.stray ? '떠돌이 출신' : '';
  const waitingParent=Boolean(family?.breeding?.parents.some(parent=>parent.id===row.id));
  const talents=row.active ? options.filter(option=>optionSpecies(state,option)===row.species && isTalent(actionVerb(option))) : [];
  const menuOpen=more==='menu';
  const menu=menuOpen ? `<div class="ds-menu ds-popover yard-pet-menu" role="menu" id="cat-more-menu-${h(row.id)}" aria-label="${h(row.name)} 관리">
        <button type="button" class="ds-menu__item" role="menuitem" tabindex="-1" data-act="cat-more" data-id="rename">이름 바꾸기</button>
        <button type="button" class="ds-menu__item" role="menuitem" tabindex="-1" data-kind="sub" data-act="cat-more" data-id="rehome">도시로 분양 보내기</button>
        <button type="button" class="ds-menu__item ds-menu__item--danger" role="menuitem" tabindex="-1" data-kind="danger" data-act="cat-more" data-id="release">${row.parents?.length || row.stray ? '놓아주기' : '원래 살던 곳으로 놓아주기'}</button>
      </div>` : '';
  const panel=more==='rename' ? `<form class="yard-pet-panel cat-rename" data-cat-rename="${h(row.id)}">
      <div class="yard-pet-panel-row">
        <label class="sr-only" for="cat-name-${h(row.id)}">${h(row.baseName)}의 이름</label>
        <input class="ds-input ds-input--sm" id="cat-name-${h(row.id)}" name="cat-name" maxlength="12" value="${h(row.name)}" autocomplete="off">
        <button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-primary" data-act="cat-rename" data-id="${h(row.id)}"${state.pendingReply ? ' disabled' : ''}><span>이름 바꾸기</span></button>
      </div>
    </form>`
    : more==='rehome' ? `<div class="yard-pet-panel yard-rehome"><p>${h(josa(row.name,'을','를'))} 돌봐 줄 새 가족을 정해 주세요. 이름과 정, 함께한 기록은 그대로 남아요.</p>${recipientForm(state,{id:row.id,check:row.rehome || {ok:true}})}</div>`
    : more==='release' ? `<div class="yard-pet-panel is-release">
      <p>${waitingParent ? '새끼를 기다리는 부모는 준비를 취소하거나 새끼를 맞이한 뒤 놓아줄 수 있어요.'
        : row.parents?.length ? `둥지에서 태어난 ${h(josa(row.name,'을','를'))} 놓아준다. 정과 첫 기록은 사라지고, 다시 만날 수 없다.`
        : row.stray ? `${h(josa(row.name,'은','는'))} 다시 떠돌이가 되어 떠난다. 정과 첫 기록은 사라지고, 다시 만날 수 없다.`
        : `${h(josa(row.name,'은','는'))} 명부에서 빠지고 원래 살던 곳(${h(row.where.split(' · ')[0])})으로 돌아간다. 정과 첫 기록은 사라진다.`}</p>
      <div class="ds-btn-group" data-layout="hug"><button type="button" class="ds-btn ds-btn--danger ds-btn--sm cat-btn is-danger" data-act="cat-release" data-id="${h(row.id)}"${state.pendingReply || waitingParent ? ' disabled' : ''}><span>정말 놓아준다</span></button></div>
    </div>` : '';
  const feed=nestFeedState(state,row.id);
  const combat=row.owned ? petCombatStats(state,row) : null;
  const combatSummary=combat ? petCombatSummary(combat,{state}) : '';
  const careKinds=row.owned ? [
    {kind:'pet',label:'쓰다듬기',done:row.petToday},
    {kind:'groom',label:row.species==='dog' ? '발 닦기·빗질' : '털 빗질',done:row.groomToday},
    {kind:'play',label:row.species==='dog' ? '공 던지기' : '낚싯대 놀이',done:row.playToday},
  ] : [];
  const careBar=careKinds.length ? `<div class="yard-entity-aux yard-pet-care" role="group" aria-label="직접 돌봄">
    <div class="ds-btn-group yard-pet-care-btns" data-layout="equal" style="--ds-btn-cols:${careKinds.length}">${careKinds.map(c=>{
      const check=petCareActionState(state,row.id,c.kind);
      const gainHtml=c.done
        ? '<small class="yard-care-gain">완료</small>'
        : (check.ok ? `<small class="yard-care-gain">정 +${check.gain}${check.grantsHappy ? dsIcon('heart-filled', {size: 'xs'}) : ''}</small>` : '');
      const tip=check.ok ? `${c.label} · 정 +${check.gain}${check.grantsHappy ? ' · 기분 최고 24시간' : ''} · 턴을 쓰지 않음` : check.reason;
      return `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn yard-pet-care-btn${c.done ? ' is-done' : ''}" data-act="cat-care" data-id="${h(row.id)}" data-kind="${c.kind}"${check.ok ? ` title="${h(tip)}"` : ` disabled title="${h(tip)}"`}><span>${h(c.label)}</span>${gainHtml}</button>`;
    }).join('')}</div>
  </div>` : '';
  return `<section class="ds-card yard-entity-card yard-pet-hero" data-surface="parchment" aria-label="${h(row.name)}">
    ${heroTop(row,st,{sub:h(row.coat+' '+word+' · '+row.temper)+(row.bondPace ? ` <span>(${h(row.bondPace.label)})</span>` : '')+(origin ? ' · '+h(origin) : '')})}
    <dl class="yard-entity-facts yard-pet-facts">
      <dt>재주</dt><dd>${h(row.talent)}${row.status ? ` <span>· ${h(row.status)}</span>` : ''}</dd>
      ${combat ? `<dt>전투 참전</dt><dd class="yard-pet-combat"><b>${h(combat.role)}</b> <span>(×${combat.scale.toFixed(2)}) · ${h(combatSummary)}</span></dd>` : ''}
      <dt>선호 먹이</dt><dd><b>${h(row.food.name)}</b> <span>(수제 간식 공용 · 기분 최고)${row.fedToday ? ' · 오늘 급여' : ''}</span></dd>
      ${row.birthdayLabel ? `<dt>생일</dt><dd><b>${h(row.birthdayLabel)}</b>${row.bornDate ? ' <span>· 둥지 출생</span>' : ''}${row.birthdayToday ? ' <span>· 오늘 생일!</span>' : ''}</dd>` : ''}
      ${parents ? `<dt>부모</dt><dd>${h(parents)}${row.adult===false ? ' <span>· 아직 어린 동물</span>' : ''}</dd>` : ''}
    </dl>
    <div class="yard-entity-acts yard-pet-acts">
      <div class="ds-btn-group" data-layout="hug">${feedButton(state,row)}${homeButton(state,row)}</div>
      <span class="yard-pet-managewrap"><button type="button" class="ds-btn ds-btn--ghost ds-btn--sm yard-pet-manage" data-act="cat-more" data-id="menu" aria-haspopup="menu" aria-expanded="${menuOpen}" aria-controls="cat-more-menu-${h(row.id)}"><span>관리</span>${dsIcon('chevron-down', {size: 'xs'})}</button>${menu}</span>
    </div>
    ${careBar}
    ${feed.ok || row.fedToday ? '' : `<p class="yard-pet-hint" role="note">${h(feed.reason)}</p>`}
    ${talents.length ? `<div class="yard-pet-talents"><span class="yard-label">재주 쓰기</span>${talents.map(option=>actButton(state,option)).join('')}</div>` : ''}
    ${panel}
  </section>`;
}

// 서브 탭 ① 방문 · 가족 — 지금 들른 동물 / 새끼 맞이하기 / 분양 보낸 집
function visitBox(state,options,species) {
  const list=options.filter(option=>RECRUIT.test(actionVerb(option)) && optionSpecies(state,option)===species);
  const word=SPECIES[species].label;
  const wait=adoptWait(state,species);
  const waitChip=wait ? chip('새 '+word+' 적응 '+adoptWaitText(wait),'warn') : '';
  const rows=list.length ? catRoster(state,{extra:catsHere(state)}) : [];
  const byAnimal=new Map();
  for (const option of list) {
    const id=actionVerb(option).replace(RECRUIT,'');
    if (!byAnimal.has(id)) byAnimal.set(id,[]);
    byAnimal.get(id).push(option);
  }
  const starter=list.some(option=>actionVerb(option).startsWith('adopt-'));
  const items=[...byAnimal].map(([id,group])=>{
    const row=rows.find(entry=>entry.id===id);
    if (!row) return '';
    const watching=group.some(option=>actionVerb(option).startsWith('watch-'));
    // 시안 순서: 지켜보기 → 맡기기 → 먹이 내밀기·데려간다(주 동작이 오른쪽 끝).
    // v2.5 D4(A): 목록 행 안의 단추는 보조(secondary)로 둔다. 한 화면의 주 버튼은 하나(상세 칸 · 상태 띠 몫).
    const rank=option=>{ const verb=actionVerb(option); return verb.startsWith('watch-') ? 0 : verb.startsWith('ally-') ? 1 : verb.startsWith('treat-') ? 2 : 3; };
    const buttons=[...group].sort((a,b)=>rank(a)-rank(b)).map(option=>{
      const verb=actionVerb(option);
      if (verb.startsWith('adopt-')) return optButton(state,option,'데려간다');
      if (verb.startsWith('treat-')) return optButton(state,option,'먹이 내밀기');
      if (verb.startsWith('watch-')) return optButton(state,option,'지켜보기');
      return optButton(state,option,(option.people?.[0] || '동료')+'에게 맡기기');
    }).join('');
    const blocked=[...new Set(group.filter(option=>option.blocked).map(option=>option.blocked))].join(' · ');
    return `<li class="yard-pet-visit">
      ${animalIcon(row.sheet,{size:32,label:row.baseName})}
      <div class="yard-pet-visit-info">
        <p><b>${h(row.baseName)}</b> <span>${h(row.coat+' · '+row.familyLabel)}${row.stray ? ' · 떠돌이' : ''}</span></p>
        <p><span>${watching || row.watched ? row.watched+' / 3 지켜봄 · ' : ''}선호: ${h(row.food.name)}</span></p>
      </div>
      <div class="yard-pet-visit-acts">${buttons}</div>
      ${blocked ? `<p class="yard-pet-hint">${h(blocked)}</p>` : ''}
    </li>`;
  }).join('');
  const left=leftIn(state,VISIT_SLOT);
  const note=!list.length ? '' : starter ? '첫 '+word+'를 고른다' : left ? '다음 교대 '+hours(left)+' 뒤' : '';
  return `<section class="yard-pet-box" aria-label="지금 여기 들른 ${h(word)}">
    <p class="yard-pet-boxhead" role="heading" aria-level="4" data-tone="sub"><span>지금 여기 들른 ${h(word)}</span><span>${waitChip}${h(note)}</span></p>
    ${items ? `<ul class="yard-pet-visits">${items}</ul>` : `<p class="yard-pet-hint">지금은 들른 ${h(word)}가 없다. 때마다 이름 있는 ${h(word)}나 떠돌이가 들른다.</p>`}
  </section>`;
}
function breedBox(state,view,species) {
  const word=SPECIES[species].label, breeding=view.breeding;
  const ready=Boolean(breeding && breeding.remainingMinutes<=0);
  const candidates=view.candidates || [], eligible=candidates.filter(row=>row.eligible);
  const rule='혈연관계가 없는 같은 종의 성체 두 마리가 각각 정 3 이상이면 준비할 수 있어요. 게임 속 3일 뒤 새끼 한 마리를 맞이하며, 직접 준비할 때만 새끼가 태어나요.';
  let status, tone='', body;
  if (breeding) {
    const parents=breeding.parents.map(row=>`<b>${h(row.name)}</b>`).join(' × ');
    const check=ready ? breeding.canClaim : breeding.canCancel;
    const blocked=state.pendingReply ? '진행 중인 장면을 먼저 마쳐 주세요.' : check?.ok ? '' : check?.reason || '';
    const span=Math.max(1,(breeding.due ?? 0)-(breeding.start ?? 0));
    const percent=ready ? 100 : Math.max(0,Math.min(99,Math.floor((1-breeding.remainingMinutes/span)*100)));
    status=ready ? '새끼가 태어났어요' : '출생까지 '+familyTime(breeding.remainingMinutes);
    tone=ready ? 'ok' : 'sub';
    body=`<div class="yard-pet-breedline"><span>부모: ${parents}</span>${ready
        ? `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-mini is-primary" data-act="cat-birth-keep" data-id="${h(breeding.id)}"${blocked ? ` disabled title="${h(blocked)}"` : ' title="우리 방에서 함께 지내기"'}><span>새끼 맞이하기</span></button>`
        : `<span class="dossier-mono">${percent}%</span>`}</div>
      <div class="ds-progress yard-pet-progress" data-done="${ready}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}" aria-label="새끼 맞이 준비"><i style="width:${percent}%"></i></div>
      ${ready ? `<div class="yard-pet-newborn">${animalIcon(breeding.child.sheet,{size:32,label:breeding.child.name+' · 새끼 '+word})}<p><b>${h(breeding.child.name)}</b> <span>${h(breeding.child.coat)} · 새끼 ${h(word)}</span></p></div>
        ${blocked ? `<p class="yard-pet-hint" role="status">${h(blocked)}</p>` : ''}
        <details class="yard-birth-home"><summary>새 가족에게 분양하기</summary>${recipientForm(state,{id:breeding.id,action:'cat-birth-rehome',check:breeding.canClaim,birth:true})}</details>`
        : `<div class="yard-pet-breedfoot"><p class="yard-pet-hint">${h(blocked || '새끼 '+word+' 한 마리를 맞이할 준비를 하고 있어요. 취소해도 부모의 휴식 기간은 이어져요.')}</p><button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn is-mini" data-act="cat-breed-cancel" data-id="${h(breeding.id)}"${blocked ? ' disabled' : ''}><span>준비 취소</span></button></div>`}`;
  } else {
    const blocked=state.pendingReply ? '진행 중인 장면을 먼저 마쳐 주세요.' : !view.canStart?.ok ? view.canStart?.reason || '지금은 새끼를 준비할 수 없어요.' : eligible.length<2 ? '조건을 갖춘 부모 두 마리가 필요해요.' : '';
    const opts=selected=>`<option value="">부모를 골라 주세요</option>${candidates.map(row=>`<option value="${h(row.id)}"${row.id===selected ? ' selected' : ''}${row.eligible ? '' : ' disabled'}>${h(row.name+' · 정 '+row.bond+(row.eligible ? '' : ' · '+(row.reason || '아직 준비되지 않음')))}</option>`).join('')}`;
    status='준비 가능한 성체 '+eligible.length+'마리';
    body=`<form class="yard-breed-form" data-cat-breed-start="${species}">
      <div class="yard-parent-fields"><label for="cat-parent-a-${species}">첫 번째 부모<select class="ds-select ds-select--sm" id="cat-parent-a-${species}" name="parent-a" required>${opts(eligible[0]?.id)}</select></label><label for="cat-parent-b-${species}">두 번째 부모<select class="ds-select ds-select--sm" id="cat-parent-b-${species}" name="parent-b" required>${opts(eligible[1]?.id)}</select></label></div>
      <div class="yard-pet-breedfoot"><p class="yard-pet-hint"${blocked ? ' role="status"' : ''}>${h(blocked || rule)}</p><button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-mini is-primary" data-act="cat-breed-start" data-id="${species}"${blocked ? ' disabled' : ''} title="${h(rule)}"><span>새끼 맞이 준비</span></button></div>
    </form>`;
  }
  return `<section class="yard-pet-box" data-cat-family="${species}" aria-label="새끼 맞이하기">
    <p class="yard-pet-boxhead" role="heading" aria-level="4"><span>새끼 맞이하기 (가족 계획)</span><span class="dossier-mono"${tone ? ` data-tone="${tone}"` : ''}>${h(status)}</span></p>
    ${body}
  </section>`;
}
function homesBox(state,view,species) {
  const word=SPECIES[species].label;
  const homes=(view.homes || []).filter(row=>row.species===species);
  const items=homes.map(row=>{
    const check=row.reclaim || {ok:false,reason:'수집기록에서 다시 확인해 주세요.'};
    const blocked=state.pendingReply ? '진행 중인 장면을 먼저 마쳐 주세요.' : check.ok ? '' : check.reason;
    return `<li class="yard-pet-homerow">
      <button type="button" class="yard-pet-homewho" data-act="cat-select" data-id="${h(row.id)}" title="${h(row.name)} 보기">${animalIcon(row.sheet,{size:32})}<span><b>${h(row.name)}</b> <span>· ${h(row.recipient?.name || '새 가족')}${row.recipient?.kind==='extra' ? ' (마을 사람)' : ''}${row.adoptedDateShort ? ` · ${h(row.adoptedDateShort)} 입양` : ''}${row.birthdayShort ? ` · 생일 ${h(row.birthdayShort)}` : ''}</span></span></button>
      <button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-mini is-primary" data-act="cat-reclaim" data-id="${h(row.id)}"${blocked ? ` disabled title="${h(blocked)}"` : ''}><span>다시 데려오기</span></button>
    </li>`;
  }).join('');
  return `<section class="yard-pet-box" aria-label="분양 보낸 집">
    <p class="yard-pet-boxhead" role="heading" aria-level="4"><span>분양 보낸 집</span><span class="dossier-mono">${homes.length}곳</span></p>
    ${items ? `<ul class="yard-pet-homes">${items}</ul>` : `<p class="yard-pet-hint">분양 보낸 ${h(word)}가 없다. 분양한 뒤에도 여기서 다시 데려올 수 있다.</p>`}
  </section>`;
}

// 서브 탭 ② 방 꾸미기 — 슬롯 8개 × 2소품, 포근함 등급이 전투 참여 배율과 놀기 보너스를 올려 준다.
function decorPanel(state,species,decor) {
  const cozy=decor.cozy;
  const pips=Array.from({length:PET_ROOM_COZY_MAX},(_,i)=>`<i${i<cozy.score ? ' class="is-on"' : ''}></i>`).join('');
  const tierHint='3점 아늑함(+15%) · 6점 포근함(+30%·놀이+1) · 10점 최고(+50%)';
  const bonusText=cozy.combatBonusPct
    ? `전투 참여 배율 +${cozy.combatBonusPct}%${cozy.playBonus ? ' · 놀기 정 +'+cozy.playBonus : ''}`
    : '소품을 놓아 포근함을 3점 이상 채우면 전투 참여 배율이 오른다.';
  const slotHtml=decor.slots.map(slot=>{
    const cards=slot.items.map(item=>{
      const stateText=item.placed ? '배치 중' : item.owned ? '보유 중' : item.costLabel;
      const btnLabel=item.placed ? '치우기' : item.owned ? '놓기' : '꾸미기';
      const tone=!item.placed && item.ok ? 'ds-btn--primary is-primary' : 'ds-btn--secondary';
      return `<div class="yard-pet-prop-card${item.placed ? ' is-placed' : ''}${item.owned ? ' is-owned' : ''}">
        <div class="yard-pet-prop-top">
          <span class="yard-pet-prop-ico"><img src="${ROOM_PATH}props/${h(item.file)}${PROP_ART_VER}" alt="${h(item.name)}" width="${item.w}" height="${item.h}"></span>
          <div class="yard-pet-prop-info">
            <p class="yard-pet-prop-name"><b>${h(item.name)}</b><span class="dossier-mono">포근 +${item.cozy}</span></p>
            <p class="yard-pet-prop-desc">${h(item.desc)}</p>
          </div>
        </div>
        <div class="yard-pet-prop-foot">
          <span class="yard-pet-prop-cost${item.placed ? ' is-placed' : ''}">${h(stateText)}</span>
          <button type="button" class="ds-btn ${tone} ds-btn--sm cat-btn is-mini" data-act="pet-room-prop" data-id="${h(item.id)}"${item.ok ? '' : ` disabled title="${h(item.reason)}"`}><span>${h(btnLabel)}</span></button>
        </div>
      </div>`;
    }).join('');
    return `<section class="yard-pet-decor-slot" aria-label="${h(slot.label)}">
      <p class="yard-pet-decor-slothead"><span>${h(slot.label)}${slot.wall ? ' <em>벽면</em>' : ''}</span><span>${slot.placed ? '배치: '+h(slot.placed.name) : '비어 있음'}</span></p>
      <div class="yard-pet-decor-grid">${cards}</div>
    </section>`;
  }).join('');
  const theme=decor.theme || {wallpaper:'cream',accent:'sage'};
  const curWall=(decor.wallpapers || []).find(w=>w.id===theme.wallpaper);
  const curAccent=(decor.accents || []).find(a=>a.id===theme.accent);
  const swatchBtn=(part,item,active)=>`<button type="button" class="yard-pet-swatch${active ? ' is-active' : ''}" data-act="pet-room-theme" data-species="${species}" data-part="${part}" data-id="${h(item.id)}" aria-pressed="${active}"${decor.blocked ? ` disabled title="${h(decor.blocked)}"` : ` title="${h(item.label)}"`}><i style="--sw-a:${item.swatch};--sw-b:${item.sub}"></i><span>${h(item.label)}</span></button>`;
  const themeBox=`<section class="yard-pet-box yard-pet-themebox" aria-label="방 색상 조합">
    <p class="yard-pet-boxhead" role="heading" aria-level="4"><span>방 색상 조합 (무료 · 즉시 반영)</span><span>${h((curWall?.label || '크림')+' · '+(curAccent?.label || '세이지 그린'))}</span></p>
    <div class="yard-pet-swatch-row"><span class="yard-pet-swatch-label">벽지</span><div class="yard-pet-swatches" role="group" aria-label="벽지 색상">${(decor.wallpapers || []).map(w=>swatchBtn('wallpaper',w,theme.wallpaper===w.id)).join('')}</div></div>
    <div class="yard-pet-swatch-row"><span class="yard-pet-swatch-label">포인트 가구</span><div class="yard-pet-swatches" role="group" aria-label="포인트 가구 색상">${(decor.accents || []).map(a=>swatchBtn('accent',a,theme.accent===a.id)).join('')}</div></div>
  </section>`;
  return `<section class="yard-pet-decor" aria-label="${h(SPECIES[species].room)} 꾸미기">
    <div class="yard-pet-cozy-box">
      <div class="yard-pet-cozy-head"><span><b>${h(cozy.label)}</b> · ${h(bonusText)}</span><span class="dossier-mono">${cozy.score} / ${PET_ROOM_COZY_MAX}</span></div>
      <div class="yard-pet-cozy-pips" aria-hidden="true">${pips}</div>
      <p class="yard-pet-hint">${h(tierHint)}${decor.blocked ? ' · '+h(decor.blocked) : ''}</p>
    </div>
    ${themeBox}
    <div class="yard-pet-decor-slots">${slotHtml}</div>
  </section>`;
}

// 서브 탭 ③ 뒤뜰·목장 일 — 12성향마다 정이 가장 높은 방 동물이 맡는다.
function dutyPanel(state) {
  const duties=catDuties(state);
  const cell=([family,info])=>{
    const cat=duties[family];
    return `<li class="yard-pet-duty${cat ? '' : ' is-empty'}" title="${h(info.label+' · '+DUTY_TEXT[family])}">
      ${cat ? animalIcon(cat.sheet,{size:32,label:cat.name}) : '<span class="yard-pet-duty-empty" aria-hidden="true"></span>'}
      <div><p><b>${h(info.label)}</b> ${h(cat ? cat.name : '비어 있음')}</p><small>${h(DUTY_TEXT[family])}</small></div>
    </li>`;
  };
  const entries=Object.entries(CAT_FAMILIES);
  const group=(title,list)=>`<div class="yard-pet-duty-group"><p class="yard-pet-duty-title" role="heading" aria-level="4">${h(title)}</p><ul>${list.map(cell).join('')}</ul></div>`;
  return `<section class="yard-pet-duties" aria-label="뒤뜰 일">
    ${group('뒤뜰 6성향 (텃밭 · 연구실 · 둥지)',entries.filter(([,info])=>info.area!=='ranch'))}
    ${group('목장 6성향 (축사 · 우리 · 가공 · 마구간)',entries.filter(([,info])=>info.area==='ranch'))}
    <p class="yard-pet-hint">성향마다 정이 가장 높은 방 동물이 일을 맡는다. 동행 중인 동물과 분양 보낸 동물은 빠진다.</p>
  </section>`;
}

// 서브 탭 ④ 명부 · 도감 — 이름 있는 동물 18마리 + 털빛/품종 수집 현황 + 가계도.
function codexPanel(state,rows,selected,species) {
  const word=SPECIES[species].label;
  const named=rows.filter(row=>!row.stray && !row.parents?.length);
  const met=named.filter(knownAnimal).length;
  const tiles=named.map(row=>{
    const known=knownAnimal(row);
    return `<button type="button" class="yard-tile${row.id===selected ? ' is-selected' : ''}${known ? '' : ' is-unknown'}${!row.owned && row.recipient ? ' is-rehomed' : ''}" data-act="cat-select" data-id="${h(row.id)}" aria-pressed="${row.id===selected}" title="${h(known ? row.name+' · '+row.familyLabel+' · '+row.where : row.where)}">
      ${known ? animalIcon(row.sheet,{size:32}) : '<span class="yard-tile-blank" aria-hidden="true"></span>'}
      <span class="yard-tile-text"><b>${h(known ? row.name : '???')}</b><small>${h(known ? row.familyLabel : row.where.split(' · ')[0])}</small></span>
    </button>`;
  }).join('');
  const summary=petCodexSummary(state,species);
  const pct=summary.totalSheets ? Math.min(100,Math.round(summary.seenSheets/summary.totalSheets*100)) : 0;
  const lineageHtml=summary.lineage.length
    ? `<ul class="yard-pet-lineage">${summary.lineage.map(entry=>{
        const meta=[entry.coat,entry.birthdayLabel ? `생일 ${entry.birthdayLabel}` : '',entry.adoptedDateLabel ? `입양 ${entry.adoptedDateLabel}` : ''].filter(Boolean).join(' · ');
        return `<li>${animalIcon(entry.sheet,{size:16})}<span>${h(entry.parents.join(' × '))} → <b>${h(entry.name)}</b> <small>(${h(meta)})</small></span></li>`;
      }).join('')}</ul>`
    : `<p class="yard-pet-hint">새끼를 맞이하면 부모와 자녀의 가계도가 여기에 기록된다.</p>`;
  return `<section class="yard-pet-codex" aria-label="${h(word)} 명부">
    <div class="yard-pet-codex-head"><span>이름 있는 ${h(word)} 명부</span><span class="dossier-mono">${met} / ${named.length} 만남</span></div>
    <div class="yard-tiles">${tiles}</div>
    <section class="yard-pet-box yard-pet-coatcodex" aria-label="${h(word)} 털빛 도감 및 가계도">
      <p class="yard-pet-boxhead" role="heading" aria-level="4"><span>${species==='dog' ? '품종' : '털빛'} 수집 도감</span><span class="dossier-mono">${summary.seenSheets} / ${summary.totalSheets} (${pct}%)</span></p>
      <div class="ds-progress yard-pet-progress" data-done="${summary.seenSheets>=summary.totalSheets}"><i style="width:${pct}%"></i></div>
      <p class="yard-pet-hint">떠돌이·둥지 출생 포함 현재 보유 ${summary.ownedCount}마리 · 기분 최고 ${summary.happyCount}마리</p>
      <p class="yard-pet-boxhead yard-pet-lineage-head" role="heading" aria-level="4"><span>둥지 가계도</span><span class="dossier-mono">${summary.lineage.length}마리</span></p>
      ${lineageHtml}
    </section>
  </section>`;
}

// 좌측 보유 목록: 가로형 2~3열 카드. [방·목장] 지금 함께 지내는 아이 / [분양 포함] 분양 보낸 아이까지.
function rosterSection(state,rows,selected,tab,species) {
  const word=SPECIES[species].label;
  const withHomes=tab==='collection';
  const list=rows.filter(row=>row.owned || withHomes && row.recipient);
  const tiles=list.map(row=>{
    const st=petState(state,row);
    return `<button type="button" class="yard-pet-tile${row.id===selected ? ' is-selected' : ''}${st.kind==='rehomed' ? ' is-rehomed' : ''}" data-act="cat-select" data-id="${h(row.id)}" aria-pressed="${row.id===selected}" title="${h(row.name+' · '+row.familyLabel+' · '+(st.kind==='rehomed' ? (row.recipient?.name || '새 가족')+'에게 분양' : st.label))}">
      ${animalIcon(row.sheet,{size:32})}
      <span class="yard-pet-tile-text"><span class="yard-pet-tile-top"><b>${h(row.name)}</b>${petBadge(st)}</span><small>${h(row.familyLabel)} · 정 ${row.bond}</small></span>
    </button>`;
  }).join('');
  return `<section class="yard-roster yard-pet-roster" aria-label="${h(word)} 목록">
    <div class="yard-pet-roster-head">
      <p class="yard-pet-roster-title" role="heading" aria-level="3">함께하는 ${h(word)} <span class="dossier-mono">${list.length}마리</span></p>
      <span class="ds-segmented ds-segmented--sm yard-pet-filter" role="group" aria-label="목록 보기"><button type="button" class="ds-segmented__item" data-act="cat-tab" data-id="owned" aria-pressed="${!withHomes}">방·목장</button><button type="button" class="ds-segmented__item" data-act="cat-tab" data-id="collection" aria-pressed="${withHomes}">분양 포함</button></span>
    </div>
    ${list.length ? `<div class="yard-pet-tiles">${tiles}</div>` : `<p class="yard-pet-hint">아직 데려온 ${h(word)}가 없다.</p>`}
  </section>`;
}

// ---------------------------------------------------------------- 0층 둥지 방
// 방 그림은 276×168 픽셀아트를 2배(552×336)로 깔아 창 폭을 꽉 채운다. 동물 그림도 2배라 픽셀 밀도가 같다.
const NEST_W = 552, NEST_MOVERS = 6;
// 앞의 여섯 자리는 돌아다니는 아이들의 출발점이라 큰방·쪽방 바닥에 고르게 둔다. 나머지는 러그·소파·침대 위와 구석이다.
// 방 그림(276×168, 2배로 보임) 위 자리. 값은 32px 칸의 왼쪽 위이고, 발끝은 그림 좌표로 ((x+16)/2, (y+34)/2)다.
// 고양이 방: 큰방 서재 러그·책상 앞·문 앞 + 쪽방 쉼터 러그·소파·침대 앞.
const NEST_SPOTS = [[192,200],[238,216],[72,152],[426,184],[284,244],[458,236],[256,116],[466,200],[506,52],[374,64],[46,212],[406,240],[234,256],[118,104],[384,160],[106,216],[462,252],[298,140]];
// 강아지 방: 큰방 러그·책장 앞·문 앞 + 쪽방 러그·침대 앞.
const DOG_SPOTS = [[302,220],[372,216],[260,112],[96,196],[436,196],[72,120],[328,112],[402,120],[126,140],[462,88],[492,160],[256,260],[320,264],[398,260],[62,260],[504,116],[208,180],[28,240]];
// 큰방과 쪽방의 걷는 바닥 구역 + 칸막이 문 틈(door). 방을 넘나들 때는 문 틈 경유점을 거쳐 칸막이를 통과하지 않는다.
export const NEST_ROOMS = {
  cat: {
    wallX: 340,
    zones: [
      {id:'main', x0:24, x1:314, y0:84, y1:274},
      {id:'side', x0:366, x1:506, y0:84, y1:274},
    ],
    door: {mainX:314, sideX:366, y0:180, y1:198},
  },
  dog: {
    wallX: 180,
    zones: [
      {id:'side', x0:24, x1:154, y0:92, y1:274},
      {id:'main', x0:206, x1:506, y0:92, y1:274},
    ],
    door: {sideX:154, mainX:206, y0:180, y1:202},
  },
};

function nestRoomConfig(species) {
  return NEST_ROOMS[species] || NEST_ROOMS.cat;
}
function nestZoneOf(room,x) {
  return room.zones.find(z=>x>=z.x0-16 && x<=z.x1+16)?.id
    || (room===NEST_ROOMS.dog ? (x<room.wallX ? 'side' : 'main') : (x<room.wallX ? 'main' : 'side'));
}
export function pickNestTarget(species,others=[],rand=Math.random) {
  const room=nestRoomConfig(species);
  const weights=room.zones.map(z=>(z.x1-z.x0)*(z.y1-z.y0));
  const total=weights.reduce((s,w)=>s+w,0);
  const sample=()=>{
    let r=rand()*total, zone=room.zones[0];
    for (let i=0;i<room.zones.length;i++) { r-=weights[i]; if (r<=0) { zone=room.zones[i]; break; } }
    return {zone:zone.id, x:zone.x0+rand()*(zone.x1-zone.x0), y:zone.y0+rand()*(zone.y1-zone.y0)};
  };
  let best=sample(), bestClear=-1;
  if (!others.length) return best;
  for (let i=0;i<4;i++) {
    const cand=i===0 ? best : sample();
    const clear=Math.min(...others.map(o=>Math.hypot(cand.x-o.x,cand.y-o.y)));
    if (clear>bestClear) { best=cand; bestClear=clear; }
    if (bestClear>=56) break;
  }
  return best;
}
export function planNestPath(species,fromX,fromY,toX,toY,rand=Math.random) {
  const room=nestRoomConfig(species);
  const fromZone=nestZoneOf(room,fromX), toZone=nestZoneOf(room,toX);
  if (fromZone===toZone) return [{x:toX,y:toY}];
  const d=room.door;
  const doorY=d.y0+rand()*(d.y1-d.y0);
  const enterX=fromZone==='main' ? d.mainX : d.sideX;
  const exitX=toZone==='main' ? d.mainX : d.sideX;
  const path=[];
  if (Math.hypot(enterX-fromX,doorY-fromY)>6) path.push({x:enterX,y:doorY});
  path.push({x:exitX,y:doorY});
  if (Math.hypot(toX-exitX,toY-doorY)>6) path.push({x:toX,y:toY});
  return path;
}

// 동행 중(둥지 밖)이거나 목장 당번·파견대로 나가 있는 동물은 방 맵에 표시하지 않고 둥지에 있는 아이만 남긴다.
function nestRows(state,rows,nest) {
  return rows.filter(row=>row.owned && (!row.active || nest.atNest) && !petRanchStatus(state,row.id));
}

// 둥지 고양이·강아지의 배치와 걸음은 화면 밖 상태로 기억한다. 창이 다시 그려져도 가던 길을 이어 간다.
const nestMotion = new Map();
const nestScroll = new Map();
const nestRoomLayout = new Map();
const nestLastMovers = new Map();
const NEST_IDLE_DIRS = [0,1,2,6,7];
const NEST_IDLE_POSES = ['sit','look','sleep'];
let nestTimer = null;

function shuffleList(items,rand=Math.random) {
  const arr=[...items];
  for (let i=arr.length-1;i>0;i--) {
    const j=Math.floor(rand()*(i+1));
    [arr[i],arr[j]]=[arr[j],arr[i]];
  }
  return arr;
}

// 창을 새로 열거나 다른 방 탭으로 바꿀 때만 배치와 산책 당번을 새로 고른다.
// 지난 방문에 쉬던 아이를 먼저 산책 당번에 넣어, 7마리 이상이어도 특정 개체가 늘 제자리에 고정되지 않게 한다.
export function resetPetRoomPreview(species=null) {
  if (species) {
    const cur=nestRoomLayout.get(species);
    if (cur) {
      nestLastMovers.set(species,new Set(cur.movers));
      for (const id of cur.ids) nestMotion.delete(id);
      nestRoomLayout.delete(species);
    }
    return;
  }
  for (const [sp,cur] of nestRoomLayout.entries()) {
    nestLastMovers.set(sp,new Set(cur.movers));
    for (const id of cur.ids) nestMotion.delete(id);
  }
  nestRoomLayout.clear();
}

function getNestLayout(species,list,spots,rand=Math.random) {
  const ids=list.map(row=>row.id);
  const idKey=ids.join(',');
  const cached=nestRoomLayout.get(species);
  if (cached && cached.idKey===idKey) return cached;
  const prevMovers=nestLastMovers.get(species) || new Set();
  const moverCount=Math.min(NEST_MOVERS,ids.length);
  const rested=shuffleList(ids.filter(id=>!prevMovers.has(id)),rand);
  const walked=shuffleList(ids.filter(id=>prevMovers.has(id)),rand);
  const chosen=[...rested,...walked].slice(0,moverCount);
  const movers=new Set(chosen);
  const others=shuffleList(ids.filter(id=>!movers.has(id)),rand);
  const moverSpots=shuffleList(spots.slice(0,NEST_MOVERS),rand);
  const restSpots=shuffleList(spots.slice(NEST_MOVERS),rand);
  const allSpots=shuffleList(spots,rand);
  const spotById=new Map();
  const poseById=new Map();
  chosen.forEach((id,i)=>{
    spotById.set(id,moverSpots[i%moverSpots.length]);
    poseById.set(id,{pose:'sit',dir:NEST_IDLE_DIRS[Math.floor(rand()*NEST_IDLE_DIRS.length)]});
  });
  others.forEach((id,i)=>{
    spotById.set(id,restSpots.length && i<restSpots.length ? restSpots[i] : allSpots[i%allSpots.length]);
    poseById.set(id,{
      pose:NEST_IDLE_POSES[Math.floor(rand()*NEST_IDLE_POSES.length)],
      dir:NEST_IDLE_DIRS[Math.floor(rand()*NEST_IDLE_DIRS.length)],
    });
  });
  const layout={idKey,ids,movers,spotById,poseById};
  nestRoomLayout.set(species,layout);
  return layout;
}

const ROOM_ART = {cat:'nest-room.png',dog:'dog-room.png'};
// 고른 아이 머리 위 표시: 모서리를 둥글린 세모. 색은 테마의 포인트색을 따른다.
const PICK_MARK = `<span class="cat-nest-pick" aria-hidden="true">${dsIcon('caret-down-filled', {size: 'sm'})}</span>`;
function nestRoom(state,rows,nest,selected,species,decor,decorMode=false) {
  const list=nestRows(state,rows,nest);
  const word=SPECIES[species].label;
  const baseSpots=species==='dog' ? DOG_SPOTS : NEST_SPOTS;
  const propSpots=(decor?.slots || []).filter(s=>s.placed && s.spot).map(s=>s.spot);
  const spots=propSpots.length ? [...baseSpots.slice(0,NEST_MOVERS),...propSpots,...baseSpots.slice(NEST_MOVERS)] : baseSpots;
  const layout=getNestLayout(species,list,spots);
  const now=typeof performance!=='undefined' ? performance.now() : 0;
  const theme=decor?.theme || {wallpaper:'cream',accent:'sage'};
  const themeLayers=[
    theme.wallpaper && theme.wallpaper!=='cream' ? `<img class="cat-nest-layer is-wall" src="${ROOM_PATH}themes/${species}-wall-${h(theme.wallpaper)}.png${PROP_ART_VER}" alt="" width="552" height="336">` : '',
    theme.accent && theme.accent!=='sage' ? `<img class="cat-nest-layer is-accent" src="${ROOM_PATH}themes/${species}-accent-${h(theme.accent)}.png${PROP_ART_VER}" alt="" width="552" height="336">` : '',
  ].join('');
  const themeHtml=`<div class="cat-nest-theme" aria-hidden="true">${themeLayers}</div>`;
  const propsHtml=`<div class="cat-nest-props">${(decor?.slots || []).map(slot=>{
    if (slot.placed) {
      const p=slot.placed;
      const left=Math.round(slot.x-p.w/2);
      const top=Math.round(slot.wall ? slot.y-p.h/2 : slot.y-p.h);
      const z=slot.wall ? 6 : Math.max(8,Math.round(slot.y-16));
      return `<img class="cat-nest-prop${slot.wall ? ' is-wall' : ''}" src="${ROOM_PATH}props/${h(p.file)}${PROP_ART_VER}" alt="${h(p.name)}" width="${p.w}" height="${p.h}" style="left:${left}px;top:${top}px;width:${p.w}px;height:${p.h}px;z-index:${z}">`;
    }
    if (decorMode) {
      return `<button type="button" class="cat-nest-slot-empty" data-act="cat-sub" data-id="decor" style="left:${Math.round(slot.x-13)}px;top:${Math.round(slot.y-13)}px" title="${h(slot.label)} 꾸미기">+</button>`;
    }
    return '';
  }).join('')}</div>`;
  const cats=list.map((row,index)=>{
    const [baseX,baseY]=layout.spotById.get(row.id) || spots[index%spots.length];
    const mover=layout.movers.has(row.id);
    const m=nestMotion.get(row.id);
    const t=m && m.dur>0 ? Math.min(1,Math.max(0,(now-m.start)/m.dur)) : 1;
    const x=m ? Math.round(m.fromX+(m.x-m.fromX)*t) : baseX;
    const y=m ? Math.round(m.fromY+(m.y-m.fromY)*t) : baseY;
    const initPose=layout.poseById.get(row.id) || {pose:'sit',dir:0};
    const pose=m ? m.pose : initPose.pose, dir=m ? m.dir : initPose.dir;
    return `<button type="button" class="cat-nest-cat${row.id===selected ? ' is-selected' : ''}" data-act="cat-select" data-id="${h(row.id)}" data-nest-cat="${h(row.id)}" data-mover="${mover ? 1 : 0}" aria-pressed="${row.id===selected}" aria-label="${h(row.name)}" style="left:${x}px;top:${y}px;z-index:${y}">
      ${row.id===selected ? PICK_MARK : ''}${catSprite(row.sheet,{size:32,pose,dir,className:'cat-nest-sprite'})}<span class="cat-nest-name" aria-hidden="true">${h(row.name)}</span>
    </button>`;
  }).join('');
  const note=list.length ? `총 ${list.length}마리`
    : rows.some(row=>row.owned) ? `지금 방에 남아 있는 ${josa(word,'이','가')} 없다` : `아직 ${SPECIES[species].room}이 비어 있다`;
  const cozyTag=decor ? `<span class="cat-nest-cozy">소품 ${decor.placedCount}/${decor.slotCount} · 포근함 ${decor.cozy.score}/${PET_ROOM_COZY_MAX}</span>` : '';
  return `<section class="cat-nest" data-species="${species}" aria-label="0층 ${h(SPECIES[species].room)}">
    <div class="cat-nest-scroll"><div class="cat-nest-stage" style="background-image:url('${ROOM_PATH}${ROOM_ART[species]}${PROP_ART_VER}')">
      ${themeHtml}${propsHtml}${cats}${cozyTag}<span class="cat-nest-note">${h(note)}</span>
    </div></div>
  </section>`;
}

// 방 맵 위의 동물을 쓰다듬었을 때 머리 위에 잠깐 하트를 띄운다.
export function flashNestPetHeart(surface,id) {
  if (!surface || !id || typeof document==='undefined') return;
  const el=surface.querySelector(`[data-nest-cat="${CSS.escape(id)}"]`);
  if (!el) return;
  const old=el.querySelector('.cat-nest-heart');
  if (old) old.remove();
  const heart=document.createElement('span');
  heart.className='cat-nest-heart';
  heart.setAttribute('aria-hidden','true');
  heart.textContent='♥';
  el.appendChild(heart);
  el.dataset.petHold=String(performance.now()+900);
  setTimeout(()=>heart.remove(),950);
}

// 같은 종의 멍냥이 방이 이미 열려 있고 방 안 동물 구성이 같으면, .cat-nest DOM을 통째로 유지해
// 타일 선택·서브 탭 전환 시 맵이 깜빡이거나 동물 위치가 초기화되지 않게 부분 갱신한다.
export function patchPetRoomSurface(surface,html) {
  if (!surface || typeof document==='undefined') return false;
  const curRoom=surface.querySelector('.cat-window.yard-room[data-species]');
  const curNest=curRoom?.querySelector('.cat-nest[data-species]');
  if (!curRoom || !curNest) return false;
  const tpl=document.createElement('template');
  tpl.innerHTML=html;
  const nextRoom=tpl.content.querySelector('.cat-window.yard-room[data-species]');
  const nextNest=nextRoom?.querySelector('.cat-nest[data-species]');
  if (!nextRoom || !nextNest || curRoom.dataset.species!==nextRoom.dataset.species) return false;

  const curIds=[...curNest.querySelectorAll('[data-nest-cat]')].map(el=>el.dataset.nestCat).join(',');
  const nextIds=[...nextNest.querySelectorAll('[data-nest-cat]')].map(el=>el.dataset.nestCat).join(',');
  if (curIds!==nextIds) return false;

  // 선택 표시(삼각형 마커 + is-selected)만 부드럽게 갱신하고 맵과 동물 위치는 그대로 둔다.
  const nextSelected=nextNest.querySelector('[data-nest-cat].is-selected')?.dataset.nestCat || null;
  for (const el of curNest.querySelectorAll('[data-nest-cat]')) {
    const isSel=el.dataset.nestCat===nextSelected;
    el.classList.toggle('is-selected',isSel);
    el.setAttribute('aria-pressed',String(isSel));
    const mark=el.querySelector('.cat-nest-pick');
    if (isSel && !mark) el.insertAdjacentHTML('afterbegin',PICK_MARK);
    else if (!isSel && mark) mark.remove();
  }

  // 소품 레이어와 포근함 배지도 맵 동물 위치를 유지한 채 제자리에서 교체한다.
  const swapIn=(rootCur,rootNxt,sel)=>{
    const cur=rootCur.querySelector(sel), nxt=rootNxt.querySelector(sel);
    if (cur && nxt) cur.replaceWith(nxt);
  };
  swapIn(curNest,nextNest,'.cat-nest-theme');
  swapIn(curNest,nextNest,'.cat-nest-props');
  swapIn(curNest,nextNest,'.cat-nest-cozy');

  // 탭 바·상태 띠·보유 목록·우측 상세/서브탭만 교체
  const swap=(sel)=>{
    const cur=surface.querySelector(sel), nxt=tpl.content.querySelector(sel);
    if (cur && nxt) cur.replaceWith(nxt);
  };
  swap('.yard-tabs');
  swap('.yard-status');
  swap('.yard-roster');
  swap('.yard-pet-right');
  swap('.yard-home');
  return true;
}

function nestDir(dx,dy) {
  const octant=Math.round(Math.atan2(dy,dx)/(Math.PI/4));
  return {0:6,1:7,2:0,3:1,4:2,'-4':2,'-1':5,'-2':4,'-3':3}[octant] ?? 0;
}

function nestPose(el,pose,dir) {
  setAnimalPose(el.querySelector('.cat-sprite'),pose,dir);
}

function nestMove(el,x,y,ms) {
  el.style.transition=ms>0 ? `left ${Math.round(ms)}ms linear, top ${Math.round(ms)}ms linear` : 'none';
  el.style.left=x+'px';
  el.style.top=y+'px';
  el.style.zIndex=String(Math.round(y));
}

function startNestSegment(el,m,next,now) {
  const dur=Math.max(120,Math.hypot(next.x-m.x,next.y-m.y)/48*1000);
  Object.assign(m,{fromX:m.x,fromY:m.y,x:next.x,y:next.y,start:now,dur,dir:nestDir(next.x-m.x,next.y-m.y),pose:'walk',until:now+dur});
  nestPose(el,'walk',m.dir);
  nestMove(el,next.x,next.y,dur);
}

function swapNestMover(cats,el,id,species,now) {
  const resting=cats.filter(other=>other!==el && other.dataset.mover!=='1' && now>=Number(other.dataset.petHold || 0));
  if (!resting.length) return false;
  const pick=resting[Math.floor(Math.random()*resting.length)];
  const pickId=pick.dataset.nestCat;
  el.dataset.mover='0';
  pick.dataset.mover='1';
  const layout=nestRoomLayout.get(species);
  if (layout) {
    layout.movers.delete(id);
    layout.movers.add(pickId);
  }
  const pm=nestMotion.get(pickId);
  if (pm) pm.until=Math.min(pm.until,now+300);
  return true;
}

function nestTick(doc) {
  // 고양이 방·텃밭·연구실 그림은 창보다 넓다. 처음에는 가운데를 보이고, 넘겨 본 자리는 그림마다 기억한다.
  for (const scroller of doc.querySelectorAll('.cat-nest-scroll')) {
    if (scroller.dataset.bound) continue;
    scroller.dataset.bound='1';
    const key=scroller.closest('section')?.getAttribute('aria-label') || 'nest';
    scroller.scrollLeft=nestScroll.get(key) ?? Math.max(0,(NEST_W-scroller.clientWidth)/2);
    scroller.addEventListener('scroll',()=>{ nestScroll.set(key,scroller.scrollLeft); },{passive:true});
  }
  const stage=doc.querySelector('.cat-nest-stage:has([data-nest-cat])') || doc.querySelector('.cat-nest-stage');
  if (!stage) return;
  const now=performance.now();
  const still=doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const species=stage.closest('[data-species]')?.dataset.species || 'cat';
  const room=nestRoomConfig(species);
  const layout=nestRoomLayout.get(species);
  const cats=[...stage.querySelectorAll('[data-nest-cat]')];
  for (const el of cats) {
    const id=el.dataset.nestCat;
    let m=nestMotion.get(id);
    if (!m) {
      const fallback=room.zones[0];
      const x=parseFloat(el.style.left) || fallback.x0, y=parseFloat(el.style.top) || fallback.y0;
      const initPose=layout?.poseById.get(id);
      const dir=initPose ? initPose.dir : NEST_IDLE_DIRS[Math.floor(Math.random()*NEST_IDLE_DIRS.length)];
      const pose=initPose ? initPose.pose : 'sit';
      m={fromX:x,fromY:y,x,y,start:now,dur:0,dir,pose,until:now+400+Math.random()*3000,path:[]};
      nestMotion.set(id,m);
    }
    if (!el.dataset.bound) {
      // 새로 그려진 칸: 지금 있어야 할 자리에 놓고 남은 길만 걷는다.
      el.dataset.bound='1';
      const t=m.dur>0 ? Math.min(1,(now-m.start)/m.dur) : 1;
      nestMove(el,m.fromX+(m.x-m.fromX)*t,m.fromY+(m.y-m.fromY)*t,0);
      nestPose(el,m.pose,m.dir);
      if (t<1 && el.dataset.mover==='1') {
        void el.offsetWidth;
        nestMove(el,m.x,m.y,m.dur*(1-t));
      }
    }
    // 뒤뜰 사람이 쓰다듬는 동안(data-pet-hold)은 자세를 바꾸지 않는다.
    if (still || now<m.until || now<Number(el.dataset.petHold || 0)) continue;
    if (el.dataset.mover!=='1') {
      // 쉬고 있는 아이도 가만히 굳어 있지 않고 방향을 돌리거나 헥헥대고 졸며 자연스럽게 자세를 바꾼다.
      m.dir=NEST_IDLE_DIRS[Math.floor(Math.random()*NEST_IDLE_DIRS.length)];
      m.pose=['sit','look','sleep','lie'][Math.floor(Math.random()*4)];
      m.until=now+(m.pose==='sleep' ? 5500 : 2000)+Math.random()*3500;
      nestPose(el,m.pose,m.dir);
      continue;
    }
    if (m.pose==='walk') {
      if (m.path?.length) {
        startNestSegment(el,m,m.path.shift(),now);
      } else {
        m.pose='sit';
        m.until=now+2500+Math.random()*5000;
        nestPose(el,'sit',m.dir);
        // 쉬고 있는 다른 아이가 있으면 일정 확률로 산책 차례를 넘긴다.
        if (Math.random()<.45) swapNestMover(cats,el,id,species,now);
      }
    } else if (Math.random()<.65) {
      const others=cats.filter(other=>other!==el).map(other=>{
        const om=nestMotion.get(other.dataset.nestCat);
        return om ? {x:om.x,y:om.y} : {x:parseFloat(other.style.left) || 0,y:parseFloat(other.style.top) || 0};
      });
      const dest=pickNestTarget(species,others);
      const path=planNestPath(species,m.x,m.y,dest.x,dest.y);
      m.path=path.slice(1);
      startNestSegment(el,m,path[0],now);
    } else {
      // 쉬는 몸짓: 앉기·몸단장(헥헥)·잠깐 엎드려 졸기.
      m.dir=[0,0,1,7,2,6][Math.floor(Math.random()*6)];
      m.pose=['sit','sit','look','sleep'][Math.floor(Math.random()*4)];
      m.until=now+(m.pose==='sleep' ? 6000 : 1500)+Math.random()*3500;
      nestPose(el,m.pose,m.dir);
    }
  }
}

// 앱이 한 번 부른다. 고양이 창이 닫혀 있으면 아무것도 하지 않는다.
export function startCatNest(doc=globalThis.document) {
  if (!doc || nestTimer) return;
  nestTimer=setInterval(()=>nestTick(doc),200);
}

export function catWindowView(state,{selected=null,tab='owned',species='cat',more=null,sub='family'}={}) {
  const nest=catNestState(state);
  if (!nest.open) {
    return `<div class="cat-window is-locked"><p class="ds-empty ds-empty--compact cat-empty">녹종의 숲(1~10층) 원정을 마치면 0층 길드 뒤편에 뒤뜰이 열린다. 고양이 방에서는 숲에서 따라온 고양이 셋, 강아지 방에서는 개집의 강아지 셋 가운데 하나씩을 데려갈 수 있다.</p></div>`;
  }
  const family=animalFamilyView(state,{species});
  const rows=[...new Map([...catRoster(state),...(family.homes || [])].filter(row=>row.species===species).map(row=>[row.id,row])).values()];
  const pick=rows.find(row=>row.id===selected) || rows.find(row=>row.active) || rows.find(row=>row.owned) || null;
  const options=animalOptions(state);
  const decor=petRoomDecorView(state,species);
  const subKey=['decor','duties','codex'].includes(sub) ? sub : 'family';
  const visitors=options.filter(option=>RECRUIT.test(actionVerb(option)) && optionSpecies(state,option)===species).length;
  const birthReady=Boolean(family?.breeding && family.breeding.remainingMinutes<=0);
  const duties=Object.values(catDuties(state)).filter(Boolean).length;
  const subTab=(id,label,{dot=false,count=''}={})=>`<button type="button" class="yard-pet-subtab" role="tab" id="cat-subtab-${id}" aria-controls="cat-subpanel-${id}" tabindex="${subKey===id ? 0 : -1}" data-act="cat-sub" data-id="${id}" aria-selected="${subKey===id}"><span class="ds-tab__label">${h(label)}</span>${count ? `<span class="ds-badge ds-badge--count" data-tone="${subKey===id ? 'accent' : 'neutral'}">${h(count)}</span>` : ''}${dot ? '<i class="ds-badge ds-badge--dot yard-dot" aria-label="알림"></i>' : ''}</button>`;
  const subBody=(id,html)=>`<div class="yard-pet-subbody" role="tabpanel" id="cat-subpanel-${id}" aria-labelledby="cat-subtab-${id}"${subKey===id ? '' : ' hidden'}>${html}</div>`;
  return `<div class="cat-window yard-room" data-species="${species}">
    ${statusStrip(state,species,options,decor)}
    <div class="yard-pane is-pet-layout" data-ds-split="stage-aside">
      <div class="yard-pet-left" data-ds-split-part="main">
        ${nestRoom(state,rows,nest,pick?.id,species,decor,subKey==='decor')}
        ${rosterSection(state,rows,pick?.id,tab,species)}
      </div>
      <div class="yard-pet-right" data-ds-split-part="aside">
        ${heroCard(state,pick,options,more,family)}
        <section class="yard-pet-subpanel" aria-label="방문·가족, 방 꾸미기, 뒤뜰·목장 일, 명부">
          <div class="yard-pet-subtabs" data-ds-tabs="panel" data-layout="fixed" role="tablist" aria-label="멍냥이 방 보조 정보">
            ${subTab('family','방문 · 가족',{dot:Boolean(visitors || birthReady)})}
            ${subTab('decor','방 꾸미기',{count:`${decor.placedCount}/${decor.slotCount}`})}
            ${subTab('duties','뒤뜰·목장 일',{count:`${duties}/${Object.keys(CAT_FAMILIES).length}`})}
            ${subTab('codex','명부 · 도감')}
          </div>
          ${subBody('family',visitBox(state,options,species)+breedBox(state,family,species)+homesBox(state,family,species))}
          ${subBody('decor',decorPanel(state,species,decor))}
          ${subBody('duties',dutyPanel(state))}
          ${subBody('codex',codexPanel(state,rows,pick?.id,species))}
        </section>
      </div>
    </div>
  </div>`;
}

// ---------------------------------------------------------------- 페이지 고양이
// 동행 고양이는 장면 안이 아니라 페이지 가장 바깥 바닥(화면 아래 가장자리)을 오간다. 문장은 없고 말풍선 기호만 띄운다.
// 패널 위에 겹치지만 창(뒤뜰·의뢰 창)보다는 아래에 있고, 클릭을 막지 않는다.
const PAGE_GLYPH = {door:'!',battle:'!',rest:'z',feed:'♥',victory:'♪',talent:'♥',room:'?'};
const STICKY_MOODS = new Set(['door','battle','rest','room']);
export const PAGE_CAT_BUBBLE = 'a';
// mode: roam(돌아다니기) · sleep(그 자리에서 잠) · groom(그 자리에서 몸단장) · free(그 자리에서 앉아 자유롭게)
const pageCat = {el:null,timer:null,x:null,target:null,pose:'sit',dir:0,until:0,mood:'',moodKey:'',glyphUntil:0,sheet:'',species:'cat',mode:'roam',menu:null,name:''};
const PAGE_MODES = [
  {id:'sleep',label:'여기서 잠자기'},
  {id:'groom',label:'여기서 몸단장',dog:'여기서 헥헥 쉬기'},
  {id:'free',label:'앉아서 자유롭게'},
  {id:'roam',label:'다시 돌아다니기'},
];
const PAGE_ICON_NAMES = {
  sleep: 'zzz',
  groom: 'paw',
  free: 'clock',
  roam: 'arrows-horizontal',
  home: 'home',
};
const pageIcon = id => dsIcon(PAGE_ICON_NAMES[id] || 'paw', {size: 'sm'});

// 그 자리에 머무는 모드의 자세. free는 앉기·몸단장·졸기를 번갈아 한다.
function stayPose(c,now) {
  const dir=[0,1,7,2,6][Math.floor(Math.random()*5)];
  if (c.mode==='sleep') { c.until=now+12000; return ['sleep',c.dir===2 ? 2 : 6]; }
  if (c.mode==='groom') { c.until=now+8000; return ['look',0]; }
  const roll=Math.random();
  const pose=roll<.25 ? 'sleep' : roll<.55 ? 'look' : 'sit';
  c.until=now+(pose==='sleep' ? 9000 : 4000)+Math.random()*5000;
  return [pose,dir];
}

function freezePageCat(el, view) {
  const c=pageCat;
  if (!el) return;
  const curX=parseFloat(view?.getComputedStyle?.(el)?.left);
  if (Number.isFinite(curX)) {
    c.x=Math.round(curX);
    pageMove(el,c.x,0);
  } else if (Number.isFinite(c.x)) {
    pageMove(el,c.x,0);
  }
  if (c.pose==='walk' || c.pose==='pounce') {
    c.pose='sit';
    pagePose(el,'sit',0);
  }
}

function closePageMenu({resumeDelay=900}={}) {
  const c=pageCat;
  const wasOpen=Boolean(c.menu);
  c.menu?.remove();
  c.menu=null;
  c.el?.classList.remove('is-menu-open');
  if (c.menuOff) { c.menuOff(); c.menuOff=null; }
  if (wasOpen && resumeDelay>0) {
    c.until=Math.max(c.until || 0, performance.now()+resumeDelay);
  }
}
// 누른 동물 위에 픽셀 말풍선 메뉴를 띄운다. 열려 있는 동안에는 동작을 멈추고, 다른 곳을 누르거나 고르면 닫힌다.
function openPageMenu(doc) {
  const c=pageCat, el=c.el;
  closePageMenu({resumeDelay:0});
  const view=doc.defaultView;
  freezePageCat(el,view);
  el.classList.add('is-menu-open');
  const word=c.species==='dog' ? '강아지' : '고양이';
  const menu=doc.createElement('div');
  menu.id='page-cat-menu';
  menu.setAttribute('role','menu');
  menu.setAttribute('aria-label',c.name || word);
  const items=PAGE_MODES.map(mode=>`<button type="button" role="menuitemradio" aria-checked="${c.mode===mode.id}" data-mode="${mode.id}">${pageIcon(mode.id)}<span class="page-cat-menu-label">${c.species==='dog' && mode.dog ? mode.dog : mode.label}</span>${c.mode===mode.id ? '<i>지금</i>' : ''}</button>`).join('');
  menu.innerHTML=`<div class="page-cat-menu-head"><b></b><span>${word}</span></div>${items}<hr><button type="button" role="menuitem" data-mode="home" class="is-home">${pageIcon('home')}<span class="page-cat-menu-label">${word} 방으로 보내기</span></button>`;
  menu.querySelector('.page-cat-menu-head b').textContent=c.name || word;
  doc.body.appendChild(menu);
  const rect=el.getBoundingClientRect();
  const width=menu.offsetWidth;
  const left=Math.max(8,Math.min(view.innerWidth-width-8,rect.left+rect.width/2-width/2));
  menu.style.left=left+'px';
  menu.style.bottom=(view.innerHeight-rect.top+18)+'px';
  menu.style.setProperty('--tail',Math.round(rect.left+rect.width/2-left)+'px');
  c.menu=menu;
  menu.addEventListener('click',event=>{
    const button=event.target.closest('button[data-mode]');
    if (!button) return;
    const mode=button.dataset.mode;
    closePageMenu({resumeDelay:0});
    if (mode==='home') { doc.dispatchEvent(new CustomEvent('page-cat-home')); return; }
    c.mode=mode;
    c.until=0;
    freezePageCat(el,view);
    c.pose='sit';
    pageTick(doc);
  });
  const outside=event=>{
    if (menu.contains(event.target) || el.contains(event.target)) return;
    closePageMenu();
  };
  const onKey=event=>{
    if (event.key==='Escape') closePageMenu();
  };
  doc.addEventListener('pointerdown',outside,true);
  doc.addEventListener('keydown',onKey,true);
  c.menuOff=()=>{
    doc.removeEventListener('pointerdown',outside,true);
    doc.removeEventListener('keydown',onKey,true);
  };
}

export function pageBounds(doc) {
  const view=doc.defaultView;
  const width=view?.innerWidth || 1280;
  const desk=doc.querySelector('.play-desk');
  if (!desk || desk.classList.contains('notebook-open')) return {min:0,max:0,spots:[],hidden:true};
  if (doc.documentElement?.classList.contains('d3-scenery')) return {min:0,max:0,spots:[],hidden:true};
  const stage=desk.querySelector('.play-stage')?.getBoundingClientRect();
  if (!stage?.width || !stage?.height) return {min:0,max:0,spots:[],hidden:true};
  const leftEl=desk.querySelector('.d3-left') || doc.getElementById('play-status-rail');
  const leftRect=leftEl?.getBoundingClientRect();
  const hasLeftRail=Boolean(leftRect?.width && leftRect.right < stage.left + 32);
  const tool=doc.getElementById('play-tool')?.getBoundingClientRect();
  const hasTool=Boolean(tool?.width && tool.left >= stage.right - 32);
  const min=Math.round(Math.max(16, hasLeftRail ? leftRect.right - 8 : stage.left + 8));
  const max=Math.round(Math.min(width - 40, (hasTool ? tool.right : stage.right) - 40));
  if (width < 900 || max - min < 64) return {min:0,max:0,spots:[],hidden:true};
  // 앉는 자리: 왼쪽 패널 사이 틈, 장면 안쪽, 장면 오른쪽 틈, 오른쪽 패널 아래.
  const rawSpots=[min,stage.left+stage.width*.35,stage.left+stage.width*.65,stage.right-16,max];
  const spots=[...new Set(rawSpots.map(x=>Math.round(Math.max(min,Math.min(max,x)))))];
  return {min,max,spots,hidden:false};
}

function pagePose(el,pose,dir) {
  setAnimalPose(el.querySelector('.cat-sprite'),pose,dir);
}

function pageMove(el,x,ms) {
  el.style.transition=ms>0 ? `left ${Math.round(ms)}ms linear, opacity 300ms` : 'opacity 300ms';
  el.style.left=x+'px';
}

function pageTick(doc) {
  const c=pageCat, el=c.el;
  if (!el || !el.isConnected || el.hidden || el.classList.contains('is-held')) return;
  const bounds=pageBounds(doc);
  el.classList.toggle('is-off',bounds.hidden);
  if (bounds.hidden) {
    closePageMenu({resumeDelay:0});
    return;
  }
  // 팝업이 열려 있는 동안에는 이동·자세 전환을 모두 멈춘다.
  if (c.menu && c.menu.isConnected) return;
  const viewWidth=doc.defaultView?.innerWidth || 1280;
  if (c.x===null || !Number.isFinite(c.x)) {
    c.x=bounds.spots[0]; c.until=0;
    pageMove(el,c.x,0);
  } else if (c.pose!=='walk' && (c.x<0 || c.x>viewWidth-32)) {
    c.x=Math.round(Math.max(bounds.min,Math.min(bounds.max,c.x)));
    pageMove(el,c.x,0);
  }
  const now=performance.now();
  el.classList.toggle('has-glyph',Boolean(el.dataset.glyph) && (STICKY_MOODS.has(c.mood) || now<c.glyphUntil));
  const still=doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (still || now<c.until) return;
  if (c.mood==='battle') {
    const readyPose=c.pose==='pounce' ? 'crouch' : (Math.random()<.28 ? 'pounce' : 'crouch');
    c.pose=readyPose;
    c.until=now+(readyPose==='pounce' ? 900 : 2800)+Math.random()*1600;
    pagePose(el,readyPose,c.dir===2 ? 2 : 6);
    return;
  }
  if (c.mode!=='roam') {
    // 그 자리에 머문다. 걷지 않는다.
    const [pose,dir]=stayPose(c,now);
    c.pose=pose==='sleep' ? 'sleep' : 'sit';
    pagePose(el,pose,dir);
    return;
  }
  // 대부분 앉아서 두리번거리고, 가끔 몇 걸음 걷거나 틈 자리로 천천히 옮긴다. 아주 가끔 기지개처럼 웅크렸다 뛴다.
  if (c.pose==='walk' || c.pose==='pounce') {
    c.pose='sit'; c.until=now+6000+Math.random()*9000;
    pagePose(el,c.mood==='door' ? 'crouch' : 'sit',c.mood==='door' ? 6 : [0,1,7][Math.floor(Math.random()*3)]);
    return;
  }
  const roll=Math.random();
  if (roll<.45) {
    // 앉아서 두리번거리거나 몸단장(강아지는 헥헥)하거나, 가끔 엎드려 존다.
    const rest=roll<.08 ? 'sleep' : roll<.2 ? 'look' : 'sit';
    c.until=now+(rest==='sleep' ? 9000 : 4000)+Math.random()*6000;
    pagePose(el,rest,[0,1,7,2,6][Math.floor(Math.random()*5)]);
    return;
  }
  if (roll<.53) {
    c.pose='pounce'; c.until=now+900;
    pagePose(el,'pounce',c.dir===2 ? 2 : 6);
    return;
  }
  let target;
  if (roll<.85) {
    const dist=40+Math.random()*120;
    let sign=Math.random()<.5 ? -1 : 1;
    if (c.x<=bounds.min+16) sign=1;
    else if (c.x>=bounds.max-16) sign=-1;
    target=Math.round(Math.max(bounds.min,Math.min(bounds.max,c.x+dist*sign)));
  } else {
    const options=bounds.spots.filter(x=>Math.abs(x-c.x)>40);
    target=options[Math.floor(Math.random()*options.length)] ?? c.x;
  }
  if (Math.abs(target-c.x)<12) { c.until=now+3000; return; }
  const dur=Math.abs(target-c.x)/34*1000;
  c.dir=target<c.x ? 2 : 6;
  c.pose='walk'; c.until=now+dur;
  pagePose(el,'walk',c.dir);
  pageMove(el,target,dur);
  c.x=target;
}

// 고양이를 끌어 옮긴다. 들어 올리면 버둥거리고, 놓으면 바닥으로 떨어져 그 자리에 한동안 앉아 있는다.
// 끌지 않고 누르기만 하면 운다.
function bindPageCatDrag(el,doc) {
  const sprite=el.querySelector('.cat-sprite');
  const view=doc.defaultView;
  let drag=null;
  sprite.addEventListener('pointerdown',event=>{
    if (event.button!==0) return;
    const rect=el.getBoundingClientRect();
    drag={id:event.pointerId,dx:event.clientX-rect.left,dy:event.clientY-rect.top,x0:event.clientX,y0:event.clientY,moved:false};
    sprite.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  });
  sprite.addEventListener('pointermove',event=>{
    if (!drag || event.pointerId!==drag.id) return;
    if (!drag.moved && Math.hypot(event.clientX-drag.x0,event.clientY-drag.y0)<5) return;
    if (!drag.moved) {
      drag.moved=true;
      closePageMenu();
      el.classList.add('is-held');
      el.style.transition='none';
      pageCat.pose='held';
      pagePose(el,'pounce',pageCat.dir===2 ? 2 : 6);
    }
    const width=view.innerWidth, height=view.innerHeight;
    const left=Math.max(0,Math.min(width-32,event.clientX-drag.dx));
    const bottom=Math.max(0,Math.min(height-80,height-(event.clientY-drag.dy)-32));
    el.style.left=left+'px';
    el.style.bottom=bottom+'px';
  });
  const end=event=>{
    if (!drag || event.pointerId!==drag.id) return;
    const moved=drag.moved;
    drag=null;
    el.classList.remove('is-held');
    if (!moved) {
      // 쓰다듬기: 울고 하트를 잠깐 띄운다.
      sfx.play(pageCat.species==='dog' ? 'bark' : 'meow');
      el.dataset.glyph='♥';
      el.querySelector('.page-cat-bubble').textContent='♥';
      pageCat.glyphUntil=performance.now()+2500;
      pageCat.mood='';
      // 누르면 메뉴를 연다. 열려 있으면 닫는다.
      if (pageCat.menu) closePageMenu();
      else openPageMenu(doc);
      return;
    }
    const left=parseFloat(el.style.left) || 0;
    el.style.transition='bottom 280ms cubic-bezier(.5,0,1,1), opacity 300ms';
    el.style.bottom='0px';
    pageCat.x=Math.round(left);
    pageCat.pose='sit';
    pageCat.until=performance.now()+20000;
    setTimeout(()=>{ if (pageCat.pose==='sit') pagePose(el,'sit',0); },280);
  };
  sprite.addEventListener('pointerup',end);
  sprite.addEventListener('pointercancel',end);
  // 우클릭도 왼쪽 클릭과 같은 메뉴를 연다(방으로 보내기는 메뉴 안에 있다).
  sprite.addEventListener('contextmenu',event=>{
    event.preventDefault();
    if (pageCat.menu) closePageMenu();
    else openPageMenu(doc);
  });
}

// 화면을 그릴 때마다 부른다. 동행 고양이가 없거나 플레이 화면이 아니면 숨긴다.
export function syncPageCat(state,doc=globalThis.document) {
  if (!doc) return;
  const mood=state ? catSceneMood(state) : null;
  const c=pageCat;
  if (!mood) {
    if (c.el) c.el.hidden=true;
    if (c.timer) { clearInterval(c.timer); c.timer=null; }
    closePageMenu({resumeDelay:0});
    return;
  }
  if (!c.el || !c.el.isConnected) {
    c.el=doc.createElement('div');
    c.el.id='page-cat';
    c.el.setAttribute('aria-hidden','true');
    c.el.dataset.bubble=PAGE_CAT_BUBBLE;
    c.el.innerHTML='<span class="page-cat-bubble"></span><span class="cat-sprite is-sit"></span>';
    doc.body.appendChild(c.el);
    c.x=null;
    bindPageCatDrag(c.el,doc);
  }
  const el=c.el;
  el.hidden=false;
  c.name=mood.name;
  if (c.sheet!==mood.sheet) {
    if (c.sheet) { c.mode='roam'; closePageMenu(); }
    c.sheet=mood.sheet;
    c.species=mood.species || 'cat';
    const sprite=el.querySelector('.cat-sprite');
    sprite.style.setProperty('--cat-size','32px');
    setAnimalSheet(sprite,mood.sheet);
    pagePose(el,'sit',0);
  }
  const key=mood.mood+':'+(state.log?.length ?? 0);
  if (key!==c.moodKey) {
    const fresh=mood.mood!==c.mood || !STICKY_MOODS.has(mood.mood);
    c.moodKey=key; c.mood=mood.mood;
    const glyph=PAGE_GLYPH[mood.mood] || '';
    el.dataset.mood=mood.mood;
    el.dataset.glyph=glyph;
    el.querySelector('.page-cat-bubble').textContent=glyph;
    if (fresh && glyph) c.glyphUntil=performance.now()+5000;
    // 반응이 생기면 그 자리에서 바로 자세를 바꾼다(메뉴가 열려 있으면 동작을 멈춘 채 유지).
    if (!c.menu || !c.menu.isConnected) {
      if (mood.mood==='victory') { c.pose='pounce'; c.until=performance.now()+1200; pagePose(el,'pounce',6); }
      else if (mood.mood==='door' || mood.mood==='battle') { c.pose='crouch'; c.until=performance.now()+(mood.mood==='battle' ? 2400 : 6000); pagePose(el,'crouch',6); }
      else if (['travel','arrive','talent'].includes(mood.mood)) c.until=0;
    }
  }
  if (!c.timer) c.timer=setInterval(()=>pageTick(doc),300);
  pageTick(doc);
}
