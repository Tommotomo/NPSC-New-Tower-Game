// 안채 「의상실」 2단계: 마네킹(내 장비 묶음)과 동료 장비 일괄 관리.
// 마네킹은 장비를 따로 보관하지 않고 아이템 id만 기억한다. 갈아입힐 때 가방에 남은 여분만 쓰므로
// 아이템 수(가방 + 내 장착 + 동료 장착)는 하나도 늘거나 줄지 않는다.
// 창 행동은 턴 · 게임 시간 · 모델 호출 0. 탑 안 · 장면 진행 중 · 교전 중에는 막힌다(yardBlock).
import {
  WARDROBE_LINK_LOOK_AT,WARDROBE_MANNEQUIN_BASE,WARDROBE_MANNEQUIN_MAX,WARDROBE_MANNEQUIN_NAMES,WARDROBE_MANNEQUIN_NAME_MAX,
  WARDROBE_MANNEQUIN_UPGRADES,WARDROBE_OUTFITS,WARDROBE_PARTS,wardrobeOutfitById,
} from './wardrobe-data.js';
import {MANNEQUIN_SLOTS,normalizeLook} from './wardrobe-state.js';
import {wardrobeState,wardrobeUnlocked} from './wardrobe.js';
import {yardBlock} from './yard.js';
import {hasYardUpgrade} from './yard-upgrades-data.js';
import {
  EQUIPMENT_SLOTS,cleanupCompanionEquipped,equippedSlots,equipmentHolders,slotKind,slotLabel,totalEquippedCount,
} from './equipment.js';
import {changeCompanionEquipment,companionEquipmentRoster} from './companion-equipment.js';
import {equippedMapStatBonus} from './gear-stats.js';
import {STAT_FIELDS} from './stat-fields.js';
import {travellingParty} from './party.js';
import {clampCompanionHealth} from './party-health.js';
import {fieldView} from './field-kit.js';
import {getJobView} from './job-system.js';

const careerWeapon = state=>state?.career && state?.player?.sheet ? getJobView(state)?.equippedWeapon || null : null;

function gearContext(state) {
  const {bag}=fieldView(state);
  const weapon=careerWeapon(state);
  const view=equippedSlots(state,bag,weapon);
  return {bag,weapon,view,fallbackId:view[0]?.playerFallbackId || null};
}

function guard(state) {
  const block=yardBlock(state);
  if (block) throw new Error(block);
}

// 장비가 바뀌면 현장 창(가방 · 상점)의 리비전을 올려 낡은 창에서 누른 행동을 막는다.
const bump = state=>{ if (Number.isSafeInteger(state.field?.revision)) state.field.revision+=1; };

// ------------------------------------------------------------------ 마네킹

export function mannequinCount(state) {
  return Math.min(WARDROBE_MANNEQUIN_MAX,WARDROBE_MANNEQUIN_BASE+WARDROBE_MANNEQUIN_UPGRADES.filter(id=>hasYardUpgrade(state,id)).length);
}

export function wardrobeCollected(state) {
  return WARDROBE_OUTFITS.filter(item=>wardrobeUnlocked(state,item.id)).length;
}
export const linkLookOpen = state=>wardrobeCollected(state)>=WARDROBE_LINK_LOOK_AT;

// 저장된 마네킹을 기수만큼 채워 돌려준다(빈 자리는 null).
export function mannequins(state) {
  const saved=wardrobeState(state).mannequins || [];
  return Array.from({length:mannequinCount(state)},(_,i)=>saved[i] || null);
}

function writeMannequin(state,index,value) {
  const yard=state.tower.yard;
  const worn=wardrobeState(state);
  const list=Array.from({length:Math.max(index+1,(worn.mannequins || []).length)},(_,i)=>(worn.mannequins || [])[i] || null);
  list[index]=value;
  while (list.length && list[list.length-1]===null) list.pop();
  const next={...worn};
  if (list.length) next.mannequins=list; else delete next.mannequins;
  yard.wardrobe=next;
}

function checkIndex(state,index) {
  const i=Number(index);
  if (!Number.isInteger(i) || i<0 || i>=mannequinCount(state)) throw new Error('없는 마네킹 자리야.');
  return i;
}

const cleanName = (name,fallback)=>{
  const text=String(name ?? '').replace(/\s+/gu,' ').trim();
  return [...(text || fallback)].slice(0,WARDROBE_MANNEQUIN_NAME_MAX).join('');
};

