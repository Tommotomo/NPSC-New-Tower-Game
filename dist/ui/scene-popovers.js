import {escapeHTML as h,popupHead,renderButton} from './shared.js';
import {scheduleOpenCount,schedulePopupContents} from './event-schedules.js';
import {strollPopupContents} from './stroll.js';
import {npcGrowthPopupSection} from './scene-activities.js';
import {newsPopupContents,newsTriggerBadge} from './world-events.js';

// 일정은 「소식 · 일정」 팝업의 둘째 갈피다(UI-MERGE-AUDIT-1206). 둘 다 「언제 어디에 있어야 하나」를 알려 준다.
const panels = [['explore','둘러보기','compass','EXPLORE'],['news','소식 · 일정','bell','NEWS']];
const NEWS_TABS = [['news','소식'],['schedule','일정']];
// 마지막으로 본 갈피. 화면 상태일 뿐 저장 기록과 무관하다.
let newsTab = 'news';

function triggerBadge(state) {
  const news = newsTriggerBadge(state);
  if (news?.now) return {text:'!', now:true, title:'소식 · 일정 · 절정'};
  const unheard = news ? Number(news.text) || 0 : 0;
  const open = scheduleOpenCount(state);
  if (!unheard && !open) return null;
  const title = ['소식 · 일정', unheard ? '새 소식 '+unheard+'건' : '', open ? '지금 참여할 일정 '+open+'건' : ''].filter(Boolean).join(' · ');
  return {text:String(unheard+open), now:false, title};
}

export function scenePopupTriggers(state=null) {
  return panels.map(([kind,label,glyph]) => {
    const badge = kind==='news' && state ? triggerBadge(state) : null;
    const title = badge ? badge.title : label;
    return renderButton({
      glyph,contentHTML:`<span class="d3-only">${h(label)}</span>${badge ? `<span class="scene-popup-dot${badge.now ? ' is-now' : ''}" aria-hidden="true">${h(badge.text)}</span>` : ''}`,
      className:'tower-btn secondary linked-action-btn scene-popup-trigger',
      attrs:`data-scene-popup="${kind}" aria-label="${h(title)}" title="${h(title)}" aria-haspopup="dialog" aria-expanded="false" aria-controls="scene-${kind}-popup"`,
    });
  }).join('');
}

function newsScheduleContents(state,action) {
  const news = newsTriggerBadge(state);
  const counts = {news:news ? news.text : '', schedule:scheduleOpenCount(state) || ''};
  const tab = NEWS_TABS.some(([id])=>id===newsTab) ? newsTab : 'news';
  const bar = '<div class="scene-tabs" role="tablist" aria-label="소식 · 일정 갈피">'+NEWS_TABS.map(([id,label]) =>
    `<button type="button" role="tab" id="scene-tab-${id}" data-scene-tab="${id}" aria-controls="scene-pane-${id}" aria-selected="${tab===id}" tabindex="${tab===id ? 0 : -1}">${h(label)}${
      counts[id] ? `<span class="scene-tab-count${id==='news' && news?.now ? ' is-now' : ''}">${h(counts[id])}</span>` : ''}</button>`).join('')+'</div>';
  const pane = (id,html) => `<div class="scene-tab-pane" role="tabpanel" id="scene-pane-${id}" aria-labelledby="scene-tab-${id}" data-scene-pane="${id}"${tab===id ? '' : ' hidden'}>${html}</div>`;
  return bar+pane('news',newsPopupContents(state))+pane('schedule',schedulePopupContents(state,action)+npcGrowthPopupSection(state,action));
}

function panelContents(state,kind,action) {
  if (kind==='news') return newsScheduleContents(state,action);
  return strollPopupContents(state,action);
}

export function scenePopovers(state,action='discover-city') {
  const context=[state.id,state.place,state.turn,state.pendingReply?.id || ''].join('/');
  return `<div class="scene-popovers" data-scene-popup-context="${h(context)}">`+panels.map(([kind,label,,code]) =>
    `<section id="scene-${kind}-popup" class="scene-popover scene-${kind}-popover" data-scene-popover="${kind}" popover="manual" role="dialog" aria-modal="false" aria-labelledby="scene-${kind}-title" tabindex="-1">
      ${popupHead({titleId:`scene-${kind}-title`,code,titleHTML:label,closeLabel:`${label} 닫기`,closeAttrs:'data-scene-popup-close'})}
      <div class="scene-popover-body">${panelContents(state,kind,action)}</div>
    </section>`).join('')+'</div>';
}

