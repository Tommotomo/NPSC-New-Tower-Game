import {escapeHTML as h} from './shared.js';
import {renderMoney} from './money.js';
import {fieldView} from '../game/field-kit.js';
import {LAB_WORKBENCHES,labWorkbenchForItem} from '../game/lab-data.js';
import {labBenches,labBlock,labOpen,labProjects,labDoneCount,LAB_RESEARCH_TOTAL} from '../game/yard.js';
import {catDuties} from '../game/cats.js';
import {combatEngaged,usesLegacyCombatRules} from '../game/combat-rules.js';
import {resolveItemIcon} from '../game/icon-db.js';
import {manaRecoveryDescription} from '../game/mana-recovery.js';
import {gearBaseStats} from '../game/gear-base-stats.js';
import {wearSlot} from '../game/equipment.js';
import {TOWER_ZONES} from '../game/tower-db-data.js';
import {GARDEN_CROPS} from '../game/yard-data.js';
import {kitchenDishByItem} from '../game/kitchen-data.js';

const modes={craft:'제작',research:'연구',enhance:'강화'};
const slots={weapon:'무기',armor:'방어구',accessory:'장신구'};
const stats=['STR','DEX','INT','VIT','WIS','LUK'];
const empty='<p class="lab-empty">조건에 맞는 항목이 없어. 검색어나 필터를 바꿔 봐.</p>';
const duration=m=>m>=1440 ? `${Math.floor(m/1440)}일 ${Math.floor(m%1440/60)}시간` : m>=60 ? `${Math.floor(m/60)}시간${m%60 ? ` ${Math.ceil(m%60)}분` : ''}` : `${Math.max(1,Math.ceil(m))}분`;
const art=item=>`<img class="lab-item-icon" src="${h(resolveItemIcon(item))}" width="32" height="32" alt="" draggable="false">`;
const progress=row=>`<progress max="1" value="${row.progress}" aria-label="${h(row.project?.result.name || '연구')} 진행률">${Math.round(row.progress*100)}%</progress>`;
const button=(label,act,id='',attrs='',primary=false)=>`<button type="button" class="cat-btn${primary ? ' is-primary' : ''}" data-act="${act}" data-id="${h(id)}"${attrs}>${h(label)}</button>`;
const disabled=why=>why ? ` disabled title="${h(why)}"` : '';
const projectCraftButton=project=>{
  const dish=kitchenDishByItem.get(project.result.id);
  return dish ? button('주방에서 만들기','lab-kitchen',dish.id,'',true) : button('제작하기','lab-recipe','craft.'+project.id,'',true);
};
const category=item=>slots[item.wearSlot || wearSlot(item)] || item.subcategory || '기타';
const words=(item,extra='')=>`${item.name} ${item.description || ''} ${category(item)} ${extra}`.toLocaleLowerCase('ko').replace(/마력|\bmp\b/gu,'마나');
const matches=(text,search)=>search.trim().toLocaleLowerCase('ko').replace(/마력|\bmp\b/gu,'마나').split(/\s+/u).every(word=>text.includes(word));

export function laboratorySelection(ui={}) {
  const bench=LAB_WORKBENCHES.some(b=>b.id===ui.bench) ? ui.bench : 'medicine';
  const mode=Object.hasOwn(modes,ui.mode) && (ui.mode!=='enhance' || bench==='equipment') ? ui.mode : 'craft';
  return {bench,mode,search:'',kind:'all',filter:'all',zone:'all',pick:null,qty:1,tier:null,page:0,...ui.views?.[bench+':'+mode]};
}
export function changeLaboratorySelection(ui,patch) {
  const current=laboratorySelection(ui);
  const bench=patch.bench || current.bench;
  const mode=patch.mode || (bench!=='equipment' && current.mode==='enhance' ? 'craft' : current.mode);
  const {bench:_,mode:__,...view}=patch;
  return {...ui,bench,mode,views:{...ui.views,[bench+':'+mode]:{...ui.views?.[bench+':'+mode],...view}}};
}

