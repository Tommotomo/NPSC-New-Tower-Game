import {spriteCell} from './yard-people-core.js';
import {leavePorch, movePorchSeat, newPorchActor, PORCH_MOB_ANIMATIONS, PORCH_SEATS, stepPorchActor} from './porch-people-core.js';

const loops=new WeakMap();
const actorKey=el=>el.dataset.porchActor ?? el.dataset.porchFor;
const nodesOf=stage=>[...stage.querySelectorAll('[data-porch-actor], [data-porch-for]')];
const partKey=el=>JSON.stringify([actorKey(el),el.classList.contains('gate-name') ? 'name' : el.classList.contains('gate-emo') ? 'emo' : el.classList.contains('gate-spark') ? 'spark' : 'actor']);
const rewound=(before,after)=>Number(after.dataset.porchTurn)<Number(before.dataset.porchTurn)
  || Number(after.dataset.porchTime)<Number(before.dataset.porchTime);

// 갱신 때 움직이는 노드와 좌표를 보존하고, 떠나는 손님은 출구에 닿을 때까지 장면에 남긴다.
export function patchPorchSurface(surface, html) {
  const current=surface?.querySelector('.gate-stage');
  if (!current) return false;
  const doc=surface.ownerDocument, template=doc.createElement('template');
  template.innerHTML=html;
  const next=template.content.querySelector('.gate-stage');
  if (!next || next.dataset.porchSave!==current.dataset.porchSave || rewound(current,next)) return false;
  const focused=doc.activeElement;
  const focusAction=focused && surface.contains(focused) ? focused.dataset : null;
  const focusDisclosure=focused?.closest('details[data-gate-collapse]')?.dataset.gateCollapse;
  const opened=new Map([...surface.querySelectorAll('details[data-gate-collapse]')]
    .map(detail=>[detail.dataset.gateCollapse,detail.open]));
  const scroll=surface.scrollTop;
  const oldNodes=nodesOf(current), oldParts=new Map(oldNodes.map(el=>[partKey(el),el]));
  const desired=new Set([...next.querySelectorAll('[data-porch-actor]')].map(actorKey));
  for (const incoming of nodesOf(next)) {
    const old=oldParts.get(partKey(incoming));
    if (!old) continue;
    old.className=incoming.className;
    for (const attr of ['title','aria-label','aria-pressed','data-porch-seat','data-porch-head','data-end']) {
      if (incoming.hasAttribute(attr)) old.setAttribute(attr,incoming.getAttribute(attr));
    }
    delete old.dataset.porchLeaving;
    if (old.tagName==='BUTTON') { old.disabled=false; old.removeAttribute('tabindex'); old.removeAttribute('aria-hidden'); }
    if (!old.hasAttribute('data-porch-actor')) {
      if (old.innerHTML!==incoming.innerHTML) old.innerHTML=incoming.innerHTML;
      old.style.backgroundImage=incoming.style.backgroundImage;
    }
    incoming.replaceWith(old);
  }
  for (const old of oldNodes) {
    if (desired.has(actorKey(old))) continue;
    old.dataset.porchLeaving='true';
    if (old.tagName==='BUTTON') { old.disabled=true; old.tabIndex=-1; old.setAttribute('aria-hidden','true'); }
    const parent=old.hasAttribute('data-porch-actor')
      ? next.querySelector(old.dataset.porchSeat==='F' ? '.gate-peek' : '.gate-obj') : next;
    parent.append(old);
  }
  for (const attr of next.attributes) current.setAttribute(attr.name,attr.value);
  current.replaceChildren(...next.childNodes);
  next.replaceWith(current);
  for (const detail of template.content.querySelectorAll('details[data-gate-collapse]')) {
    if (opened.has(detail.dataset.gateCollapse)) detail.open=opened.get(detail.dataset.gateCollapse);
  }
  surface.replaceChildren(template.content);
  // 손님 선택·차림 변경은 이동을 다시 시작하지 않으며 키보드 초점도 유지한다.
  if (focused?.isConnected && !focused.disabled) focused.focus({preventScroll:true});
  else if (focusAction?.act) {
    const target=[...surface.querySelectorAll('[data-act]:not(:disabled)')].find(el=>
      ['act','id','choice','item','slot','kind'].every(key=>el.dataset[key]===focusAction[key]));
    const summary=focusDisclosure
      ? [...surface.querySelectorAll('details[data-gate-collapse]')].find(el=>el.dataset.gateCollapse===focusDisclosure)?.querySelector('summary')
      : null;
    (target || summary || surface.querySelector('.gate-details'))?.focus({preventScroll:true});
  } else if (focusDisclosure) {
    [...surface.querySelectorAll('details[data-gate-collapse]')]
      .find(el=>el.dataset.gateCollapse===focusDisclosure)?.querySelector('summary')?.focus({preventScroll:true});
  }
  surface.scrollTop=scroll;
  return true;
}

