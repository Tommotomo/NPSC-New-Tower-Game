// 뒤뜰 주방 탭 (수정 1안 · 뒤뜰 A안 통일 집중형).
// [왼쪽: 클릭 가능한 부엌 맵(552×336) · 화덕 현황 바 · 식사 효과 1줄 | 오른쪽: 양피지 집중 카드 · 3 서브탭(요리하기 · 식탁 · 장보기)]
// 픽셀 규칙: 원본 36px 아이콘은 36px(.x1) · 72px(.x2)로만 쓴다. 글줄 높이는 정수 px로 둔다(yard.css 주방 절).
import {dsIcon, dsQtyAction, dsStatusBar, dsStatusChip, escapeHTML as h, formatDuration} from './shared.js';
import {formatCompactMoney,renderMoney} from './money.js';
import {
  KITCHEN_CONTINENTS,KITCHEN_KINDS,MEAL_BUFFS,QUALITY_MULT,QUALITY_STARS,
  kitchenIconPath,kitchenTasteLabel,pantryById,regionPantryById,
} from '../game/kitchen-data.js';
import {
  kitchenBlock,kitchenBooks,kitchenLocal,kitchenMaxServings,kitchenOpen,kitchenPantry,kitchenRecipes,kitchenStoves,kitchenStoveUpgrade,kitchenTable,
} from '../game/kitchen.js';
import {pantrySubSection,yardUpgradeCards} from './yard-upgrades.js';
import {mealSummary} from '../game/kitchen-meal.js';
import {manaRecovery,manaRecoveryDescription} from '../game/mana-recovery.js';
import {labItemById} from '../game/lab-data.js';
import {fieldView} from '../game/field-kit.js';

const ART = './assets/yard/';
const CONT_ALL = '전체';
const chip = (text,tone='')=>dsStatusChip(text,tone);
const px = (cell,size,extra='')=>`<img class="kx-px x${size===72 ? 2 : 1}${extra ? ' '+extra : ''}" src="${h(kitchenIconPath(cell))}" width="${size}" height="${size}" alt="" draggable="false">`;
const stars = q=>q>1 ? QUALITY_STARS[q] : '';
const qualityDiamonds = q=>`<span class="kx-quality-pips" aria-hidden="true">${[1,2,3].map(i=>`<i class="${i<=q ? 'is-on' : ''}"></i>`).join('')}</span>`;
const steamWisps = `<span class="kx-steam" aria-hidden="true"><i></i><i></i><i></i></span>`;
const span = minutes => formatDuration(minutes);

// 회복 문구. 품질이 있으면 그 배율을 쓴다. 연구실에서 옮겨 온 요리는 원래 설명을 쓴다.
function dishEffect(state,dish,quality=1) {
  if (dish.legacyId) {
    const desc=(dish.description || labItemById.get(dish.legacyId)?.description || '').replace(/ (연구실에서 연 제작법으로 만든다|보스 전리품 연구로 연 소지품|뒤뜰 주방에서 만든다)\.$/u,'');
    return manaRecoveryDescription(state,desc.split('. ').slice(1).join('. ') || desc);
  }
  const m=QUALITY_MULT[quality] || 1, r=n=>Math.round(n*m);
  return [dish.hp && 'HP '+r(dish.hp)+'%',dish.mp && manaRecovery(state,r(dish.mp),{percent:true}).label,dish.party && '나와 일행 HP '+r(dish.party)+'%'].filter(Boolean).join(' · ');
}

// 각 재료 칸에 지금 있는 곳의 장보기 구매 정보를 붙인다.
function enrichNeeds(state,row) {
  let quickBuyCost=0, allMissingBuyable=true, hasMissing=false;
  const needs=row.needs.map((need,index)=>{
    const spec=row.dish.ingredients[index];
    const buyItem=spec?.ids.map(id=>pantryById.get(id) || regionPantryById.get(id)).find(it=>it && (!it.region || it.region===state.place)) || null;
    const deficit=Math.max(0,need.qty-need.owned);
    if (!need.ok) {
      hasMissing=true;
      if (buyItem && deficit>0) quickBuyCost+=buyItem.price*deficit;
      else allMissingBuyable=false;
    }
    return {...need,buyItem,deficit};
  });
  return {needs,quickBuyCost:hasMissing && allMissingBuyable ? quickBuyCost : 0};
}

// ------------------------------------------------------------------ 좌측: 클릭 가능한 부엌 맵 · 화덕 현황 바 · 식사 효과 1줄