// 갈피 바꾸기: 다시 그리지 않고 같은 팝업 안의 칸만 바꾼다.
export function selectSceneTab(panel,tab) {
  if (!panel || !NEWS_TABS.some(([id])=>id===tab)) return false;
  newsTab = tab;
  for (const button of panel.querySelectorAll('[data-scene-tab]')) {
    const on = button.dataset.sceneTab===tab;
    button.setAttribute('aria-selected',String(on));
    button.tabIndex = on ? 0 : -1;
  }
  for (const pane of panel.querySelectorAll('[data-scene-pane]')) pane.hidden = pane.dataset.scenePane!==tab;
  const body = panel.querySelector('.scene-popover-body');
  if (body) body.scrollTop = 0;
  return true;
}

// 옮겨 둔 자리는 화면 크기가 바뀌어도 머리줄이 화면 안에 남도록 줄여 쓴다.
export function clampPopupPlace(place,{leftEdge,topEdge,rightEdge,bottomEdge,width}) {
  return {
    left:Math.max(leftEdge,Math.min(place.left,rightEdge-width)),
    top:Math.max(topEdge,Math.min(place.top,bottomEdge-80)),
  };
}

const validPlace=place => Boolean(place) && Number.isFinite(place.left) && Number.isFinite(place.top);

