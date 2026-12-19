// 뒤뜰 연구실 탭 (뒤뜰 A안 · 주방 탭 통일 집중형).
// [왼쪽: 클릭 가능한 연구실 맵(552×336) · 작업대 3칸 현황 바 · 도우미/안내 1줄 | 오른쪽: 양피지 집중 카드 · 작업 모드 서브탭(제작 · 연구 · 강화)]
import {dsIcon, dsSearch, dsStatusBar, dsStatusChip, escapeHTML as h, formatDuration} from './shared.js';
import {formatCompactMoney, renderMoney} from './money.js';
import {fieldView} from '../game/field-kit.js';
import {LAB_WORKBENCHES,labWorkbenchForItem} from '../game/lab-data.js';
import {labBenches,labBlock,labOpen,labProjects,labDoneCount,LAB_RESEARCH_TOTAL} from '../game/yard.js';
import {catDuties} from '../game/cats.js';
import {combatEngaged,usesLegacyCombatRules} from '../game/combat-rules.js';
import {resolveItemIcon} from '../game/icon-db.js';
import {manaRecoveryDescription} from '../game/mana-recovery.js';
import {gearBaseStats} from '../game/gear-base-stats.js';
import {itemSubcategoryLabel, wearSlot, weaponTypeLabel} from '../game/equipment.js';
import {TOWER_ZONES} from '../game/tower-db-data.js';
import {GARDEN_CROPS} from '../game/yard-data.js';
import {kitchenDishByItem} from '../game/kitchen-data.js';
import {STONE_FUSE_COUNT,stoneFuseView} from '../game/mana-stone-fuse.js';

const modes={craft:'제작',research:'연구',enhance:'강화',fuse:'합성'};
const slots={weapon:'무기',armor:'방어구',accessory:'장신구',stone:'마력석'};
const FUSE_TIER_NEXT={dim:'맑은',clear:'영롱한',luminous:'찬란한'};
const FUSE_STAT_WORD={STR:'힘',DEX:'민첩',INT:'지능',VIT:'체력',WIS:'지혜',LUK:'행운'};
const FUSE_TIER_LABEL={dim:'하급 · 탁한',clear:'중급 · 맑은',luminous:'상급 · 영롱한',radiant:'최상급 · 찬란한'};
const stats=['STR','DEX','INT','VIT','WIS','LUK'];
const chip=(text,tone='')=>dsStatusChip(text,tone);
const duration=m=>formatDuration(m,{round:'ceil',keepMinutesUnderHours:Infinity});
const disabled=why=>why ? ` disabled title="${h(why)}"` : '';

// 아이콘 원본 규격(주방 팩 36px · 일반 아이템 16/32px)에 맞춰 정수 배율로만 그린다.
function art(item,scale='sm') {
  const src=resolveItemIcon(item);
  const is36=src.includes('/icon-db/kitchen/');
  const size=scale==='lg' ? (is36 ? 72 : 64) : (is36 ? 36 : 32);
  return `<img class="lab-px x${size}" src="${h(src)}" width="${size}" height="${size}" alt="" draggable="false">`;
}

function kindTone(item) {
  const slot=item?.wearSlot || wearSlot(item);
  if (slot==='weapon') return 'weapon';
  if (slot==='armor') return 'gear';
  if (slot==='accessory' || slot==='stone' || item?.subcategory==='마력석') return 'artifact';
  if (labWorkbenchForItem(item)==='medicine') return 'supply';
  return 'tool';
}

function projectCraftButton(project,{mini=false}={}) {
  const dish=kitchenDishByItem.get(project.result.id);
  const cls=`ds-btn ds-btn--primary ds-btn--sm cat-btn is-primary${mini ? ' is-mini' : ''}`;
  if (dish) return `<button type="button" class="${cls}" data-act="lab-kitchen" data-id="${h(dish.id)}"><span>${mini ? '주방 제작' : '주방에서 만들기'}</span></button>`;
  const recipeId=project.firstRecipeId || 'craft.'+project.id;
  return `<button type="button" class="${cls}" data-act="lab-recipe" data-id="${h(recipeId)}"><span>제작하기</span></button>`;
}

const category=item=>slots[item.wearSlot || wearSlot(item)] || item.subcategory || '기타';
const categoryLabel=item=>itemSubcategoryLabel(item,category(item));
const words=(item,extra='')=>`${item.name} ${item.description || ''} ${category(item)} ${weaponTypeLabel(item)} ${extra}`.toLocaleLowerCase('ko').replace(/마력|\bmp\b/gu,'마나');
const matches=(text,search)=>!search.trim() || search.trim().toLocaleLowerCase('ko').replace(/마력|\bmp\b/gu,'마나').split(/\s+/u).every(word=>text.includes(word));
const shortLine=text=>{
  const clean=String(text || '').replace(/\s+/gu,' ').trim();
  if (!clean) return '';
  const cut=clean.split('. ')[0];
  return cut.length<clean.length ? cut : clean;
};