export function laboratoryTarget(state,mode,id) {
  const model=fieldView(state);
  const result=model.recipes.find(row=>row.id===id)?.result;
  const bench=mode==='enhance' ? 'equipment' : labWorkbenchForItem(result);
  const entries=mode==='enhance' ? [...model.enhanceTargets].sort((a,b)=>Number(b.equipped)-Number(a.equipped))
    : model.recipes.filter(row=>labWorkbenchForItem(row.result)===bench);
  return {bench,mode,pick:id,search:'',kind:'all',filter:'all',zone:'all',qty:1,tier:null,page:Math.max(0,Math.floor(entries.findIndex(row=>row.id===id)/20))};
}

export function laboratoryMapZones(state,ui={}) {
  const selected=laboratorySelection(ui).bench,benches=labBenches(state);
  const zones={medicine:[164,150,98,80],equipment:[132,30,104,82],other:[286,150,106,80]};
  return LAB_WORKBENCHES.map(bench=>{
    const task=benches.find(row=>row.bench===bench.id);
    const status=task.project ? task.done ? '연구 완료' : '연구 중' : labOpen(state) ? '비어 있음' : '20층 해금';
    const tone=task.project ? task.done ? 'done' : 'on' : '';
    const label=`${bench.name} · ${status} · ${task.project ? task.project.result.name+(task.done ? '' : ' · '+duration(task.left)+' 남음') : bench.description}`;
    const [x,y,width,height]=zones[bench.id];
    return `<button type="button" class="kx-spot lab-map-spot${selected===bench.id ? ' is-active' : ''}" data-act="lab-bench" data-id="${bench.id}" aria-pressed="${selected===bench.id}" aria-controls="lab-workbench-panel" aria-label="${h(label)}" title="${h(label)}" style="left:${x}px;top:${y}px;width:${width}px;height:${height}px">
      <span class="kx-floor"${tone ? ` data-tone="${tone}"` : ''}><b>${h(bench.name.replace(' 작업대',''))}</b><small>${status}</small></span>
    </button>`;
  }).join('');
}

function benchPanel(state,bench,task) {
  const block=labBlock(state),curious=catDuties(state).curious;
  return `<section class="lab-bench-detail" aria-label="${bench.name} 연구 현황">
    <b>${bench.name} · 연구</b>
    ${task.project ? `<strong>${h(task.project.result.name)}</strong>${progress(task)}<p>${task.done ? '연구 완료 · 제작법 해금' : duration(task.left)+' 남음'}</p>
      ${task.done ? projectCraftButton(task.project)
        : button('연구 취소','yard-research-cancel',bench.id,` data-project="${h(task.project.id)}"${disabled(block)}`)}`
      : `<p>${labOpen(state) ? '이 작업대에서 연구할 과제를 골라 줘.' : '20층을 공략하면 연구할 수 있어. 제작·강화는 지금 이용할 수 있어.'}</p>`}
    ${curious && labOpen(state) ? `<small>${h(curious.name)} · 각 연구 6시간 단축, 최소 6시간</small>` : ''}
  </section>`;
}

function selectControl(key,label,value,options) {
  return `<label class="lab-select"><span>${label}</span><select data-lab-control="${key}" aria-label="${label}">${options.map(([id,name])=>`<option value="${h(id)}"${id===value ? ' selected' : ''}>${h(name)}</option>`).join('')}</select></label>`;
}
function toolbar(sel,entries) {
  const kinds=[...new Set(entries.map(row=>row.kind))];
  const zones=[...new Map(entries.filter(row=>row.zone).map(row=>[row.zone,row.zoneName])).entries()];
  const filters=sel.mode==='research' ? [['all','전체'],['ready','연구 가능'],['done','연구 완료']]
    : sel.mode==='enhance' ? [['all','전체'],['ready','강화 가능'],['equipped','장착 중']] : [['all','전체'],['ready','제작 가능']];
  return `<div class="lab-toolbar"><label class="lab-search"><span class="sr-only">연구실 검색</span><input type="search" data-lab-search value="${h(sel.search)}" placeholder="이름·재료·효과 검색" aria-label="연구실 검색"></label>
    <div class="lab-filters">${selectControl('filter','상태',sel.filter,filters)}${selectControl('kind','종류',sel.kind,[['all','모든 종류'],...kinds.map(kind=>[kind,kind])])}
    ${sel.mode==='research' && zones.length ? selectControl('zone','구역',sel.zone,[['all','모든 구역'],...zones]) : ''}</div></div>`;
}