function drawActor(actor, nodes, layout) {
  const button=nodes.find(el=>el.hasAttribute('data-porch-actor'));
  if (!button) return;
  const sheet=button.classList.contains('gate-npc'), size=sheet ? 64 : 40;
  // 이동 계산의 정밀도는 유지하되 원본 한 픽셀(화면 2px) 단위로 그린다.
  const x=Math.round(actor.x/2)*2, y=Math.round(actor.y/2)*2;
  button.dataset.porchAnimated='true';
  button.dataset.porchPhase=actor.phase;
  button.dataset.porchMotion=actor.mode;
  button.dataset.porchFace=actor.face;
  button.style.left=(x-(sheet ? 18 : 14))+'px';
  button.style.top=(y-size)+'px';
  button.style.zIndex=String(Math.round(actor.y)+24);
  button.style.visibility=actor.delay>0 ? 'hidden' : '';
  const sprite=button.querySelector('i');
  if (sheet) {
    const cell=spriteCell(actor,layout);
    sprite.style.backgroundPosition=`${-cell.col*96}px ${-cell.row*96}px`;
    sprite.style.transform=cell.flip ? 'scaleX(-1)' : 'scaleX(1)';
  } else if (actor.mode==='walk') {
    const row=actor.face==='up' || actor.face==='upSide' ? 2 : actor.face==='down' ? 0 : 1;
    sprite.style.backgroundPosition=`${-actor.frame*29}px ${-row*40}px`;
    sprite.style.transform=actor.flip ? 'scaleX(-1)' : '';
  } else { sprite.style.backgroundPosition=button.dataset.end; sprite.style.transform=''; }
  const clip=PORCH_SEATS[actor.seat].clip, head=y-Number(button.dataset.porchHead);
  for (const el of nodes) {
    if (el===button) continue;
    // 대문 앞에서 이름표가 겹치지 않게 도착 후 표시하며, 서성임과 퇴장 때는 인물을 따라간다.
    el.style.visibility=actor.phase==='enter' || actor.delay>0 || actor.y<35 || actor.x<0 || actor.x>552 ? 'hidden' : '';
    const name=el.classList.contains('gate-name'), spark=el.classList.contains('gate-spark');
    el.style.left=(x+(name ? 0 : spark ? 8 : -14))+'px';
    el.style.top=Math.round(name ? (clip ? clip+2 : Math.min(198,y+2)) : spark ? head-4 : head-34)+'px';
  }
}

export function startPorchPeople(doc=globalThis.document) {
  if (!doc) return;
  if (loops.has(doc)) return loops.get(doc);
  const win=doc.defaultView || globalThis;
  if (!win.requestAnimationFrame || !win.fetch) return;
  const reduced=win.matchMedia?.('(prefers-reduced-motion: reduce)');
  let layout=null, handle=null, last=null, lastStage=null, save=null, turn=0, time=0, stopped=false;
  const actors=new Map();
  win.fetch(new URL('../assets/yard/character/characters.json',import.meta.url)).then(res=>res.ok ? res.json() : null)
    .then(config=>{ if (config?.layouts?.dir5?.animations?.act) layout=config.layouts.dir5; }).catch(()=>{});
  const stop=()=>{ stopped=true; win.cancelAnimationFrame(handle); actors.clear(); loops.delete(doc); };
  const tick=now=>{
    if (stopped) return;
    handle=win.requestAnimationFrame(tick);
    const stage=doc.hidden ? null : doc.querySelector('.gate-stage');
    if (!layout || !stage?.isConnected || stage.closest('[hidden]')) { last=null; lastStage=null; return; }
    const elapsed=last===null ? 0 : Math.min(50,Math.max(0,now-last)); last=now;
    const nextTurn=Number(stage.dataset.porchTurn), nextTime=Number(stage.dataset.porchTime);
    if (save!==stage.dataset.porchSave || nextTurn<turn || nextTime<time) actors.clear();
    save=stage.dataset.porchSave; turn=nextTurn; time=nextTime;
    const groups=new Map();
    for (const el of nodesOf(stage)) {
      const key=actorKey(el);
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(el);
    }
    // 창이 닫힌 동안 떠난 손님을 다음에 열었을 때 되살리지 않는다.
    for (const key of actors.keys()) if (!groups.has(key)) actors.delete(key);
    let arrivals=0;
    for (const [key,nodes] of groups) {
      const button=nodes.find(el=>el.hasAttribute('data-porch-actor'));
      if (!button) continue;
      let actor=actors.get(key);
      if (!actor) {
        if (button.dataset.porchLeaving) { nodes.forEach(el=>el.remove()); continue; }
        actor=newPorchActor(key,button.dataset.porchSeat,{delay:arrivals++*1000});
        actors.set(key,actor);
      }
      if (button.dataset.porchLeaving) leavePorch(actor);
      else movePorchSeat(actor,button.dataset.porchSeat);
      stepPorchActor(actor,lastStage===stage ? elapsed : 0,{animations:button.classList.contains('gate-npc') ? layout.animations : PORCH_MOB_ANIMATIONS,still:Boolean(reduced?.matches)});
      if (actor.phase==='gone') { nodes.forEach(el=>el.remove()); actors.delete(key); }
      else drawActor(actor,nodes,layout);
    }
    lastStage=stage;
  };
  loops.set(doc,stop);
  handle=win.requestAnimationFrame(tick);
  return stop;
}
