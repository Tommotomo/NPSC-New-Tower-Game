// 뒤뜰 주방 탭. [왼쪽: 부엌 맵(552×336, 1배) · 식탁 · 장보기(기본 · 이 도시) | 오른쪽: 화덕 · 요리 수첩]
// 픽셀 규칙: 원본 36px 아이콘은 36px(1배) · 72px(2배)로만 쓴다. 상자는 고정 px이고, 위로 쌓이는 글줄은 정수 px 높이다(yard.css 주방 절).
import {escapeHTML as h} from './shared.js';
import {KITCHEN_CONTINENTS,KITCHEN_KINDS,MEAL_BUFFS,QUALITY_MULT,QUALITY_STARS,kitchenIconPath,kitchenTasteLabel} from '../game/kitchen-data.js';
import {
  kitchenBlock,kitchenBooks,kitchenLocal,kitchenOpen,kitchenPantry,kitchenRecipes,kitchenStoves,kitchenStoveUpgrade,kitchenTable,
} from '../game/kitchen.js';
import {mealSummary} from '../game/kitchen-meal.js';
import {labItemById} from '../game/lab-data.js';
import {fieldView} from '../game/field-kit.js';

const ART = './assets/yard/';
const chip = (text,tone='')=>`<span class="yard-chip"${tone ? ` data-tone="${tone}"` : ''}>${h(text)}</span>`;
const px = (cell,size,extra='')=>`<img class="kx-px x${size===72 ? 2 : 1}${extra ? ' '+extra : ''}" src="${h(kitchenIconPath(cell))}" width="${size}" height="${size}" alt="" draggable="false">`;
const stars = q=>q>1 ? QUALITY_STARS[q] : '';

function span(minutes) {
  const m=Math.max(0,Math.round(minutes));
  const d=Math.floor(m/1440), hr=Math.floor(m%1440/60), mi=m%60;
  if (d) return d+'일'+(hr ? ' '+hr+'시간' : '');
  if (hr) return hr+'시간'+(mi && hr<3 ? ' '+mi+'분' : '');
  return Math.max(1,mi)+'분';
}

// 바닥 표지 자리(1배 좌표). 화덕·조리대·식탁을 가리지 않게 그 아래 바닥에 둔다. arrow는 세모가 가리킬 x(표지 왼쪽 기준).
const FLOOR_SPOTS = {
  2:[{left:90,top:112,width:118,arrow:65},{left:220,top:112,width:100,arrow:30}],
  3:[{left:90,top:112,width:118,arrow:65},{left:214,top:112,width:74,arrow:37},{left:292,top:112,width:74,arrow:8}],
};
const COUNTER_SPOT = {2:{left:347,top:112,width:72,arrow:36},3:{left:372,top:112,width:72,arrow:28}};
const TABLE_SPOT = {left:228,top:278,width:96,arrow:48};

function floorLabel(spot,title,line,on=false,tip='') {
  return `<span class="kx-floor"${on ? ' data-on="true"' : ''} style="left:${spot.left}px;top:${spot.top}px;width:${spot.width}px;--kx-arrow:${spot.arrow}px"${tip ? ` title="${h(tip)}"` : ''}><b>${h(title)}</b><small>${h(line)}</small></span>`;
}

// 회복 문구. 품질이 있으면 그 배율을 쓴다. 연구실에서 옮겨 온 요리는 원래 설명을 쓴다.
function dishEffect(dish,quality=1) {
  if (dish.legacyId) {
    const desc=labItemById.get(dish.legacyId)?.description || '';
    return desc.split('. ').slice(1).join('. ') || desc;
  }
  const m=QUALITY_MULT[quality] || 1, r=n=>Math.round(n*m);
  return [dish.hp && 'HP '+r(dish.hp)+'%',dish.mp && 'MP '+r(dish.mp)+'%',dish.party && '나와 일행 HP '+r(dish.party)+'%'].filter(Boolean).join(' · ');
}

