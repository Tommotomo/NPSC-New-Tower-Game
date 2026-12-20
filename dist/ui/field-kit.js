import {actionButton, dsIcon, dsQtyAction, dsSearch, dsSteps, escapeHTML as h, renderButton, renderDisclosure} from './shared.js';
import {fieldView} from '../game/field-kit.js';
import {bankPane} from './bank.js';
import {MAX_GIFTS_PER_DAY} from '../game/gift-system.js';
import {sourceSceneLink} from './scene-archive.js';
import {ITEM_CATEGORY_BY_ID, summarizeItemCategories} from '../game/item-categories.js';
import {ICON_DB_ROOT, resolveQuestIcon} from '../game/icon-db.js';
import {placeById} from '../game/data.js';
import {gameNumber} from './play-motion.js';
import {itemPage, setItemPageScope} from './item-pages.js';
import {inventoryPane} from './inventory.js';
import {enhancePips, gearFrameAttr} from './gear-frame.js';
import {matchesInventorySearch} from '../game/inventory.js';
import {formatCompactMoney, renderMoney} from './money.js';
import {stoneFuseView} from '../game/mana-stone-fuse.js';
import {bagCustomStatsControl, bagEquipmentControl, itemChoiceControls} from './equipment.js';
import {itemSubcategoryLabel, weaponTypeLabel} from '../game/equipment.js';
import {blacksmithPane} from './blacksmith.js';
import {supplyChoiceControls, supplySelection} from './dungeon-supply-controls.js';

// 종루 소식은 장면 팝업 「소식」으로 옮겼다(EXPLORE-NEWS-PLAN.md 결정 6).
const tabs = [['quests','의뢰'], ['shop','상점'], ['bank','은행'], ['bag','가방'], ['craft','광맥·보급']];
// 리뉴얼: 의뢰는 수첩, 제작·강화는 연구실에서 담당한다. 좌측 갈피 순서(가방 · 상점 · 은행 · 광맥·보급)와 맞춘다.
const renewalTabs = [['bag','가방'], ['shop','상점'], ['bank','은행'], ['craft','광맥·보급']];
const renewal = () => globalThis.document?.documentElement?.dataset?.visualTheme === 'd3';
const shownTabs = () => renewal() ? renewalTabs : tabs;
const statusNames = {offered:'수락 가능', active:'진행 중', ready:'완료 가능', claimed:'완료'};
const commandNames = {accept:'의뢰 수락', claim:'완료 처리 · 보상 받기', cancel:'의뢰 중단', buy:'1개 구매', use:'사용',
  sell:'1개 되팔기', 'town-buy':'1개 구매', 'town-sell':'1개 되팔기', 'repair-gear':'수리하기', 'repair-all-gear':'손상 장비 일괄 수리',
  'job-step':'진행하기', 'deliver-quest':'납품 · 보상 받기', 'work-quest':'현장 수행 · 보상 받기', craft:'제작', enhance:'강화', 'mine-ore':'광맥 채굴', 'claim-supply':'일일 보급 수령', gift:'선물하기', 'heal-companion':'동료 치료'};
const shopLabels = {general:'잡화점', equipment:'장비점', special:'특화 · 선물', local:'특산품점', blacksmith:'대장간'};
const kitArt = name => './assets/field-kit/' + name + '.png';
const pixel = (src, cls, width=32, height=width) =>
  '<img class="' + cls + '" src="' + h(src) + '" width="' + width + '" height="' + height + '" alt="" draggable="false">';