function lookForMannequin(state) {
  const worn=wardrobeState(state);
  if (!worn.on) return null;
  const look=normalizeLook(worn);
  return {hat:look.hat,top:look.top,bottom:look.bottom,dye:look.dye,hatOff:look.hatOff,...(look.own ? {own:true} : look.copy ? {copy:look.copy} : {})};
}

// 지금 내 장비 다섯 칸(과 고르면 지금 차림)을 마네킹에 덮어쓴다.
export function recordMannequin(state,index,{name,withLook=false}={}) {
  guard(state);
  const i=checkIndex(state,index);
  const {view}=gearContext(state);
  const slots={};
  for (const slot of view) slots[slot.id]=slot.item?.id || null;
  const prev=mannequins(state)[i];
  const look=withLook ? lookForMannequin(state) : prev?.look || null;
  writeMannequin(state,i,{name:cleanName(name ?? prev?.name,WARDROBE_MANNEQUIN_NAMES[i]),slots,look});
  const worn=Object.values(slots).filter(Boolean).length;
  return `마네킹 ${i+1} 「${mannequins(state)[i].name}」에 지금 장비 ${worn}점을 걸었다${withLook && look ? ' · 지금 차림도 함께 기억' : ''}.`;
}

export function renameMannequin(state,index,name) {
  guard(state);
  const i=checkIndex(state,index);
  const m=mannequins(state)[i];
  if (!m) throw new Error('먼저 장비를 걸어 둬야 이름을 붙일 수 있어.');
  writeMannequin(state,i,{...m,name:cleanName(name,m.name)});
  return `마네킹 ${i+1}의 이름을 「${mannequins(state)[i].name}」(으)로 바꿨다.`;
}

export function clearMannequin(state,index) {
  guard(state);
  const i=checkIndex(state,index);
  if (!mannequins(state)[i]) throw new Error('이미 비어 있는 마네킹이야.');
  writeMannequin(state,i,null);
  return `마네킹 ${i+1}을(를) 비웠다. 장비는 그대로 가방에 있다.`;
}

export function clearMannequinLook(state,index) {
  guard(state);
  const i=checkIndex(state,index);
  const m=mannequins(state)[i];
  if (!m?.look) throw new Error('연결된 차림이 없어.');
  writeMannequin(state,i,{...m,look:null});
  return `마네킹 ${i+1}의 연결 차림을 뗐다.`;
}

function companionHolders(state,id) {
  return equipmentHolders(state,id).filter(h=>h.owner);
}

// 마네킹대로 갈아입힌다. 실제로 state를 바꾸고, 칸마다 무슨 일이 있었는지 돌려준다.
function applyInto(state,m,{reclaim=false}={}) {
  const {bag,view}=gearContext(state);
  const current=Object.fromEntries(view.map(slot=>[slot.id,slot.item?.id || null]));
  state.field.equipped={...current};          // 직업 기본 무기를 실제 칸으로 옮겨 계산을 단순하게 한다.
  const wanted=MANNEQUIN_SLOTS.filter(slot=>Object.hasOwn(m.slots,slot));
  for (const slot of wanted) state.field.equipped[slot]=null;
  const rows=[];
  const party=new Set(travellingParty(state));
  const canHold=(slot,id)=>{
    if (!id) return true;
    const item=bag.find(entry=>entry.id===id && entry.wearSlot===slotKind(slot));
    if (!item) return false;
    if (slotKind(slot)==='stone' && Object.entries(state.field.equipped).some(([other,worn])=>other!==slot && slotKind(other)==='stone' && worn===id)) return false;
    return totalEquippedCount(state,id)<item.quantity;
  };
  for (const slot of wanted) {
    const id=m.slots[slot];
    const before=current[slot];
    const row={slot,label:slotLabel(slot),id,before,status:'same',from:''};
    if (!id) {
      row.status=before ? 'cleared' : 'same';
      rows.push(row);
      continue;
    }
    const item=bag.find(entry=>entry.id===id && entry.wearSlot===slotKind(slot));
    if (!item) {
      if (canHold(slot,before)) state.field.equipped[slot]=before;
      row.status='missing';
      rows.push(row);
      continue;
    }
    if (canHold(slot,id)) {
      state.field.equipped[slot]=id;
      row.status=before===id ? 'same' : 'worn';
      rows.push(row);
      continue;
    }
    const holders=companionHolders(state,id);
    if (reclaim && holders.length) {
      const pick=holders.find(h=>!party.has(h.owner)) || holders[0];
      delete state.field.companionEquipped[pick.owner][pick.slot];
      cleanupCompanionEquipped(state);
      state.field.equipped[slot]=id;
      row.status='reclaimed';
      row.from=pick.owner;
      rows.push(row);
      continue;
    }
    if (canHold(slot,before)) state.field.equipped[slot]=before;
    row.status=holders.length ? 'busy' : 'missing';
    row.from=holders[0]?.owner || '';
    rows.push(row);
  }
  if (state.field.equipped.weapon && state.career) {
    const career=getJobView(state);
    if (career?.activeWeaponSlot) state.career.weaponSlot=career.activeWeaponSlot;
  }
  clampCompanionHealth(state);
  bump(state);
  return rows;
}