function sceneView(stoves,table,local,sub) {
  const ready=stoves.filter(s=>!s.empty && s.done).length;
  const cooking=stoves.filter(s=>!s.empty && !s.done).length;
  const tableTotal=table.reduce((sum,row)=>sum+row.owned,0);
  const hasNewBook=Boolean(local?.book && !local.bought);
  const stoveLine=ready ? '완성 '+ready+'개!' : cooking ? '조리 중 '+cooking+'/'+stoves.length : '비어 있음';
  const stoveTone=ready ? 'done' : cooking ? 'on' : '';
  const counterLine=hasNewBook ? '장보기 · 요리책!' : '장보기';
  const tableLine=tableTotal ? '요리 '+tableTotal+'개' : '비어 있음';
  return `<section class="cat-nest yard-field yard-lab-scene kx-scene" aria-label="주방">
    <div class="cat-nest-scroll"><div class="cat-nest-stage" style="background-image:url('${ART}kitchen.png')">
      <button type="button" class="ds-hotspot" data-act="kitchen-map" data-id="stove" aria-pressed="${sub==='cook'}" style="left:102px;top:40px;width:210px;height:88px" title="화덕 · 요리하기">
        <span class="ds-hotspot__label"${stoveTone ? ` data-tone="${stoveTone}"` : ''}><b>화덕</b><small>${h(stoveLine)}</small></span>
      </button>
      <button type="button" class="ds-hotspot" data-act="kitchen-map" data-id="counter" aria-pressed="${sub==='pantry'}" style="left:316px;top:52px;width:144px;height:74px" title="조리대 · 장보기와 향토 요리책">
        <span class="ds-hotspot__label"${hasNewBook ? ' data-tone="on"' : ''}><b>조리대</b><small>${h(counterLine)}</small></span>
      </button>
      <button type="button" class="ds-hotspot" data-act="kitchen-map" data-id="table" aria-pressed="${sub==='table'}" style="left:154px;top:150px;width:244px;height:104px" title="식탁 · 만든 요리 먹기와 선물">
        <span class="ds-hotspot__label"${tableTotal ? ' data-tone="on"' : ''}><b>식탁</b><small>${h(tableLine)}</small></span>
      </button>
      <span class="cat-nest-note" aria-hidden="true">구역을 눌러 이동</span>
    </div></div>
  </section>`;
}