export function bindItemIconFallback(page) {
  const catalog = new URL(ICON_DB_ROOT+'/', page.baseURI).href;
  const replaced = new WeakSet();
  // Image errors do not bubble. Capture them for newly rendered bag and skill slots.
  page.addEventListener('error', ({target: image}) => {
    if (image.tagName!=='IMG' || image.srcset || replaced.has(image) || !image.src.startsWith(catalog)) return;
    const path = image.src.slice(catalog.length);
    if (!/^(?:items|eggs|potions|farming|skills\/(?:buffs|debuffs|spells))\/[\w.-]+\.png(?:[?#].*)?$/u.test(path)) return;
    const category = ITEM_CATEGORY_BY_ID.get(image.closest('[data-cat-id]')?.dataset.catId);
    replaced.add(image);
    image.src = category?.icon || kitArt(path.startsWith('skills/') ? 'focus' : 'dock-basket');
  }, true);
}

export function fieldKitLauncher(state) {
  const kit = fieldView(state);
  const offers = kit.quests.filter(q => q.status === 'offered').length;
  const ready = kit.quests.filter(q => q.status === 'ready');
  const localReady = ready.filter(q => q.returnTo === state.place).length;
  const payouts = localReady || ready.length;
  const label = localReady ? '받을 보상 ' : payouts ? '보고할 의뢰 ' : '새 의뢰 ';
  const count = payouts || offers;
  const summary = count ? label+count+'건' : '의뢰 · 상점 · 가방';
  const visibleSummary = count ? label+gameNumber(payouts ? 'quest:ready' : 'quest:available',count)+'건' : summary;
  return renderButton({action:'open-panel',className:'kit-launch',
    attrs:`data-has-news="${Boolean(offers || payouts)}" data-id="field" aria-label="현장 수첩 열기 · ${h(summary)}"`,
    contentHTML:pixel(kitArt('book'),'kit-launch-art',32,16)+'<span><strong>현장 수첩</strong><small>'+visibleSummary+'</small></span>'});
}

// 길드 창구의 행선지 적기: 단추가 속한 양식의 고른 값(행선지·귀환 예정)을 함께 보낸다.
function guildFormSelection(button) {
  const form = button?.dataset?.guildForm ? button.closest('[data-guild-form-host]') : null;
  if (!form) return {};
  const fields = {};
  for (const input of form.querySelectorAll('[data-guild-field]')) {
    if ((input.type === 'radio' || input.type === 'checkbox') && !input.checked) continue;
    fields[input.dataset.guildField] = input.value;
  }
  const {to, due, ...rest} = fields;
  return {...(to ? {id:to} : {}), ...(due ? {choice:due} : {}), ...(Object.keys(rest).length ? {form:rest} : {})};
}

// 동료 맞춤 각인 입력란: 단추가 속한 각인 상자에서 직접 적은 문구를 함께 보낸다.
function patronageFormSelection(button) {
  const host = button?.dataset?.patronForm ? button.closest('[data-patron-form-host]') : null;
  if (!host) return {};
  const input = host.querySelector('[data-patron-field="text"]');
  return input ? {text: input.value} : {};
}

// 상점 수량 토글 결합 구매 버튼: 토글 안의 숫자 입력값을 읽어 주문 수량으로 보낸다.
function shopQuantitySelection(button) {
  const host = button?.closest?.('[data-ds-qty-action]');
  if (!host || typeof host.querySelector !== 'function') return {};
  const stepper = host.querySelector('[data-ds-stepper]');
  const input = typeof stepper?.querySelector === 'function' ? stepper.querySelector('.ds-stepper__input') : null;
  if (!input || !stepper.dataset) return {};
  const min = Number.isFinite(Number(stepper.dataset.min)) ? Math.floor(Number(stepper.dataset.min)) : 1;
  const max = Number.isFinite(Number(stepper.dataset.max)) ? Math.max(min, Math.floor(Number(stepper.dataset.max))) : min;
  const parsed = Number.parseInt(String(input.value ?? ''), 10);
  const qty = Number.isFinite(parsed) ? Math.max(min, Math.min(max, parsed)) : min;
  return {quantity: qty};
}

export function syncShopBuyControls(stepper, quantity) {
  const foot = stepper?.closest?.('[data-shop-buy-host]');
  if (!foot) return;
  const min = Number.isFinite(Number(stepper.dataset.min)) ? Math.floor(Number(stepper.dataset.min)) : 1;
  const max = Number.isFinite(Number(stepper.dataset.max)) ? Math.max(min, Math.floor(Number(stepper.dataset.max))) : min;
  const parsed = Number.parseInt(String(quantity ?? ''), 10);
  const qty = Number.isFinite(parsed) ? Math.max(min, Math.min(max, parsed)) : min;
  const itemName = foot.dataset.itemName || '';
  const submit = foot.querySelector('.kit-buy-submit');
  if (submit) {
    submit.dataset.quantity = String(qty);
    const label = `${qty}개 구매`;
    const labelEl = submit.querySelector('.ds-btn__label');
    if (labelEl) labelEl.textContent = label;
    else submit.textContent = label;
    submit.setAttribute('aria-label', itemName ? `${itemName} · ${label}` : label);
  }
  const priceEl = foot.querySelector('[data-shop-total-price]');
  const unitPrice = Number(foot.dataset.unitPrice) || 0;
  if (priceEl && unitPrice > 0) {
    const unitBasePrice = Number(foot.dataset.unitBasePrice) || 0;
    const hasDiscount = foot.dataset.hasDiscount === 'true' && unitBasePrice > unitPrice;
    const origHTML = hasDiscount
      ? `<s class="kit-price-orig dossier-mono">${h(formatCompactMoney(unitBasePrice * qty))}</s> `
      : '';
    priceEl.innerHTML = `${origHTML}${renderMoney(unitPrice * qty)}`;
  }
}

// 장면 장비 추가 능력치 입력란: 6개 능력치 토글(0~30) 값을 모아 보낸다.
function customStatsFormSelection(button) {
  if (button?.dataset?.command !== 'set-item-stats') return {};
  if (button?.dataset?.customStatsMode === 'reset') return {stats: {}};
  const host = button?.dataset?.customStatsForm ? button.closest?.('[data-custom-stats-host]') : null;
  if (!host || typeof host.querySelectorAll !== 'function') return {};
  const stats = {};
  for (const input of host.querySelectorAll('[data-custom-stat]')) {
    const key = input.dataset?.customStat;
    if (!key) continue;
    const raw = String(input.value ?? '').trim();
    const parsed = raw === '' ? 0 : Number.parseInt(raw, 10);
    stats[key] = Number.isFinite(parsed) ? parsed : 0;
  }
  return {stats};
}

export function fieldCommand({command:type,id,revision,tradeDay,shopPlace,shopId,quantity,tierId,person,role,slot,choice,source}, button) {
  return {
    type, id, expectedRevision: Number(revision), tradeDay, shopPlace, shopId,
    ...(role ? {role} : {}),
    ...(slot ? {slot} : {}),
    ...(quantity != null && quantity !== '' ? {quantity: Number(quantity)} : {}),
    ...(tierId ? {tierId} : {}),
    ...(person ? {person} : {}),
    ...(choice ? {choice} : {}),
    ...(source ? {source} : {}),
    ...shopQuantitySelection(button),
    ...customStatsFormSelection(button),
    ...guildFormSelection(button),
    ...patronageFormSelection(button),
    ...supplySelection(button),
  };
}

function operation(entry, revision, accessibleName, tradeAttrs = '') {
  if (!entry.action) return '';
  const attrs = 'data-command="' + h(entry.action) + '" data-id="' + h(entry.id) + '" data-revision="' + h(revision) +
    '" aria-label="' + h(accessibleName) + '"' + tradeAttrs + (entry.blocked ? ' disabled' : '');
  return actionButton(entry.actionLabel || commandNames[entry.action], 'field-action', '', 'ds-btn ds-btn--primary ds-btn--sm tower-btn kit-action', attrs);
}

function kitBar(state, model, tab, shop) {
  const currentPlace = placeById[state.place].name;
  let title, sub;
  if (tab === 'shop') {
    title = shop?.name || model.merchant;
    sub = shop?.id === 'dotom' ? '평상 방문 한정 · 타지 식재료 12종 · 다음 시간대에 떠나요' : shop?.id === 'mago' ? (model.mago?.porch ? '평상 방문 한정 · 다음 시간대에 떠나요' : h(currentPlace) + ' · 물품 구매·교환') :
      shop?.id === 'dungeon' ? h(currentPlace) + ' · 상시 판매' + (shop.stoneOffers?.length ? ' · ' + h(shop.stoneMerchant) + ' 입점' : '') :
      shop?.service === 'repair' ? h(currentPlace) + ' · 무기·방어구·장신구 수리' : shop ? h(currentPlace) + ' · 등반 ' + h(model.tradeDay) + '일차' :
      (model.atShop ? '거래 가능 · ' : '거래 장소 · ') + h(placeById[model.shopPlace].name);
  } else if (tab === 'bank') {
    title = '종루은행';
    sub = h(state.player.name) + ' · 등반자 계좌';
  } else if (tab === 'bag') {
    title = '등반자의 가방';
    const total = model.bag.reduce((sum,item) => sum + item.quantity, 0);
    sub = '소지품 ' + gameNumber('bag:kinds',model.bag.length) + '종 · 총 ' + gameNumber('bag:total',total) + '개';
  } else if (tab === 'craft') {
    title = '광맥 · 길드 보급';
    sub = '광석 채굴 · 길드 지원 시설 · 일일 보급';
  } else {
    title = '현장 의뢰';
    const active = model.quests.filter(entry => entry.status === 'active').length;
    sub = h(currentPlace) + ' · 진행 중 ' + gameNumber('quest:active',active) + '건';
  }
  return `<header class="kit-bar" data-section="${tab}"${tab === 'shop' && model.mago && (!shop || shop.id === 'mago') ? ' data-mago-cart' : ''}>
    <div class="kit-bar-copy"><h3>${h(title)}</h3><span class="kit-bar-sub dossier-mono">${sub}</span></div>
    <div class="kit-bar-wallet" aria-label="보유금">${renderMoney(model.coins,{all:true,balance:true})}</div>
  </header>`;
}

const questKinds = {daily:'일일',arrival:'즉석',rp:'RP 특별',bond:'인연',job:'직업',general:'일반'};

function questKind(quest) {
  if (quest.job) return 'job';
  if (quest.bond || quest.followup) return 'bond';
  if (quest.boardKind === 'daily' || quest.boardKind === 'arrival') return quest.boardKind;
  return quest.dynamic ? 'rp' : 'general';
}

function urgentQuest(quest) {
  // Arrival offers already carry their urgency in the generated title/reason.
  // This is a label, not a new deadline or a separate quest type.
  return quest.boardKind === 'arrival' && /긴급/u.test(quest.name+' '+(quest.reasonTag || ''));
}

function questCard(quest, revision) {
  const status = quest.status;
  const kind = questKind(quest);
  const urgent = urgentQuest(quest);
  const isDoneMarker = status === 'claimed' || status === 'ready';
  const markerSrc = isDoneMarker ? kitArt('check') : (quest.icon || resolveQuestIcon(quest));
  const markerCls = 'kit-quest-marker ' + (isDoneMarker ? 'is-check' : 'is-emblem');
  const nextLabel = status === 'ready' ? '보고' : status === 'active' ? '다음' : status === 'claimed' ? '완료' : '목표';
  const next = status === 'ready' ? placeById[quest.returnTo].name+'에서 보상 받기'
    : status === 'active' ? quest.nextStep : status === 'claimed' ? quest.progress : quest.objective;
  const count = status === 'claimed' ? '' : '<span class="kit-quest-count" aria-label="목표 진행">'+
    gameNumber('quest:'+quest.id+':steps',quest.completedSteps)+' / '+h(quest.totalSteps)+'</span>';
  // 전직·각성 시험은 수락 후 의뢰 창 버튼이 아니라 장면 롤플레이로 진행한다.
  const button = quest.action
    ? operation(quest, revision, quest.name + ' · ' + (quest.actionLabel || commandNames[quest.action] || ''))
    : (quest.job && status === 'active'
      ? actionButton(quest.currentStepSkill ? '직업 수첩 열기' : '장면으로 돌아가기', quest.currentStepSkill ? 'open-job-tab' : 'focus-job-rp', '', 'ds-btn ds-btn--secondary ds-btn--sm tower-btn secondary kit-action', '')
      : '');
  const cancelButton = quest.canCancel
    ? actionButton(
      commandNames.cancel,
      'field-action',
      '',
      'ds-btn ds-btn--secondary ds-btn--sm tower-btn secondary kit-action kit-cancel',
      'data-command="cancel" data-id="' + h(quest.id) + '" data-revision="' + h(revision) +
        '" aria-label="' + h(quest.name + ' · ' + commandNames.cancel) + '"' + (quest.cancelBlocked ? ' disabled' : ''),
    )
    : '';
  const actions = '<div class="ds-btn-group kit-settle-actions" data-layout="hug">' + cancelButton + (button || (status === 'active' ? '<span class="kit-quest-ongoing">'+(quest.job ? '현장 롤플레이 진행 중' : '현장 진행 중')+'</span>' : '')) + '</div>';
  const hint = (quest.action && quest.blocked) || (!quest.action && quest.canCancel && quest.cancelBlocked) ||
    (status === 'active' && !quest.action && (quest.rpHint || quest.skillHint)) || '';
  const rpChoiceNotes = quest.job && status === 'active' && quest.options?.length
    ? '<div class="kit-steps"><b>롤플레이 갈림길</b><span>' + quest.options.map(o => h(o.label + (o.branch ? ' (' + o.branch + ')' : ''))).join(' / ') + '</span></div>'
    : '';
  const checklist = status !== 'claimed' && quest.steps?.length
    ? dsSteps({steps: quest.steps.map(step => ({label: step.label, state: step.done ? 'done' : 'todo'})), label: '의뢰 단계', className: 'kit-checklist'})
    : '';
  const fullObjective = status !== 'claimed' && status !== 'offered' && quest.objective && quest.objective !== next
    ? '<div class="kit-steps"><b>전체 목표</b><span>' + h(quest.objective) + '</span></div>'
    : '';
  const money=quest.rewardAmount>0 ? renderMoney(quest.rewardAmount) : '';
  const item=quest.rewardItem ? '<strong>'+(money?'· ':'')+h(quest.rewardItem)+' ×1</strong>' : '';
  const affinity=quest.affinityTarget ? '<strong>'+(money || item ? '· ' : '')+h(quest.affinityTarget)+' 신뢰 +'+h(quest.affinityPoints || 2)+'</strong>' : '';
  const rewardHTML=money+item+affinity+'<strong>'+(money || item || affinity ? '· ' : '')+h(quest.rewardXp || 100)+' XP</strong>';
  const cardAttrs = ' data-quest-id="' + h(quest.id) + '"' + (quest.bond ? ' tabindex="-1"' : '');
  const typeName = quest.followup ? '후속 인연 의뢰' : kind === 'rp' ? 'RP 의뢰' : kind === 'job' ? '직업 이야기 '+quest.part+'편' : questKinds[kind]+' 의뢰';
  const badges = '<span class="kit-quest-type" data-ds-badge="status" data-kind="'+kind+'" data-tone="info" aria-label="'+typeName+'">'+questKinds[kind]+'</span>'+
    (urgent ? '<span class="ds-badge ds-badge--status kit-quest-urgent" data-tone="danger">긴급</span>' : '');
  const meta = h(quest.location) + (quest.reasonTag ? ' · '+h(quest.reasonTag) : '') + (quest.followup ? ' · 후속 의뢰' : '') +
    (quest.job ? ' · '+h(quest.branchName || quest.jobName)+' '+h(quest.part)+'편' : '');
  const sceneLink = sourceSceneLink('제안받은 장면',quest.createdTurn);
  const statusTone = status === 'ready' || status === 'claimed' ? 'success' : status === 'active' ? 'info' : 'neutral';
  return '<article class="kit-quest" data-status="' + h(status) + '" data-quest-kind="'+kind+'" data-urgent="'+urgent+'"' + (quest.boardKind ? ' data-board-kind="' + h(quest.boardKind) + '"' : '') + cardAttrs + '><header class="kit-card-head">' +
    '<span class="kit-ico">' + pixel(markerSrc, markerCls, 32, 32) + '</span>' +
    '<div class="kit-quest-heading"><h4 class="kit-quest-title">'+badges+'<span class="kit-quest-name">'+h(quest.name)+'</span></h4><span class="kit-card-meta">'+meta+'</span></div>' +
    '<span class="ds-badge ds-badge--status kit-status" data-tone="'+statusTone+'">' + h(statusNames[status]) + '</span></header>' +
    '<div class="kit-quest-detail" data-title="' + h(quest.name) + '" data-status-label="' + h(statusNames[status]) + '">' +
    (quest.description ? '<p class="kit-story">' + h(quest.description) + '</p>' : '') +
    '<div class="kit-quest-box"><div class="kit-quest-next"><b>'+nextLabel+'</b><span>'+h(next)+'</span>'+count+'</div>' + fullObjective + checklist + rpChoiceNotes + '</div>' +
    (sceneLink ? '<div class="kit-quest-source">' + sceneLink + '</div>' : '') +
    '<footer class="kit-settle"><span class="kit-quest-rewards"><small>보상</small>' + rewardHTML + '</span>' + actions + '</footer>' +
    (hint ? '<p class="ds-hint">' + h(hint) + '</p>' : '') + '</div></article>';
}

function questList(model, place, category) {
  const selected = category === 'urgent' || Object.hasOwn(questKinds,category) ? category : 'all';
  const matches = (q,kind) => kind === 'all' || (kind === 'urgent' ? urgentQuest(q) : questKind(q) === kind);
  const unclaimed = model.quests.filter(q => q.status !== 'claimed');
  const visible = unclaimed.filter(q => matches(q,selected));
  const finished = model.quests.filter(q => q.status === 'claimed' && matches(q,selected));
  const filterKinds = [['all','전체'],['urgent','긴급'],['arrival','즉석'],['rp','RP 특별'],['daily','일일'],['bond','인연']];
  if (selected === 'job' || model.quests.some(q => q.job)) filterKinds.push(['job','직업']);
  if (selected === 'general' || model.quests.some(q => questKind(q) === 'general')) filterKinds.push(['general','일반']);
  const filters = '<div class="ds-chip-group kit-quest-filters" role="group" aria-label="의뢰 유형 필터">'+filterKinds.map(([kind,label]) =>
    '<button type="button" class="ds-chip ds-chip--sm" data-act="kit-category" data-id="'+kind+'" aria-pressed="'+(selected === kind)+'"><span>'+label+'</span><b>'+unclaimed.filter(q => matches(q,kind)).length+'</b></button>'
  ).join('')+'</div>';
  // 직업 이야기는 스승이 부르는 것이라 어디서든 위에 둔다.
  const isLocal = q => q.job || q.origin === place || ((q.status === 'ready' || ['bond-task','deliver-quest','work-quest'].includes(q.action)) && q.returnTo === place);
  const local = visible.filter(isLocal);
  const carried = visible.filter(q => !isLocal(q));
  const groups = rows => [['ready','완료 가능'],['active','진행 중'],['offered','수락 가능']].map(([status,label]) => {
    const entries = rows.filter(q => q.status === status).sort((a,b) => Number(urgentQuest(b))-Number(urgentQuest(a)));
    return entries.length ? '<section class="kit-quest-group" data-status="'+status+'"><h3 class="kit-quest-group-title">'+label+'<span>'+entries.length+'건</span></h3>'+entries.map(q => questCard(q,model.revision)).join('')+'</section>' : '';
  }).join('');
  const board = local.length ? groups(local) : '<p class="ds-empty ds-empty--compact kit-empty" data-empty-art="board">'+(selected === 'all' ? '지금 이곳에 새로 들어온 의뢰는 없어.' : '이곳에는 선택한 유형의 의뢰가 없어.')+'</p>';
  const ongoing = carried.length ? renderDisclosure({className:'kit-finished',
    open:!local.length, summary:'다른 지역에서 받은 의뢰 '+carried.length+'건', bodyHTML:groups(carried)}) : '';
  return filters+'<p class="kit-quest-sort">완료 가능 → 진행 중 → 수락 가능 · 같은 상태에서는 긴급 우선</p><div class="kit-quest-list">'+board + ongoing + (finished.length ? renderDisclosure({className:'kit-finished',
    summaryHTML:'완료한 의뢰 '+gameNumber('quest:claimed',finished.length)+'건',
    bodyHTML:finished.map(q => questCard(q,model.revision)).join('')}) : '')+'</div>';
}

function tradeModeSwitch(mode, sellOffers = [], buyLabel = '물건 구매') {
  const sellableCount = sellOffers.filter(item => !item.blocked && item.sellableQuantity > 0).length;
  const totalCount = sellOffers.length;
  const countBadge = totalCount ? `<b class="ds-badge ds-badge--count kit-trade-count dossier-mono" data-tone="${mode === 'sell' ? 'accent' : 'neutral'}">${sellableCount || totalCount}</b>` : '';
  return `<div class="ds-segmented ds-segmented--sm kit-trade-modes" role="group" aria-label="거래 방식">
    <button type="button" class="ds-segmented__item kit-trade-switch" data-act="kit-trade-mode" data-id="buy" aria-pressed="${mode !== 'sell'}"><span>${h(buyLabel)}</span></button>
    <button type="button" class="ds-segmented__item kit-trade-switch is-sell" data-act="kit-trade-mode" data-id="sell" aria-pressed="${mode === 'sell'}"><span>내 물건 되팔기</span>${countBadge}</button>
  </div>`;
}

function sellTradeAttrs(model, shop) {
  if (model.townShops?.length) {
    const activeShop = shop || model.townShops[0];
    return ` data-shop-id="${h(activeShop.id)}" data-shop-place="${h(model.shopPlace)}" data-trade-day="${h(model.tradeDay)}"`;
  }
  if (model.mago) {
    return ` data-trade-day="${h(model.mago.day)}"`;
  }
  return '';
}

export function filterAndSortItems(entries, {search = '', usableOnly = false, sort = 'default', hasInjured = false, isShop = false, priceOf = item => item.price ?? 0, priceDesc = false} = {}) {
  let out = String(search ?? '').trim() ? entries.filter(item=>matchesInventorySearch(item,search)) : entries;
  if (!isShop && usableOnly) {
    out = out.filter(item => Boolean((item.action === 'use' && !item.blocked) || (hasInjured && item.companionHeal > 0)));
  }
  if (sort === 'name') {
    out = [...out].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ko'));
  } else if (sort === 'qty') {
    out = [...out].sort((a, b) => (b.quantity ?? b.owned ?? 0) - (a.quantity ?? a.owned ?? 0) || String(a.name || '').localeCompare(String(b.name || ''), 'ko'));
  } else if (sort === 'price') {
    // 살 때는 싼 것부터, 가방과 되팔기에서는 값나가는 것부터 늘어놓는다.
    out = [...out].sort((a, b) => (priceDesc ? priceOf(b) - priceOf(a) : priceOf(a) - priceOf(b)) || String(a.name || '').localeCompare(String(b.name || ''), 'ko'));
  }
  return out;
}

const SORT_LABELS = {default:'기본순', name:'이름순', qty:'수량순', price:'가격순'};

function itemSearchToolbar({search = '', usableOnly = false, sort = 'default', isShop = false, usableCount = 0} = {}) {
  const sortOrder = isShop ? ['default', 'name', 'price'] : ['default', 'name', 'qty', 'price'];
  const activeSort = sortOrder.includes(sort) ? sort : 'default';
  const usableToggle = !isShop
    ? `<button type="button" class="ds-chip kit-cat-chip kit-usable-toggle" data-act="kit-usable-only" aria-pressed="${Boolean(usableOnly)}" title="현재 층/상태에서 바로 쓸 수 있는 물품만 보기"><span>사용 가능</span><b class="ds-chip__count dossier-mono">${h(usableCount)}</b></button>`
    : '';
  const sortOptions = sortOrder.map(key => `<option value="${key}"${key === activeSort ? ' selected' : ''}>정렬 · ${h(SORT_LABELS[key] || key)}</option>`).join('');
  const sortToggle = `<select class="ds-select ds-select--sm kit-sort-select" data-kit-sort aria-label="정렬 기준">${sortOptions}</select>`;
  return `<div class="ds-toolbar ds-filter-bar kit-search-bar" role="search" aria-label="${isShop ? '상점 물품 검색' : '가방 물품 검색'}">
    ${dsSearch({value: search, placeholder: isShop ? '상품명·설명 검색' : '아이템명·분류 검색', label: isShop ? '상품 검색' : '가방 검색', inputClass: 'kit-search-input', attrs: 'data-kit-search'})}
    <div class="ds-filter-bar__end kit-search-controls">${usableToggle}${sortToggle}</div>
  </div>`;
}

function itemFilter(entries, categories, selectedCategory, label) {
  const activeCat = selectedCategory !== 'all' && categories.some(cat => cat.id === selectedCategory) ? selectedCategory : 'all';
  const filterBar = '<div class="ds-chip-group kit-cat-filters" role="group" aria-label="' + label + ' 카테고리 필터">' +
    '<button type="button" class="ds-chip kit-cat-chip" data-act="kit-category" data-id="all" aria-pressed="' + (activeCat === 'all') + '">' +
    '<span>전체</span><b class="ds-chip__count dossier-mono">' + entries.length + '</b></button>' +
    categories.map(cat =>
      '<button type="button" class="ds-chip kit-cat-chip" data-act="kit-category" data-id="' + h(cat.id) + '" data-cat-tone="' + h(cat.tone) +
      '" aria-pressed="' + (activeCat === cat.id) + '" title="' + h(cat.summary) + '">' +
      '<span>' + h(cat.label) + '</span><b class="ds-chip__count dossier-mono">' + cat.count + '</b></button>'
    ).join('') + '</div>';
  const visible = activeCat === 'all' ? entries : entries.filter(item => item.categoryId === activeCat);
  return {activeCat, filterBar, visible};
}

function inspectorCategoryMeta(item) {
  const sub = item.subcategory ? itemSubcategoryLabel(item, item.subcategory) : weaponTypeLabel(item);
  return [item.category, sub && sub !== item.category ? sub : ''].filter(Boolean).join(' · ');
}

function shopTile(item, selectedId, {selling = false, mago = false, stocked = false} = {}) {
  const isSelected = selectedId === item.id;
  const origPriceHTML = !selling && !mago && !stocked && item.priceDiscount > 0
    ? `<s class="kit-price-orig dossier-mono">${h(formatCompactMoney(item.basePrice))}</s>`
    : '';
  const priceHTML = item.price > 0
    ? `<span class="ds-tile__value kit-price">${origPriceHTML}${renderMoney(item.price)}</span>`
    : `<span class="ds-tile__value kit-price is-blocked">판매 불가</span>`;
  // 우상단은 1줄 상태 뱃지만(할인/입고/특산/흥정), 등급·강화는 이름 앞뒤에 인라인 배치해 가방과 높이를 맞춘다.
  const badges = [];
  if (!selling && !mago && !stocked && item.priceDiscount > 0) badges.push(`<span class="ds-badge ds-badge--status kit-inv-badge is-ready kit-perk-tag dossier-mono" data-tone="success">−${h(Math.round(item.discountRate * 100))}%</span>`);
  else if (!selling && !mago && !stocked && item.daily) badges.push('<span class="ds-badge ds-badge--status kit-inv-badge is-daily" data-tone="info">입고</span>');
  if (selling && item.specialtyBonus) badges.push('<span class="ds-badge ds-badge--status kit-inv-badge is-tier kit-specialty-tag dossier-mono" data-tone="warning">특산' + dsIcon('chevron-up',{size:'xs'}) + '</span>');
  else if (selling && item.sellBonus > 0) badges.push(`<span class="ds-badge ds-badge--status kit-inv-badge is-ready kit-perk-tag dossier-mono" data-tone="success">흥정 +${h(Math.round(item.sellBonusRate * 100))}%</span>`);
  const badgeHTML = badges.length ? `<span class="ds-tile__badges">${badges.join('')}</span>` : '';
  const tierPrefix = item.gearTier ? `<span class="kit-name-tier">${h(item.gearTier)}</span>` : '';
  const enhSuffix = item.enhancement?.level ? `<span class="kit-name-enh dossier-mono">+${h(item.enhancement.level)}</span>` : '';
  const ownHTML = (mago || stocked)
    ? `<span class="ds-tile__count">${item.stock > 0 ? '재고 <b>' + h(item.stock) + '</b>' : '품절'} · ×<b>${h(item.owned || 0)}</b></span>`
    : `<span class="ds-tile__count"><span class="sr-only">보유 </span>×<b>${gameNumber('item:' + item.id, item.owned)}</b></span>`;
  const sub = itemSubcategoryLabel(item, item.subcategory || item.category || item.usageLabel || '');
  const tileTitle = weaponTypeLabel(item) ? `${item.name} (${sub})` : item.name;
  return `<button type="button" class="ds-tile kit-shop-tile"${gearFrameAttr(item.gearTier)} data-act="kit-shop-item" data-id="${h(item.id)}" data-cat-id="${h(item.categoryId || '')}" data-cat-tone="${h(item.categoryTone || '')}" aria-pressed="${isSelected}" title="${h(tileTitle)}">
    <span class="ds-tile__head"><span class="ds-tile__media">${pixel(item.icon, 'kit-tile-art', 32)}</span>${enhancePips(item.enhancement?.level)}${badgeHTML}</span>
    <span class="ds-tile__body"><span class="ds-tile__title">${tierPrefix}<span class="ds-tile__name">${h(item.name)}</span>${enhSuffix}</span><span class="ds-tile__sub">${h(sub)}</span></span>
    <span class="ds-tile__foot">${priceHTML}${ownHTML}</span>
  </button>`;
}

function shopBuyInspector(model, item, {tradeAttrs = '', actionLabel = null, quantity = 1} = {}) {
  if (!item) return '<aside class="kit-shop-inspector is-empty"><p class="ds-empty ds-empty--compact kit-empty" data-empty-art="crate">선택할 상품이 없어.</p></aside>';
  const maxBuy = item.blocked ? 0 : Math.max(1, Number(item.maxBuyable) || 1);
  const qty = maxBuy > 0 ? Math.max(1, Math.min(maxBuy, Math.floor(Number(quantity) || 1))) : 1;
  const label = actionLabel && !/^\d+개 구매$/u.test(actionLabel)
    ? actionLabel
    : `${qty}개 구매`;
  const buyAttrs = `data-command="${h(item.action)}" data-id="${h(item.id)}" data-revision="${h(model.revision)}" data-quantity="${h(qty)}"${tradeAttrs} aria-label="${h(`${item.name} · ${label}`)}"${item.blocked ? ' disabled' : ''}`;
  const buyButton = item.action
    ? actionButton(label, 'field-action', '', 'ds-btn ds-btn--primary ds-btn--md tower-btn kit-action kit-buy-submit', buyAttrs)
    : '';
  const canShowReason = item.blocked && (Boolean(tradeAttrs) || model.atShop);
  const metaText = inspectorCategoryMeta(item);
  const daily = item.daily ? '<span class="ds-badge ds-badge--status kit-daily" data-tone="info">오늘 입고</span>' : '';
  const discTag = item.priceDiscount > 0 && item.discountBy
    ? `<em class="ds-badge ds-badge--status kit-perk-tag dossier-mono" data-tone="success">${h(item.discountBy.name)} 흥정 −${h(Math.round(item.discountRate * 100))}%</em>`
    : '';
  const origPriceHTML = item.priceDiscount > 0 ? `<s class="kit-price-orig dossier-mono">${h(formatCompactMoney(item.basePrice * qty))}</s> ` : '';
  const tierBadge = item.gearTier ? ` <em class="ds-badge ds-badge--status kit-gear-tier dossier-mono" data-tone="info">${h(item.gearTier)}</em>` : '';
  const statsBar = item.baseStatsSummary
    ? `<div class="kit-gear-stats dossier-mono">기본 능력치 · ${h(item.baseStatsSummary)}</div>`
    : '';
  const giftKindBar = item.giftKindLabel
    ? `<div class="kit-gift-kind dossier-mono">${h(item.giftKindLabel)}</div>`
    : '';
  const actionControl = buyButton
    ? dsQtyAction({
      size: 'md',
      className: 'kit-inspector-actions',
      stepper: {
        value: qty,
        min: 1,
        max: Math.max(1, maxBuy),
        disabled: Boolean(item.blocked),
        label: `${item.name} 구매 수량`,
        inputLabel: `${item.name} 구매 수량 입력`,
        className: 'kit-buy-stepper',
      },
      button: buyButton,
    })
    : '';
  return `<aside class="kit-shop-inspector"${renewal() ? ' data-surface="parchment"' : ''} data-item-id="${h(item.id)}" data-cat-id="${h(item.categoryId || '')}" data-cat-tone="${h(item.categoryTone || '')}" aria-label="${h(item.name)} 상품 정보">
    <header class="kit-inspector-head">
      <span class="kit-inspector-ico">${pixel(item.icon, 'kit-item-art')}</span>
      <div class="kit-inspector-title">
        <h4>${h(item.name)}${tierBadge}</h4>
        <div class="kit-inspector-meta"><span>${h(metaText || item.usageLabel || '')}</span>${daily}${discTag}</div>
      </div>
    </header>
    ${statsBar}${giftKindBar}
    <p class="kit-description" data-pixel-type>${h(item.description)}</p>
    <div class="kit-inspector-foot" data-shop-buy-host data-unit-price="${h(item.price || 0)}" data-unit-base-price="${h(item.basePrice || 0)}" data-has-discount="${item.priceDiscount > 0 ? 'true' : 'false'}" data-item-name="${h(item.name)}">
      <div class="kit-inspector-row">
        <span class="kit-inspector-own">보유 <b>${h(item.owned)}</b>개</span>
        ${item.price > 0 ? `<span class="kit-inspector-price" data-shop-total-price>${origPriceHTML}${renderMoney(item.price * qty)}</span>` : ''}
      </div>
      ${actionControl}
      ${canShowReason ? `<p class="ds-hint">${h(item.blocked)}</p>` : ''}
    </div>
  </aside>`;
}

function magoInspector(model, item) {
  if (!item) return '<aside class="kit-shop-inspector is-empty"><p class="ds-empty ds-empty--compact kit-empty" data-empty-art="crate">선택할 상품이 없어.</p></aside>';
  const {day, requested} = model.mago;
  const payment = (type, label, cost, blocked) => {
    const attrs = `data-command="${type}" data-id="${h(item.id)}" data-revision="${h(model.revision)}" data-trade-day="${h(day)}" aria-label="${h(item.name + ' · ' + label)}"${blocked ? ' disabled' : ''}`;
    return `<div class="mago-method"><span class="mago-cost">${cost}</span>${actionButton(label, 'field-action', '', 'ds-btn ds-btn--primary ds-btn--sm tower-btn kit-action', attrs)}${blocked ? `<p class="ds-hint">${h(blocked)}</p>` : ''}</div>`;
  };
  const cost = item.barterCost > 0 ? h(requested.name) + ' ×' + h(item.barterCost) : '교환 불가';
  return `<aside class="kit-shop-inspector mago-offer"${renewal() ? ' data-surface="parchment"' : ''} data-mago-offer="${h(item.id)}" data-cat-id="${h(item.categoryId || '')}" aria-label="${h(item.name)} 거래 정보">
    <header class="kit-inspector-head">
      <span class="kit-inspector-ico">${pixel(item.icon, 'kit-item-art')}</span>
      <div class="kit-inspector-title">
        <h4>${h(item.name)}${item.gearTier ? ` <em class="kit-gear-tier dossier-mono">${h(item.gearTier)}</em>` : ''}</h4>
        <div class="kit-inspector-meta"><span>${h(inspectorCategoryMeta(item))}</span></div>
      </div>
    </header>
    ${item.baseStatsSummary ? `<div class="kit-gear-stats dossier-mono">기본 능력치 · ${h(item.baseStatsSummary)}</div>` : ''}
    <p class="kit-description">${h(item.description)}</p>
    <div class="kit-inspector-foot">
      <div class="kit-inspector-row">
        <span class="kit-inspector-own">재고 <b>${h(item.stock)}</b>개 · 보유 <b>${h(item.owned)}</b>개</span>
      </div>
      <div class="mago-methods">
        ${payment('mago-buy', '동화로 구매', renderMoney(item.price), item.buyBlocked)}
        ${requested ? payment('mago-barter', '재료로 교환', cost, item.barterBlocked) : ''}
        ${item.reservable ? payment('mago-reserve', '다음 만남 예약', '수령 시 ' + renderMoney(item.price), item.reserveBlocked) : ''}
      </div>
    </div>
  </aside>`;
}

function sellInspector(model, item, tradeAttrs) {
  if (!item) return '<aside class="kit-shop-inspector is-sell is-empty"><p class="ds-empty ds-empty--compact kit-empty" data-empty-art="shelf">선택할 물품이 없어.</p></aside>';
  const oneBtn = operation({...item, actionLabel: '1개 되팔기'}, model.revision, `${item.name} · 1개 되팔기`, `${tradeAttrs} data-quantity="1"`);
  const allBtn = item.sellableQuantity >= 2
    ? actionButton(
      `전부 (×${item.sellableQuantity})`,
      'field-action',
      '',
      'ds-btn ds-btn--secondary ds-btn--sm tower-btn secondary kit-action kit-sell-all',
      `data-command="${h(item.action)}" data-id="${h(item.id)}" data-revision="${h(model.revision)}" data-quantity="${h(item.sellableQuantity)}"${tradeAttrs} aria-label="${h(`${item.name} ${item.sellableQuantity}개 전부 되팔기`)}"${item.allBlocked ? ' disabled title="' + h(item.allBlocked) + '"' : ''}`,
    )
    : '';
  const priceHTML = item.price > 0
    ? `<span class="kit-inspector-price">${renderMoney(item.price)}${item.sellableQuantity >= 2 ? `<em class="kit-price-total">(전부 ${renderMoney(item.allPrice)})</em>` : ''}</span>`
    : '<span class="kit-inspector-price is-blocked">판매 불가</span>';
  return `<aside class="kit-shop-inspector is-sell"${renewal() ? ' data-surface="parchment"' : ''} data-item-id="${h(item.id)}" data-cat-id="${h(item.categoryId || '')}" data-cat-tone="${h(item.categoryTone || '')}" aria-label="${h(item.name)} 되팔기 정보">
    <header class="kit-inspector-head">
      <span class="kit-inspector-ico">${pixel(item.icon, 'kit-item-art')}</span>
      <div class="kit-inspector-title">
        <h4>${h(item.name)}</h4>
        <div class="kit-inspector-meta"><span>${h(itemSubcategoryLabel(item, item.subcategory || item.category))} · 보유 ${h(item.owned)}개</span></div>
      </div>
    </header>
    <p class="kit-description">${h(item.description)}</p>
    <div class="kit-inspector-foot">
      <div class="kit-inspector-row">
        <span class="kit-inspector-own">매입가${item.specialtyBonus ? ' <em class="ds-badge ds-badge--status kit-specialty-tag dossier-mono" data-tone="warning">타 지역 특산 시세' + dsIcon('chevron-up',{size:'xs'}) + '</em>' : ''}${item.sellBonus > 0 && item.sellBonusBy ? ` <em class="ds-badge ds-badge--status kit-perk-tag dossier-mono" data-tone="success">${h(item.sellBonusBy.name)} 흥정 +${h(Math.round(item.sellBonusRate * 100))}%</em>` : ''}</span>
        ${priceHTML}
      </div>
      <div class="ds-btn-group kit-inspector-actions" data-layout="${allBtn && oneBtn ? 'equal' : 'hug'}">${allBtn}${oneBtn}</div>
      ${item.blocked ? `<p class="ds-hint">${h(item.blocked)}</p>` : ''}
    </div>
  </aside>`;
}

function sellGoodsPane(model, {shop = null, selectedCategory = 'all', selectedShopItem = null, search = '', sort = 'default'} = {}) {
  const entries = model.sellOffers || [];
  const location = placeById[model.shopPlace].name;
  const routeBanner = !model.atShop
    ? `<div class="kit-shop-route"><p>${h(location)} 또는 마을 상점에 가면 내 물건을 되팔 수 있어.</p>${actionButton('지도에서 보기', 'show-place', 'git-branch', 'tower-btn secondary', `data-id="${h(model.shopPlace)}" aria-label="${h(location)} 상점 지도에서 보기"`)}</div>`
    : '';
  if (!entries.length) {
    return routeBanner + '<p class="ds-empty ds-empty--compact kit-empty" data-empty-art="shelf">지금 가방에는 되팔 물건이 없어.</p>';
  }
  const sellable = entries.filter(item => !item.blocked && item.sellableQuantity > 0);
  const blockedCount = Math.max(0, entries.length - sellable.length);
  const totalValue = sellable.reduce((sum, item) => sum + item.allPrice, 0);
  const summary = model.atShop
    ? `<div class="kit-sell-summary"><span>되팔 수 있는 물품 <b>${sellable.length}</b>종${blockedCount ? ` · 판매 불가 ${blockedCount}종` : ''}</span>${totalValue > 0 ? `<span class="kit-sell-total"><small>예상 총 매입가</small>${renderMoney(totalValue)}</span>` : ''}</div>`
    : '';
  const categories = summarizeItemCategories(entries);
  const {filterBar, visible: byCat} = itemFilter(entries, categories, selectedCategory, '판매');
  const visible = filterAndSortItems(byCat, {search, sort, isShop: true, priceDesc: true});
  const searchBar = itemSearchToolbar({search, sort, isShop: true});
  const tradeAttrs = sellTradeAttrs(model, shop);
  const page = itemPage('field-sell',visible,{filter:[model.shopPlace,shop?.id,selectedCategory,search,sort],selectedId:selectedShopItem,label:'되팔 물품'});
  const active = (selectedShopItem && visible.find(item => item.id === selectedShopItem))
    || page.items.find(item => !item.blocked && item.sellableQuantity >= 2)
    || page.items.find(item => !item.blocked)
    || page.items[0]
    || null;
  const tiles = visible.length
    ? page.items.map(item => shopTile(item, active?.id, {selling: true})).join('')
    : '<p class="ds-empty ds-empty--compact kit-empty" data-empty-art="magnifier">검색 조건과 일치하는 물품이 없어.</p>';
  return routeBanner + searchBar + (categories.length > 1 ? filterBar : '') + summary +
    `<div class="kit-shop-split"><div class="kit-shop-shelf-wrap"><div class="kit-shop-shelf" role="group" aria-label="되팔 물품 목록">${tiles}${page.controls}</div></div>${sellInspector(model, active, tradeAttrs)}</div>`;
}

export function bagResaleControl(item, model) {
  if (!item || !model?.atShop) return '';
  const offer = model.sellOffers?.find(entry => entry.id === item.id);
  if (!offer) return '';
  const tradeAttrs = sellTradeAttrs(model, model.townShops?.[0]);
  const oneBtn = actionButton(
    '1개 되팔기',
    'field-action',
    '',
    'ds-btn ds-btn--secondary ds-btn--sm equipment-button bag-resale-btn',
    `data-command="${h(offer.action)}" data-id="${h(offer.id)}" data-revision="${h(model.revision)}" data-quantity="1"${tradeAttrs} aria-label="${h(offer.name + ' · 1개 되팔기')}"${offer.blocked ? ' disabled title="' + h(offer.blocked) + '"' : ''}`,
  );
  const allBtn = offer.sellableQuantity >= 2
    ? actionButton(
      `전부 ×${offer.sellableQuantity}`,
      'field-action',
      '',
      'ds-btn ds-btn--secondary ds-btn--sm equipment-button bag-resale-btn is-all',
      `data-command="${h(offer.action)}" data-id="${h(offer.id)}" data-revision="${h(model.revision)}" data-quantity="${h(offer.sellableQuantity)}"${tradeAttrs} aria-label="${h(offer.name + ' · ' + offer.sellableQuantity + '개 전부 되팔기')}"${offer.allBlocked ? ' disabled title="' + h(offer.allBlocked) + '"' : ''}`,
    )
    : '';
  return `<div class="bag-resale">
    <span class="bag-resale-quote">매입가 ${renderMoney(offer.price)}${offer.specialtyBonus ? ' <em class="ds-badge ds-badge--status kit-specialty-tag dossier-mono" data-tone="warning">특산' + dsIcon('chevron-up',{size:'xs'}) + '</em>' : ''}${offer.sellBonus > 0 ? ` <em class="ds-badge ds-badge--status kit-perk-tag dossier-mono" data-tone="success">흥정 +${h(Math.round(offer.sellBonusRate * 100))}%</em>` : ''}${offer.blocked ? ` <small class="bag-resale-blocked">(${h(offer.blocked)})</small>` : ''}</span>
    <span class="ds-btn-group bag-resale-actions" data-layout="hug">${allBtn}${oneBtn}</span>
  </div>`;
}

export function bagGiftControl(item, model) {
  if (!item || !(item.giftBonus > 0) || !model?.giftTargets?.length) return '';
  const stateByName = new Map((model.giftTargetStates || []).map(row => [row.name, row]));
  const targets = model.giftTargets.map(name => {
    const block = item.giftTargetBlocks?.[name] || '';
    const st = stateByName.get(name);
    const doneToday = Boolean(st && st.giftedToday >= st.limit);
    const label = doneToday ? `${name} (오늘 완료)` : `${name}에게 선물`;
    const disabled = model.busy || Boolean(block);
    const titleAttr = block ? ` title="${h(block)}"` : '';
    return actionButton(
      label,
      'field-action',
      '',
      'ds-btn ds-btn--secondary ds-btn--sm equipment-button bag-gift-btn',
      `data-command="gift" data-id="${h(item.id)}" data-person="${h(name)}" data-revision="${h(model.revision)}" aria-label="${h(name + '에게 ' + item.name + ' 선물하기')}"${disabled ? ' disabled' : ''}${titleAttr}`,
    );
  }).join('');
  const labelHTML = item.giftKindLabel
    ? `<span class="bag-gift-label is-special">${h(item.giftKindLabel)}</span>`
    : `<span class="bag-gift-label">선물 · 기본 신뢰 <b>+${h(item.giftBonus)}</b> <small>(인물당 1일 ${MAX_GIFTS_PER_DAY}회 · 취향에 따라 반응 변화)</small></span>`;
  return `<div class="bag-gift">
    ${labelHTML}
    <span class="ds-btn-group bag-gift-actions" data-layout="hug">${targets}</span>
  </div>`;
}

export function bagCompanionHealControl(item, model) {
  if (!item || !(item.companionHeal > 0) || !model?.injuredCompanions?.length) return '';
  const targets = model.injuredCompanions.map(({name, current, maximum}) => actionButton(
    `${name} 치료 (${current}/${maximum})`,
    'field-action',
    '',
    'ds-btn ds-btn--secondary ds-btn--sm equipment-button bag-heal-btn',
    `data-command="heal-companion" data-id="${h(item.id)}" data-person="${h(name)}" data-revision="${h(model.revision)}" aria-label="${h(`${name}에게 ${item.name} 사용 · HP +${item.companionHeal}`)}"${model.busy ? ' disabled' : ''}`,
  )).join('');
  const bonusTag = item.companionHealBonus > 0 && item.companionHealBy
    ? ` <em class="kit-perk-tag dossier-mono">${h(item.companionHealBy.name)} 연인 +${h(item.companionHealBonus)}</em>`
    : '';
  return `<div class="bag-heal">
    <span class="bag-heal-label">동료 치료 · HP <b>+${h(item.companionHeal)}</b>${bonusTag} · 신뢰 <b>+1</b></span>
    <span class="ds-btn-group bag-heal-actions" data-layout="hug">${targets}</span>
  </div>`;
}

function magoStock(model, mode = 'buy', selectedCategory = 'all', selectedShopItem = null) {
  const {day, requested, offers, reservation, porch} = model.mago;
  const toolbar = `<div class="kit-shop-toolbar">
    ${porch ? townStoreTabs(model,'mago') : `<span class="kit-mago-req">교환 재료 <b>${h(requested.name)}</b> <em class="dossier-mono">×${h(requested.owned)}</em></span>`}
    ${porch ? '' : tradeModeSwitch(mode, model.sellOffers, '구매 · 교환')}
  </div>`;
  if (mode === 'sell' && !porch) {
    return toolbar + sellGoodsPane(model, {selectedCategory, selectedShopItem});
  }
  let reserved = '';
  if (reservation) {
    const attrs = `data-command="mago-collect" data-id="${h(reservation.itemId)}" data-revision="${h(model.revision)}" data-trade-day="${h(day)}"${reservation.blocked ? ' disabled' : ''}`;
    reserved = `<div class="kit-mago-reserve"><span>예약 · <b>${h(reservation.itemName)}</b> (${h(reservation.floor)}층 · ${renderMoney(reservation.price)})</span>${actionButton('수령','field-action','','ds-btn ds-btn--primary ds-btn--sm tower-btn kit-action',attrs)}${reservation.blocked ? `<p class="ds-hint">${h(reservation.blocked)}</p>` : ''}</div>`;
  }
  const page = itemPage('field-mago',offers,{filter:[model.shopPlace,day,mode],selectedId:selectedShopItem,label:'마고의 물품'});
  const active = (selectedShopItem && offers.find(item => item.id === selectedShopItem)) || page.items[0] || null;
  const tiles = page.items.map(item => shopTile(item, active?.id, {mago: true})).join('') + page.controls;
  const visitNote = porch ? '<p class="ds-hint">명품·특주 장비 3점과 상급 마력석 2점 · 각 1개 한정. 물품은 다음 방문에 새로 골라 와.</p>' : '';
  return toolbar + visitNote + reserved +
    `<div class="kit-shop-split${porch ? ' kit-porch-market' : ''}" aria-label="마고의 거래 물품"><div class="kit-shop-shelf-wrap"><div class="kit-shop-shelf">${tiles}</div></div>${magoInspector(model, active)}</div>`;
}

function magoHistory(entries = [], merchant = '마고') {
  if (!entries.length) return '';
  const rows = entries.map(receipt => {
    const detail = receipt.mode === 'reserve' ? '다음 만남에 수령 · 수령가 '+formatCompactMoney(receipt.price)
      : receipt.mode === 'collect' ? '예약 수령 · '+formatCompactMoney(receipt.coinsPaid)+' 지급'
      : receipt.mode === 'buy' ? '구매 · '+formatCompactMoney(receipt.coinsPaid)+' 지급'
      : '교환 · '+receipt.materialName+' ×'+receipt.materialQuantity+' 지급';
    const location = receipt.market === 'porch' ? '평상' : receipt.floor+'층';
    return '<li data-mago-receipt="'+h(receipt.id)+'"><span>'+h(receipt.dayLabel || receipt.day)+' · '+h(location)+' · '+h(receipt.turn)+'턴</span>'+
      '<strong>'+h(receipt.itemName)+' ×'+h(receipt.quantity)+'</strong><p>'+h(detail)+'</p></li>';
  }).join('');
  return renderDisclosure({className:'kit-finished mago-history',summary:merchant+' 거래 기록 · '+entries.length+'건',
    bodyHTML:'<ol>'+rows+'</ol>'});
}

function townStoreTabs(model, selectedId) {
  const stores = model.townShops.map(store => {
    const damaged = store.service === 'repair'
      ? (store.offers || []).filter(item => Math.floor(Number(item.wear) || 0) > 0).length
      : 0;
    return renderButton({
      action: 'kit-shop',
      className: 'ds-chip kit-store',
      attrs: `data-id="${h(store.id)}" aria-pressed="${store.id === selectedId}"`,
      contentHTML: `<span>${h(shopLabels[store.id])}</span>${damaged ? `<span class="ds-badge ds-badge--count kit-chip-alert dossier-mono" data-tone="danger">${damaged}</span>` : ''}`,
    });
  }).join('');
  const mago = model.mago?.porch ? renderButton({action:'kit-shop',className:'ds-chip kit-store',
    attrs:`data-id="mago" aria-pressed="${selectedId === 'mago'}"`,label:'마고의 짐수레'}) : '';
  const dotom = model.dotom ? renderButton({action:'kit-shop',className:'ds-chip kit-store',
    attrs:`data-id="dotom" aria-pressed="${selectedId === 'dotom'}"`,label:'도톰의 식재료 좌판'}) : '';
  return `<div class="ds-chip-group kit-stores" role="group" aria-label="마을 상점">${mago}${dotom}${stores}</div>`;
}

function dotomStock(model, selectedShopItem, {search = '', sort = 'default', shopQty = 1} = {}) {
  const market=model.dotom;
  const visible=filterAndSortItems(market.offers,{search,sort,isShop:true});
  const page=itemPage('field-dotom',visible,{filter:[model.shopPlace,market.day,search,sort],selectedId:selectedShopItem,label:'식재료'});
  const active=visible.find(item=>item.id===selectedShopItem) || page.items.find(item=>!item.blocked) || page.items[0];
  const tiles=page.items.map(item=>shopTile(item,active?.id,{stocked:true})).join('') || '<p class="ds-empty ds-empty--compact kit-empty" data-empty-art="magnifier">검색 조건과 일치하는 식재료가 없어.</p>';
  return `<div class="kit-shop-toolbar">${townStoreTabs(model,'dotom')}</div>
    <p class="ds-hint">다른 마을에서 가져온 요리 재료 12종 · 품목마다 10개 · 현지 정가로 팔아. 다음 방문에는 새로운 재료를 골라 와.</p>`+
    itemSearchToolbar({search,sort,isShop:true})+
    `<div class="kit-shop-split kit-porch-market" aria-label="도톰의 식재료"><div class="kit-shop-shelf-wrap"><div class="kit-shop-shelf">${tiles}${page.controls}</div></div>${shopBuyInspector(model,active,{tradeAttrs:` data-trade-day="${h(market.day)}"`,actionLabel:'1개 구매',quantity:shopQty})}</div>`;
}

function townGoods(model, shop, mode, selectedCategory, selectedShopItem = null, {search = '', sort = 'default', dismantlePick = null, smithMode = 'repair', shopQty = 1} = {}) {
  const selling = mode === 'sell';
  const toolbar = `<div class="kit-shop-toolbar">
    ${townStoreTabs(model,shop.id)}
    ${shop.service === 'repair' ? '' : tradeModeSwitch(mode, model.sellOffers, '물건 구매')}
  </div>`;
  if (shop.service === 'repair') {
    if (!model.dismantle) return toolbar + blacksmithPane(shop, model.revision);
    const wornCount = (shop.offers || []).filter(item => Math.floor(Number(item.wear) || 0) > 0).length;
    const readyCount = model.dismantle.ready.length;
    const activeSmith = smithMode === 'dismantle' ? 'dismantle' : 'repair';
    const smithSwitch = `<div class="kit-smith-toolbar">
      <div class="ds-tabs ds-tabs--segmented ds-segmented--sm kit-seg-group kit-smith-modes" role="tablist" aria-label="대장간 기능" data-layout="fixed">
        <button type="button" role="tab" id="kit-smith-tab-repair" aria-controls="kit-smith-panel-repair" class="ds-tab kit-seg-btn" data-act="kit-smith-mode" data-id="repair" aria-selected="${activeSmith === 'repair'}" tabindex="${activeSmith === 'repair' ? 0 : -1}"><span class="ds-tab__label">장비 수리</span><b class="ds-badge ds-badge--count dossier-mono" data-tone="${activeSmith === 'repair' ? 'accent' : 'neutral'}">${wornCount}</b></button>
        <button type="button" role="tab" id="kit-smith-tab-dismantle" aria-controls="kit-smith-panel-dismantle" class="ds-tab kit-seg-btn" data-act="kit-smith-mode" data-id="dismantle" aria-selected="${activeSmith === 'dismantle'}" tabindex="${activeSmith === 'dismantle' ? 0 : -1}"><span class="ds-tab__label">층 보상 분해</span><b class="ds-badge ds-badge--count dossier-mono" data-tone="${activeSmith === 'dismantle' ? 'accent' : 'neutral'}">${readyCount}</b></button>
      </div>
      <span class="kit-smith-hint">${activeSmith === 'repair' ? '강화와 장비 효과를 유지한 채 한 번에 완전 수리' : '지난 구역의 층 보상을 지역 재료로 수수료 없이 분해'}</span>
    </div>`;
    return toolbar + smithSwitch +
      `<div class="kit-smith-panel" data-smith-panel="repair" role="tabpanel" id="kit-smith-panel-repair" aria-labelledby="kit-smith-tab-repair"${activeSmith !== 'repair' ? ' hidden' : ''}>${blacksmithPane(shop, model.revision)}</div>` +
      `<div class="kit-smith-panel" data-smith-panel="dismantle" role="tabpanel" id="kit-smith-panel-dismantle" aria-labelledby="kit-smith-tab-dismantle"${activeSmith !== 'dismantle' ? ' hidden' : ''}>${dismantlePane(model, dismantlePick)}</div>`;
  }
  if (selling) {
    return toolbar + sellGoodsPane(model, {shop, selectedCategory, selectedShopItem, search, sort});
  }
  return toolbar + shopShelf(model, shop, selectedShopItem, search, sort,
    ` data-shop-id="${h(shop.id)}" data-shop-place="${h(model.shopPlace)}" data-trade-day="${h(model.tradeDay)}"`, null, shopQty);
}

// ---- 마력석 합성대(떠돌이 마석상). 선반의 「합성대」 칸을 고르면 가진 돌이 아래에 펼쳐지고, 눌러서 세 칸에 담는다.
export const STONE_FUSE_TILE = 'stone-fuse';
const FUSE_ICON = dsIcon('fuse', {size: 'lg'});
const fuseShort = name => String(name).replace(/의 마력석$/u, '');
const fuseTierName = {dim:'맑은', clear:'영롱한', luminous:'찬란한'};

function fuseTile(active) {
  return `<button type="button" class="ds-tile kit-shop-tile kit-fuse-tile" data-act="kit-shop-item" data-id="${STONE_FUSE_TILE}" aria-pressed="${active}" title="마력석 합성대 · 같은 등급 셋을 윗등급 하나로">
    <span class="ds-tile__head"><span class="ds-tile__media kit-fuse-ico">${FUSE_ICON}</span><span class="ds-tile__badges"><span class="kit-inv-badge is-daily">합성</span></span></span>
    <span class="ds-tile__body"><span class="ds-tile__title"><span class="ds-tile__name">합성대</span></span><span class="ds-tile__sub">같은 등급 셋 → 윗등급 하나</span></span>
    <span class="ds-tile__foot"><span class="ds-tile__count">마력석 합성</span></span>
  </button>`;
}

function fuseStoneTile(stone) {
  const state = stone.inTray ? stone.inTray + '개 담음' : stone.note || stone.statWord + ' +' + stone.bonus;
  return `<button type="button" class="ds-tile kit-shop-tile kit-fuse-stone" data-act="kit-fuse-add" data-id="${h(stone.id)}" aria-pressed="${Boolean(stone.inTray)}"${stone.canAdd ? '' : ' disabled'} aria-label="${h(stone.name)} · 합성대에 담기${stone.note ? ' · ' + h(stone.note) : ''}" title="${h(stone.name)} · ${h(stone.statWord)} +${h(stone.bonus)}">
    <span class="ds-tile__head"><span class="ds-tile__media">${pixel(stone.icon, 'kit-tile-art', 32)}</span>${stone.inTray ? `<span class="ds-tile__badges"><span class="kit-inv-badge is-eq">${h(stone.inTray)}개</span></span>` : ''}</span>
    <span class="ds-tile__body"><span class="ds-tile__title"><span class="ds-tile__name">${h(stone.name)}</span></span><span class="ds-tile__sub">${h(state)}</span></span>
    <span class="ds-tile__foot"><span class="ds-tile__value kit-fuse-state${stone.inTray ? ' is-in' : ''}">${h(stone.statWord)} +${h(stone.bonus)}</span><span class="ds-tile__count">×<b>${h(stone.owned)}</b></span></span>
  </button>`;
}

function fuseStones(view) {
  const head = `<div class="kit-fuse-head"><b>가진 마력석</b><span>눌러서 합성대에 담는다 · 장착한 돌은 빼고 센다</span><em class="dossier-mono">담은 돌 <b>${h(view.tray.length)}</b> / ${h(view.count)}</em></div>`;
  if (!view.stones.length) return head + '<p class="ds-empty ds-empty--compact kit-empty kit-fuse-empty" data-empty-art="crate">가진 마력석이 없어. 층 보스와 구역 보스, 곁방 상자에서 나온다.</p>';
  const page = itemPage('field-fuse',view.stones,{label:'가진 마력석'});
  return head + page.items.map(fuseStoneTile).join('') + page.controls;
}

function fuseInspector(model, view) {
  const slots = Array.from({length:view.count}, (_, index) => {
    const stone = view.tray[index];
    return stone
      ? `<button type="button" class="kit-fuse-slot is-filled" data-act="kit-fuse-remove" data-id="${index}" aria-label="${h(stone.name)} 빼기" title="눌러서 빼기">${pixel(stone.icon, 'kit-tile-art', 32)}<span>${h(fuseShort(stone.name))}</span></button>`
      : '<span class="kit-fuse-slot"><span>빈 칸</span></span>';
  }).join('');
  const result = view.result
    ? `<div class="kit-fuse-result">${pixel(view.result.icon, 'kit-item-art')}<div><strong>${h(view.result.name)}</strong><span>${h(formatFuseStat(view.result))} · 마력석 칸에 끼운다</span></div></div>`
    : `<div class="kit-fuse-result is-empty"><span>${view.tier ? h(fuseTierName[view.tier]) + ' 등급의 돌이 나온다. ' + h(view.count - view.tray.length) + '점을 더 담아 줘.' : '돌 셋을 담으면 나올 돌이 보인다.'}</span></div>`;
  const rule = view.mixed ? '셋이 모두 달라 그중 하나의 능력치가 됐다.' : '능력치는 담은 셋 중 많은 쪽을 따른다. 셋이 모두 다르면 그중 하나가 된다.';
  const fee = view.fee ? renderMoney(view.fee) : `<span>탁한 → 맑은</span>${renderMoney(view.fees.dim)}<span>맑은 → 영롱한</span>${renderMoney(view.fees.clear)}<span>영롱한 → 찬란한</span>${renderMoney(view.fees.luminous)}`;
  const ready = view.full && !view.blocked;
  const go = actionButton('합성하기', 'field-action', '', 'ds-btn ds-btn--primary ds-btn--sm tower-btn kit-action kit-fuse-go',
    `data-command="stone-fuse" data-id="${h(view.trayIds.join('|'))}" data-revision="${h(model.revision)}"${ready ? '' : ' disabled'}`);
  const clear = actionButton('비우기', 'kit-fuse-clear', '', 'ds-btn ds-btn--secondary ds-btn--sm tower-btn secondary kit-action', view.tray.length ? '' : ' disabled');
  return `<aside class="kit-shop-inspector kit-fuse"${renewal() ? ' data-surface="parchment"' : ''} aria-label="마력석 합성대">
    <header class="kit-inspector-head">
      <div class="kit-inspector-title"><h4>합성대</h4><div class="kit-inspector-meta"><span>떠돌이 마석상 · 같은 등급 셋 → 윗등급 하나</span></div></div>
    </header>
    <div class="kit-fuse-slots" role="group" aria-label="합성대에 담은 돌">${slots}</div>
    ${result}
    <p class="kit-description" data-pixel-type>${rule}</p>
    <div class="kit-inspector-foot">
      <div class="kit-inspector-row"><span class="kit-inspector-own">수수료</span><span class="kit-inspector-price kit-fuse-fee">${fee}</span></div>
      <div class="ds-btn-group kit-inspector-actions" data-layout="equal">${clear}${go}</div>
      ${view.full && view.blocked ? `<p class="ds-hint">${h(view.blocked)}</p>` : ''}
    </div>
  </aside>`;
}

const FUSE_STAT_WORD = {STR:'힘', DEX:'민첩', INT:'지능', VIT:'체력', WIS:'지혜', LUK:'행운'};
const formatFuseStat = stone => Object.entries(stone.baseStats).map(([key, value]) => (FUSE_STAT_WORD[key] || key) + ' +' + value).join(' · ');

function shopShelf(model, shop, selectedShopItem, search, sort, tradeAttrs, fuse = null, shopQty = 1) {
  // 던전 상시상점 옆 떠돌이 마석상의 오늘 물건도 같은 선반에 놓는다.
  const entries = [...shop.offers, ...(shop.stoneOffers || [])];
  if (!entries.length && !fuse) {
    return '<p class="ds-empty ds-empty--compact kit-empty" data-empty-art="crate">오늘은 입고된 물건이 없어.</p>';
  }
  const visible = filterAndSortItems(entries, {search, sort, isShop: true});
  const searchBar = itemSearchToolbar({search, sort, isShop: true});
  const fusing = Boolean(fuse) && selectedShopItem === STONE_FUSE_TILE;
  const page = itemPage('field-shop',fuse ? [...visible,{id:STONE_FUSE_TILE}] : visible,{filter:[model.shopPlace,shop.id,shop.place,search,sort],selectedId:selectedShopItem,label:'상점 물품'});
  const active = fusing ? null : (selectedShopItem && visible.find(item => item.id === selectedShopItem)) || page.items.find(item=>item.id!==STONE_FUSE_TILE) || null;
  const tiles = (page.items.length
    ? page.items.map(item => item.id===STONE_FUSE_TILE ? fuseTile(fusing) : shopTile(item, active?.id)).join('')
    : '<p class="ds-empty ds-empty--compact kit-empty" data-empty-art="magnifier">검색 조건과 일치하는 상품이 없어.</p>') + page.controls + (fusing ? fuseStones(fuse) : '');
  return searchBar + `<div class="kit-shop-split${fusing ? ' is-fusing' : ''}"><div class="kit-shop-shelf-wrap"><div class="kit-shop-shelf" role="group" aria-label="${h(shop.name)} 상품 목록">${tiles}</div></div>${fusing ? fuseInspector(model, fuse) : shopBuyInspector(model, active, {tradeAttrs, quantity: shopQty})}</div>`;
}

export function renderBagSlot(item, {
  live = item,
  selectedItemId = null,
  equippedIds = new Set(),
  hasInjured = false,
  prefix = 'kit',
  action = 'kit-item',
  allyBadgeText = '동료',
  artHTML = '',
} = {}) {
  const isEquipped = equippedIds.has(item.id);
  const companionWearers = (live?.equippedHolders || []).map(entry => entry.owner).filter(Boolean);
  const isCompanionWorn = !isEquipped && companionWearers.length > 0;
  const canUseNow = Boolean((live?.action === 'use' && !live?.blocked) || (hasInjured && live?.companionHeal > 0));
  const isSelected = selectedItemId === item.id;
  const enh = live?.enhancement;
  const enhTag = enh ? ` +${enh.level}` : '';
  const wearNote = isEquipped ? ', 장착 중' : isCompanionWorn ? `, ${[...new Set(companionWearers)].join('·')} 장착 중` : '';
  const subText = itemSubcategoryLabel(live || item, item.subcategory);
  const label = `${item.name}${enhTag} (${item.category} · ${subText}, ${item.quantity}개${wearNote})`;
  const art = artHTML || pixel(item.icon, `${prefix}-slot-art`);
  return `<button type="button" class="${prefix}-bag-slot" data-act="${action}" data-id="${h(item.id)}"`
    + ` data-cat-id="${h(item.categoryId)}" data-cat-tone="${h(item.categoryTone)}"`
    + ` aria-pressed="${isSelected}" aria-label="${h(label)}"`
    + ` title="${h(`${item.name}${enhTag} — ${item.category} · ${subText}${wearNote}`)}">`
    + (isEquipped ? `<span class="${prefix}-slot-eq dossier-mono" aria-hidden="true">E</span>`
      : isCompanionWorn ? `<span class="${prefix}-slot-eq is-ally dossier-mono" aria-hidden="true">${h(allyBadgeText)}</span>`
      : canUseNow ? `<span class="${prefix}-slot-dot" aria-hidden="true"></span>` : '')
    + (enh ? `<span class="${prefix}-slot-enh dossier-mono" aria-hidden="true">+${h(enh.level)}</span>` : '')
    + art
    + `<span class="${prefix}-slot-name">${h(item.name)}</span>`
    + `<span class="${prefix}-slot-qty dossier-mono">${gameNumber('item:' + item.id, item.quantity)}</span>`
    + '</button>';
}

export function bagDetailBadges(live, {inline = true} = {}) {
  const enh = live?.enhancement;
  const tierBadge = live?.gearTier
    ? ` <em class="ds-badge ds-badge--status kit-gear-tier dossier-mono" data-tone="info">${h(live.gearTier)}</em>`
    : '';
  const enhBadge = enh
    ? ` <em class="ds-badge ds-badge--status equip-enh-badge dossier-mono" data-tone="warning">+${h(enh.level)}</em>`
    : '';
  const tag = inline ? 'span' : 'div';
  const baseStatsPill = live?.baseStatsSummary
    ? `<${tag} class="kit-gear-stats dossier-mono">${live.dynamic ? '추가 능력치' : '기본'} · ${h(live.baseStatsSummary)}</${tag}>`
    : '';
  const enhPill = enh
    ? `<${tag} class="ds-badge ds-badge--status bag-enh-pill dossier-mono" data-tone="warning">+${h(enh.level)} · ${h(enh.summary)}</${tag}>`
    : '';
  const giftKindPill = live?.giftKindLabel
    ? `<div class="kit-gift-kind dossier-mono">${h(live.giftKindLabel)}</div>`
    : '';
  return {tierBadge, enhBadge, baseStatsPill, enhPill, giftKindPill};
}

function bagSlot(item, selectedItemId, equippedIds, hasInjured = false) {
  return renderBagSlot(item, {live: item, selectedItemId, equippedIds, hasInjured, prefix: 'kit', action: 'kit-item', allyBadgeText: '동료'});
}

function bagDetailDock(model, item) {
  if (!item) return '';
  const hasUseAction = item.action === 'use';
  const button = hasUseAction && !item.supplyChoice
    ? operation(item, model.revision, item.name + ' · ' + (item.actionLabel || commandNames[item.action]))
    : '';
  const statusText = hasUseAction ? (item.blocked || item.usageLabel) : '';
  const {tierBadge, enhBadge, baseStatsPill, enhPill, giftKindPill} = bagDetailBadges(item, {inline: true});
  const useRow = hasUseAction ? `<div class="kit-settle"><span class="kit-dock-status${item.blocked ? ' is-blocked' : ''}">${h(statusText)}</span>${button}</div>` : '';
  const actionsHTML = [
    useRow,
    supplyChoiceControls(item,model),
    bagCompanionHealControl(item,model),
    bagEquipmentControl(item,model),
    bagCustomStatsControl(item,model,{detailPrefix:'kit-stats'}),
    item.wearSlot ? `<div class="bag-enhance-row"><span>${item.wearSlot==='stone' ? '마력석 강화' : '장비 강화'} · 안채 연구실</span>${actionButton('연구실에서 강화','lab-enhance','','ds-btn ds-btn--secondary ds-btn--sm equipment-button',`data-id="${h(item.id)}"`)}</div>` : '',
    item.wearSlot==='stone' && item.stoneTier && item.stoneTier!=='radiant' ? `<div class="bag-enhance-row"><span>마력석 합성 · 안채 연구실</span>${actionButton('연구실에서 합성','lab-fuse','','ds-btn ds-btn--secondary ds-btn--sm equipment-button',`data-id="${h(item.id)}"`)}</div>` : '',
    bagGiftControl(item,model),
    bagResaleControl(item,model),
    itemChoiceControls(item,model.revision),
  ].filter(Boolean).join('');
  const statBarHTML = (baseStatsPill || enhPill)
    ? `<div class="kit-dock-stats">${baseStatsPill}${enhPill}</div>`
    : '';
  return `<article class="kit-bag-dock is-open"${renewal() ? ' data-surface="parchment"' : ''} data-item-id="${h(item.id)}" data-cat-id="${h(item.categoryId)}" data-cat-tone="${h(item.categoryTone)}" aria-label="${h(item.name + ' 상세 정보')}">
    <div class="kit-dock-head">
      <span class="kit-dock-ico">${pixel(item.icon, 'kit-tile-art', 32)}</span>
      <div class="kit-dock-title">
        <h4>${h(item.name)}${tierBadge}${enhBadge}</h4>
        <span class="kit-dock-cat">${h(item.browse?.categoryLabel || item.category)} · ${h(itemSubcategoryLabel(item, item.browse?.subcategory || item.subcategory))}</span>
      </div>
      <div class="kit-dock-right">
        <span class="kit-quantity dossier-mono">×<b>${h(item.quantity)}</b></span>
        <button type="button" class="ds-btn ds-btn--icon ds-btn--xs kit-dock-close dossier-mono" data-act="kit-item-close" aria-label="아이템 상세 닫기" title="닫기">${dsIcon('x', {size: 'xs'})}</button>
      </div>
    </div>
    ${statBarHTML}${giftKindPill}
    ${item.browse?.distinction ? `<p class="kit-inventory-detail-note">${h(item.browse.distinction)}</p>` : ''}
    <p class="kit-description" data-pixel-type>${h(item.description)}</p>
    ${item.optionText ? `<p class="kit-description"><strong>RP 옵션</strong> · ${h(item.optionText)}</p>` : ''}
    ${sourceSceneLink('처음 얻은 곳',item.sourceTurn,item.sourcePlaceName)}
    ${actionsHTML ? `<div class="kit-action-group">${actionsHTML}</div>` : ''}
  </article>`;
}

function itemsPane(model, tab, selectedCategory = 'all', selectedItem = null, tradeMode = 'buy', selectedShopItem = null, {search = '', usableOnly = false, sort = 'default', shopQty = 1} = {}) {
  const shop = tab === 'shop';
  const toolbar = shop ? `<div class="kit-shop-toolbar is-solo">${tradeModeSwitch(tradeMode, model.sellOffers, '물건 구매')}</div>` : '';
  if (shop && tradeMode === 'sell') {
    return toolbar + sellGoodsPane(model, {selectedCategory, selectedShopItem, search, sort});
  }
  const entries = shop ? model.shop : model.bag;
  const location = placeById[model.shopPlace].name;
  const mapLink = !shop || model.atShop ? '' : '<div class="kit-shop-route"><p>'+h(location)+'에 가면 물건을 살 수 있어.</p>' +
    actionButton('지도에서 보기','show-place','git-branch','tower-btn secondary',
      'data-id="'+h(model.shopPlace)+'" aria-label="'+h(location)+' 상점 지도에서 보기"') + '</div>';
  if (!entries.length) {
    return toolbar + mapLink + '<p class="ds-empty ds-empty--compact kit-empty" data-empty-art="' + (shop ? 'crate' : 'shelf') + '">' +
      (shop ? '현재 판매 중인 물품이 없어.' : '가방이 비었어. ' + h(location) + ' 상점에서 보급품을 살 수 있어.') + '</p>';
  }
  const categories = summarizeItemCategories(entries);
  const {filterBar, visible: byCat} = itemFilter(entries, categories, selectedCategory, shop ? '상점' : '가방');
  const hasInjured = Boolean(model.injuredCompanions?.length);
  const usableCount = shop ? 0 : entries.filter(item => Boolean((item.action === 'use' && !item.blocked) || (hasInjured && item.companionHeal > 0))).length;
  const searchBar = itemSearchToolbar({search, usableOnly, sort, isShop: shop, usableCount});
  // 가방의 가격순은 한 개를 되팔 때의 값으로 매긴다(팔 수 없는 물건은 맨 뒤).
  const resale = new Map((model.sellOffers || []).map(offer => [offer.id, offer.price ?? 0]));
  const visible = filterAndSortItems(byCat, {search, usableOnly, sort, hasInjured, isShop: shop,
    ...(shop ? {} : {priceOf: item => resale.get(item.id) ?? 0, priceDesc: true})});

  if (!shop) {
    const equippedIds = new Set((model.equipment || []).map(slot => slot.item?.id).filter(Boolean));
    // 고른 물건이 없으면 첫 칸을 고른 채로 연다(빈 상세 칸을 두지 않는다).
    const renewal = globalThis.document?.documentElement?.dataset?.visualTheme === 'd3';
    const page = itemPage('field-bag',visible,{filter:[selectedCategory,search,usableOnly,sort],selectedId:selectedItem,label:'가방 물품'});
    const activeItem = (selectedItem && visible.find(item => item.id === selectedItem)) || (renewal ? page.items[0] : null) || null;
    const activeItemId = activeItem?.id || null;
    // 빈 칸을 채워 가방의 남은 자리를 보여 준다(한 줄 8칸, 최소 3줄).
    const emptySlots = renewal ? Math.min(40,Math.max(24, Math.ceil((page.items.length + 1) / 8) * 8)) - page.items.length : 0;
    const gridHTML = visible.length
      ? '<div class="kit-bag-grid" role="group" aria-label="가방 슬롯">' +
        page.items.map(item => bagSlot(item, activeItemId, equippedIds, hasInjured)).join('') +
        '<span class="kit-bag-slot is-empty" aria-hidden="true"></span>'.repeat(emptySlots) + '</div>'
      : '<p class="ds-empty ds-empty--compact kit-empty" data-empty-art="magnifier">조건에 맞는 물품이 없어.</p>';
    const inspectorHTML = activeItem
      ? bagDetailDock(model, activeItem)
      : '<aside class="kit-bag-placeholder"><p>아이템 슬롯을 선택하면 상세 정보와 사용·장착·되팔기 메뉴가 표시돼.</p></aside>';
    return searchBar + (categories.length > 1 ? filterBar : '') +
      '<div class="kit-bag-split"><div class="kit-bag-grid-scroll' + (activeItem ? ' has-selection' : '') + '">' + gridHTML + page.controls + '</div>' +
      inspectorHTML + '</div>';
  }

  const page = itemPage('field-shop',visible,{filter:[model.shopPlace,selectedCategory,search,sort],selectedId:selectedShopItem,label:'상점 물품'});
  const active = (selectedShopItem && visible.find(item => item.id === selectedShopItem)) || page.items[0] || null;
  const tiles = visible.length
    ? page.items.map(item => shopTile(item, active?.id)).join('')
    : '<p class="ds-empty ds-empty--compact kit-empty" data-empty-art="magnifier">조건에 맞는 상품이 없어.</p>';
  return toolbar + mapLink + searchBar + (categories.length > 1 ? filterBar : '') +
    `<div class="kit-shop-split"><div class="kit-shop-shelf-wrap"><div class="kit-shop-shelf" role="group" aria-label="상점 물품 목록">${tiles}${page.controls}</div></div>${shopBuyInspector(model, active, {quantity: shopQty})}</div>`;
}

// ---- 층 보상 분해 (대장간 상점). 왼쪽에 목록, 오른쪽에 고른 층 보상의 결과와 값 비교.
function dismantleRow(row, selectedId) {
  const selected = row.id === selectedId;
  return `<button type="button" class="kit-dismantle-row${selected ? ' is-selected' : ''}" data-act="kit-dismantle-pick" data-id="${h(row.id)}" aria-pressed="${selected}">
    <span class="kit-ico">${pixel(row.icon, 'kit-tile-art', 32)}</span>
    <span class="kit-dismantle-name"><strong>${h(row.name)}</strong><small class="dossier-mono">${h(row.floor)}층 · ${h(row.zoneName)} · 가진 것 ${h(row.owned)}</small></span>
    ${row.buying ? `<span class="kit-dismantle-tag">길드 수매 중 · ${renderMoney(row.buying)}</span>` : ''}
    <span class="kit-dismantle-out">→ <b>${h(row.result.name)}</b> 1개</span>
  </button>`;
}

function dismantleLockedRow(row) {
  return `<div class="kit-dismantle-row is-locked">
    <span class="kit-dismantle-name"><strong>${h(row.name)}</strong><small class="dossier-mono">${h(row.floor)}층 · ${h(row.zoneName)}</small></span>
    ${row.buying ? `<span class="kit-dismantle-tag">길드 수매 중 · ${renderMoney(row.buying)}</span>` : ''}
    <span class="kit-dismantle-why">${h(row.why.tag)}<br>${h(row.why.hint)}</span>
  </div>`;
}

function dismantleInspector(model, row) {
  if (!row) {
    return `<aside class="kit-shop-inspector kit-dismantle-detail is-empty" aria-label="고른 층 보상"><p class="ds-empty ds-empty--compact kit-empty" data-empty-art="crate">분해할 수 있는 층 보상이 없어. 구역을 두 번 넘어가면 그 구역의 층 보상을 지역 재료로 돌릴 수 있다.</p></aside>`;
  }
  const worth = row.resultSellPrice < row.sellPrice ? '낮다' : row.resultSellPrice > row.sellPrice ? '높다' : '같다';
  const uses = row.uses.length
    ? `연구실 「${h(row.uses[0].name)}」${row.uses.length > 1 ? ' 외 ' + h(row.uses.length - 1) + '종' : ''}<br><small>${h(row.uses[0].ingredients.join(' · '))}</small>`
    : '지금은 쓰이는 제작법이 없다';
  return `<aside class="kit-shop-inspector kit-dismantle-detail"${renewal() ? ' data-surface="parchment"' : ''} aria-label="고른 층 보상">
    <header class="kit-inspector-head">
      <div class="kit-inspector-title"><h4>「${h(row.name)}」</h4><div class="kit-inspector-meta"><span>분해 · ${h(row.floor)}층 ${h(row.zoneName)} · 수수료 없음</span></div></div>
    </header>
    <p class="kit-description" data-pixel-type>대장간에서 층 보상을 풀어 그 구역의 지역 재료 하나로 돌린다.</p>
    <div class="kit-dismantle-swap"><span>${h(row.name)} 1개</span><span aria-hidden="true">→</span>${pixel(row.result.icon, 'kit-tile-art', 32)}<strong>${h(row.result.name)} 1개</strong></div>
    <dl class="kit-dismantle-kv">
      <dt>팔 때의 값</dt><dd>층 보상 ${renderMoney(row.sellPrice)} · 재료 ${renderMoney(row.resultSellPrice)}</dd>
      <dt>가진 재료</dt><dd>${row.materials.map(material => h(material.name) + ' ' + h(material.owned)).join(' · ')}</dd>
      <dt>재료의 쓰임</dt><dd>${uses}</dd>
    </dl>
    <div class="kit-inspector-foot">
      <p class="ds-hint">분해하면 층 보상은 사라진다. 팔 때의 값은 분해하는 쪽이 ${worth}.${row.buying ? ' 이번 이레에는 길드가 이 층 보상을 ' + h(formatCompactMoney(row.buying)) + '에 사들인다.' : ''}</p>
      <div class="ds-btn-group kit-inspector-actions" data-layout="hug">${actionButton('분해하기', 'field-action', '', 'ds-btn ds-btn--primary ds-btn--sm tower-btn kit-action kit-dismantle-go',
        `data-command="floor-dismantle" data-id="${h(row.id)}" data-revision="${h(model.revision)}"${model.busy ? ' disabled' : ''}`)}</div>
    </div>
  </aside>`;
}

function dismantlePane(model, picked) {
  const {ready, locked} = model.dismantle;
  const selected = ready.find(row => row.id === picked) || ready[0] || null;
  const topHeading = `<h3 class="kit-section-bar"><span>분해할 수 있는 층 보상</span><b class="dossier-mono">${h(ready.length)}종</b><span class="kit-section-line" aria-hidden="true"></span><small>이웃 구역을 벗어나 현장에서 더 쓸 수 없는 것</small></h3>`;
  const list = `<div class="kit-dismantle-list">
    ${ready.map(row => dismantleRow(row, selected?.id)).join('') || '<p class="ds-empty ds-empty--compact kit-empty" data-empty-art="crate">지금 분해할 수 있는 층 보상이 없어.</p>'}
    ${locked.length ? `<h3 class="kit-section-bar"><span>아직 분해할 수 없는 것</span><b class="dossier-mono">${h(locked.length)}종</b><span class="kit-section-line" aria-hidden="true"></span></h3>
    ${locked.map(dismantleLockedRow).join('')}` : ''}
  </div>`;
  return `<section class="kit-craft-section kit-dismantle" aria-label="층 보상 분해">${topHeading}<div class="kit-shop-split">${list}${dismantleInspector(model, selected)}</div></section>`;
}

function supplyPane(model) {
  const vein=model.oreVein,facilities=model.guildFacilities || [],supply=model.guildSupply;
  const oreSubText = vein?.secondary
    ? (vein.secondaryReason
      ? `${vein.secondary.name} 추가 확정 (${vein.secondaryReason}) · 하루 층당 1회`
      : `채굴 시 확률적으로 ${vein.secondary.name} 추가 획득 · 하루 층당 1회`)
    : '캐낸 원석으로 장비를 강화해 스탯을 부여할 수 있어.';
  const oreBanner = vein
    ? `<article class="ds-alert kit-ore-banner" data-tone="info" aria-label="${h(vein.floor)}층 광맥 채굴">
        <header class="kit-card-head kit-craft-card-head">
          <span class="kit-ico">${pixel(vein.primary.icon, 'kit-tile-art', 32)}</span>
          <div class="kit-ore-meta">
            <div class="kit-title-row">
              <span class="kit-tag is-sub dossier-mono">${h(vein.floor)}층 광맥</span>
              <h4>${h(vein.primary.name)} ×${h(vein.quantity)}</h4>
              ${vein.bonusReason ? `<em class="kit-reason-tag dossier-mono">${h(vein.bonusReason)}</em>` : ''}
            </div>
            <span class="kit-card-meta dossier-mono">${h(vein.floor)}층 암벽 광맥 · 등반 ${h(vein.day)}일차</span>
          </div>
          <span class="ds-badge ds-badge--status kit-status${vein.alreadyMined ? '' : ' is-ready'}" data-tone="${vein.alreadyMined ? 'neutral' : 'success'}">${vein.alreadyMined ? '채굴 완료' : '채굴 가능'}</span>
        </header>
        <p class="kit-ore-sub">${h(oreSubText)}</p>
        <footer class="kit-settle">
          <span class="kit-ore-use"><small>용도</small><span>장비 강화 · 주괴 제련</span></span>
          <div class="ds-btn-group kit-settle-actions" data-layout="hug">
            ${actionButton(vein.alreadyMined ? '채굴 완료' : '광맥 채굴', 'field-action', '', 'ds-btn ds-btn--primary ds-btn--sm tower-btn kit-action',
              `data-command="mine-ore" data-id="ore-vein" data-revision="${h(model.revision)}" aria-label="${h(vein.floor)}층 광맥 채굴"${vein.blocked ? ' disabled title="' + h(vein.blocked) + '"' : ''}`)}
          </div>
        </footer>
      </article>`
    : `<article class="kit-ore-tip" aria-label="광맥 채굴 안내">
        <div class="kit-ore-tip-head"><b>광맥 채굴<span class="d3-hide"> ·</span></b><span class="ds-badge ds-badge--status kit-status d3-only" data-tone="neutral">마을 대기</span></div>
        <p>탑 1층 이상 던전에 진입하면 이곳에서 층별 광석(구리·청철·은·성운석)을 채굴해 장비 강화에 쓸 수 있어.</p>
        <div class="kit-ore-guide d3-only">
          <div><small class="dossier-mono">1~3층</small><strong>구리 원석</strong></div>
          <div><small class="dossier-mono">4~6층</small><strong>청철 원석</strong></div>
          <div><small class="dossier-mono">7~9층</small><strong>은 원석</strong></div>
          <div><small class="dossier-mono">10층+</small><strong>성운석</strong></div>
        </div>
      </article>`;

  const facilityBanner = (facilities.length || supply)
    ? `<article class="ds-alert kit-facility-banner" data-tone="accent" aria-label="개설된 길드 시설">
        <header class="kit-card-head kit-craft-card-head">
          <span class="kit-ico">${pixel(kitArt('hammer'), 'kit-tile-art', 32)}</span>
          <div class="kit-ore-meta">
            <div class="kit-title-row">
              <span class="kit-tag is-sub">길드 시설</span>
              <h4>개설된 지원 시설 ${h(facilities.length)}개</h4>
            </div>
            ${supply ? `<span class="kit-card-meta">오늘의 무료 보급 · ${h(supply.contents)}</span>` : ''}
          </div>
          ${supply ? `<span class="ds-badge ds-badge--status kit-status${supply.claimed ? '' : ' is-ready'}" data-tone="${supply.claimed ? 'neutral' : 'success'}">${supply.claimed ? '수령 완료' : '수령 가능'}</span>` : ''}
        </header>
        ${facilities.length ? `<div class="kit-facility-chips">${facilities.map(fac =>
          `<span class="kit-facility-pill" title="${h(fac.summary)}"><strong>${h(fac.name)}</strong><small>${h(fac.summary)}</small></span>`
        ).join('')}</div>` : ''}
        ${supply ? `<footer class="kit-settle">
          <span class="kit-supply-copy"><small>보급</small><span>하루 1회 무료 지급</span></span>
          <div class="ds-btn-group kit-settle-actions" data-layout="hug">
            ${actionButton(supply.claimed ? '수령 완료' : supply.label, 'field-action', '', 'ds-btn ds-btn--primary ds-btn--sm tower-btn kit-action',
              `data-command="claim-supply" data-id="guild-supply" data-revision="${h(model.revision)}" aria-label="길드 일일 보급 수령"${supply.blocked ? ' disabled title="' + h(supply.blocked) + '"' : ''}`)}
          </div>
        </footer>` : ''}
      </article>`
    : '';

  const ores = (model.bag || []).filter(item => /원석|주괴|성운석|광석|광물/u.test((item.name || '') + ' ' + (item.subcategory || ''))).slice(0, 4);
  const oreStockHTML = ores.length
    ? ores.map(ore => `<div class="kit-supply-ore-row"><span>${h(ore.name)}</span><b class="dossier-mono">${h(ore.quantity)}개</b></div>`).join('')
    : '<p class="kit-supply-ore-empty">보유한 강화용 광석이 아직 없어.</p>';
  const oreStatusText = vein ? (vein.alreadyMined ? `${dsIcon('check', {size: 'xs'})} 완료` : '채굴 가능') : '던전 진입 필요';
  const oreStatusCls = vein ? (vein.alreadyMined ? 'is-ok' : 'is-em') : '';
  const supplyStatusText = supply ? (supply.claimed ? `${dsIcon('check', {size: 'xs'})} 수령 완료` : '수령 가능') : '지원 시설 미개설';
  const supplyStatusCls = supply ? (supply.claimed ? 'is-ok' : 'is-em') : '';

  const summaryAside = `<aside class="kit-supply-summary"${renewal() ? ' data-surface="parchment"' : ''} aria-label="오늘의 보급 현황">
    <div class="kit-summary-head"><small class="dossier-mono">오늘의 보급</small><h4>오늘의 보급 현황</h4></div>
    <dl class="kit-summary-kv">
      <div><dt>현장 광맥 채굴</dt><dd class="${oreStatusCls}">${oreStatusText}</dd></div>
      <div><dt>길드 일일 보급</dt><dd class="${supplyStatusCls}">${supplyStatusText}</dd></div>
    </dl>
    <div class="kit-supply-ores">
      <h5>보유 강화 · 제작 광석</h5>
      ${oreStockHTML}
    </div>
    <div class="kit-supply-links">
      <p>제작과 장비 강화는 연구실 작업대에서 할 수 있어.</p>
      ${actionButton('연구실 열기','lab-open','','ds-btn ds-btn--primary ds-btn--sm tower-btn kit-action')}
      ${model.blacksmith ? actionButton('대장간 바로가기 (수리 · 분해)','kit-jump-blacksmith','','ds-btn ds-btn--secondary ds-btn--sm tower-btn secondary kit-action') : ''}
    </div>
  </aside>`;

  return `<div class="kit-supply-split">
    <section class="kit-craft-section kit-supply-main" aria-label="광맥 및 길드 보급">
      ${oreBanner}${facilityBanner}
    </section>
    ${summaryAside}
  </div>`;
}

function kitTabsNav(id, current, model, state) {
  const readyQuests = model.quests.filter(q => q.status === 'ready').length;
  const openQuests = model.quests.filter(q => q.status !== 'claimed').length;
  const wornCount = (model.blacksmith?.offers || []).filter(item => Math.floor(Number(item.wear) || 0) > 0).length;
  const bagKinds = model.bag.length;
  const supplyReady = Boolean((model.oreVein && !model.oreVein.alreadyMined) || (model.guildSupply && !model.guildSupply.claimed));
  const badges = {
    quests: readyQuests ? {text: String(readyQuests), ready: true} : openQuests ? {text: String(openQuests)} : null,
    shop: wornCount ? {text: `수리 ${wornCount}`} : null,
    bag: bagKinds ? {text: String(bagKinds)} : null,
    craft: supplyReady ? {text:'가능',ready:true} : null,
  };
  const prefix = h(id);
  const buttons = shownTabs().map(([key, text]) => {
    const active = key === current;
    const badge = badges[key];
    return renderButton({
      action: 'field-tab',
      className: 'ds-tab',
      attrs: `role="tab" id="${prefix}-tab-${h(key)}" aria-controls="${prefix}-panel-${h(key)}" aria-selected="${active}" tabindex="${active ? 0 : -1}" data-id="${h(key)}"`,
      contentHTML: `<span class="ds-tab__label">${h(text)}</span>${badge ? `<span class="ds-badge ds-badge--count kit-tab-count dossier-mono${badge.ready ? ' is-ready' : ''}" data-tone="${badge.ready ? 'accent' : 'neutral'}">${h(badge.text)}</span>` : ''}`,
    });
  }).join('');
  return `<div class="ds-tabs ds-tabs--panel scene-tabs kit-tabs" role="tablist" aria-label="현장 수첩" data-layout="fixed">${buttons}</div>`;
}

export function fieldKitPanel(state, tab = 'quests', {feedback = '', id = 'field-kit', category = 'all', selectedItem = null, selectedShopItem = null, shopId = 'general', tradeMode = 'buy', search = '', usableOnly = false, sort = 'default', fuseTray = [], dismantlePick = null, smithMode = 'repair', shopQty = 1, bankMode, inventory = {}} = {}) {
  setItemPageScope(state.id);
  const pages = shownTabs();
  const current = pages.some(([key]) => key === tab) ? tab : (renewal() ? 'bag' : 'quests');
  const model = fieldView(state);
  const shop = current === 'shop' && (model.townShops?.find(store => store.id === shopId) || model.townShops?.[0]);
  const dungeonShop = current === 'shop' && model.dungeonShop;
  const showDungeonShop = dungeonShop && (shopId === 'dungeon' || (!model.mago && !model.dotom && !shop));
  const showDotom = current === 'shop' && model.dotom && !showDungeonShop && (shopId === 'dotom' || !shop);
  const showMago = current === 'shop' && model.mago && !showDungeonShop && !showDotom && (!model.mago.porch || shopId === 'mago' || !shop);
  const switchShop = dungeonShop && model.mago ? `<div class="ds-chip-group kit-stores" role="group" aria-label="던전 상점 선택">
    ${[['dungeon',dungeonShop.name],['mago',model.mago.name]].map(([key,name]) => renderButton({action:'kit-shop',className:'ds-chip kit-store',
      attrs:`data-id="${key}" aria-pressed="${(key === 'dungeon') === Boolean(showDungeonShop)}"`,label:name})).join('')}</div>` : '';
  model.busy = Boolean(state.pendingReply);
  const nav = kitTabsNav(id, current, model, state);
  const viewOpts = {search, usableOnly, sort, dismantlePick, smithMode, shopQty};
  const pane = current === 'bag' ? inventoryPane(state,model,{category,selectedItem,search,usableOnly,sort,inventory},bagDetailDock)
    : current === 'quests' ? questList(model,state.place,category)
    : current === 'bank' ? bankPane(state,bankMode)
    : current === 'craft' ? supplyPane(model)
    : showDungeonShop ? shopShelf(model,dungeonShop,selectedShopItem,search,sort,` data-shop-place="${h(dungeonShop.place)}"`,
      dungeonShop.stoneOffers?.length ? stoneFuseView(state,fuseTray) : null, shopQty)
    : showDotom ? dotomStock(model, selectedShopItem, viewOpts)
    : showMago ? magoStock(model, tradeMode, category, selectedShopItem)
    : shop ? townGoods(model,shop,tradeMode,category,selectedShopItem,viewOpts)
    : itemsPane(model,current,category,current === 'bag' ? selectedItem : null, tradeMode, current === 'shop' ? selectedShopItem : null, viewOpts);
  const content = kitBar(state,model,current,showDungeonShop ? dungeonShop : showDotom ? {id:'dotom',name:'도톰의 식재료 좌판'} : showMago ? {id:'mago',name:'마고의 짐수레'} : shop) +
    switchShop + pane + (current === 'shop' && !showDungeonShop ? (showDotom ? magoHistory(model.dotomHistory,'도톰') : magoHistory(model.magoHistory)) : '');
  return '<div class="field-kit">' + nav + pages.map(([key]) => '<div id="' + h(id) + '-panel-' + key +
    '" role="tabpanel" aria-labelledby="' + h(id) + '-tab-' + key + '"' +
    (key === current ? ' class="kit-page">' + content : ' hidden>') + '</div>').join('') + '</div>';
}