function sceneView(stoves,table) {
  const n=stoves.length>=3 ? 3 : 2;
  const labels=stoves.slice(0,3).map((stove,index)=>{
    const spot=FLOOR_SPOTS[n][index];
    if (stove.empty) return floorLabel(spot,'화덕 '+(index+1),'비어 있음');
    const line=stove.done ? '다 됐다 · 꺼내기' : span(stove.left)+' 남음';
    return floorLabel(spot,'화덕 '+(index+1)+' · '+stove.dish.name,line,true,stove.dish.name+' '+stars(stove.quality)+' ×'+stove.qty);
  }).join('');
  const kinds=new Set(table.map(row=>row.dish.id)).size;
  return `<section class="cat-nest yard-field yard-lab-scene kx-scene" aria-label="주방">
    <div class="cat-nest-scroll"><div class="cat-nest-stage" style="background-image:url('${ART}kitchen.png')">
      ${labels}
      ${floorLabel(COUNTER_SPOT[n],'조리대','재료 손질')}
      ${floorLabel(TABLE_SPOT,'식탁',kinds ? '만든 요리 '+kinds+'종' : '비어 있음')}
    </div></div>
  </section>`;
}

function tableView(state,table,pick,model) {
  if (!table.length) return `<section class="yard-block kx-table-block" aria-label="식탁">
    <h3 class="yard-head">식탁 · 만든 요리</h3>
    <p class="yard-empty">아직 만든 요리가 없다. 오른쪽 요리 수첩에서 요리를 골라 화덕에 올린다.</p></section>`;
  const sel=table.find(row=>row.itemId===pick) || table[0];
  const total=table.reduce((sum,row)=>sum+row.owned,0);
  const tiles=table.map(row=>`<button type="button" class="kx-tile" data-act="kitchen-table" data-id="${h(row.itemId)}" aria-pressed="${row===sel}" title="${h(row.dish.name+' '+stars(row.quality))}">
      ${row.quality>1 ? `<span class="kx-star">${stars(row.quality)}</span>` : ''}<span class="kx-count">${row.owned}</span>${px(row.dish.icon,72)}<small>${h(row.dish.name)}</small></button>`).join('');
  const bag=model?.bag?.find(item=>item.id===sel.itemId);
  const rev=h(model?.revision ?? state.field?.revision ?? 0);
  const eat=bag?.action==='use'
    ? `<button type="button" class="cat-btn is-primary" data-act="field-action" data-command="use" data-id="${h(sel.itemId)}" data-revision="${rev}"${bag.blocked ? ` disabled title="${h(bag.blocked)}"` : ''}><span>먹기</span></button>`
    : `<button type="button" class="cat-btn" disabled title="먹는 요리가 아니야. 고양이 방 · 강아지 방에서 먹이로 준다."><span>먹이로 준다</span></button>`;
  const targets=model?.giftTargets || [];
  const gifts=bag?.giftBonus>0 && targets.length ? targets.map(name=>{
    const block=bag.giftTargetBlocks?.[name] || '';
    return `<button type="button" class="cat-btn is-mini" data-act="field-action" data-command="gift" data-id="${h(sel.itemId)}" data-person="${h(name)}" data-revision="${rev}"${block || model.busy ? ` disabled title="${h(block || '진행 중인 장면을 먼저 마쳐 줘.')}"` : ''}><span>${h(name)}</span></button>`;
  }).join('') : '';
  const giftLine=bag?.giftBonus>0
    ? (gifts ? `<div class="kx-gift"><span class="kx-gift-label">선물 · 호감도 +${h(bag.giftBonus)}</span>${gifts}</div>` : `<div class="kx-gift"><span class="kx-gift-label">선물 · 호감도 +${h(bag.giftBonus)} · 곁에 있는 일행에게 건넬 수 있다</span></div>`)
    : '';
  const buff=sel.dish.buff ? '효과 '+MEAL_BUFFS[sel.dish.buff].label+(sel.quality>=3 && MEAL_BUFFS[sel.dish.buff].kind!=='instant' && MEAL_BUFFS[sel.dish.buff].kind!=='mana' ? ' (+1회)' : '') : '';
  return `<section class="yard-block kx-table-block" aria-label="식탁">
    <h3 class="yard-head">식탁 · 만든 요리 ${chip(table.length+'가지 '+total+'개')}<span class="yard-status-gap"></span><span class="yard-head-note">가방에 함께 들어 있다</span></h3>
    <div class="kx-table">${tiles}</div>
    <div class="kx-use">
      ${px(sel.dish.icon,72)}
      <b>${h(sel.dish.name)}${sel.quality>1 ? ` <span class="kx-stars">${stars(sel.quality)}</span>` : ''}</b>
      <span class="kx-line">${h([dishEffect(sel.dish,sel.quality || 1),buff,kitchenTasteLabel(sel.dish.tasteTag)].filter(Boolean).join(' · '))}</span>
      <span class="kx-acts">${eat}</span>
      ${giftLine}
    </div>
  </section>`;
}