export function laboratorySelection(ui={}) {
  const bench=LAB_WORKBENCHES.some(b=>b.id===ui.bench) ? ui.bench : 'medicine';
  const modeValid=Object.hasOwn(modes,ui.mode)
    && (ui.mode!=='enhance' || bench==='equipment')
    && (ui.mode!=='fuse' || bench==='other');
  const mode=modeValid ? ui.mode : 'craft';
  const direct=Object.fromEntries(['search','kind','filter','zone','pick','qty','tier','page','tray'].filter(k=>ui[k]!==undefined).map(k=>[k,ui[k]]));
  return {bench,mode,search:'',kind:'all',filter:'all',zone:'all',pick:null,qty:1,tier:null,page:0,tray:[],...direct,...ui.views?.[bench+':'+mode]};
}
export function changeLaboratorySelection(ui,patch) {
  const current=laboratorySelection(ui);
  const bench=patch.bench || current.bench;
  const fallbackMode=(bench!=='equipment' && current.mode==='enhance') || (bench!=='other' && current.mode==='fuse') ? 'craft' : current.mode;
  const mode=patch.mode || fallbackMode;
  const {bench:_,mode:__,...view}=patch;
  return {...ui,bench,mode,views:{...ui.views,[bench+':'+mode]:{...ui.views?.[bench+':'+mode],...view}}};
}

export function laboratoryTarget(state,mode,id) {
  if (mode==='fuse') {
    const tray=id ? stoneFuseView(state,[id],{source:'lab'}).trayIds : [];
    return {bench:'other',mode:'fuse',pick:null,search:'',kind:'all',filter:'all',zone:'all',qty:1,tier:null,page:0,tray};
  }
  const model=fieldView(state);
  const result=model.recipes.find(row=>row.id===id)?.result;
  const bench=mode==='enhance' ? 'equipment' : labWorkbenchForItem(result);
  const entries=mode==='enhance' ? [...model.enhanceTargets].sort((a,b)=>Number(b.equipped)-Number(a.equipped))
    : model.recipes.filter(row=>labWorkbenchForItem(row.result)===bench);
  return {bench,mode,pick:id,search:'',kind:'all',filter:'all',zone:'all',qty:1,tier:null,page:Math.max(0,Math.floor(entries.findIndex(row=>row.id===id)/20))};
}

// ------------------------------------------------------------------ 좌측: 클릭 가능한 맵 구역 · 작업대 3칸 현황 · 도우미/안내 바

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
      <span class="kx-floor"${tone ? ` data-tone="${tone}"` : ''}><b>${h(bench.label)}</b><small>${status}</small></span>
    </button>`;
  }).join('');
}

function benchStrip(state,sel,benches,researchBlock) {
  const open=labOpen(state);
  const used=benches.filter(row=>row.project).length;
  const ready=benches.filter(row=>row.done).length;
  const activeBench=LAB_WORKBENCHES.find(b=>b.id===sel.bench);
  const cards=LAB_WORKBENCHES.map(bench=>{
    const task=benches.find(row=>row.bench===bench.id);
    const picked=bench.id===sel.bench;
    if (!task.project) {
      return `<button type="button" class="ds-work-slot lab-bench-card" data-state="empty" data-act="lab-bench" data-id="${bench.id}" aria-pressed="${picked}" title="${h(bench.name+' · '+bench.description)}">
        <span class="ds-work-slot__plus" aria-hidden="true">+</span>
        <span class="ds-work-slot__info">
          <b class="ds-work-slot__title">${h(bench.name)}</b>
          <small class="ds-work-slot__meta">${open ? (picked ? '선택 중 · 비어 있음' : '비어 있음') : '20층 해금'}</small>
        </span>
      </button>`;
    }
    const pct=Math.round(task.progress*100);
    const act=task.done
      ? projectCraftButton(task.project,{mini:true})
      : `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn is-mini" data-act="yard-research-cancel" data-id="${bench.id}" data-project="${h(task.project.id)}"${disabled(researchBlock)} title="연구를 취소하고 연구비를 돌려받는다"><span>취소</span></button>`;
    return `<div class="ds-work-slot lab-bench-card" data-state="${task.done ? 'done' : 'running'}" data-selected="${picked}">
      <button type="button" class="ds-work-slot__pick" data-act="lab-bench" data-id="${bench.id}" aria-pressed="${picked}" title="${h(bench.name+' · '+task.project.result.name)}">
        <span class="ds-work-slot__media">${art(task.project.result,'sm')}</span>
        <span class="ds-work-slot__info">
          <b class="ds-work-slot__title">${h(task.project.result.name)}</b>
          <small class="ds-work-slot__meta">${h(bench.label)} · ${task.done ? '연구 완료!' : h(duration(task.left))+' 남음'}</small>
        </span>
      </button>
      <div class="ds-work-slot__foot">
        <span class="ds-progress"${task.done ? ' data-done="true"' : ''} role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${h(task.project.result.name)} 연구 진행률"><i style="width:${pct}%"></i></span>
        ${act}
      </div>
    </div>`;
  }).join('');
  return `<section class="kx-stove-strip lab-bench-strip" aria-label="작업대 현황">
    <div class="kx-strip-head">
      <div class="ds-section-head"><h3 class="ds-section-head__title">작업대 현황</h3>${chip(used+' / 3칸')}${ready ? chip('완료 '+ready,'point') : ''}</div>
      <span class="yard-status-gap"></span>
      <span class="lab-strip-hint">${h(activeBench.name)} · ${h(activeBench.description)}</span>
    </div>
    <div class="kx-stove-grid lab-bench-grid" data-cols="3">${cards}</div>
  </section>`;
}