const itemName = (bag,id)=>bag.find(entry=>entry.id===id)?.name || '';

// 마네킹 카드에 보여 줄 미리보기: 칸마다 상태와 능력치 변화. state는 바꾸지 않는다.
export function mannequinPreview(state,index,{reclaim=false}={}) {
  const i=checkIndex(state,index);
  const m=mannequins(state)[i];
  const {bag,view}=gearContext(state);
  const current=Object.fromEntries(view.map(slot=>[slot.id,slot.item?.id || null]));
  if (!m) return {index:i,empty:true,slots:[],stats:[],current};
  const probe=structuredClone(state);
  let rows=[];
  try { rows=applyInto(probe,m,{reclaim}); } catch { rows=[]; }
  const after=probe.field.equipped || {};
  const stats=STAT_FIELDS.map(({key,label})=>{
    const delta=equippedMapStatBonus(probe,after,key)-equippedMapStatBonus(state,current,key);
    return {key,label,delta};
  });
  const slots=EQUIPMENT_SLOTS.map(([slot,label])=>{
    const row=rows.find(r=>r.slot===slot);
    const id=Object.hasOwn(m.slots,slot) ? m.slots[slot] : undefined;
    const holders=id ? companionHolders(state,id) : [];
    return {
      slot,label,
      id:id ?? null,
      recorded:id!==undefined,
      name:id ? itemName(bag,id) || '(가방에 없음)' : '',
      status:row?.status || 'unrecorded',
      holder:holders[0]?.owner || row?.from || '',
      currentName:current[slot] ? itemName(bag,current[slot]) : '',
    };
  });
  const busy=slots.some(slot=>slot.status==='busy');
  return {index:i,empty:false,name:m.name,look:m.look,slots,stats,busy,current};
}

export function applyMannequin(state,index,{reclaim=false}={}) {
  guard(state);
  const i=checkIndex(state,index);
  const m=mannequins(state)[i];
  if (!m) throw new Error('비어 있는 마네킹이야. 먼저 지금 장비를 걸어 둬.');
  const {bag}=gearContext(state);
  const rows=applyInto(state,m,{reclaim});
  const changed=rows.filter(row=>row.status==='worn' || row.status==='reclaimed' || row.status==='cleared').length;
  const missing=rows.filter(row=>row.status==='missing').map(row=>row.label);
  const busy=rows.filter(row=>row.status==='busy').map(row=>`${row.label}(${row.from} 착용 중)`);
  const back=rows.filter(row=>row.status==='reclaimed').map(row=>`${row.from}의 ${itemName(bag,row.id)}`);
  let lookNote='';
  if (m.look && linkLookOpen(state)) {
    const look=normalizeLook({...wardrobeState(state),...m.look,own:m.look.own===true,copy:m.look.copy || ''});   // 내 옷 차림은 올린 시트가 남아 있을 때만 되살아난다
    if (WARDROBE_PARTS.every(part=>!look[part] || wardrobeUnlocked(state,look[part]))) {
      const {own:_own,copy:_copy,...rest}=wardrobeState(state);
      state.tower.yard.wardrobe={...rest,on:true,hat:look.hat,top:look.top,bottom:look.bottom,dye:look.dye,hatOff:look.hatOff,...(look.own ? {own:true} : look.copy ? {copy:look.copy} : {})};
      lookNote=' · 연결 차림으로도 갈아입음';
    }
  }
  const bits=[`「${m.name}」 장비로 갈아입었다 · ${changed}칸 바뀜`];
  if (back.length) bits.push('회수: '+back.join(', '));
  if (busy.length) bits.push('동료 착용 중이라 그대로: '+busy.join(', '));
  if (missing.length) bits.push('가방에 없어 기존 장비 유지: '+missing.join(', '));
  return bits.join(' · ')+lookNote+'.';
}