function pantryRow(item,owned,coins,off) {
  const can=n=>coins>=item.price*n;
  return `<li class="kx-pantry-row">
      <span class="kx-cardico">${px(item.icon,36)}</span>
      <span class="kx-pantry-name"><b>${h(item.name)}</b><small>${item.price}닢 · 보유 ${owned}</small></span>
      <button type="button" class="cat-btn is-mini" data-act="kitchen-buy" data-id="${h(item.id)}" data-count="1"${off || (can(1) ? '' : ' disabled title="동화가 모자라."')}><span>1개</span></button>
      <button type="button" class="cat-btn is-mini" data-act="kitchen-buy" data-id="${h(item.id)}" data-count="5"${off || (can(5) ? '' : ' disabled title="동화가 모자라."')}><span>5개</span></button>
    </li>`;
}

function pantryView(state,block) {
  const off=block ? ` disabled title="${h(block)}"` : '';
  const coins=state.field?.coins ?? 0;
  const local=kitchenLocal(state);
  const rows=kitchenPantry(state).map(({item,owned})=>pantryRow(item,owned,coins,off)).join('');
  let localBlock='';
  if (local && (local.book || local.pantry.length)) {
    const book=local.book;
    const bookRow=book ? `<div class="kx-book">
        <span class="kx-book-name"><b>${h(book.name)}</b><small>${h(local.name)} 요리 ${book.dishes}가지가 수첩에 적힌다</small></span>
        ${local.bought ? chip('샀다','ok') : `<button type="button" class="cat-btn is-mini is-primary" data-act="kitchen-book" data-id="${h(book.region)}"${off || (coins>=book.price ? '' : ' disabled title="동화가 모자라."')}><span>사기 · ${book.price}닢</span></button>`}
      </div>` : '';
    localBlock=`<h3 class="yard-head">이 도시 · ${h(local.name)}<span class="yard-status-gap"></span><span class="yard-head-note">여기서만 판다</span></h3>
      ${bookRow}
      ${local.pantry.length ? `<ul class="kx-pantry">${local.pantry.map(({item,owned})=>pantryRow(item,owned,coins,off)).join('')}</ul>` : ''}`;
  }
  return `<section class="yard-block kx-pantry-block" aria-label="장보기">
    ${localBlock}
    <h3 class="yard-head">장보기 · 기본 식재<span class="yard-status-gap"></span><span class="yard-head-note">0층과 도시에서 산다</span></h3>
    <ul class="kx-pantry">${rows}</ul>
  </section>`;
}