function helperBanner(state) {
  const curious=catDuties(state).curious;
  if (!labOpen(state)) {
    return `<div class="kx-meal-bar lab-helper-bar" role="status">
      <span class="kx-meal-text"><small>20층을 공략하면 연구할 수 있어. 제작·강화는 지금 이용할 수 있어.</small></span>
    </div>`;
  }
  if (curious) {
    return `<div class="kx-meal-bar lab-helper-bar is-active" role="status">
      <span class="kx-meal-text"><b>호기심꾼 · ${h(curious.name)}</b><small>각 연구 6시간 단축, 최소 6시간</small></span>
      <span class="kx-meal-time dossier-mono">−6시간</span>
    </div>`;
  }
  return `<div class="kx-meal-bar lab-helper-bar">
    <span class="kx-meal-text"><small>호기심꾼 도우미 없음 · 호기심꾼 성향 방 동물이 있으면 각 연구가 6시간 빨라진다</small></span>
  </div>`;
}

// ------------------------------------------------------------------ 우측 상단: 양피지 집중 카드 (.yard-bench.kx-hero.lab-hero)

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

function emptyHero(bench,mode) {
  return `<section class="yard-bench ds-inspector ds-inspector--empty kx-hero lab-hero" data-surface="parchment" aria-label="${h(bench.name)} 상세">
    <span class="yard-label">${h(bench.name)} · ${h(modes[mode])}</span>
    <p class="ds-hint">아래 목록에서 항목을 고르면 재료와 효과를 확인하고 바로 작업할 수 있다.</p>
  </section>`;
}

function craftHero(state,model,row,sel,block) {
  const recipe=row.source;
  const maxQty=Math.max(1,recipe.maxCraftable || 1);
  const qty=Math.max(1,Math.min(maxQty,Number(sel.qty) || 1));
  const bonus=recipe.bonusActive ? Math.min(qty,recipe.craftBonusRemaining) : 0;
  const reason=block || recipe.blocked;
  const missingSources=[];
  const needChips=recipe.ingredients.map(ing=>{
    const need=ing.qty*qty;
    const ok=ing.owned>=need;
    if (!ok) {
      const source=ingredientSource(model,ing.ids);
      if (source) missingSources.push([ing.label,source]);
    }
    return `<span class="kx-need" data-ok="${ok}"><span>${dsIcon(ok ? 'check' : 'x', {size: 'xs'})} ${h(ing.label)} ${ing.owned}/${need}</span></span>`;
  }).join('');
  const desc=manaRecoveryDescription(state,row.item.description || '');
  const canUp=qty<maxQty && recipe.maxCraftable>1;
  const enhanceJump=(recipe.result.wearSlot || wearSlot(recipe.result)) && recipe.ownedResult
    ? `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn is-mini" data-act="lab-enhance" data-id="${h(recipe.result.id)}"><span>강화하기</span></button>` : '';
  return `<section class="yard-bench ds-inspector kx-hero lab-hero" data-surface="parchment" aria-label="${h(row.item.name)} 상세">
    <div class="ds-inspector__top">
      <div class="ds-inspector__media kx-hero-pic">${art(row.item,'lg')}</div>
      <div class="ds-inspector__head">
        <div class="ds-inspector__title">
          <strong class="ds-inspector__name">${h(row.item.name)}</strong>
          <span class="ds-badge ds-badge--status yard-kind" data-kind="${kindTone(row.item)}">${h(row.kindLabel || row.kind)}</span>
          <span class="yard-status-gap"></span>
          <span class="ds-inspector__meta dossier-mono">보유 ${row.owned}</span>
        </div>
        ${desc ? `<p class="kx-hero-line">${h(desc)}</p>` : ''}
        <p class="kx-hero-line lab-cost-line"><em>제작비</em> ${renderMoney(recipe.coins*qty)}<span class="lab-dot-sep">·</span><em>획득</em> <strong>${qty+bonus}개</strong>${bonus ? ` <strong class="kx-hero-accent">(보너스 +${bonus})</strong>` : ''}</p>
        ${recipe.bonusActive ? `<p class="kx-hero-line"><em>동행 협조</em> <strong class="kx-hero-accent">${h(recipe.craftBy?.name || '동행자')}</strong> · ×2 보너스 ${recipe.craftBonusRemaining}/${recipe.craftDailyBonus}회 남음</p>` : ''}
      </div>
    </div>
    <div class="kx-hero-needs">${needChips}</div>
    ${missingSources.length ? `<p class="ds-hint lab-sources"><em>입수처</em> ${missingSources.map(([lbl,src])=>`${h(lbl)}: ${h(src)}`).join(' · ')}</p>` : ''}
    <div class="ds-inspector__foot">
      <span class="ds-stepper ds-stepper--sm ds-stepper--auto kx-qty" role="group" aria-label="제작 수량">
        <button type="button" class="ds-stepper__btn ds-stepper__dec" data-act="lab-quantity" data-id="${Math.max(1,qty-1)}"${qty<=1 ? ' disabled' : ''} aria-label="제작 수량 줄이기">${dsIcon('minus', {size: 'xs'})}</button>
        <span class="ds-stepper__readout ds-num">${qty}개</span>
        <button type="button" class="ds-stepper__btn ds-stepper__inc" data-act="lab-quantity" data-id="${Math.min(maxQty,qty+1)}"${!canUp ? ' disabled' : ''} aria-label="제작 수량 늘리기">${dsIcon('plus', {size: 'xs'})}</button>
      </span>
      ${recipe.maxCraftable>=5 ? `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn is-mini lab-qty-quick" data-act="lab-quantity" data-id="5"${qty===5 ? ' aria-pressed="true"' : ''}><span>5개</span></button>` : ''}
      ${recipe.maxCraftable>1 ? `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn is-mini lab-qty-quick" data-act="lab-quantity" data-id="${maxQty}"${qty===maxQty ? ' aria-pressed="true"' : ''}><span>최대 ${maxQty}</span></button>` : `<span class="ds-inspector__meta">최대 ${recipe.maxCraftable}개</span>`}
      <span class="yard-status-gap"></span>
      ${enhanceJump}
      <button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-primary" data-act="field-action" data-id="${h(recipe.id)}" data-command="craft" data-quantity="${qty}" data-revision="${model.revision}"${disabled(reason)}><span>${qty}개 제작</span></button>
    </div>
    ${reason ? `<p class="ds-hint lab-hero-block" role="status">${h(reason)}</p>` : ''}
  </section>`;
}

function researchHero(state,row,block) {
  const source=row.source,project=source.project;
  const reason=!source.done && !source.active ? (block || source.blocked) : '';
  const needChips=source.needs.map(need=>`<span class="kx-need" data-ok="${need.ok}"><span>${dsIcon(need.ok ? 'check' : 'x', {size: 'xs'})} ${h(need.name)} (${need.ok ? '보유' : '필요'})</span></span>`).join('');
  const desc=manaRecoveryDescription(state,row.item.description || '');
  const action=source.done
    ? projectCraftButton(project)
    : source.active
      ? `<span class="kx-need" data-ok="true"><span>이 작업대에서 연구 중</span></span>`
      : `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-primary" data-act="yard-research" data-id="${h(project.id)}"${disabled(reason)}><span>연구 시작 · ${h(duration(source.minutes))}</span></button>`;
  return `<section class="yard-bench ds-inspector kx-hero lab-hero" data-surface="parchment" aria-label="${h(row.item.name)} 상세">
    <div class="ds-inspector__top">
      <div class="ds-inspector__media kx-hero-pic">${art(row.item,'lg')}</div>
      <div class="ds-inspector__head">
        <div class="ds-inspector__title">
          <strong class="ds-inspector__name">${h(row.item.name)}</strong>
          <span class="ds-badge ds-badge--status yard-kind" data-kind="${kindTone(row.item)}">${h(row.kindLabel || row.kind)}</span>
          ${project.zoneName ? `<span class="ds-inspector__meta">${h(project.zoneName)}</span>` : ''}
          <span class="yard-status-gap"></span>
          <span class="ds-inspector__meta dossier-mono">${source.done ? '연구 완료' : source.active ? '연구 중' : h(duration(source.minutes))}</span>
        </div>
        ${desc ? `<p class="kx-hero-line">${h(desc)}</p>` : ''}
        <p class="kx-hero-line lab-cost-line"><em>연구비</em> ${renderMoney(project.coins)}<span class="lab-dot-sep">·</span><em>소요</em> ${h(duration(source.minutes))}</p>
      </div>
    </div>
    <div class="kx-hero-needs">${needChips}</div>
    <p class="ds-hint">본보기는 갖고만 있으면 된다 · 연구해도 소모되지 않는다</p>
    <div class="ds-inspector__foot">
      ${reason ? `<span class="ds-hint lab-hero-block" role="status">${h(reason)}</span>` : ''}
      <span class="yard-status-gap"></span>
      ${action}
    </div>
  </section>`;
}