// ------------------------------------------------------------------ 동료 장비 일괄 관리표

export function companionGearTable(state) {
  const {bag,weapon,fallbackId}=gearContext(state);
  const party=travellingParty(state);
  const rows=companionEquipmentRoster(state,bag,weapon).map(row=>({
    ...row,
    travellingOrder:party.indexOf(row.name),
    slots:row.slots.map(slot=>({
      ...slot,
      options:slot.candidates.map(item=>{
        const holders=equipmentHolders(state,item.id,{playerFallbackWeaponId:fallbackId});
        const spare=Math.max(0,item.quantity-holders.length);
        const other=holders.find(h=>h.owner && h.owner!==row.name);
        return {id:item.id,name:item.name,spare,holder:spare ? '' : other ? other.owner : holders.some(h=>!h.owner) ? '등반자' : '',worn:slot.item?.id===item.id};
      }).filter(option=>option.worn || option.spare>0 || (option.holder && option.holder!=='등반자')),
    })),
  }));
  rows.sort((a,b)=>{
    const ta=a.travellingOrder<0 ? 99 : a.travellingOrder, tb=b.travellingOrder<0 ? 99 : b.travellingOrder;
    if (ta!==tb) return ta-tb;
    if (a.equippedCount!==b.equippedCount) return b.equippedCount-a.equippedCount;
    return (b.score || 0)-(a.score || 0);
  });
  const idle=rows.filter(row=>!row.travelling && row.equippedCount>0);
  return {rows,idleCount:idle.reduce((sum,row)=>sum+row.equippedCount,0),idlePeople:idle.length};
}

// 동료의 한 칸에 장비를 끼운다. 다른 동료가 끼고 있던 것이면 그 동료에게서 먼저 빼 온다(맞바꾸기).
export function equipCompanionSlot(state,person,slot,id) {
  guard(state);
  const {bag,weapon,fallbackId}=gearContext(state);
  if (!id) {
    const map=state.field.companionEquipped?.[person];
    const worn=map?.[slot];
    if (!worn) throw new Error('그 칸은 이미 비어 있어.');
    const line=changeCompanionEquipment(state,person,bag,weapon,'unequip',worn,slot);
    bump(state);
    return line;
  }
  const item=bag.find(entry=>entry.id===id);
  if (!item) throw new Error('가방에 없는 장비야.');
  let note='';
  const used=totalEquippedCount(state,id,{playerFallbackWeaponId:fallbackId});
  if (used>=item.quantity) {
    const other=equipmentHolders(state,id,{playerFallbackWeaponId:fallbackId}).find(h=>h.owner && h.owner!==person);
    if (!other) throw new Error('가방에 남은 여분이 없어. 등반자가 끼고 있다면 먼저 해제해 줘.');
    delete state.field.companionEquipped[other.owner][other.slot];
    cleanupCompanionEquipped(state);
    note=` (${other.owner}에게서 빼 옴)`;
  }
  const line=changeCompanionEquipment(state,person,bag,weapon,'equip',id,slot)+note;
  bump(state);
  return line;
}

// 지금 동행하지 않는 동료들에게 흩어진 장비를 한꺼번에 가방으로 돌려받는다.
export function reclaimIdleCompanionGear(state) {
  guard(state);
  const party=new Set(travellingParty(state));
  const all=state.field.companionEquipped;
  let count=0, people=0;
  if (all && typeof all==='object') {
    for (const [person,map] of Object.entries(all)) {
      if (party.has(person) || !map) continue;
      const n=Object.values(map).filter(Boolean).length;
      if (!n) continue;
      count+=n; people++;
      delete all[person];
    }
    cleanupCompanionEquipped(state);
  }
  if (!count) throw new Error('동행하지 않는 동료가 끼고 있는 장비가 없어.');
  clampCompanionHealth(state);
  bump(state);
  return `동행하지 않는 동료 ${people}명에게서 장비 ${count}점을 가방으로 돌려받았다.`;
}

export {wardrobeOutfitById};