function craftDetail(state,model,row,sel,block) {
  const recipe=row.source,qty=Math.max(1,Math.min(recipe.maxCraftable || 1,Number(sel.qty)||1));
  const bonus=recipe.bonusActive ? Math.min(qty,recipe.craftBonusRemaining) : 0;
  const reason=block || recipe.blocked;
  const ingredients=recipe.ingredients.map(ing=>{
    const source=ing.owned<ing.qty*qty ? ingredientSource(model,ing.ids) : '';
    return `<li data-ok="${ing.owned>=ing.qty*qty}"><span>${h(ing.label)}${source ? `<small class="lab-ingredient-source">입수 · ${h(source)}</small>` : ''}</span><b>${ing.owned} / ${ing.qty*qty}</b></li>`;
  }).join('');
  return `<ul class="lab-materials" aria-label="제작 재료 · 보유 / 필요">${ingredients}</ul>
    <div class="lab-quantity" role="group" aria-label="제작 수량">
      ${button('1개','lab-quantity','1')}${button('5개','lab-quantity','5',disabled(recipe.maxCraftable<5 ? '5개를 만들 재료나 제작비가 부족해.' : ''))}
      <label>수량 <input type="number" data-lab-control="qty" aria-label="제작 수량" min="1" max="${Math.max(1,recipe.maxCraftable)}" value="${qty}"></label><small>최대 ${recipe.maxCraftable}개</small>
    </div>
    <p class="lab-cost">총 제작비 ${renderMoney(recipe.coins*qty)}<span>획득 ${qty+bonus}개${bonus ? ` · 보너스 +${bonus}` : ''}</span></p>
    ${recipe.bonusActive ? `<p class="lab-note">${h(recipe.craftBy?.name || '동행자')} 협조 · ×2 보너스 ${recipe.craftBonusRemaining}/${recipe.craftDailyBonus}회 남음</p>` : ''}
    <div class="lab-actions">${button(`${qty}개 제작`,'field-action',recipe.id,` data-command="craft" data-quantity="${qty}" data-revision="${model.revision}"${disabled(reason)}`,true)}
      ${labWorkbenchForItem(recipe.result)==='equipment' && recipe.ownedResult ? button('강화하기','lab-enhance',recipe.result.id) : ''}</div>
    ${reason ? `<p class="lab-blocked" role="status">${h(reason)}</p>` : ''}`;
}
function ingredientSource(model,ids) {
  const shop=model.townShops.find(shop=>shop.offers?.some(offer=>ids.includes(offer.id)));
  if (shop) return shop.name;
  const zoneId=ids.map(id=>/^loot\.(Z\d+)\./u.exec(id)?.[1]).find(Boolean);
  const zone=TOWER_ZONES.find(row=>row.id===zoneId);
  if (zone) return `${zone.name} · ${zone.startFloor}~${zone.endFloor}층`;
  if (GARDEN_CROPS.some(crop=>ids.includes(crop.cropId) || ids.includes(crop.ripeId))) return '뒤뜰 텃밭에서 수확';
  const recipe=model.recipes.find(row=>ids.includes(row.result.id));
  if (recipe) return LAB_WORKBENCHES.find(bench=>bench.id===labWorkbenchForItem(recipe.result)).name+'에서 제작';
  if (ids.some(id=>id.startsWith('item.ore.'))) return '탑의 광맥에서 채굴';
  return '';
}
function researchDetail(state,row,block) {
  const source=row.source,project=source.project;
  return `<ul class="lab-materials" aria-label="연구 본보기">${source.needs.map(need=>`<li data-ok="${need.ok}"><span>${h(need.name)}</span><b>${need.ok ? '보유' : '필요'}</b></li>`).join('')}</ul>
    <p class="lab-note">본보기는 갖고만 있으면 돼. 연구해도 소모되지 않아.</p>
    <p class="lab-cost">연구비 ${renderMoney(project.coins)}<span>${duration(source.minutes)}</span></p>
    ${source.done ? projectCraftButton(project)
      : source.active ? '<p class="lab-note">이 작업대에서 연구하고 있어. 남은 시간은 연구 현황에서 확인해 줘.</p>'
      : button('연구 시작','yard-research',project.id,disabled(block || source.blocked),true)}
    ${!source.done && !source.active && (block || source.blocked) ? `<p class="lab-blocked">${h(block || source.blocked)}</p>` : ''}`;
}
function enhanceDetail(state,model,row,sel,block) {
  const gear=row.source,item=model.bag.find(item=>item.id===gear.id),level=gear.enhancement?.level || 0;
  const option=gear.options.find(opt=>opt.tierId===sel.tier) || gear.options.find(opt=>!opt.blocked) || gear.options[0];
  const canAdvance=level<5 && level<option.maxLevel;
  const base=item.baseStats || gearBaseStats(item.id) || {},added=gear.enhancement?.stats || {};
  const preview=stats.filter(key=>base[key] || added[key] || option.bonus[key]).map(key=>{
    const value=(base[key] || 0)+(added[key] || 0);
    return `<tr><th scope="row">${key}</th><td>${value}</td><td>${value+(canAdvance ? option.bonus[key] || 0 : 0)}</td></tr>`;
  }).join('');
  const reason=block || option.blocked;
  const discountNames=[...new Set([model.guildFacilities.some(f=>f.id==='private-bench') && '전용 작업대',option.discountBy?.name].filter(Boolean))].join(' · ');
  return `<p class="lab-note">${gear.equipped ? '장착 중 · ' : ''}강화 +${level} / +5</p>
    <div class="lab-ores" role="group" aria-label="강화 광석">${gear.options.map(opt=>button(opt.label,'lab-tier',opt.tierId,` aria-pressed="${opt===option}"`)).join('')}</div>
    <table class="lab-stat-preview"><caption>장비 능력치 변화</caption><thead><tr><th>능력치</th><th>현재 +${level}</th><th>강화 후 +${canAdvance ? option.nextLevel : level}</th></tr></thead><tbody>${preview}</tbody></table>
    <ul class="lab-materials"><li data-ok="${option.materialOwned>0}"><span>${h(option.materialName)}</span><b>${option.materialOwned} / 1</b></li></ul>
    <p class="lab-cost">공임 ${option.coinDiscount ? `<del>${renderMoney(option.baseCoins)}</del>` : ''}${renderMoney(option.coins)}</p>
    ${option.coinDiscount ? `<p class="lab-note">${h(discountNames)} · 총 ${Math.round(option.discountRate*100)}% 할인 적용</p>` : ''}
    ${button('강화하기','field-action',gear.id,` data-command="enhance" data-tier-id="${option.tierId}" data-revision="${model.revision}"${disabled(reason)}`,true)}
    ${reason ? `<p class="lab-blocked">${h(reason)}</p>` : ''}`;
}