function enhanceHero(state,model,row,sel,block) {
  const gear=row.source,item=model.bag.find(entry=>entry.id===gear.id),level=gear.enhancement?.level || 0;
  const option=gear.options.find(opt=>opt.tierId===sel.tier) || gear.options.find(opt=>!opt.blocked) || gear.options[0];
  const canAdvance=level<5 && level<option.maxLevel;
  const base=item.baseStats || gearBaseStats(item.id) || {},added=gear.enhancement?.stats || {};
  const statChips=stats.filter(key=>base[key] || added[key] || option.bonus[key]).map(key=>{
    const cur=(base[key] || 0)+(added[key] || 0);
    const gain=canAdvance ? (option.bonus[key] || 0) : 0;
    const next=cur+gain;
    return `<span class="lab-stat-pill${gain ? ' is-up' : ''}"><b>${key}</b><span class="dossier-mono">${cur}${gain ? ` → <strong>${next}</strong>` : ''}</span>${gain ? `<em>+${gain}</em>` : ''}</span>`;
  }).join('');
  const reason=block || option.blocked;
  const discountNames=[...new Set([model.guildFacilities.some(f=>f.id==='private-bench') && '전용 작업대',option.discountBy?.name].filter(Boolean))].join(' · ');
  const desc=manaRecoveryDescription(state,item.description || gear.baseStatsSummary || '');
  const oreButtons=gear.options.map(opt=>`<button type="button" data-act="lab-tier" data-id="${h(opt.tierId)}" aria-pressed="${opt===option}">${h(opt.label)}</button>`).join('');
  return `<section class="yard-bench ds-inspector kx-hero lab-hero" data-surface="parchment" aria-label="${h(row.item.name)} 상세">
    <div class="ds-inspector__top">
      <div class="ds-inspector__media kx-hero-pic">${art(row.item,'lg')}${level>0 ? `<span class="kx-hero-badge lab-enh-badge">+${level}</span>` : ''}</div>
      <div class="ds-inspector__head">
        <div class="ds-inspector__title">
          <strong class="ds-inspector__name">${h(row.item.name)}</strong>
          <span class="ds-badge ds-badge--status yard-kind" data-kind="${kindTone(row.item)}">${h(row.kindLabel || row.kind)}</span>
          ${gear.equipped ? '<span class="ds-badge ds-badge--status yard-kind" data-kind="weapon">장착 중</span>' : ''}
          <span class="yard-status-gap"></span>
          <span class="ds-inspector__meta dossier-mono">강화 +${level} / +5</span>
        </div>
        ${desc ? `<p class="kx-hero-line">${h(desc)}</p>` : ''}
        ${statChips ? `<div class="lab-stat-strip" aria-label="장비 능력치 변화">${statChips}</div>` : ''}
        ${option.coinDiscount ? `<p class="kx-hero-line"><em>할인</em> <strong class="kx-hero-accent">${h(discountNames)} · 총 ${Math.round(option.discountRate*100)}% 할인 적용</strong></p>` : ''}
      </div>
    </div>
    <div class="kx-hero-needs lab-enhance-bar">
      <span class="lab-ore-seg" role="group" aria-label="강화 광석">${oreButtons}</span>
      <span class="kx-need" data-ok="${option.materialOwned>0}"><span>${dsIcon(option.materialOwned>0 ? 'check' : 'x', {size: 'xs'})} ${h(option.materialName)} ${option.materialOwned}/1</span></span>
    </div>
    <div class="ds-inspector__foot">
      <span class="lab-hero-cost"><em>공임</em> ${option.coinDiscount ? `<del class="lab-orig-cost">${renderMoney(option.baseCoins)}</del> ` : ''}${renderMoney(option.coins)}</span>
      <span class="yard-status-gap"></span>
      <button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-primary" data-act="field-action" data-id="${h(gear.id)}" data-command="enhance" data-tier-id="${h(option.tierId)}" data-revision="${model.revision}"${disabled(reason)}><span>강화하기${canAdvance ? ` (+${option.nextLevel})` : ''}</span></button>
    </div>
    ${reason ? `<p class="ds-hint lab-hero-block" role="status">${h(reason)}</p>` : ''}
  </section>`;
}