// These controls only expose current game commands. They never mutate a save.
// 일정·둘러보기 팝업은 머리줄을 끌어 옮긴다. 마지막 자리는 기기에 남기고(저장 기록과 무관), 다음에 열 때 그 자리에 연다.
export function bindScenePopovers(root) {
  const doc=root.ownerDocument;
  const win=doc.defaultView;
  const events=new win.AbortController();
  const opts={signal:events.signal};
  let active=null, drag=null;
  const storeKey=() => (doc.documentElement.dataset.preview==='design' ? 'npsc:tower:preview-scene-popups' : 'npsc:tower:scene-popups')
    +(doc.documentElement.dataset.visualTheme==='d3' ? ':d3' : '');
  function savedPlaces() {
    try {
      const all=JSON.parse(win.localStorage?.getItem(storeKey()) || '{}');
      return all && typeof all==='object' && !Array.isArray(all) ? all : {};
    } catch { return {}; }
  }
  function savedPlace(kind) {
    const place=savedPlaces()[kind];
    return validPlace(place) ? place : null;
  }
  function savePlace(kind,place) {
    try {
      const all=savedPlaces();
      if (place) all[kind]={left:Math.round(place.left),top:Math.round(place.top)};
      else delete all[kind];
      win.localStorage?.setItem(storeKey(),JSON.stringify(all));
    } catch { /* 저장소가 막혀도 이번에 옮긴 자리는 열려 있는 동안 그대로 쓴다. */ }
  }
  const headOf=panel => panel?.querySelector('.popup-head');
  function markHead(panel) {
    const head=headOf(panel);
    if (!head || head.dataset.popupDrag) return;
    head.dataset.popupDrag='true';
    head.tabIndex=0;
    head.setAttribute('role','group');
    head.setAttribute('aria-label',(panel.querySelector('h2')?.textContent.trim() || '팝업')+' 제목 표시줄, 끌거나 방향키로 옮기고 Home으로 처음 자리');
    head.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight ArrowUp ArrowDown Home');
    head.title='끌어서 옮기기 · 두 번 누르면 처음 자리';
  }
  const triggers=() => root.querySelectorAll('[data-scene-popup]');
  const currentTrigger=kind => [...triggers()].find(node=>node.dataset.scenePopup===kind);

  function close({restoreFocus=false}={}) {
    if (!active) return;
    const {panel,kind}=active;
    active=null;
    drag=null;
    panel.classList.remove('is-dragging');
    if (panel.hidePopover && panel.matches(':popover-open')) panel.hidePopover();
    panel.classList.remove('is-open','is-kept');
    if (!panel.showPopover) panel.hidden=true;
    for (const trigger of triggers()) trigger.setAttribute('aria-expanded','false');
    if (restoreFocus) currentTrigger(kind)?.focus({preventScroll:true});
  }

  function position() {
    if (!active) return;
    const {panel,kind}=active;
    const trigger=currentTrigger(kind);
    if (!panel.isConnected || !trigger) return close();
    const stage=trigger.closest('.scene-refined');
    const banner=stage?.querySelector('.scene-integrated-banner');
    // 리뉴얼에서는 띠가 상자 없이 흘러(display:contents) 크기가 0이라 단추 자체에 붙인다.
    const bannerRect=banner?.getBoundingClientRect();
    const anchor=bannerRect?.width ? bannerRect : trigger.getBoundingClientRect();
    const viewport=win.visualViewport;
    const leftEdge=(viewport?.offsetLeft || 0)+12;
    const topEdge=(viewport?.offsetTop || 0)+12;
    const rightEdge=leftEdge+(viewport?.width || win.innerWidth)-24;
    const bottomEdge=topEdge+(viewport?.height || win.innerHeight)-24;
    const width=Math.max(0,Math.min(474,rightEdge-leftEdge));
    markHead(panel);
    const moved=drag?.kind===kind ? drag.place : savedPlace(kind);
    if (moved) {
      const place=clampPopupPlace(moved,{leftEdge,topEdge,rightEdge,bottomEdge,width});
      Object.assign(panel.style,{width:width+'px',left:place.left+'px',top:place.top+'px',maxHeight:Math.max(0,bottomEdge-place.top)+'px'});
      return;
    }
    const below=anchor.bottom+6;
    const naturalHeight=panel.scrollHeight;
    const above=trigger.getBoundingClientRect().top-6;
    const lowTrigger=trigger.getBoundingClientRect().top>(topEdge+bottomEdge)/2;
    const top=(lowTrigger || bottomEdge-below<Math.min(180,naturalHeight)) && above-topEdge>bottomEdge-below
      ? Math.max(topEdge,above-Math.min(naturalHeight,above-topEdge))
      : Math.max(topEdge,Math.min(below,bottomEdge-80));
    Object.assign(panel.style,{
      width:width+'px',left:Math.max(leftEdge,Math.min(anchor.right-width,rightEdge-width))+'px',
      top:top+'px',maxHeight:Math.max(0,bottomEdge-top)+'px',
    });
  }

  function open(trigger) {
    const kind=trigger.dataset.scenePopup;
    if (active?.kind===kind) return close({restoreFocus:true});
    close();
    const panel=[...root.querySelectorAll('[data-scene-popover]')].find(node=>node.dataset.scenePopover===kind);
    if (!panel) return;
    active={panel,kind,context:panel.parentElement.dataset.scenePopupContext};
    // 종소리 띠의 「소식 보기」처럼 갈피를 정해 여는 단추.
    if (trigger.dataset.sceneTabOpen) selectSceneTab(panel,trigger.dataset.sceneTabOpen);
    if (panel.showPopover) panel.showPopover();
    else panel.hidden=false;
    panel.classList.add('is-open');
    trigger.setAttribute('aria-expanded','true');
    position();
    (panel.querySelector('[data-scene-popup-close]') || panel).focus({preventScroll:true});
  }

  // 같은 장면(턴)에서 다시 그려지면 새 패널로 이어 연다. 한 바퀴처럼 턴을 쓰지 않는 행동 뒤에도 팝업이 남는다.
  function reattach() {
    const again=[...root.querySelectorAll('[data-scene-popover]')].find(node=>node.dataset.scenePopover===active.kind);
    if (!again || again.parentElement.dataset.scenePopupContext!==active.context) return false;
    again.classList.add('is-kept');
    if (again.showPopover) { if (!again.matches(':popover-open')) again.showPopover(); }
    else again.hidden=false;
    again.classList.add('is-open');
    active.panel=again;
    return true;
  }

  function sync() {
    if (active && !active.panel.isConnected && !reattach()) close();
    else if (active && active.context!==active.panel.parentElement.dataset.scenePopupContext) close();
    for (const trigger of triggers()) trigger.setAttribute('aria-expanded',String(trigger.dataset.scenePopup===active?.kind));
    for (const panel of root.querySelectorAll('[data-scene-popover]')) {
      if (!panel.showPopover) panel.hidden=panel!==active?.panel;
    }
    position();
  }

  // 머리줄 끌기. 닫기 단추처럼 머리줄 안의 단추를 누를 때는 끌지 않는다.
  root.addEventListener('pointerdown',event=>{
    const head=event.target.closest?.('.popup-head');
    if (!active || event.button!==0 || !head || !active.panel.contains(head) || event.target.closest('button, a, input, select, textarea')) return;
    const box=active.panel.getBoundingClientRect();
    drag={kind:active.kind,pointer:event.pointerId,startX:event.clientX,startY:event.clientY,left:box.left,top:box.top,place:{left:box.left,top:box.top},moved:false,head};
    head.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  },opts);
  root.addEventListener('pointermove',event=>{
    if (!drag || event.pointerId!==drag.pointer) return;
    const dx=event.clientX-drag.startX, dy=event.clientY-drag.startY;
    if (!drag.moved && Math.abs(dx)+Math.abs(dy)<4) return;
    drag.moved=true;
    active?.panel.classList.add('is-dragging');
    drag.place={left:drag.left+dx,top:drag.top+dy};
    position();
  },opts);
  function endDrag(event) {
    if (!drag || event.pointerId!==drag.pointer) return;
    const {kind,moved,head}=drag;
    head.releasePointerCapture?.(event.pointerId);
    active?.panel.classList.remove('is-dragging');
    if (moved && active?.kind===kind) {
      const box=active.panel.getBoundingClientRect();
      savePlace(kind,{left:box.left,top:box.top});
    }
    drag=null;
    position();
  }
  root.addEventListener('pointerup',endDrag,opts);
  root.addEventListener('pointercancel',endDrag,opts);
  // 머리줄을 두 번 누르면 단추 곁의 처음 자리로 돌아간다.
  root.addEventListener('dblclick',event=>{
    const head=event.target.closest?.('.popup-head');
    if (!active || !head || !active.panel.contains(head) || event.target.closest('button')) return;
    savePlace(active.kind,null);
    position();
  },opts);
  // 머리줄에 초점이 있으면 방향키로 옮긴다(Shift는 크게). Home은 처음 자리.
  // 갈피 줄: 좌우 방향키 · Home · End로 옮긴다.
  root.addEventListener('keydown',event=>{
    const tab=event.target.closest?.('[data-scene-tab]');
    if (!active || !tab || !active.panel.contains(tab)) return;
    const tabs=[...active.panel.querySelectorAll('[data-scene-tab]')];
    const at=tabs.indexOf(tab);
    const next={ArrowLeft:at-1,ArrowRight:at+1,Home:0,End:tabs.length-1}[event.key];
    if (next===undefined) return;
    event.preventDefault();
    const target=tabs[(next+tabs.length)%tabs.length];
    selectSceneTab(active.panel,target.dataset.sceneTab);
    target.focus({preventScroll:true});
    position();
  },opts);
  root.addEventListener('keydown',event=>{
    const head=event.target.closest?.('.popup-head');
    if (!active || !head || event.target!==head || !active.panel.contains(head)) return;
    const step=event.shiftKey ? 64 : 16;
    const delta={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[event.key];
    if (event.key==='Home') { event.preventDefault(); savePlace(active.kind,null); position(); return; }
    if (!delta) return;
    event.preventDefault();
    const box=active.panel.getBoundingClientRect();
    savePlace(active.kind,{left:box.left+delta[0],top:box.top+delta[1]});
    position();
    const placed=active.panel.getBoundingClientRect();
    savePlace(active.kind,{left:placed.left,top:placed.top});
  },opts);

  root.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-scene-popup]');
    if (trigger && !trigger.disabled) {
      event.preventDefault();
      // 이미 열린 팝업을 다른 갈피로 여는 단추면 닫지 않고 갈피만 바꾼다.
      if (active?.kind===trigger.dataset.scenePopup && trigger.dataset.sceneTabOpen) { selectSceneTab(active.panel,trigger.dataset.sceneTabOpen); position(); return; }
      open(trigger); return;
    }
    if (!active?.panel.contains(event.target)) return;
    const tab=event.target.closest('[data-scene-tab]');
    if (tab) { event.preventDefault(); selectSceneTab(active.panel,tab.dataset.sceneTab); position(); return; }
    if (event.target.closest('[data-scene-popup-close]')) close({restoreFocus:true});
    else if (event.target.closest('[data-act]:not(:disabled)') && !event.target.closest('[data-popover-stay]')) close({restoreFocus:true});
  },opts);
  doc.addEventListener('pointerdown',event=>{
    if (active && !active.panel.contains(event.target) && !event.target.closest('[data-scene-popup]')) close();
  },{...opts,capture:true});
  doc.addEventListener('keydown',event=>{
    if (event.key==='Escape' && active) {
      event.preventDefault(); event.stopImmediatePropagation(); close({restoreFocus:true});
    }
  },{...opts,capture:true});
  doc.addEventListener('focusin',event=>{
    if (active && !active.panel.contains(event.target) && !event.target.closest('[data-scene-popup]')) close();
  },opts);
  win.addEventListener('resize',position,opts);
  doc.addEventListener('scroll',position,{...opts,capture:true,passive:true});
  win.visualViewport?.addEventListener('resize',position,opts);
  win.visualViewport?.addEventListener('scroll',position,opts);
  sync();
  return {sync,close,destroy() { close(); events.abort(); }};
}