export function laboratoryView(state,ui={},scene='') {
  const sel=laboratorySelection(ui),bench=LAB_WORKBENCHES.find(row=>row.id===sel.bench),benches=labBenches(state);
  const model=fieldView(state),researchBlock=labBlock(state);
  const block=state.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.' : combatEngaged(state) && !usesLegacyCombatRules(state) ? '전투를 마치거나 철수한 뒤 이용할 수 있어.' : '';
  let entries=sel.mode==='craft' ? model.recipes.filter(recipe=>labWorkbenchForItem(recipe.result)===sel.bench).map(recipe=>({
    id:recipe.id,item:recipe.result,source:recipe,kind:category(recipe.result),ready:!block && !recipe.blocked,search:words(recipe.result,recipe.ingredients.map(i=>i.label).join(' ')),status:!block && !recipe.blocked ? '제작 가능' : '제작 불가',owned:recipe.ownedResult,
  })) : sel.mode==='research' ? labProjects(state).filter(row=>row.bench===sel.bench).map(row=>({
    id:row.project.id,item:row.project.result,source:row,kind:category(row.project.result),zone:row.project.zoneId,zoneName:row.project.zoneName,
    ready:!researchBlock && !row.done && !row.active && !row.blocked,done:row.done,search:words(row.project.result,row.needs.map(n=>n.name).join(' ')),status:row.done ? '연구 완료' : row.active ? '연구 중' : !researchBlock && !row.blocked ? '연구 가능' : '연구 불가',
  })) : [...model.enhanceTargets].sort((a,b)=>Number(b.equipped)-Number(a.equipped)).map(gear=>({
    id:gear.id,item:model.bag.find(item=>item.id===gear.id),source:gear,kind:slots[gear.wearSlot],ready:!block && gear.options.some(o=>!o.blocked),equipped:gear.equipped,
    search:words(gear),status:`${gear.equipped ? '장착 중 · ' : ''}+${gear.enhancement?.level || 0}`,
  }));
  const controls=toolbar(sel,entries);
  entries=entries.filter(row=>(sel.kind==='all' || row.kind===sel.kind) && (sel.zone==='all' || sel.mode!=='research' || row.zone===sel.zone)
    && (sel.filter==='all' || (sel.filter==='ready' ? row.ready : sel.filter==='done' ? row.done : row.equipped)) && matches(row.search,sel.search));
  const pages=Math.max(1,Math.ceil(entries.length/20)),page=Math.max(0,Math.min(pages-1,Number(sel.page)||0));
  const visible=entries.slice(page*20,page*20+20),selected=visible.find(row=>row.id===sel.pick) || visible[0];
  const list=visible.map(row=>`<button type="button" class="lab-item" data-act="lab-pick" data-id="${h(row.id)}" aria-pressed="${row===selected}">
    ${art(row.item)}<span><b>${h(row.item.name)}</b><small>${h(row.kind)}${row.owned ? ' · 보유 '+row.owned : ''}</small></span><em>${h(row.status)}</em></button>`).join('');
  const detail=!selected ? '' : `<section class="lab-inspector" aria-label="${h(selected.item.name)} 상세"><header>${art(selected.item)}<h3>${h(selected.item.name)}</h3></header>
    <p class="lab-description">${h(manaRecoveryDescription(state,selected.item.description || selected.source.baseStatsSummary || ''))}</p>
    ${sel.mode==='craft' ? craftDetail(state,model,selected,sel,block) : sel.mode==='research' ? researchDetail(state,selected,researchBlock) : enhanceDetail(state,model,selected,sel,block)}</section>`;
  return `<div class="yard-room yard-lab lab-workshop">
    <div class="yard-status"><span>연구 완료 ${labDoneCount(state)} / ${LAB_RESEARCH_TOTAL}</span><span class="yard-status-gap"></span>${renderMoney(model.coins)}</div>
    <div class="yard-pane is-pet-layout is-lab-layout"><div class="yard-pet-left">${scene}${benchPanel(state,bench,benches.find(row=>row.bench===sel.bench))}</div>
      <div class="yard-pet-right" id="lab-workbench-panel" role="region" aria-label="${bench.name}"><div class="lab-mode-tabs" role="group" aria-label="${bench.name} 작업"><b>${bench.name}</b>${Object.entries(modes).filter(([id])=>id!=='enhance' || sel.bench==='equipment').map(([id,label])=>button(label,'lab-mode',id,` aria-pressed="${sel.mode===id}"`)).join('')}</div>
        ${sel.mode==='research' && researchBlock ? `<p class="lab-blocked">${h(researchBlock)}</p>` : ''}${controls}
        <div class="lab-list" data-list-key="${h([sel.bench,sel.mode,sel.search,sel.kind,sel.filter,sel.zone,page].join('|'))}" aria-label="${modes[sel.mode]} 목록">${list || empty}</div>
        <div class="lab-list-footer"><span>${entries.length}종</span>${pages>1 ? button('이전','lab-page',String(page-1),disabled(page===0 ? '첫 페이지' : ''))+`<span>${page+1} / ${pages}</span>`+button('다음','lab-page',String(page+1),disabled(page===pages-1 ? '마지막 페이지' : '')) : ''}</div>${detail}
      </div></div></div>`;
}
