import {escapeHTML as h} from './shared.js';
import {manaSlots,usesManaSlots} from '../game/mana-slots.js';

export function manaSlotPips(slots) {
  if(slots.maximum>24) return `<span class="mana-slot-overflow" aria-hidden="true"><i style="width:${100*slots.filled/slots.maximum}%"></i></span>`;
  return `<span class="mana-slot-pips" aria-hidden="true">${Array.from({length:slots.maximum},(_,i)=>{
    const fill=Math.max(0,Math.min(1,slots.filled-i));
    return `<span class="mana-slot${fill===1?' is-full':fill>0?' is-partial':''}"><i style="width:${(fill*100).toFixed(1)}%"></i></span>`;
  }).join('')}</span>`;
}

export function manaSlotMeter(state,{className=''}={}) {
  if(!usesManaSlots(state)) return '';
  const slots=manaSlots(state);
  const hint='기본 3칸 · 최대 MP 25마다 1칸 추가. 스킬 1~3칸 · 방어로 1칸 회복. 현재 MP '+slots.mp+'/'+slots.maxMp+'. 일부 회복한 마나도 남아 있어.';
  return `<div class="mana-slot-meter${className?' '+h(className):''}" data-tone="mp" title="${h(hint)}" role="img" aria-label="마나 ${slots.current}/${slots.maximum}칸, MP ${slots.mp}/${slots.maxMp}">
    <div class="mana-slot-heading${className==='d3-meter' ? ' d3-meter-row' : className==='cb-meter' ? ' cb-meter-top' : ''}"><span>마나</span><span><b>${slots.current}</b><i> / ${slots.maximum}칸</i></span></div>
    ${manaSlotPips(slots)}
  </div>`;
}