function stoveStrip(state,stoves,block) {
  const off=block ? ` disabled title="${h(block)}"` : '';
  const up=kitchenStoveUpgrade(state);
  const ready=stoves.filter(s=>!s.empty && s.done).length;
  const used=stoves.filter(s=>!s.empty).length;
  const coins=state.field?.coins ?? 0;
  const cards=stoves.map(stove=>{
    if (stove.empty) {
      return `<div class="ds-work-slot" data-state="empty">
        <span class="ds-work-slot__plus" aria-hidden="true">+</span>
        <span class="ds-work-slot__info"><b class="ds-work-slot__title">화덕 ${stove.index+1} · 비어 있음</b><small class="ds-work-slot__meta">요리를 골라 올린다</small></span>
      </div>`;
    }
    const act=stove.done
      ? `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-primary is-mini" data-act="kitchen-take" data-id="${stove.index}"${off}><span>꺼내기</span></button>`
      : `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn is-mini" data-act="kitchen-cancel" data-id="${stove.index}"${off} title="재료를 돌려받는다"><span>내리기</span></button>`;
    return `<div class="ds-work-slot" data-state="${stove.done ? 'done' : 'running'}">
      <div class="ds-work-slot__top">
        <span class="ds-work-slot__media">${px(stove.dish.icon,36)}</span>
        <span class="ds-work-slot__info">
          <b class="ds-work-slot__title">${h(stove.dish.name)}${stove.quality>1 ? ` <span class="kx-stars">${stars(stove.quality)}</span>` : ''}</b>
          <small class="ds-work-slot__meta">화덕 ${stove.index+1} · ${stove.qty}인분 · ${stove.done ? '완성!' : h(span(stove.left))+' 남음'}</small>
        </span>
      </div>
      <div class="ds-work-slot__foot">
        <span class="ds-progress"${stove.done ? ' data-done="true"' : ''}><i style="width:${Math.round(stove.progress*100)}%"></i></span>
        ${act}
      </div>
    </div>`;
  }).join('');
  return `<section class="kx-stove-strip" aria-label="화덕 현황">
    <div class="kx-strip-head">
      <div class="ds-section-head"><h3 class="ds-section-head__title">화덕 현황</h3>${chip(used+' / '+stoves.length+'칸')}</div>
      <span class="yard-status-gap"></span>
      ${ready>0 ? `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-mini is-primary" data-act="kitchen-take-all"${off}><span>모두 꺼내기 (${ready})</span></button>` : ''}
      ${up ? `<button type="button" class="ds-btn ${coins<up.cost || block ? 'ds-btn--secondary' : 'ds-btn--primary is-primary'} ds-btn--sm cat-btn is-mini" data-act="kitchen-stove"${off || (coins<up.cost ? ' disabled title="동화가 모자라."' : '')} title="화덕 ${up.next}칸으로 늘린다"><span>+ 화덕 늘리기 · ${h(formatCompactMoney(up.cost))}</span></button>` : ''}
    </div>
    <div class="kx-stove-grid" data-cols="${stoves.length>=3 ? 3 : 2}">${cards}</div>
  </section>`;
}

function mealBanner(state,meal,hasTable) {
  if (meal) {
    const info=MEAL_BUFFS[meal.buff];
    const rest=(meal.charges ? meal.charges+'회 · ' : '')+span(meal.left)+' 남음';
    return `<div class="kx-meal-bar is-active" role="status">
      <span class="kx-meal-text"><b>식사 효과 · ${h(meal.label)}</b><small>${h(manaRecoveryDescription(state,info?.text))}</small></span>
      <span class="kx-meal-time dossier-mono">${h(rest)}</span>
    </div>`;
  }
  return `<div class="kx-meal-bar">
    <span class="kx-meal-text"><small>적용 중인 식사 효과 없음 · 식탁에서 효과 요리를 먹으면 12시간 유지된다</small></span>
    ${hasTable ? `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn is-mini" data-act="kitchen-sub" data-id="table"><span>식탁 가기</span></button>` : ''}
  </div>`;
}

// ------------------------------------------------------------------ 우측 상단: 맥락별 양피지 집중 카드 (.yard-bench.kx-hero)

function cookHero(state,row,qty,freeStove,block,local) {
  if (!row) {
    return `<section class="yard-bench ds-inspector ds-inspector--empty kx-hero" data-surface="parchment" aria-label="요리 상세">
      <span class="yard-label">요리 상세</span>
      <p class="ds-hint">아래 요리 수첩에서 요리를 고르면 재료와 효과를 확인하고 바로 화덕에 올릴 수 있다.</p>
    </section>`;
  }
  const {dish,kind}=row;
  const off=block ? ` disabled title="${h(block)}"` : '';
  const coins=state.field?.coins ?? 0;
  const buff=dish.buff ? MEAL_BUFFS[dish.buff] : null;
  if (!row.known) {
    const book=row.book;
    const here=Boolean(local?.book && book && local.book.region===book.region && !local.bought);
    return `<section class="yard-bench ds-inspector kx-hero is-locked" data-surface="parchment" aria-label="${h(dish.name)}">
      <div class="ds-inspector__top">
        <div class="ds-inspector__media kx-hero-pic is-locked">${px(dish.icon,72)}</div>
        <div class="ds-inspector__head">
          <div class="ds-inspector__title"><strong class="ds-inspector__name">${h(dish.name)}</strong><span class="ds-badge ds-badge--status yard-kind" data-kind="gear">${h(kind.label)} · 미습득</span></div>
          <p class="kx-hero-line"><em>배우는 곳</em> ${h(book ? book.continent+' · '+book.city+'에서 「'+book.name+'」('+formatCompactMoney(book.price)+') 구매' : '아직 배울 곳을 모른다')}</p>
          <p class="kx-hero-line"><em>예상 효과</em> ${h([dishEffect(state,dish,1),buff && buff.label+' ('+manaRecoveryDescription(state,buff.text)+')'].filter(Boolean).join(' · ') || '—')}</p>
          ${here ? `<div class="kx-hero-inline-act"><button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-primary is-mini" data-act="kitchen-book" data-id="${h(book.region)}"${off || (coins>=book.price ? '' : ' disabled title="동화가 모자라."')}><span>지금 여기서 요리책 사기 · ${h(formatCompactMoney(book.price))}</span></button></div>`
            : `<p class="ds-hint">${h(book ? book.city+'에 머물 때 주방 장보기에서 살 수 있다.' : '')}</p>`}
        </div>
      </div>
    </section>`;
  }
  const q=row.ok ? row.quality : 1;
  const taste=kitchenTasteLabel(dish.tasteTag);
  const baseGift=dish.item?.giftBonus || 0;
  const giftText=baseGift ? '선물 +'+(baseGift+(q-1)) : '';
  const {needs,quickBuyCost}=enrichNeeds(state,row);
  const needChips=needs.map(n=>{
    const canBuy=!n.ok && n.buyItem && n.deficit>0 && !block;
    const cost=n.buyItem ? n.buyItem.price*n.deficit : 0;
    const buyBtn=canBuy
      ? `<button type="button" class="ds-btn ds-btn--ghost ds-btn--xs kx-need-buy" data-act="kitchen-buy" data-id="${h(n.buyItem.id)}" data-count="${n.deficit}"${coins<cost ? ' disabled title="동화가 모자라."' : ''}>+${n.deficit} 사기 (${h(formatCompactMoney(cost))})</button>`
      : '';
    return `<span class="kx-need" data-ok="${n.ok}"><span>${dsIcon(n.ok ? 'check' : 'x', {size: 'xs'})} ${h(n.label)} ${n.owned}/${n.qty}</span>${buyBtn}</span>`;
  }).join('');
  const cookLock=block || (freeStove<0 ? '빈 화덕이 없어. 다 된 요리를 먼저 꺼내 줘.' : row.ok ? '' : '재료가 모자라.');
  const cookLabel=freeStove>=0 ? '화덕 '+(freeStove+1)+'에 올리기 · '+span(dish.minutes) : '빈 화덕 없음';
  const qualityLine=dish.legacyId ? ''
    : `<p class="kx-hero-line"><em>예상 품질</em> ${q>1 ? `<span class="ds-badge ds-badge--status kx-hero-star" data-tone="accent">품질 ${q}</span> 제철 작물 · 목장 가공품 투입 (회복 ×${QUALITY_MULT[q]})` : '기본 품질 · 제철 작물이나 치즈 · 마요네즈 · 트러플을 넣으면 품질이 오른다'}</p>`;
  const place=dish.starter ? '' : (row.book?.city || '');
  return `<section class="yard-bench ds-inspector kx-hero" data-surface="parchment" aria-label="${h(dish.name)}">
    <div class="ds-inspector__top">
      <div class="ds-inspector__media kx-hero-pic is-plated">${steamWisps}<span class="kx-platter-rim" aria-hidden="true"></span>${px(dish.icon,72)}${row.ok && q>1 ? `<span class="kx-hero-badge">${qualityDiamonds(q)}<span>${stars(q)}</span></span>` : ''}</div>
      <div class="ds-inspector__head">
        <div class="ds-inspector__title">
          <strong class="ds-inspector__name">${h(dish.name)}</strong>
          <span class="ds-badge ds-badge--status yard-kind" data-kind="tool">${h(kind.label+' · '+span(dish.minutes))}</span>
          ${place ? `<span class="ds-inspector__meta">${h(place)}</span>` : ''}
          <span class="yard-status-gap"></span>
          <span class="ds-inspector__meta dossier-mono">보유 ${row.owned}</span>
        </div>
        <p class="kx-hero-line"><em>회복</em> ${h([dishEffect(state,dish,q) || '—',taste,giftText].filter(Boolean).join(' · '))}</p>
        ${buff ? `<p class="kx-hero-line"><em>식사 효과</em> <strong class="kx-hero-accent">${h(buff.label)}</strong> · ${h(manaRecoveryDescription(state,buff.text))}${q>=3 && buff.kind!=='instant' && buff.kind!=='mana' ? ' <strong>(+1회)</strong>' : ''}</p>` : ''}
        ${qualityLine}
      </div>
    </div>
    <div class="kx-hero-needs">${needChips}</div>
    <div class="ds-inspector__foot">
      <span class="ds-stepper ds-stepper--sm ds-stepper--auto kx-qty" role="group" aria-label="인분 선택">
        <button type="button" class="ds-stepper__btn ds-stepper__dec" data-act="kitchen-qty" data-id="-1"${qty<=1 ? ' disabled' : ''} aria-label="한 인분 줄이기">${dsIcon('minus', {size: 'xs'})}</button>
        <span class="ds-stepper__readout ds-num">${qty}인분</span>
        <button type="button" class="ds-stepper__btn ds-stepper__inc" data-act="kitchen-qty" data-id="1"${qty>=kitchenMaxServings(state) ? ' disabled' : ''} aria-label="한 인분 늘리기">${dsIcon('plus', {size: 'xs'})}</button>
      </span>
      <span class="yard-status-gap"></span>
      ${quickBuyCost>0 && !block ? `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn is-mini" data-act="kitchen-buy-missing" data-id="${h(dish.id)}" data-count="${qty}"${coins<quickBuyCost ? ' disabled title="동화가 모자라."' : ''}><span>부족 재료 한 번에 사기 · ${h(formatCompactMoney(quickBuyCost))}</span></button>` : ''}
      <button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-primary" data-act="kitchen-cook" data-id="${h(dish.id)}" data-count="${qty}"${cookLock ? ` disabled title="${h(cookLock)}"` : ''}><span>${h(cookLabel)}</span></button>
    </div>
  </section>`;
}

function tableHero(state,table,sel,model) {
  if (!table.length || !sel) {
    return `<section class="yard-bench ds-inspector ds-inspector--empty kx-hero" data-surface="parchment" aria-label="식탁">
      <span class="yard-label">식탁 · 만든 요리</span>
      <p class="ds-hint">아직 식탁에 올린 요리가 없다. 화덕에서 다 된 요리를 꺼내면 여기서 바로 먹거나 동료에게 선물할 수 있다.</p>
    </section>`;
  }
  const bag=model?.bag?.find(item=>item.id===sel.itemId);
  const rev=h(model?.revision ?? state.field?.revision ?? 0);
  const eat=bag?.action==='use'
    ? `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-primary" data-act="field-action" data-command="use" data-id="${h(sel.itemId)}" data-revision="${rev}"${bag.blocked ? ` disabled title="${h(bag.blocked)}"` : ''}><span>지금 먹기</span></button>`
    : `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn" disabled title="먹는 요리가 아니야. 고양이 방 · 강아지 방에서 먹이로 준다."><span>먹이로 준다</span></button>`;
  const targets=model?.giftTargets || [];
  const gifts=bag?.giftBonus>0 && targets.length ? targets.map(name=>{
    const block=bag.giftTargetBlocks?.[name] || '';
    return `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn is-mini" data-act="field-action" data-command="gift" data-id="${h(sel.itemId)}" data-person="${h(name)}" data-revision="${rev}"${block || model.busy ? ` disabled title="${h(block || '진행 중인 장면을 먼저 마쳐 줘.')}"` : ''}><span>${h(name)}</span></button>`;
  }).join('') : '';
  const giftSection=bag?.giftBonus>0
    ? `<div class="kx-hero-gifts"><span class="kx-hero-gift-label">동행 일행에게 선물 · 신뢰 +${h(bag.giftBonus)}</span>${gifts || '<span class="ds-hint">곁에 있는 일행에게 건넬 수 있다</span>'}</div>`
    : '';
  const buff=sel.dish.buff ? MEAL_BUFFS[sel.dish.buff] : null;
  const taste=kitchenTasteLabel(sel.dish.tasteTag);
  return `<section class="yard-bench ds-inspector kx-hero" data-surface="parchment" aria-label="${h(sel.dish.name)}">
    <div class="ds-inspector__top">
      <div class="ds-inspector__media kx-hero-pic is-plated">${steamWisps}<span class="kx-platter-rim" aria-hidden="true"></span>${px(sel.dish.icon,72)}${sel.quality>1 ? `<span class="kx-hero-badge">${qualityDiamonds(sel.quality)}<span>${stars(sel.quality)}</span></span>` : ''}</div>
      <div class="ds-inspector__head">
        <div class="ds-inspector__title">
          <strong class="ds-inspector__name">${h(sel.dish.name)}${sel.quality>1 ? ` <span class="kx-hero-star">${stars(sel.quality)}</span>` : ''}</strong>
          <span class="yard-status-gap"></span>
          <span class="ds-inspector__meta dossier-mono">보유 ${sel.owned}개 · 가방 연동</span>
        </div>
        <p class="kx-hero-line"><em>회복</em> ${h([dishEffect(state,sel.dish,sel.quality || 1) || '—',taste].filter(Boolean).join(' · '))}</p>
        ${buff ? `<p class="kx-hero-line"><em>식사 효과</em> <strong class="kx-hero-accent">${h(buff.label)}</strong> · ${h(manaRecoveryDescription(state,buff.text))}${sel.quality>=3 && buff.kind!=='instant' && buff.kind!=='mana' ? ' <strong>(+1회)</strong>' : ''}</p>` : ''}
        <div class="kx-hero-inline-act">${eat}</div>
      </div>
    </div>
    ${giftSection}
  </section>`;
}