function fuseHero(state,model,view,block) {
  const slotsHtml=Array.from({length:view.count},(_,index)=>{
    const stone=view.tray[index];
    if (!stone) return '<span class="lab-fuse-slot is-empty"><span>빈 칸</span></span>';
    const shortName=stone.name.replace(/의 마력석$/u,'');
    return `<button type="button" class="lab-fuse-slot is-filled" data-act="lab-fuse-remove" data-id="${index}" aria-label="${h(stone.name)} 빼기" title="눌러서 합성대에서 빼기">${art(stone,'sm')}<span>${h(shortName)}</span></button>`;
  }).join('');
  const resultHtml=view.result
    ? `<div class="lab-fuse-result is-ready">${art(view.result,'sm')}<div class="lab-fuse-result-info"><strong>${h(view.result.name)}</strong><span>${h(view.result.gearTier)} · ${h(FUSE_STAT_WORD[view.result.stoneStat] || view.result.stoneStat)} +${view.result.baseStats[view.result.stoneStat]}</span></div></div>`
    : `<div class="lab-fuse-result is-empty"><span>${view.tier ? `${h(FUSE_TIER_NEXT[view.tier])} 등급 마력석 · ${view.count-view.tray.length}개 더 담아 줘.` : '같은 등급 마력석 3개를 담으면 윗등급 마력석이 완성된다.'}</span></div>`;
  const hasEnhancedInTray=view.tray.some(stone=>(state.field?.enhancements?.[stone.id]?.level || 0)>0);
  const rule=view.mixed
    ? '담은 세 마력석의 능력치가 모두 달라 그중 하나의 능력치로 결정됐다.'
    : '같은 등급 3개 → 윗등급 1개(탁한 → 맑은 → 영롱한 → 찬란한). 능력치는 많은 쪽을 따르며 장착 중인 돌은 제외된다.';
  const feeHtml=view.fee
    ? renderMoney(view.fee)
    : `<span class="lab-fuse-fee-list"><span>탁한→맑은 ${formatCompactMoney(view.fees.dim)}</span><span>맑은→영롱한 ${formatCompactMoney(view.fees.clear)}</span><span>영롱한→찬란한 ${formatCompactMoney(view.fees.luminous)}</span></span>`;
  const reason=block || (view.full ? view.blocked : '');
  const ready=view.full && !reason;
  const goDisabled=ready ? '' : (reason || '같은 등급의 마력석 셋을 담아 줘.');
  return `<section class="yard-bench ds-inspector kx-hero lab-hero lab-fuse-hero" data-surface="parchment" aria-label="마력석 합성 상세">
    <div class="ds-inspector__title">
      <strong class="ds-inspector__name">마력석 합성</strong>
      <span class="ds-badge ds-badge--status yard-kind" data-kind="artifact">마력석</span>
      <span class="yard-status-gap"></span>
      <span class="ds-inspector__meta dossier-mono">담은 돌 ${view.tray.length} / ${view.count}</span>
    </div>
    <div class="lab-fuse-stage">
      <div class="lab-fuse-slots" role="group" aria-label="합성대에 담은 마력석">${slotsHtml}</div>
      <span class="lab-fuse-arrow" aria-hidden="true">→</span>
      ${resultHtml}
    </div>
    <p class="ds-hint">${h(rule)}</p>
    ${hasEnhancedInTray ? '<p class="ds-hint lab-hero-block">강화된 마력석의 강화 수치는 상위 등급으로 이어지지 않는다.</p>' : ''}
    <div class="ds-inspector__foot">
      <span class="lab-hero-cost"><em>합성비</em> ${feeHtml}</span>
      <span class="yard-status-gap"></span>
      <button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn is-mini" data-act="lab-fuse-clear"${view.tray.length ? '' : ' disabled'}><span>비우기</span></button>
      <button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-primary" data-act="field-action" data-command="stone-fuse" data-source="lab" data-id="${h(view.trayIds.join('|'))}" data-revision="${model.revision}"${disabled(goDisabled)}><span>합성하기</span></button>
    </div>
    ${reason ? `<p class="ds-hint lab-hero-block" role="status">${h(reason)}</p>` : ''}
  </section>`;
}

