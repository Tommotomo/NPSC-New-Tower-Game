// 수첩의 방. 게임의 552×336 맵과 기존 배우·반려동물 모션을 사용한다.
import {escapeHTML as h} from './shared.js';
import {catSprite,setAnimalPose} from './animal-sprite.js';
import {catRoster} from '../game/cats.js';
import {kitchenIconPath} from '../game/kitchen-data.js';

const ART = './assets/yard/';

// 방을 다시 열 때만 종별로 한 마리씩 골라 둔다. 수첩을 다시 그려도 산책 위치를 유지한다.
let pets={slot:null,cat:null,dog:null}, lastPets={}, dogWalk=null;
export function resetAnnexPetPreview() {
  if (pets.slot!==null) lastPets=pets;
  pets={slot:null,cat:null,dog:null};
  dogWalk=null;
}

// 발끝 좌표(12월 18일 새 맵). 식탁과 소파 사이 세로 통로를 축으로 위아래 · 좌우 길을 오간다.
// 0 통로 아래 · 1 통로 위 · 2 식탁 아래 · 3 러그 · 4 장작 앞 · 5 침대 발치 오른쪽 · 6 창빛 앞 · 7 협탁 앞(침대 아래 틈 입구)
const dogSpots=[
  {x:300,y:276,next:[1,2,3]}, {x:300,y:164,next:[0,4,7]},
  {x:170,y:276,next:[0]}, {x:420,y:288,next:[0]}, {x:240,y:150,next:[1,6]},
  {x:476,y:178,next:[7]}, {x:90,y:150,next:[4]}, {x:340,y:178,next:[1,5]},
];
// 고양이는 멍냥이 방석 위에서 잔다(발끝).
export const ANNEX_CAT_BED=Object.freeze({x:493,y:246});
export function annexVisitPets(state) {
  const slot=state.id ?? '';
  if (pets.slot!==slot) {
    resetAnnexPetPreview();
    pets.slot=slot;
  }
  const owned=catRoster(state).filter(row=>row.owned);
  return ['cat','dog'].map(species=>{
    const pool=owned.filter(p=>p.species===species);
    const choices=pool.length>1 && lastPets.slot===slot ? pool.filter(p=>p.id!==lastPets[species]) : pool;
    const pet=pool.find(p=>p.id===pets[species]) || (choices.length ? choices[Math.floor(Math.random()*choices.length)] : null);
    if (species==='dog' && pets.dog!==pet?.id) {
      dogWalk=pet ? {x:dogSpots[0].x,y:dogSpots[0].y,at:0,target:null,wait:1100,pose:'sit',dir:0} : null;
    }
    pets[species]=pet?.id;
    return pet;
  }).filter(Boolean);
}

function roomPets(animals) {
  return animals.map(pet=>{
    const {species}=pet;
    const {x,y,pose,dir}=species==='dog' ? dogWalk : {...ANNEX_CAT_BED,pose:'sleep',dir:0};
    const depth=Math.round(y);
    return `<button type="button" class="annex-pet yard-duty-cat" data-act="annex-pet" data-pet-id="${h(pet.id)}" data-pet-species="${species}" data-duty="annex" style="left:${Math.round(x)-16}px;top:${depth-32}px;z-index:${depth}" title="${h(pet.name+' 쓰다듬기')}" aria-label="${h(pet.name+' 쓰다듬기')}">${catSprite(pet.sheet,{size:32,pose,dir})}</button>`;
  }).join('');
}

export function tickAnnexDog(stage,elapsed,now,still,rand=Math.random) {
  const m=dogWalk;
  if (!m) return;
  const el=stage.querySelector('.annex-pet[data-pet-species="dog"]');
  if (!el || el.dataset.petId!==pets.dog || now<Number(el.dataset.petHold || 0)) return;
  const pose=m.pose,dir=m.dir;
  if (still) {
    if (m.pose!=='walk') return;
    m.pose='sit';
  } else {
    if (m.target===null) {
      m.wait-=elapsed;
      if (m.wait>0) return;
      const {next}=dogSpots[m.at];
      m.target=next[Math.floor(rand()*next.length)];
    }
    const to=dogSpots[m.target],dx=to.x-m.x,dy=to.y-m.y;
    const dist=Math.hypot(dx,dy),step=26*elapsed/1000;
    if (dist<=step) {
      m.x=to.x; m.y=to.y; m.at=m.target; m.target=null;
      m.wait=1800+rand()*2600;
      m.pose=rand()<.6 ? 'look' : 'sit';
    } else {
      m.x+=dx/dist*step; m.y+=dy/dist*step;
      m.pose='walk';
      m.dir=Math.abs(dy)>Math.abs(dx) ? (dy>0 ? 0 : 4) : (dx>0 ? 6 : 2);
    }
    const depth=Math.round(m.y);
    const left=Math.round(m.x)-16+'px',top=depth-32+'px',zIndex=String(depth);
    if (el.style.left!==left) el.style.left=left;
    if (el.style.top!==top) el.style.top=top;
    if (el.style.zIndex!==zIndex) el.style.zIndex=zIndex;
  }
  if (pose!==m.pose || dir!==m.dir) setAnimalPose(el.querySelector('.cat-sprite'),m.pose,m.dir);
}