function stovePanel(state,stoves,block) {
  const off=block ? ` disabled title="${h(block)}"` : '';
  const up=kitchenStoveUpgrade(state);
  const ready=stoves.filter(stove=>!stove.empty && stove.done).length;
  const rows=stoves.map(stove=>{
    if (stove.empty) return `<div class="kx-stove"><span class="kx-pot is-empty"></span><b class="is-muted">화덕 ${stove.index+1} · 비어 있다</b><span></span><small class="kx-stove-sub">요리 수첩에서 요리를 골라 올린다</small></div>`;
    const act=stove.done
      ? `<button type="button" class="cat-btn is-primary is-mini" data-act="kitchen-take" data-id="${stove.index}"${off}><span>꺼내기</span></button>`
      : `<button type="button" class="cat-btn is-mini" data-act="kitchen-cancel" data-id="${stove.index}"${off} title="재료를 돌려받는다"><span>내리기</span></button>`;
    return `<div class="kx-stove"><span class="kx-pot">${px(stove.dish.icon,72)}</span>
      <b>화덕 ${stove.index+1} · ${h(stove.dish.name)}${stove.quality>1 ? ' <span class="kx-stars">'+stars(stove.quality)+'</span>' : ''} ×${stove.qty}</b>${act}
      <div class="kx-stove-sub"><span class="kx-bar"><i style="width:${Math.round(stove.progress*100)}%"></i></span><small>${stove.done ? '다 됐다' : h(span(stove.left))+' 남음'}</small></div></div>`;
  }).join('');
  return `<section class="yard-bench kx-bench" aria-label="화덕">
    <div class="yard-bench-top"><span class="yard-label">화덕</span><span class="yard-status-gap"></span>
      ${ready>1 ? `<button type="button" class="cat-btn is-mini is-primary" data-act="kitchen-take-all"${off}><span>모두 꺼내기</span></button>` : ''}
      ${up ? `<button type="button" class="cat-btn is-mini" data-act="kitchen-stove"${off || ((state.field?.coins ?? 0)<up.cost ? ' disabled title="동화가 모자라."' : '')} title="화덕 ${up.next}칸으로 늘린다"><span>화덕 늘리기 · ${up.cost}닢</span></button>` : ''}</div>
    <div class="kx-stoves">${rows}</div>
  </section>`;
}

const RECIPE_FILTERS = [['all','전체'],['ready','만들 수 있음'],['learn','배울 곳']];
const CONT_ALL = '전체';

function lockedCard(row) {
  const {dish,kind,book}=row;
  return `<li class="yard-card kx-lock" data-state="idle">
    <span class="kx-cardico">${px(dish.icon,36)}</span>
    <div class="yard-card-body">
      <div class="yard-card-top"><span class="yard-kind" data-kind="gear">${h(kind.label)} · 배울 요리</span><b>${h(dish.name)}</b></div>
      <small>${h(book ? book.city+'에서 「'+book.name+'」('+book.price+'닢)을 사면 적힌다' : '아직 배울 곳을 모른다')}</small>
    </div>
    <div class="yard-card-act"><span class="yard-card-state">${h(book ? book.continent+' · '+book.city : '')}</span></div>
  </li>`;
}

