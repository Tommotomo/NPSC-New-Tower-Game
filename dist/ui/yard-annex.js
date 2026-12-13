// 수첩의 방. 게임의 552×336 맵과 기존 배우·반려동물 모션을 사용한다.
import {escapeHTML as h} from './shared.js';
import {catSprite} from './cats.js';
import {catRoster} from '../game/cats.js';
import {kitchenIconPath} from '../game/kitchen-data.js';

const ART = './assets/yard/';

// 방을 열 때마다 보유 고양이(없으면 강아지) 중 한 마리를 무작위로 골라 방석에 눕힌다.
let annexPetPick = {slot:null, id:null, lastId:null};
export function resetAnnexPetPreview() {
  annexPetPick = {slot:null, id:null, lastId:annexPetPick.id || annexPetPick.lastId};
}
function pickAnnexPet(state, fallbackPet) {
  const owned=catRoster(state).filter(r=>r.owned);
  if (!owned.length) return fallbackPet || null;
  const cats=owned.filter(r=>r.species==='cat');
  const pool=cats.length ? cats : owned;
  const slot=state?.id ?? '';
  if (annexPetPick.slot===slot && annexPetPick.id) {
    const kept=pool.find(p=>p.id===annexPetPick.id);
    if (kept) return kept;
  }
  const choices=pool.length > 1 && annexPetPick.lastId
    ? pool.filter(p=>p.id!==annexPetPick.lastId)
    : pool;
  const picked=choices[Math.floor(Math.random()*choices.length)] || pool[0];
  annexPetPick={slot, id:picked.id, lastId:picked.id};
  return picked;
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

  const pet=pickAnnexPet(state, view.pet);
  const petHtml=pet && !preview
    ? `<button type="button" class="annex-pet yard-duty-cat" data-act="annex-pet" data-pet-id="${h(pet.id)}" data-duty="annex" style="left:458px;top:178px" title="${h(pet.name+' 쓰다듬기')}" aria-label="${h(pet.name+' 쓰다듬기')}">${catSprite(pet.sheet,{size:32,pose:'sleep',dir:0})}</button>`
    : '';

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