// 소품 자리(하단 중앙)는 ANNEX_SLOTS의 x · y 한 곳에서 읽는다(12월 18일 새 맵에 맞춤).
const ANNEX_DISH_SIZE = 36;
export function annexStage(state, view, {decorMode, slot:activeSlot}, preview=false) {
  const slots=view.slots;
  // 배경 1×(24×24px) 픽셀 소품 또는 탁자 위 주방 요리 아이콘(원본 36×36px 1× 정수배)
  const propsHtml=slots.map(slot=>{
    if (slot.locked || !slot.itemId) return '';
    if (slot.prop) {
      return `<img class="annex-prop${slot.shadow ? ' has-shadow' : ''}" src="${ART}annex-decor/${h(slot.prop.file)}" width="24" height="24" style="left:${slot.x-12}px;top:${slot.y-24}px" alt="${h(slot.prop.name)}" title="${h(slot.label+' · '+slot.prop.name)}" draggable="false">`;
    }
    if (slot.dish) {
      // 탁자 윗면(y 174~218) 세로 중앙(196)에 맞춘다(slot.y 206 기준 top 178).
      return `<img class="annex-prop is-dish" src="${h(kitchenIconPath(slot.dish.icon))}" width="${ANNEX_DISH_SIZE}" height="${ANNEX_DISH_SIZE}" style="left:${slot.x-ANNEX_DISH_SIZE/2}px;top:${slot.y-28}px" alt="${h(slot.itemName)}" title="${h(slot.label+' · '+slot.itemName)}" draggable="false">`;
    }
    return '';
  }).join('');

  // 동거인 · 연인의 이름 말풍선은 yard-people.js가 그 사람의 머리 위에 붙여 함께 움직인다(그림이 없으면 흰 기본 틀로 세운다).

  const petHtml=preview ? '' : roomPets(view.roomPets || annexVisitPets(state));

  const controls=preview ? '' : slots.map(slot=>{
    const label=slot.short+' · '+(slot.locked ? slot.hint : slot.itemName || '소품 놓기');
    const at=`style="left:${slot.x}px;top:${slot.y-12}px"`;
    if (decorMode) return `<button type="button" class="room-pin" data-act="annex-slot" data-id="${slot.id}" ${at} aria-pressed="${activeSlot===slot.id}" title="${h(label)}" aria-label="${h(label)}">${slot.locked?'·':'+'}</button>`;
    if (slot.id==='audio' && slot.itemId==='bell-horn-mini') return `<button type="button" class="room-hit" data-act="annex-bgm" ${at} aria-label="축음기 다음 곡" title="축음기 다음 곡"></button>`;
    if (slot.id==='table') return `<button type="button" class="room-hit is-table" data-act="annex-dining" ${at} aria-label="오늘의 식탁" title="오늘의 식탁"></button>`;
    return '';
  }).join('');
  const themed=view.theme?.filter && view.theme.filter!=='none';
  return `<div class="pixel">
    <div class="${preview?'room-preview':'cat-nest-stage'} annex-stage" role="group" aria-label="${h(view.roomLabel+' · '+view.tod.title)}" data-annex-partner="${h(view.companion?.name || '')}" data-annex-romantic="${view.companion?.isRomantic ? 1 : 0}" style="background-image:url('${ART}${h(view.tod.file)}')">
    ${themed?`<span class="annex-theme-veil" style="backdrop-filter:${h(view.theme.filter)}" aria-hidden="true"></span>`:''}
    ${view.milestones.some(m=>m.day===view.dday) || view.feastDoneToday ? '<img class="annex-garland" src="./assets/diary/garland.svg" alt="">' : ''}
    ${propsHtml}${controls}${petHtml}</div></div>`;
}