function recipeCard(row,open,qty,freeStove,block) {
  const {dish,kind}=row;
  const needs=`<span class="yard-needs">${row.needs.map(need=>`<span data-ok="${need.ok}">${need.ok ? '✓' : '✕'} ${h(need.label)} ${need.owned}/${need.qty}</span>`).join('')}</span>`;
  const lock=block || (freeStove<0 ? '빈 화덕이 없어.' : row.ok ? '' : '재료가 모자라.');
  const btnLabel=freeStove>=0 ? '화덕 '+(freeStove+1)+'에 올리기' : '올리기';
  const cook=`<button type="button" class="cat-btn${open ? ' is-primary' : ''}" data-act="kitchen-cook" data-id="${h(dish.id)}" data-count="${open ? qty : 1}"${lock ? ` disabled title="${h(lock)}"` : ''}><span>${open ? btnLabel : '올리기'}</span><small>${h(span(dish.minutes))}</small></button>`;
  const buff=dish.buff ? MEAL_BUFFS[dish.buff] : null;
  const taste=kitchenTasteLabel(dish.tasteTag);
  const q=row.ok ? row.quality : 1;
  const quality=!dish.legacyId && row.ok ? `<span><b>품질</b>${q>1 ? h(stars(q)+' · 제철 작물 · 목장 가공품을 넣었다') : '★ · 제철 작물이나 치즈 · 마요네즈 · 트러플을 넣으면 ★★'}</span>` : '';
  const body=open
    ? `<div class="kx-effects"><span><b>회복</b>${h(dishEffect(dish,q) || '—')}</span>${buff ? `<span><b>효과</b>${h(buff.label+' · '+buff.text)}</span>` : ''}${taste ? `<span><b>맛</b>${h(taste)}</span>` : ''}${quality}</div>${needs}`
    : `<small>${h([dishEffect(dish),buff && '효과 '+buff.label].filter(Boolean).join(' · '))}</small>${needs}`;
  const act=open
    ? `<div class="yard-card-act kx-card-act"><span class="kx-qty"><button type="button" data-act="kitchen-qty" data-id="-1"${qty<=1 ? ' disabled' : ''} aria-label="한 인분 줄이기">−</button>${qty}인분<button type="button" data-act="kitchen-qty" data-id="1"${qty>=3 ? ' disabled' : ''} aria-label="한 인분 늘리기">+</button></span>${cook}</div>`
    : `<div class="yard-card-act">${cook}</div>`;
  const place=dish.starter ? '' : (row.book?.city || '');
  return `<li class="yard-card${open ? ' kx-card-open' : ''}" data-state="idle">
    <button type="button" class="kx-cardico kx-card-pick" data-act="kitchen-pick" data-id="${h(dish.id)}" aria-label="${h(dish.name)} 자세히">${px(dish.icon,36)}</button>
    <div class="yard-card-body">
      <div class="yard-card-top"><span class="yard-kind" data-kind="tool">${h(kind.label+' · '+span(dish.minutes))}</span><b>${h(dish.name)}</b>${row.owned ? `<span class="yard-own">보유 ${row.owned}</span>` : ''}${place ? `<span class="yard-own">${h(place)}</span>` : ''}</div>
      ${body}
    </div>
    ${act}
  </li>`;
}