function pantryHero(state,local,block) {
  const off=block ? ` disabled title="${h(block)}"` : '';
  const coins=state.field?.coins ?? 0;
  const placeName=local?.name || '0층 문턱도시';
  const book=local?.book || null;
  const bookBox=book
    ? `<div class="kx-hero-book">
        <span class="kx-book-name"><strong>${h(book.name)}</strong><small>${h(local.name)} 향토 요리 ${book.dishes}가지가 수첩에 바로 적힌다</small></span>
        ${local.bought ? chip('소장 중','ok') : `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-primary is-mini" data-act="kitchen-book" data-id="${h(book.region)}"${off || (coins>=book.price ? '' : ' disabled title="동화가 모자라."')}><span>요리책 사기 · ${h(formatCompactMoney(book.price))}</span></button>`}
      </div>`
    : `<p class="ds-hint">0층과 모든 도시에서 기본 식재 11종을 살 수 있다. 다른 도시에 머물면 그 도시의 향토 요리책과 지역 식재가 여기 열린다.</p>`;
  return `<section class="yard-bench ds-inspector kx-hero" data-surface="parchment" aria-label="장터 특산">
    <div class="ds-inspector__title">
      <strong class="ds-inspector__name">${h(placeName)} 장터</strong>
      <span class="yard-status-gap"></span>
      <span class="ds-inspector__meta">${renderMoney(coins,{all:true})}</span>
    </div>
    ${bookBox}
  </section>`;
}

// ------------------------------------------------------------------ 우측 하단: 3 서브탭 본문 (요리하기 · 식탁 · 장보기)

function recipeRow(state,row,selected) {
  const {dish,kind}=row;
  const buff=dish.buff ? MEAL_BUFFS[dish.buff] : null;
  if (!row.known) {
    const book=row.book;
    return `<li class="ds-list-item kx-list-item"><button type="button" class="ds-list-row ds-list-row--interactive ds-list-row--boxed kx-row is-locked" data-act="kitchen-pick" data-id="${h(dish.id)}" aria-pressed="${selected}">
      <span class="ds-list-row__media kx-row-ico">${px(dish.icon,36)}</span>
      <span class="ds-list-row__body">
        <span class="ds-list-row__head"><b class="ds-list-row__title">${h(dish.name)}</b><span class="kx-row-tag">${h(kind.label)}</span></span>
        <small class="ds-list-row__meta">${h(book ? book.continent+' · '+book.city+' ('+formatCompactMoney(book.price)+')' : '미습득 향토 요리')}</small>
      </span>
      <span class="kx-row-state is-lock">미습득</span>
    </button></li>`;
  }
  const {quickBuyCost}=enrichNeeds(state,row);
  const stateTag=row.ok
    ? `<span class="kx-row-state is-ok">조리 가능${row.quality>1 ? ' '+stars(row.quality) : ''}</span>`
    : quickBuyCost>0
      ? `<span class="kx-row-state is-buy">장보기 ${h(formatCompactMoney(quickBuyCost))}</span>`
      : `<span class="kx-row-state is-short">재료 부족</span>`;
  return `<li class="ds-list-item kx-list-item"><button type="button" class="ds-list-row ds-list-row--interactive ds-list-row--boxed kx-row" data-act="kitchen-pick" data-id="${h(dish.id)}" aria-pressed="${selected}">
    <span class="ds-list-row__media kx-row-ico">${px(dish.icon,36)}</span>
    <span class="ds-list-row__body">
      <span class="ds-list-row__head">
        <b class="ds-list-row__title">${h(dish.name)}</b>
        <span class="kx-row-tag">${h(kind.label)}</span>
        ${buff ? `<span class="kx-row-buff">${h(buff.label)}</span>` : ''}
      </span>
      <small class="ds-list-row__meta">${h([dishEffect(state,dish,row.ok ? row.quality : 1),span(dish.minutes),row.owned ? '보유 '+row.owned : ''].filter(Boolean).join(' · '))}</small>
    </span>
    ${stateTag}
  </button></li>`;
}

function tableGrid(table,sel) {
  if (!table.length) return `<p class="ds-empty ds-empty--compact yard-empty" data-empty-art="plate">아직 만든 요리가 없다. 화덕에서 다 된 요리를 꺼내면 여기 모인다.</p>`;
  const tiles=table.map(row=>`<button type="button" class="kx-tile" data-act="kitchen-table" data-id="${h(row.itemId)}" aria-pressed="${row===sel}" title="${h(row.dish.name+' '+stars(row.quality))}">
    ${row.quality>1 ? `<span class="kx-star">${stars(row.quality)}</span>` : ''}<span class="kx-count">${row.owned}</span>${px(row.dish.icon,72)}<small>${h(row.dish.name)}</small>
  </button>`).join('');
  return `<p class="ds-hint">요리를 누르면 위 카드에서 먹거나 동료에게 선물할 수 있다 · 가방과 함께 연동된다</p><div class="kx-table">${tiles}</div>`;
}

// 장보기: 수량 토글 + 사기 단추 결합(DS 4-4-7 · 고정 묶음 「1개 | 5개」 금지). 살 수 있는 만큼만 올릴 수 있다.
function pantryRow(item,owned,coins,off) {
  const price=Math.max(1,Number(item.price) || 1);
  const affordable=Math.floor(coins/price);
  const blocked=Boolean(off) || affordable<1;
  const why=off ? (/title="([^"]*)"/u.exec(off)?.[1] || '') : affordable<1 ? '동화가 모자라.' : '';
  const qty=dsQtyAction({
    size:'sm',
    className:'kx-pantry-qty',
    stepper:{value:1,min:1,max:Math.max(1,Math.min(99,affordable)),disabled:blocked,label:`${item.name} 살 수량`,inputLabel:`${item.name} 살 수량 입력`},
    // v2.5 D4(A): 장보기 목록의 행마다 있는 「사기」는 보조 단추(주 버튼은 화면에 하나).
    button:{label:'사기',variant:'secondary',action:'kitchen-buy',id:item.id,disabled:blocked,attrs:`data-count="1"${why ? ` title="${h(why)}"` : ''}`},
  });
  return `<li class="kx-pantry-row">
    <span class="kx-cardico">${px(item.icon,36)}</span>
    <span class="kx-pantry-name"><b>${h(item.name)}</b><small>${renderMoney(item.price)} · 보유 ${owned}</small></span>
    ${qty}
  </li>`;
}

function pantryBody(state,local,block) {
  const off=block ? ` disabled title="${h(block)}"` : '';
  const coins=state.field?.coins ?? 0;
  const rows=kitchenPantry(state).map(({item,owned})=>pantryRow(item,owned,coins,off)).join('');
  const localSection=local?.pantry?.length
    ? `<div class="kx-pantry-group"><h4 class="kx-subhead">${h(local.name)} 전용 지역 식재<span>여기서만 판다</span></h4><ul class="kx-pantry">${local.pantry.map(({item,owned})=>pantryRow(item,owned,coins,off)).join('')}</ul></div>`
    : '';
  const subSection=pantrySubSection(state);
  const upgs=yardUpgradeCards(state,'kitchen');
  const upgradeSection=`<div class="kx-pantry-group"><h4 class="kx-subhead">주방 · 평상 편의 증축<span>완공 ${upgs.ownedCount} / ${upgs.totalCount}</span></h4>${upgs.html}</div>`;
  return `${subSection}${localSection}<div class="kx-pantry-group"><h4 class="kx-subhead">기본 식재 11종<span>0층과 모든 도시</span></h4><ul class="kx-pantry">${rows}</ul></div>${upgradeSection}`;
}

// ------------------------------------------------------------------ 메인 뷰

export function kitchenView(state,{sub='cook',kind='all',filter='known',pick=null,qty=1,tablePick=null,continent=CONT_ALL}={}) {
  if (!kitchenOpen(state)) {
    return `<div class="yard-room"><p class="ds-alert yard-notice" data-tone="info" role="status">녹종의 숲(1~10층)을 공략하면 주방이 열린다. 텃밭 · 목장 재료로 요리해 먹거나 선물한다.</p></div>`;
  }
  const block=kitchenBlock(state);
  const stoves=kitchenStoves(state);
  const local=kitchenLocal(state);
  const table=kitchenTable(state);
  const model=table.length ? fieldView(state) : null;
  const subId=['cook','table','pantry'].includes(sub) ? sub : 'cook';
  const maxServings=kitchenMaxServings(state);
  const servings=Math.max(1,Math.min(maxServings,Number(qty) || 1));

  const all=kitchenRecipes(state,1);
  const rowsQty=servings>1 ? new Map(kitchenRecipes(state,servings).map(row=>[row.dish.id,row])) : null;
  const knownAll=all.filter(row=>row.known);
  const readyAll=knownAll.filter(row=>row.ok);
  const learnAll=all.filter(row=>!row.known);
  const filterId=filter==='ready' ? 'ready' : filter==='learn' ? 'learn' : 'known';
  const contId=continent===CONT_ALL || KITCHEN_CONTINENTS.includes(continent) ? continent : CONT_ALL;

  const baseList=filterId==='ready' ? readyAll : filterId==='learn' ? learnAll : knownAll;
  const showCont=filterId==='learn' || new Set(knownAll.map(r=>r.dish.continent)).size>1;
  const inCont=showCont && contId!==CONT_ALL ? baseList.filter(row=>row.dish.continent===contId) : baseList;
  const kindId=kind==='all' || KITCHEN_KINDS.some(k=>k.id===kind) ? kind : 'all';
  const list=inCont.filter(row=>kindId==='all' || row.dish.kind===kindId);
  if (filterId==='known') list.sort((a,b)=>Number(b.ok)-Number(a.ok));

  const pickedBase=list.find(row=>row.dish.id===pick) || list[0] || knownAll[0] || null;
  const pickedRow=pickedBase && pickedBase.known && rowsQty ? {...pickedBase,...rowsQty.get(pickedBase.dish.id)} : pickedBase;
  const tableSel=table.find(row=>row.itemId===tablePick) || table[0] || null;

  const freeStove=stoves.findIndex(stove=>stove.empty);
  const used=stoves.filter(stove=>!stove.empty).length;
  const tableTotal=table.reduce((sum,row)=>sum+row.owned,0);
  const hasNewBook=Boolean(local?.book && !local.bought);
  const meal=mealSummary(state);
  const mealChip=meal ? chip('효과 · '+meal.label+(meal.charges ? ' '+meal.charges+'회' : '')+' · '+span(meal.left)+' 남음','point') : '';

  const hero=subId==='table'
    ? tableHero(state,table,tableSel,model)
    : subId==='pantry'
      ? pantryHero(state,local,block)
      : cookHero(state,pickedRow,servings,freeStove,block,local);

  const filterButtons=[
    ['ready','만들 수 있음 '+readyAll.length],
    ['known','보유 수첩 '+knownAll.length],
    ['learn','미습득 도감 '+learnAll.length],
  ].map(([id,label])=>`<button type="button" class="ds-chip" data-act="kitchen-filter" data-id="${id}" aria-pressed="${id===filterId}">${h(label)}</button>`).join('');

  const contSelect=showCont
    ? `<select class="ds-select ds-select--sm kx-select" data-kitchen-cont aria-label="대륙 고르기">
        ${[CONT_ALL,...KITCHEN_CONTINENTS].map(c=>`<option value="${h(c)}"${c===contId ? ' selected' : ''}>대륙: ${h(c)}</option>`).join('')}
      </select>`
    : '';
  const kindSelect=`<select class="ds-select ds-select--sm kx-select" data-kitchen-kind aria-label="갈래 고르기">
      <option value="all"${kindId==='all' ? ' selected' : ''}>갈래: 전체</option>
      ${KITCHEN_KINDS.map(k=>`<option value="${h(k.id)}"${k.id===kindId ? ' selected' : ''}>${h(k.label)}</option>`).join('')}
    </select>`;

  const cookBody=`<div class="kx-controls">
      <span class="yard-seg" role="group" aria-label="요리 걸러 보기">${filterButtons}</span>
      <span class="kx-selects">${contSelect}${kindSelect}</span>
    </div>
    ${list.length
      ? `<ul class="ds-list ds-list--boxed kx-list">${list.map(row=>recipeRow(state,row,Boolean(pickedBase && row.dish.id===pickedBase.dish.id))).join('')}</ul>`
      : `<p class="ds-empty ds-empty--compact yard-empty" data-empty-art="plate">${filterId==='ready' ? '지금 재료로 만들 수 있는 요리가 없다. 보유 수첩에서 부족한 기본 식재를 바로 사거나 텃밭 · 목장에서 재료를 모은다.' : filterId==='learn' ? '이 조건에는 더 배울 요리가 없다.' : '조건에 맞는 요리가 없다.'}</p>`}`;

  return `<div class="yard-room yard-kitchen kx-root">
    ${dsStatusBar({className:'yard-status',start:`${chip('요리 수첩 '+knownAll.length+' / '+all.length)}${chip('요리책 '+kitchenBooks(state).length)}${chip('화덕 '+used+' / '+stoves.length)}${mealChip}`,end:`<span class="yard-status-muted">${local ? h(local.name)+' · ' : ''}${renderMoney(state.field?.coins ?? 0,{all:true})}</span>`})}
    <div class="yard-pane is-pet-layout is-kitchen-layout" data-ds-split="stage-aside">
      ${block ? `<p class="ds-alert yard-notice" data-tone="accent" data-kind="blocked" role="status">${h(block)}</p>` : ''}
      <div class="yard-pet-left" data-ds-split-part="main">
        ${sceneView(stoves,table,local,subId)}
        ${stoveStrip(state,stoves,block)}
        ${mealBanner(state,meal,table.length>0)}
      </div>
      <div class="yard-pet-right" data-ds-split-part="aside">
        ${hero}
        <section class="yard-pet-subpanel kx-subpanel" aria-label="주방 작업">
          <div class="yard-pet-subtabs is-three" data-ds-tabs="panel" data-layout="fixed" role="tablist" aria-label="주방 메뉴">
            <button type="button" id="kx-subtab-cook" aria-controls="kx-subpanel-cook" tabindex="${subId==='cook' ? 0 : -1}" class="yard-pet-subtab" role="tab" data-act="kitchen-sub" data-id="cook" aria-selected="${subId==='cook'}"><span class="ds-tab__label">요리하기</span><span class="ds-badge ds-badge--count" data-tone="${subId==='cook' ? 'accent' : 'neutral'}">${readyAll.length}</span></button>
            <button type="button" id="kx-subtab-table" aria-controls="kx-subpanel-table" tabindex="${subId==='table' ? 0 : -1}" class="yard-pet-subtab" role="tab" data-act="kitchen-sub" data-id="table" aria-selected="${subId==='table'}"><span class="ds-tab__label">식탁</span><span class="ds-badge ds-badge--count" data-tone="${subId==='table' ? 'accent' : 'neutral'}">${tableTotal}</span></button>
            <button type="button" id="kx-subtab-pantry" aria-controls="kx-subpanel-pantry" tabindex="${subId==='pantry' ? 0 : -1}" class="yard-pet-subtab" role="tab" data-act="kitchen-sub" data-id="pantry" aria-selected="${subId==='pantry'}"><span class="ds-tab__label">장보기</span>${hasNewBook ? '<span class="ds-badge ds-badge--dot yard-dot" aria-label="새 요리책 있음"></span>' : ''}</button>
          </div>
          <div class="yard-pet-subbody kx-subbody" role="tabpanel" id="kx-subpanel-cook" aria-labelledby="kx-subtab-cook"${subId==='cook' ? '' : ' hidden'}>${cookBody}</div>
          <div class="yard-pet-subbody kx-subbody" role="tabpanel" id="kx-subpanel-table" aria-labelledby="kx-subtab-table"${subId==='table' ? '' : ' hidden'}>${tableGrid(table,tableSel)}</div>
          <div class="yard-pet-subbody kx-subbody" role="tabpanel" id="kx-subpanel-pantry" aria-labelledby="kx-subtab-pantry"${subId==='pantry' ? '' : ' hidden'}>${pantryBody(state,local,block)}</div>
        </section>
      </div>
    </div>
  </div>`;
}
