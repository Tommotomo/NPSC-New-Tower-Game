// 뒤뜰 맵(고양이 방 · 강아지 방 · 목장)을 돌아다니는 사람 캐릭터.
// 누가 나오는지는 뒤뜰 창의 「함께 사는 사람」 설정(tower.yard.home)이 정한다:
// 동거인을 정했거나 「혼자서도 돌아다니기」를 켰으면 내 캐릭터가, 동거인의 뒤뜰용 그림이 등록돼 있으면 동거인도 나온다.
// 그림과 프레임 규격은 assets/yard/character/characters.json 한 곳에서 읽는다. 새 캐릭터는 시트 한 장과 그 파일의 한 줄로 등록한다.
import {NEST_ROOMS,pickNestTarget,planNestPath} from './cats.js';
import {ranchSceneOf} from './ranch.js';
import {castIds,newPerson,relocate,spriteCell,stepPerson} from './yard-people-core.js';

const BASE = new URL('../assets/yard/character/',import.meta.url).href;
const CAST_EVERY_MS = 400;
const loops = new WeakMap();

// 지금 보이는 장면이 어느 곳인지와, 그 장면에서 발을 디딜 수 있는 자리.
function stageGeo(stage) {
  if (stage.classList.contains('ranch-pasture-stage')) {
    const key=stage.dataset.ranchFacility || 'coop';
    const scene=ranchSceneOf(key) || ranchSceneOf('coop');
    const zones=scene.land, weights=zones.map(([a,b,c,d])=>(c-a)*(d-b)), total=weights.reduce((sum,w)=>sum+w,0);
    return {place:'ranch',key:'ranch:'+key,depth:y=>y+4,
      pick() {
        let r=Math.random()*total, zone=zones[0];
        for (let i=0;i<zones.length;i++) { r-=weights[i]; if (r<=0) { zone=zones[i]; break; } }
        return {x:zone[0]+Math.random()*(zone[2]-zone[0]),y:zone[1]+Math.random()*(zone[3]-zone[1])};
      },
      path:(from,to)=>[to]};
  }
  const species=stage.closest('[data-species]')?.dataset.species;
  if (!Object.hasOwn(NEST_ROOMS,species)) return null;
  // 멍냥이 방의 자리는 32px 칸의 왼쪽 위 기준이다. 발끝은 (x+16, y+34).
  return {place:species,key:species,depth:y=>y-34,
    pick() { const t=pickNestTarget(species); return {x:t.x+16,y:t.y+34}; },
    path:(from,to)=>planNestPath(species,from.x-16,from.y-34,to.x-16,to.y-34).map(point=>({x:point.x+16,y:point.y+34}))};
}

function personElement(doc,entry,config) {
  const size=config.cell*(config.displayScale || 2);
  const el=doc.createElement('span');
  el.className='yard-person';
  el.dataset.yardPerson=entry.id;
  el.setAttribute('aria-hidden','true');
  el.style.cssText=`position:absolute;left:0;top:0;width:${size}px;height:${size}px;pointer-events:none;image-rendering:pixelated;`+
    `background-repeat:no-repeat;background-image:url('${BASE}${entry.file}');background-size:${config.columns*size}px ${config.rows*size}px`;
  return el;
}

function draw(person,el,config,geo) {
  const size=config.cell*(config.displayScale || 2);
  const cell=spriteCell(person,config.animations);
  const left=Math.round(person.x-size/2)+'px', top=Math.round(person.y-size)+'px';
  if (el.style.left!==left) el.style.left=left;
  if (el.style.top!==top) el.style.top=top;
  const depth=String(Math.round(geo.depth(person.y)));
  if (el.style.zIndex!==depth) el.style.zIndex=depth;
  const pos=`${-cell.col*size}px ${-cell.row*size}px`;
  if (el.style.backgroundPosition!==pos) el.style.backgroundPosition=pos;
  const flip=cell.flip ? 'scaleX(-1)' : '';
  if (el.style.transform!==flip) el.style.transform=flip;
}

// 앱이 한 번 부른다. getCast()는 {player:boolean, mate:이름|null}을 돌려준다.
export function startYardPeople(doc=globalThis.document,getCast=()=>null) {
  if (!doc) return;
  if (loops.has(doc)) return loops.get(doc);
  const win=doc.defaultView || globalThis;
  if (!win.requestAnimationFrame || !win.fetch) return;
  const reduced=win.matchMedia?.('(prefers-reduced-motion: reduce)');
  const people=new Map(), elements=new Map();
  let config=null, handle=null, previous=null, stopped=false, ids=[], castAt=-Infinity;
  win.fetch(BASE+'characters.json').then(res=>res.ok ? res.json() : null).then(json=>{
    if (json && Array.isArray(json.characters) && json.animations?.idle && json.animations?.walk) config=json;
  }).catch(()=>{});
  const drop=id=>{ elements.get(id)?.remove(); elements.delete(id); };
  const stop=()=>{
    if (stopped) return;
    stopped=true;
    win.cancelAnimationFrame(handle);
    for (const id of [...elements.keys()]) drop(id);
    loops.delete(doc);
  };
  const tick=now=>{
    if (stopped) return;
    handle=win.requestAnimationFrame(tick);
    if (!config) return;
    if (now-castAt>=CAST_EVERY_MS) {
      castAt=now;
      let cast=null;
      try { cast=getCast(); } catch { cast=null; }
      ids=castIds(cast,config.characters);
      for (const id of [...people.keys()]) if (!ids.includes(id)) { people.delete(id); drop(id); }
    }
    const stage=doc.hidden ? null : doc.querySelector('.cat-nest-stage');
    const geo=stage?.isConnected && !stage.closest('[hidden]') ? stageGeo(stage) : null;
    const elapsed=previous===null ? 0 : Math.min(50,Math.max(0,now-previous));
    previous=geo ? now : null;
    for (const id of ids) {
      // 다른 사람이 있는 곳을 알려 주어, 보통은 서로 다른 맵에 있고 드물게만 같은 맵에서 만나게 한다.
      const elsewhere=[...people.values()].filter(other=>other.id!==id).map(other=>other.place);
      let person=people.get(id);
      if (!person) people.set(id,person=newPerson(id,now,Math.random,elsewhere));
      if (!geo || geo.place!==person.place) {
        drop(id);
        relocate(person,now,Math.random,elsewhere);
        continue;
      }
      const entry=config.characters.find(item=>item.id===id);
      if (!entry) continue;
      if (person.geo!==geo.key) { person.geo=geo.key; person.x=null; person.y=null; person.path=[]; person.mode='idle'; person.frame=0; }
      stepPerson(person,elapsed,{geo,anim:config.animations,pose:entry.pose || null,still:Boolean(reduced?.matches)});
      let el=elements.get(id);
      if (!el || el.parentNode!==stage) {
        el?.remove();
        el=personElement(doc,entry,config);
        stage.append(el);
        elements.set(id,el);
      }
      draw(person,el,config,geo);
    }
  };
  loops.set(doc,stop);
  handle=win.requestAnimationFrame(tick);
  return stop;
}