// ------------------------------------------------------------------ 우측 하단: 어두운 서브탭 패널 · 목록

function fuseListRow(row,fuseView) {
  const stone=row.source;
  const remain=STONE_FUSE_COUNT-fuseView.tray.length;
  const canFill=stone.canAdd && remain>=2 && (stone.spare-stone.inTray)>=remain;
  return `<li class="ds-list-item kx-list-item lab-fuse-item"><button type="button" class="ds-list-row ds-list-row--interactive ds-list-row--boxed kx-row lab-row lab-fuse-row" data-act="lab-fuse-add" data-id="${h(stone.id)}" aria-pressed="${stone.inTray>0}"${stone.canAdd ? '' : ' disabled'} aria-label="${h(stone.name)} · 합성대에 담기${stone.note ? ' · '+h(stone.note) : ''}">
    <span class="ds-list-row__media kx-row-ico">${art(stone,'sm')}</span>
    <span class="ds-list-row__body">
      <span class="ds-list-row__head">
        <b class="ds-list-row__title">${h(stone.name)}</b>
        <span class="kx-row-tag">${h(stone.gearTier)}</span>
        ${stone.enhancedLevel ? `<span class="kx-row-buff">+${stone.enhancedLevel}</span>` : ''}
        ${stone.inTray ? `<span class="kx-row-buff">${stone.inTray}개 담음</span>` : ''}
      </span>
      <small class="ds-list-row__meta">${h(row.meta)}</small>
    </span>
    <span class="kx-row-state ${row.tone}">${h(row.status)}</span>
  </button>${canFill ? `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn is-mini lab-fuse-fill" data-act="lab-fuse-fill" data-id="${h(stone.id)}" title="${h(stone.name)} ${remain}개를 한 번에 담기"><span>×${remain}</span></button>` : ''}</li>`;
}

function listRow(row,selected) {
  return `<li class="ds-list-item kx-list-item"><button type="button" class="ds-list-row ds-list-row--interactive ds-list-row--boxed kx-row lab-row" data-act="lab-pick" data-id="${h(row.id)}" aria-pressed="${selected}">
    <span class="ds-list-row__media kx-row-ico">${art(row.item,'sm')}</span>
    <span class="ds-list-row__body">
      <span class="ds-list-row__head">
        <b class="ds-list-row__title">${h(row.item.name)}</b>
        <span class="kx-row-tag">${h(row.kindLabel || row.kind)}</span>
        ${row.badge ? `<span class="kx-row-buff">${h(row.badge)}</span>` : ''}
      </span>
      <small class="ds-list-row__meta">${h(row.meta)}</small>
    </span>
    <span class="kx-row-state ${row.tone}">${h(row.status)}</span>
  </button></li>`;
}