export function kitchenView(state,{kind='all',filter='all',pick=null,qty=1,tablePick=null,continent='본대륙'}={}) {
  if (!kitchenOpen(state)) {
    return `<div class="yard-room"><p class="yard-notice">녹종의 숲(1~10층)을 공략하면 주방이 열린다. 텃밭 · 목장 재료로 요리해 먹거나 선물한다.</p></div>`;
  }
  const block=kitchenBlock(state);
  const stoves=kitchenStoves(state);
  const servings=Math.max(1,Math.min(3,Number(qty) || 1));
  const all=kitchenRecipes(state,1).map(row=>({...row,continent:row.dish.continent}));
  const rowsQty=servings>1 ? new Map(kitchenRecipes(state,servings).map(row=>[row.dish.id,row])) : null;
  const table=kitchenTable(state);
  const model=table.length ? fieldView(state) : null;
  const filterId=RECIPE_FILTERS.some(([id])=>id===filter) ? filter : 'all';
  const contId=continent===CONT_ALL || KITCHEN_CONTINENTS.includes(continent) ? continent : '본대륙';
  const inCont=all.filter(row=>contId===CONT_ALL || row.continent===contId);
  const kinds=KITCHEN_KINDS.filter(k=>inCont.some(row=>row.dish.kind===k.id));
  const kindId=kind==='all' || kinds.some(k=>k.id===kind) ? kind : 'all';
  const match=row=>(kindId==='all' || row.dish.kind===kindId) &&
    (filterId==='all' ? true : filterId==='ready' ? row.known && row.ok : !row.known);
  const list=inCont.filter(match);
  const knownList=list.filter(row=>row.known);
  const open=knownList.find(row=>row.dish.id===pick) ? pick : knownList[0]?.dish.id;
  const freeStove=stoves.findIndex(stove=>stove.empty);
  const known=all.filter(row=>row.known).length, canCook=all.filter(row=>row.known && row.ok).length;
  const meal=mealSummary(state);
  const mealChip=meal ? chip('효과 · '+meal.label+(meal.charges ? ' '+meal.charges+'회' : '')+' · '+span(meal.left)+' 남음','point') : '';
  const used=stoves.filter(stove=>!stove.empty).length;
  const contTiles=[CONT_ALL,...KITCHEN_CONTINENTS].map(id=>{
    const rows=id===CONT_ALL ? all : all.filter(row=>row.continent===id);
    return `<button type="button" data-act="kitchen-cont" data-id="${h(id)}" aria-pressed="${id===contId}"><b>${h(id)}</b><span>${rows.filter(row=>row.known).length} / ${rows.length}</span></button>`;
  }).join('');
  const kindTiles=[['all','전체'],...kinds.map(k=>[k.id,k.label])].map(([id,label])=>{
    const rows=inCont.filter(row=>id==='all' || row.dish.kind===id);
    const dim=filterId!=='all' && !rows.some(row=>filterId==='ready' ? row.known && row.ok : !row.known);
    return `<button type="button" role="tab" data-act="kitchen-kind" data-id="${h(id)}" aria-selected="${id===kindId}"${dim ? ' class="is-dim"' : ''}><b>${h(label)}</b><span>${rows.filter(row=>row.known).length} / ${rows.length}</span></button>`;
  }).join('');
  const filterButtons=RECIPE_FILTERS.map(([id,label])=>`<button type="button" data-act="kitchen-filter" data-id="${id}" aria-pressed="${id===filterId}">${label}${id==='ready' ? ' '+canCook : ''}</button>`).join('');
  const cards=list.map(row=>row.known
    ? recipeCard(row.dish.id===open && rowsQty ? {...row,...rowsQty.get(row.dish.id)} : row,row.dish.id===open,servings,freeStove,block)
    : lockedCard(row)).join('');
  return `<div class="yard-room yard-kitchen kx-root">
    <div class="yard-status">${chip('요리 수첩 '+known+' / '+all.length)}${chip('요리책 '+kitchenBooks(state).length)}${chip('화덕 '+used+' / '+stoves.length)}${mealChip}<span class="yard-status-gap"></span><span class="yard-status-muted">동화 <b>${state.field?.coins ?? 0}</b>닢</span></div>
    <div class="yard-pane is-pet-layout is-lab-layout">
      ${block ? `<p class="yard-notice" data-kind="blocked">${h(block)}</p>` : ''}
      <div class="yard-pet-left">
        ${sceneView(stoves,table)}
        ${tableView(state,table,tablePick,model)}
        ${pantryView(state,block)}
      </div>
      <div class="yard-pet-right">
        ${stovePanel(state,stoves,block)}
        <section class="yard-pet-subpanel yard-lab-list" aria-label="요리 수첩">
          <h3 class="yard-head">요리 수첩 ${chip(known+' / '+all.length)}<span class="yard-status-gap"></span><span class="yard-seg" role="group" aria-label="요리 걸러 보기">${filterButtons}</span></h3>
          <div class="kx-conts" role="group" aria-label="대륙">${contTiles}</div>
          <div class="yard-zone-grid kx-kinds" role="tablist" aria-label="갈래">${kindTiles}</div>
          ${list.length ? `<ul class="yard-cards">${cards}</ul>`
            : `<p class="yard-empty">${filterId==='ready' ? '지금 재료로 만들 수 있는 요리가 없다. 장보기나 텃밭 · 목장에서 재료를 모은다.' : filterId==='learn' ? '이 갈래에는 더 배울 요리가 없다.' : '이 갈래에는 요리가 없다.'}</p>`}
        </section>
      </div>
    </div>
  </div>`;
}
