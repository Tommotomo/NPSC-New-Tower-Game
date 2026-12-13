// 수첩의 방. 게임의 552×336 맵과 기존 배우·반려동물 모션을 사용한다.
import {escapeHTML as h} from './shared.js';
import {catSprite,setAnimalPose} from './cats.js';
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

// 발끝 좌표. 찻상과 소파 사이의 세로 통로에서만 위아래 길을 오간다.
const dogSpots=[
  {x:264,y:270,next:[1,2,3]}, {x:264,y:154,next:[0,4]},
  {x:128,y:270,next:[0]}, {x:423,y:286,next:[0]}, {x:104,y:152,next:[1]},
];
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
    const {x,y,pose,dir}=species==='dog' ? dogWalk : {x:474,y:210,pose:'sleep',dir:0};
    return `<button type="button" class="annex-pet yard-duty-cat" data-act="annex-pet" data-pet-id="${h(pet.id)}" data-pet-species="${species}" data-duty="annex" style="left:${Math.round(x)-16}px;top:${Math.round(y)-32}px" title="${h(pet.name+' 쓰다듬기')}" aria-label="${h(pet.name+' 쓰다듬기')}">${catSprite(pet.sheet,{size:32,pose,dir})}</button>`;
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
    const left=Math.round(m.x)-16+'px',top=Math.round(m.y)-32+'px';
    if (el.style.left!==left) el.style.left=left;
    if (el.style.top!==top) el.style.top=top;
  }
  if (pose!==m.pose || dir!==m.dir) setAnimalPose(el.querySelector('.cat-sprite'),m.pose,m.dir);
}

// 좌표는 수첩 시안의 소품 하단 중앙. 저장된 슬롯 키는 바꾸지 않는다.
const positions={table:[161,212],window:[90,86],shelf:[415,45],audio:[99,300],wall:[320,65],rug:[388,266]};
export function annexStage(state, view, {decorMode, slot:activeSlot}, preview=false) {
  const slots=view.slots.map(s=>({...s,x:positions[s.id][0],y:positions[s.id][1]}));
  // 배경 1×(24×24px) 픽셀 소품 또는 탁자 위 주방 요리 아이콘
  const propsHtml=slots.map(slot=>{
    if (slot.locked || !slot.itemId) return '';
    if (slot.prop) {
      return `<img class="annex-prop${slot.shadow ? ' has-shadow' : ''}" src="${ART}annex-decor/${h(slot.prop.file)}" width="24" height="24" style="left:${slot.x-12}px;top:${slot.y-24}px" alt="${h(slot.prop.name)}" title="${h(slot.label+' · '+slot.prop.name)}" draggable="false">`;
    }
    if (slot.dish) {
      return `<img class="annex-prop is-dish" src="${h(kitchenIconPath(slot.dish.icon))}" width="24" height="24" style="left:${slot.x-12}px;top:${slot.y-24}px" alt="${h(slot.itemName)}" title="${h(slot.label+' · '+slot.itemName)}" draggable="false">`;
    }
    return '';
  }).join('');

  // 스프라이트가 없는 동거인/연인만 이름 말풍선으로 표시 (29명 NPC는 yard-people.js가 직접 이동·상호작용)
  const partnerBubbleHtml=view.companion && !view.companion.sprite
    ? `<span class="gate-bubble annex-name-bubble" style="left:380px;top:186px" aria-label="${h(view.companion.name)}"><span class="gate-bubble-name">${h(view.companion.name)}</span>${view.companion.isRomantic ? '<span class="gate-bubble-heart" aria-hidden="true">♥</span>' : ''}</span>`
    : '';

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
    <div class="${preview?'room-preview':'cat-nest-stage'} annex-stage" role="group" aria-label="${h(view.roomLabel+' · '+view.tod.title)}" data-annex-partner="${h(view.companion?.name || '')}" style="background-image:url('${ART}${h(view.tod.file)}')">
    ${themed?`<span class="annex-theme-veil" style="backdrop-filter:${h(view.theme.filter)}" aria-hidden="true"></span>`:''}
    ${view.milestones.some(m=>m.day===view.dday) || view.feastDoneToday ? '<img class="annex-garland" src="./assets/diary/garland.svg" alt="">' : ''}
    ${propsHtml}${controls}${partnerBubbleHtml}${petHtml}</div></div>`;
}