export function laboratoryView(state,ui={},scene='') {
  const sel=laboratorySelection(ui);
  const bench=LAB_WORKBENCHES.find(row=>row.id===sel.bench);
  const benches=labBenches(state);
  const model=fieldView(state);
  const researchBlock=labBlock(state);
  const block=state.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.' : combatEngaged(state) && !usesLegacyCombatRules(state) ? '전투를 마치거나 철수한 뒤 이용할 수 있어.' : '';

  const benchCrafts=model.recipes.filter(recipe=>labWorkbenchForItem(recipe.result)===sel.bench);
  const benchResearches=labProjects(state).filter(row=>row.bench===sel.bench);
  const benchEnhances=sel.bench==='equipment' ? [...model.enhanceTargets].sort((a,b)=>Number(b.equipped)-Number(a.equipped)) : [];
  const fuseView=sel.bench==='other' ? stoneFuseView(state,sel.tray,{source:'lab'}) : null;

  const allEntries=sel.mode==='craft' ? benchCrafts.map(recipe=>{
    const ready=!block && !recipe.blocked;
    const summary=shortLine(manaRecoveryDescription(state,recipe.result.description || ''));
    const meta=[summary,recipe.coins ? formatCompactMoney(recipe.coins) : '',recipe.ownedResult ? '보유 '+recipe.ownedResult : ''].filter(Boolean).join(' · ');
    return {
      id:recipe.id,item:recipe.result,source:recipe,kind:category(recipe.result),kindLabel:categoryLabel(recipe.result),ready,
      search:words(recipe.result,recipe.ingredients.map(i=>i.label).join(' ')),
      status:ready ? '제작 가능' : '제작 불가',tone:ready ? 'is-ok' : 'is-short',
      badge:recipe.bonusActive ? '×2' : '',meta:meta || categoryLabel(recipe.result),owned:recipe.ownedResult,
    };
  }) : sel.mode==='research' ? benchResearches.map(row=>{
    const ready=!researchBlock && !row.done && !row.active && !row.blocked;
    const meta=[row.project.zoneName,duration(row.minutes),formatCompactMoney(row.project.coins)].filter(Boolean).join(' · ');
    return {
      id:row.project.id,item:row.project.result,source:row,kind:category(row.project.result),kindLabel:categoryLabel(row.project.result),
      zone:row.project.zoneId,zoneName:row.project.zoneName,
      ready,done:row.done,search:words(row.project.result,row.needs.map(n=>n.name).join(' ')),
      status:row.done ? '연구 완료' : row.active ? '연구 중' : ready ? '연구 가능' : '연구 불가',
      tone:row.done ? 'is-ok' : row.active ? 'is-buy' : ready ? 'is-ok' : 'is-short',
      badge:row.active ? '진행 중' : '',meta,
    };
  }) : sel.mode==='fuse' ? (fuseView?.stones || []).map(stone=>{
    const nextTier=FUSE_TIER_NEXT[stone.tier];
    const meta=[`${stone.statWord} +${stone.bonus}`,`보유 ${stone.owned}`,`여분 ${stone.spare}`,nextTier ? `→ ${nextTier}` : '최고 등급'].join(' · ');
    return {
      id:stone.id,item:stone,source:stone,kind:FUSE_TIER_LABEL[stone.tier] || stone.gearTier,kindLabel:stone.gearTier,
      ready:Boolean(stone.canAdd || stone.inTray>0),
      search:`${stone.name} ${stone.statWord} ${stone.stat} ${stone.gearTier} ${FUSE_TIER_LABEL[stone.tier] || ''}`.toLocaleLowerCase('ko'),
      status:stone.note || '+ 담기',
      tone:stone.canAdd ? 'is-ok' : stone.inTray>0 ? 'is-buy' : 'is-short',
      meta,
    };
  }) : benchEnhances.map(gear=>{
    const item=model.bag.find(entry=>entry.id===gear.id);
    const level=gear.enhancement?.level || 0;
    const ready=!block && gear.options.some(o=>!o.blocked);
    const maxed=level>=5;
    const meta=[gear.baseStatsSummary,'강화 +'+level+' / +5'].filter(Boolean).join(' · ');
    return {
      id:gear.id,item,source:gear,kind:slots[gear.wearSlot],kindLabel:itemSubcategoryLabel(item || gear,slots[gear.wearSlot]),ready,equipped:gear.equipped,
      search:words(item || gear),
      status:maxed ? '최대 +5' : ready ? '+'+level+' · 가능' : '+'+level,
      tone:maxed ? 'is-buy' : ready ? 'is-ok' : 'is-short',
      badge:gear.equipped ? '장착 중' : '',meta,
    };
  });

  const filterDefs=sel.mode==='research'
    ? [['all','전체 '+allEntries.length],['ready','연구 가능 '+allEntries.filter(r=>r.ready).length],['done','완료 '+allEntries.filter(r=>r.done).length]]
    : sel.mode==='enhance'
      ? [['all','전체 '+allEntries.length],['ready','강화 가능 '+allEntries.filter(r=>r.ready).length],['equipped','장착 중 '+allEntries.filter(r=>r.equipped).length]]
      : sel.mode==='fuse'
        ? [['all','전체 '+allEntries.length],['ready','합성 가능 '+allEntries.filter(r=>r.ready).length]]
        : [['all','전체 '+allEntries.length],['ready','제작 가능 '+allEntries.filter(r=>r.ready).length]];
  const filterId=filterDefs.some(([id])=>id===sel.filter) ? sel.filter : 'all';
  const kinds=[...new Set(allEntries.map(row=>row.kind))];
  const zones=[...new Map(allEntries.filter(row=>row.zone).map(row=>[row.zone,row.zoneName])).entries()];

  const entries=allEntries.filter(row=>(sel.kind==='all' || row.kind===sel.kind)
    && (sel.zone==='all' || sel.mode!=='research' || row.zone===sel.zone)
    && (filterId==='all' || (filterId==='ready' ? row.ready : filterId==='done' ? row.done : row.equipped))
    && matches(row.search,sel.search));

  const pages=Math.max(1,Math.ceil(entries.length/20));
  const page=Math.max(0,Math.min(pages-1,Number(sel.page) || 0));
  const visible=entries.slice(page*20,page*20+20);
  const selected=(sel.pick && entries.find(row=>row.id===sel.pick)) || visible[0] || null;

  const hero=sel.mode==='fuse' ? fuseHero(state,model,fuseView,block)
    : !selected ? emptyHero(bench,sel.mode)
      : sel.mode==='craft' ? craftHero(state,model,selected,sel,block)
        : sel.mode==='research' ? researchHero(state,selected,researchBlock)
          : enhanceHero(state,model,selected,sel,block);

  const modeCounts={craft:benchCrafts.length,research:benchResearches.length,enhance:benchEnhances.length,fuse:fuseView?.stones.length || 0};
  const modeEntries=Object.entries(modes).filter(([id])=>(id!=='enhance' || sel.bench==='equipment') && (id!=='fuse' || sel.bench==='other'));
  const subtabs=modeEntries.map(([id,label])=>`<button type="button" id="lab-subtab-${id}" aria-controls="lab-subpanel" tabindex="${sel.mode===id ? 0 : -1}" class="yard-pet-subtab" role="tab" data-act="lab-mode" data-id="${id}" aria-selected="${sel.mode===id}"><span class="ds-tab__label">${h(label)}</span><span class="ds-badge ds-badge--count" data-tone="${sel.mode===id ? 'accent' : 'neutral'}">${modeCounts[id]}</span></button>`).join('');

  const filterButtons=filterDefs.map(([id,label])=>`<button type="button" class="ds-chip" data-act="lab-filter" data-id="${id}" aria-pressed="${id===filterId}">${h(label)}</button>`).join('');
  const kindSelect=kinds.length>1
    ? `<select class="ds-select ds-select--sm kx-select" data-lab-control="kind" aria-label="${sel.mode==='fuse' ? '등급' : '종류'}"><option value="all"${sel.kind==='all' ? ' selected' : ''}>${sel.mode==='fuse' ? '등급' : '종류'}: 전체</option>${kinds.map(k=>`<option value="${h(k)}"${k===sel.kind ? ' selected' : ''}>${h(k)}</option>`).join('')}</select>` : '';
  const zoneSelect=sel.mode==='research' && zones.length>1
    ? `<select class="ds-select ds-select--sm kx-select" data-lab-control="zone" aria-label="구역"><option value="all"${sel.zone==='all' ? ' selected' : ''}>구역: 전체</option>${zones.map(([id,name])=>`<option value="${h(id)}"${id===sel.zone ? ' selected' : ''}>${h(name)}</option>`).join('')}</select>` : '';

  const emptyMessage=sel.mode==='fuse' && !allEntries.length
    ? '가진 마력석이 없다. 던전 보스·곁방 상자·떠돌이 마석상·마력석 세공에서 얻을 수 있다.'
    : '조건에 맞는 항목이 없다. 검색어나 필터를 바꿔 본다.';
  const listHtml=visible.length
    ? `<ul class="ds-list ds-list--boxed kx-list lab-list" data-list-key="${h([sel.bench,sel.mode,sel.search,sel.kind,filterId,sel.zone,page].join('|'))}" aria-label="${modes[sel.mode]} 목록">${visible.map(row=>sel.mode==='fuse' ? fuseListRow(row,fuseView) : listRow(row,row===selected)).join('')}</ul>`
    : `<p class="ds-empty ds-empty--compact yard-empty lab-empty">${h(emptyMessage)}</p>`;

  const pager=pages>1
    ? `<div class="lab-pager"><span>${entries.length}종</span><span class="yard-status-gap"></span><button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn is-mini" data-act="lab-page" data-id="${page-1}"${disabled(page===0 ? '첫 페이지' : '')}><span>이전</span></button><span class="dossier-mono">${page+1} / ${pages}</span><button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn is-mini" data-act="lab-page" data-id="${page+1}"${disabled(page===pages-1 ? '마지막 페이지' : '')}><span>다음</span></button></div>` : '';

  const doneCount=labDoneCount(state);
  const busyCount=benches.filter(row=>row.project).length;
  const readyCount=benches.filter(row=>row.done).length;
  const curious=catDuties(state).curious;

  return `<div class="yard-room yard-lab lab-workshop">
    ${dsStatusBar({className:'yard-status',
      start:`${chip('연구 완료 '+doneCount+' / '+LAB_RESEARCH_TOTAL)}${chip('작업대 '+busyCount+' / 3')}${readyCount ? chip('완료 '+readyCount,'point') : ''}${curious && labOpen(state) ? chip('호기심꾼 · '+curious.name,'sub') : ''}`,
      end:`<span class="yard-status-muted lab-status-money">${renderMoney(model.coins)}</span>`})}
    <div class="yard-pane is-pet-layout is-lab-layout" data-ds-split="stage-aside">
      ${block ? `<p class="ds-alert yard-notice" data-tone="accent" data-kind="blocked" role="status">${h(block)}</p>` : ''}
      <div class="yard-pet-left" data-ds-split-part="main">
        ${scene}
        ${benchStrip(state,sel,benches,researchBlock)}
        ${helperBanner(state)}
      </div>
      <div class="yard-pet-right" data-ds-split-part="aside" id="lab-workbench-panel" role="region" aria-label="${h(bench.name)}">
        ${hero}
        <section class="yard-pet-subpanel kx-subpanel lab-subpanel" aria-label="${h(bench.name)} 작업">
          <div class="lab-subhead">
            <b>${h(bench.name)}</b>
            <small>${h(bench.description)}</small>
            <span class="yard-status-gap"></span>
            <span class="lab-subhead-count dossier-mono">${entries.length}종</span>
          </div>
          <div class="yard-pet-subtabs${modeEntries.length===3 ? ' is-three' : ''}" data-ds-tabs="panel" data-layout="fixed" role="tablist" aria-label="${h(bench.name)} 메뉴">${subtabs}</div>
          <div class="yard-pet-subbody kx-subbody" role="tabpanel" id="lab-subpanel" aria-labelledby="lab-subtab-${h(sel.mode)}">
            ${sel.mode==='research' && researchBlock ? `<p class="ds-hint lab-sub-warn" role="status">${h(researchBlock)}</p>` : ''}
            <div class="kx-controls lab-controls">
              <span class="yard-seg" role="group" aria-label="항목 걸러 보기">${filterButtons}</span>
              ${kindSelect || zoneSelect ? `<span class="kx-selects">${kindSelect}${zoneSelect}</span>` : ''}
            </div>
            <div class="lab-search-bar">
              ${dsSearch({value: sel.search, placeholder: '이름 · 재료 · 효과 검색', label: '연구실 검색', inputClass: 'lab-search-input', attrs: 'data-lab-search'})}
            </div>
            ${listHtml}
            ${pager}
          </div>
        </section>
      </div>
    </div>
  </div>`;
}
