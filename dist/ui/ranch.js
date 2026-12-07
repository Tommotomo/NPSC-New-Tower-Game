// 목장 창(뒤뜰의 목장 탭).
// 서브 탭 4개: 방목장·시설 / 당번·파견대(직접 선택) / 가공·분양 / 품종 도감(122종) + 라이브 방목장 애니메이션.
import {escapeHTML as h} from './shared.js';
import {catSprite} from './cats.js';
import {CAT_FAMILIES} from '../game/cat-data.js';
import {animalEntry,catDisplayName} from '../game/cats.js';
import {
  RANCH_ALL_BREEDS,RANCH_FACILITIES,RANCH_OPEN_FLOOR,RANCH_RECIPES,
  RANCH_SPECIES,RANCH_SPECIES_LIST,RANCH_SPRITE_TYPES,
} from '../game/ranch-data.js';
import {facilityCapacity,ranchViewData} from '../game/ranch.js';

const RANCH_ART = './assets/ranch/';
const chip = (text,tone='')=>`<span class="yard-chip"${tone ? ` data-tone="${tone}"` : ''}>${h(text)}</span>`;

function span(minutes) {
  const m=Math.max(0,Math.round(minutes));
  const d=Math.floor(m/1440), hr=Math.floor(m%1440/60), mi=m%60;
  if (d) return d+'일'+(hr ? ' '+hr+'시간' : '');
  if (hr) return hr+'시간'+(mi && hr<3 ? ' '+mi+'분' : '');
  return Math.max(1,mi)+'분';
}

// 4가지 시트 규격(small/duck/barn/horse) + 말 마구(Bridle/Saddle) 오버레이 렌더러
export function ranchSprite(sheet,spriteType='small',{size=null,row=0,col=0,tack=null,flip=false,silhouette=false}={}) {
  const spec=RANCH_SPRITE_TYPES[spriteType] || RANCH_SPRITE_TYPES.small;
  const px=size || spec.display;
  const bgW=px*spec.cols, bgH=px*spec.rows;
  const pos=`${-col*px}px ${-row*px}px`;
  const xform=flip ? 'transform:scaleX(-1);' : '';
  const filt=silhouette ? 'filter:brightness(0) opacity(.35);' : '';
  const style=`width:${px}px;height:${px}px;display:inline-block;position:relative;image-rendering:pixelated;background-repeat:no-repeat;background-image:url('${RANCH_ART}${sheet}.png');background-size:${bgW}px ${bgH}px;background-position:${pos};${xform}${filt}`;
  const overlay=file=>`<span class="ranch-tack" aria-hidden="true" style="position:absolute;inset:0;image-rendering:pixelated;background-repeat:no-repeat;background-image:url('${RANCH_ART}horse/Tack/${file}.png');background-size:${bgW}px ${bgH}px;background-position:${pos}"></span>`;
  const tackHtml=!silhouette && spriteType==='horse' && tack
    ? (tack.saddle ? overlay('Saddle') : '')+(tack.bridle ? overlay('Bridle') : '')
    : '';
  return `<span class="ranch-sprite" data-px="${px}" aria-hidden="true" style="${style}">${tackHtml}</span>`;
}

// ------------------------------------------------------------------ 라이브 방목장 애니메이션
let pastureTimer=null;

function setSpriteFrame(actor,row,col,flip=false) {
  const sp=actor.querySelector('.ranch-sprite');
  if (!sp) return;
  const px=Number(sp.dataset.px) || 32;
  const pos=`${-col*px}px ${-row*px}px`;
  sp.style.backgroundPosition=pos;
  sp.style.transform=flip ? 'scaleX(-1)' : '';
  for (const ov of sp.querySelectorAll('.ranch-tack')) ov.style.backgroundPosition=pos;
}

function pastureTick(doc) {
  const stage=doc?.querySelector?.('.ranch-pasture-stage');
  if (!stage || !stage.isConnected) return;
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
  const w=stage.clientWidth || 540, hgt=stage.clientHeight || 220;

  for (const actor of stage.querySelectorAll('[data-ranch-actor]')) {
    const type=actor.dataset.spriteType || 'small';
    const swim=actor.dataset.swim==='1';
    let x=Number(actor.dataset.x) || 40;
    let y=Number(actor.dataset.y) || 60;
    let frame=(Number(actor.dataset.frame) || 0)+1;
    let pose=actor.dataset.pose || 'walk';
    let dir=Number(actor.dataset.dir) || 1; // 0:down 1:right 2:up 3:left
    let hold=Number(actor.dataset.hold) || 0;

    if (hold>0) {
      hold--;
    } else if (Math.random()<0.16) {
      const r=Math.random();
      pose=r<0.55 ? 'walk' : r<0.82 ? 'graze' : 'idle';
      dir=Math.floor(Math.random()*4);
      hold=pose==='walk' ? 6+Math.floor(Math.random()*8) : 5+Math.floor(Math.random()*6);
    }

    if (pose==='walk') {
      const step=type==='horse' ? 5 : type==='barn' ? 3 : 4;
      if (dir===0) y+=step;
      else if (dir===1) x+=step;
      else if (dir===2) y-=step;
      else x-=step;
      const minX=swim ? Math.max(20,w-190) : 14;
      const maxX=swim ? Math.max(minX+30,w-58) : Math.max(60,w-72);
      const minY=swim ? Math.max(20,hgt-96) : 18;
      const maxY=swim ? Math.max(minY+16,hgt-44) : Math.max(60,hgt-54);
      if (x<minX) { x=minX; dir=1; }
      if (x>maxX) { x=maxX; dir=3; }
      if (y<minY) { y=minY; dir=0; }
      if (y>maxY) { y=maxY; dir=2; }
      actor.style.left=x+'px';
      actor.style.top=y+'px';
      actor.style.zIndex=String(Math.round(y));
    }

    let row=0, col=0, flip=false;
    if (type==='horse') {
      if (pose==='graze') { row=3; col=frame%4; }
      else if (pose==='idle') { row=1; col=0; flip=dir===3; }
      else {
        row=dir===0 ? 0 : dir===2 ? 2 : 1;
        flip=dir===3;
        col=1+(frame%6);
      }
    } else if (type==='barn') {
      if (pose==='graze') { row=4; col=frame%4; }
      else if (pose==='idle') { row=3; col=dir===0 ? 0 : dir===2 ? 3 : 2; flip=dir===3; }
      else {
        row=dir===0 ? 0 : dir===2 ? 2 : 1;
        flip=dir===3;
        col=frame%4;
      }
    } else if (type==='duck' && swim) {
      if (pose==='idle') { row=11; col=frame%2; }
      else if (pose==='graze') { row=13; col=frame%4; }
      else { row=7+dir; col=frame%4; }
    } else {
      // small (chicken/rabbit/dino) or duck on land
      if (pose==='graze') { row=6; col=frame%4; }
      else if (pose==='idle') { row=4; col=frame%2; }
      else { row=dir; col=frame%4; }
    }

    setSpriteFrame(actor,row,col,flip);
    actor.dataset.x=String(x);
    actor.dataset.y=String(y);
    actor.dataset.frame=String(frame);
    actor.dataset.pose=pose;
    actor.dataset.dir=String(dir);
    actor.dataset.hold=String(hold);
  }
}

export function startRanchPasture(doc=globalThis.document) {
  if (!doc || pastureTimer) return;
  pastureTimer=setInterval(()=>pastureTick(doc),220);
}

// 방목장 동물 클릭 시 말풍선·행동 반응
export function reactRanchActor(button) {
  if (!button) return;
  const type=button.dataset.spriteType || 'small';
  if (type==='horse') {
    button.dataset.pose='graze';
    button.dataset.hold='10';
    setSpriteFrame(button,3,5,false); // 당근 먹기!
  } else {
    button.dataset.pose='graze';
    button.dataset.hold='8';
  }
  const existing=button.querySelector('.ranch-pop');
  if (existing) existing.remove();
  const pop=button.ownerDocument.createElement('span');
  pop.className='ranch-pop';
  pop.textContent=type==='horse' ? '🥕♥' : '♥';
  pop.style.cssText='position:absolute;left:50%;top:-14px;transform:translateX(-50%);font-size:12px;font-weight:700;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.6);pointer-events:none';
  button.appendChild(pop);
  setTimeout(()=>pop.remove(),1100);
}

// ------------------------------------------------------------------ 방목장 캔버스

function pastureScene(state,view) {
  const spots=[
    [34,42],[112,52],[196,46],[284,48],[372,44],[458,52],
    [60,124],[152,132],[248,126],[344,134],[432,124],[492,94],
  ];
  const pondSpots=[[382,144],[432,152],[476,142]];
  let duckIdx=0;
  const animalNodes=view.animals.slice(0,12).map((a,i)=>{
    const swim=a.species==='duck' && !a.isBaby;
    const [x,y]=swim ? pondSpots[duckIdx++%pondSpots.length] : spots[i%spots.length];
    const row=swim ? 7 : 1;
    return `<button type="button" class="yard-duty-cat ranch-actor" data-act="ranch-pet" data-ranch-actor="${h(a.uid)}"
      data-sprite-type="${h(a.spriteType)}" data-swim="${swim ? '1' : '0'}" data-x="${x}" data-y="${y}" data-dir="1" data-pose="walk" data-frame="${i}"
      style="left:${x}px;top:${y}px;z-index:${y};background:none;border:0;padding:0;cursor:pointer"
      title="${h(a.name+' ('+a.speciesLabel+') · 눌러서 쓰다듬기')}">
      ${ranchSprite(a.sheet,a.spriteType,{row,col:0,tack:a.tack})}
      <span class="cat-nest-name">${h(a.name)}${a.produceReady ? ' ★' : ''}</span>
    </button>`;
  }).join('');

  const dutyPets=[...view.duties.coop,...view.duties.barn,...view.duties.stable];
  const dutySpots=[[24,166],[92,172],[168,168],[242,174],[312,168],[354,92],[120,92],[276,88]];
  const petNodes=dutyPets.slice(0,8).map((pid,i)=>{
    const entry=animalEntry(state,pid);
    if (!entry) return '';
    const [x,y]=dutySpots[i%dutySpots.length];
    return `<span class="yard-duty-cat" style="left:${x}px;top:${y}px;z-index:${y}" title="${h(catDisplayName(state,pid)+' · '+CAT_FAMILIES[entry.family].label)}">
      ${catSprite(entry.sheet,{size:32,pose:'sit'})}
      <span class="cat-nest-name">${h(catDisplayName(state,pid))}</span>
    </span>`;
  }).join('');

  return `<section class="cat-nest yard-field" aria-label="목장 방목장">
    <div class="cat-nest-scroll">
      <div class="cat-nest-stage ranch-pasture-stage" style="position:relative;min-height:220px;background:linear-gradient(180deg,#88b566 0%,#73a352 65%,#649246 100%);border-radius:8px;overflow:hidden">
        <span aria-hidden="true" style="position:absolute;right:16px;bottom:14px;width:176px;height:80px;border-radius:50%;background:radial-gradient(circle at 45% 40%,#6db6d8,#468cb2);opacity:.88;box-shadow:inset 0 0 0 3px rgba(255,255,255,.22)"></span>
        ${animalNodes || '<span class="yard-head-note" style="position:absolute;left:24px;top:96px;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.45)">아직 가축이 없어. 가공·분양 탭에서 첫 가축을 들여 보자.</span>'}
        ${petNodes}
      </div>
    </div>
  </section>`;
}

// ------------------------------------------------------------------ 서브 탭 1: 시설 관리

function facilityCards(state,view) {
  const blocked=Boolean(view.blocked);
  return Object.values(RANCH_FACILITIES).map(f=>{
    const lv=view.builds[f.id] || 0;
    const cap=facilityCapacity(state,f.id);
    const list=view.animals.filter(a=>a.facility===f.id);
    const nextLv=lv+1;
    const nextCap=f.capacities[nextLv];
    const nextCost=f.costs[nextLv];
    const upgradeBtn=nextCap
      ? `<button type="button" class="cat-btn is-mini" data-act="ranch-upgrade" data-id="${f.id}"${blocked ? ' disabled' : ''}><span>${lv===0 ? '짓기' : '증축 → '+nextCap+'칸'} (${nextCost}닢)</span></button>`
      : chip('최대','ok');

    const rows=list.map(a=>{
      const status=a.isBaby ? '새끼 · '+span(a.growLeft)+' 뒤 성장'
        : a.species==='horse' ? ('장착: '+(a.tack?.bridle ? '굴레 ' : '')+(a.tack?.saddle ? '안장' : '') || '마구 없음')
          : a.produceReady ? '수확 가능' : (a.sheared ? '털 자라는 중 · ' : '')+span(a.produceLeft);
      const actBtn=a.produceReady
        ? `<button type="button" class="cat-btn is-mini" data-act="ranch-harvest" data-id="${h(a.uid)}"${blocked ? ' disabled' : ''}><span>거두기</span></button>`
        : !a.fedToday
          ? `<button type="button" class="cat-btn is-mini" data-act="ranch-feed" data-id="${h(a.uid)}"${blocked || view.hay<=0 ? ' disabled' : ''}><span>먹이</span></button>`
          : chip('먹임');
      const tackBtns=a.species==='horse'
        ? (!a.tack?.bridle ? `<button type="button" class="cat-btn is-mini" data-act="ranch-tack" data-id="${h(a.uid)}" data-kind="bridle"${blocked ? ' disabled' : ''}><span>굴레</span></button>` : '')
          +(!a.tack?.saddle ? `<button type="button" class="cat-btn is-mini" data-act="ranch-tack" data-id="${h(a.uid)}" data-kind="saddle"${blocked ? ' disabled' : ''}><span>안장</span></button>` : '')
        : '';
      return `<li style="display:flex;align-items:center;gap:8px;padding:4px 0;border-top:1px solid rgba(128,128,128,.16)">
        ${ranchSprite(a.sheet,a.spriteType,{size:32,row:0,col:0,tack:a.tack})}
        <span style="flex:1"><b>${h(a.name)}</b> <small>${h(a.speciesLabel)} · ${h(status)}</small></span>
        ${tackBtns}${actBtn}
      </li>`;
    }).join('');

    const incBlock=f.id==='coop' && lv>0
      ? `<div style="margin-top:6px;padding-top:6px;border-top:1px dashed rgba(128,128,128,.25);display:flex;align-items:center;gap:8px">
          <span><b>부화기</b> ${view.incubator ? (view.incubator.ready ? '부화 완료!' : span(view.incubator.left)+' 남음') : '비어 있음 (공룡·용 알 '+view.dinoEggs+'개)'}</span>
          <span class="yard-status-gap"></span>
          ${view.incubator
            ? `<button type="button" class="cat-btn is-mini" data-act="ranch-incubate-claim"${blocked || !view.incubator.ready ? ' disabled' : ''}><span>부화 받기</span></button>`
            : `<button type="button" class="cat-btn is-mini" data-act="ranch-incubate"${blocked || view.dinoEggs<=0 || list.length>=cap ? ' disabled' : ''}><span>알 넣기</span></button>`}
        </div>`
      : '';

    return `<section class="yard-block" aria-label="${h(f.label)}">
      <h3 class="yard-head">${h(f.label)} ${chip(lv ? list.length+' / '+cap+'칸' : '미건설')}<span class="yard-head-note">· ${h(f.hint)}</span><span class="yard-status-gap"></span>${upgradeBtn}</h3>
      ${rows ? `<ul style="list-style:none;margin:0;padding:0">${rows}</ul>` : '<p class="yard-head-note">'+(lv ? '아직 들인 가축이 없다.' : '건설하면 이 구역 가축을 기를 수 있다.')+'</p>'}
      ${incBlock}
    </section>`;
  }).join('');
}

// ------------------------------------------------------------------ 서브 탭 2: 당번 · 파견대 직접 선택

function crewSection(state,view,pickedPets=[]) {
  const blocked=Boolean(view.blocked);
  const idleIds=new Set(view.idlePets.map(p=>p.id));
  const selected=pickedPets.filter(id=>idleIds.has(id)).slice(0,4);
  const selectedSet=new Set(selected);
  const singlePick=selected[0] || view.idlePets[0]?.id || null;

  const dutyRows=Object.values(RANCH_FACILITIES).map(f=>{
    const assigned=view.duties[f.id] || [];
    const badges=assigned.map(pid=>{
      const entry=animalEntry(state,pid);
      const fam=entry ? CAT_FAMILIES[entry.family]?.label : '';
      return `<button type="button" class="cat-btn is-mini" data-act="ranch-duty-remove" data-id="${h(pid)}"${blocked ? ' disabled' : ''} title="누르면 당번 해제">
        <span>${h(catDisplayName(state,pid))}${fam ? '·'+h(fam) : ''} ×</span>
      </button>`;
    }).join(' ');
    const canAdd=!blocked && facilityCapacity(state,f.id)>0 && assigned.length<f.dutyMax && singlePick;
    const addBtn=canAdd
      ? `<button type="button" class="cat-btn is-mini" data-act="ranch-duty-add" data-id="${f.id}" data-pet="${h(singlePick)}"><span>+ ${h(catDisplayName(state,singlePick))} 배치</span></button>`
      : '';
    const favLabels=f.favFamilies.map(k=>CAT_FAMILIES[k]?.label).filter(Boolean).join('·');
    return `<li style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:5px 0;border-top:1px solid rgba(128,128,128,.16)">
      <b>${h(f.label)}</b> ${chip(assigned.length+'/'+f.dutyMax)} <small>추천: ${h(favLabels)}</small>
      <span class="yard-status-gap"></span>${badges}${addBtn}
    </li>`;
  }).join('');

  // 여유 동물 선택 팔레트 (최대 4마리 토글 → 당번 배치 또는 파견 팀 구성)
  const pickerCards=view.idlePets.map(p=>{
    const on=selectedSet.has(p.id);
    return `<button type="button" class="cat-btn is-mini${on ? ' is-selected' : ''}" data-act="ranch-pet-toggle" data-id="${h(p.id)}"
      aria-pressed="${on}" style="display:inline-flex;align-items:center;gap:5px;${on ? 'outline:2px solid var(--accent,#c57b3b)' : ''}">
      ${catSprite(p.sheet,{size:24,pose:'sit'})}
      <span>${h(p.name)} <small>${h(p.familyLabel)}</small></span>
    </button>`;
  }).join(' ');

  // 선택 팀 시너지 미리보기
  const selEntries=selected.map(id=>animalEntry(state,id)).filter(Boolean);
  const synergies=[];
  if (selEntries.some(e=>e.species==='dog') && selEntries.some(e=>e.species==='cat')) synergies.push('강아지+고양이 건초 +2');
  if (selEntries.some(e=>e.family==='lead')) synergies.push('길잡이 시간 -20%');
  if (selEntries.some(e=>e.family==='herder')) synergies.push('목양꾼 건초 +2');
  if (selEntries.some(e=>e.family==='forager')) synergies.push('땅파기 트러플 +1');
  if (selEntries.some(e=>e.family==='fetch')) synergies.push('물어오기 깃털 +1');
  if (selEntries.some(e=>e.family==='watch')) synergies.push('파수꾼 꽝 방지');

  const expList=view.expeditions.map(e=>`<li style="display:flex;align-items:center;gap:8px;padding:4px 0;border-top:1px solid rgba(128,128,128,.16)">
    <span><b>${h(e.targetLabel)}</b> · ${h(e.petNames.join(', '))}</span>
    <span class="yard-status-gap"></span>
    ${e.ready
      ? `<button type="button" class="cat-btn is-mini" data-act="ranch-exp-claim" data-id="${h(e.id)}"${blocked ? ' disabled' : ''}><span>꾸러미 받기</span></button>`
      : chip(span(e.left)+' 남음')}
  </li>`).join('');

  const teamForSend=selected.length>=2 ? selected : view.idlePets.slice(0,3).map(p=>p.id);
  const canSend=!blocked && view.expeditions.length<view.maxTeams && teamForSend.length>=2 && view.targets.length>0;
  const targetBtns=canSend ? view.targets.map(t=>
    `<button type="button" class="cat-btn is-mini" data-act="ranch-exp-start" data-id="${h(t.id)}" data-pets="${h(teamForSend.join(','))}"><span>${h(t.label)} (${Math.round(t.minutes/60)}h)</span></button>`
  ).join(' ') : '';

  return `<section class="yard-block" aria-label="여유 강아지·고양이 선택">
    <h3 class="yard-head">여유 강아지·고양이 선택 ${chip(selected.length+' / 4 선택됨')}<span class="yard-head-note">· 아래에서 고른 동물로 당번 배치나 파견대를 꾸린다</span></h3>
    ${pickerCards ? `<div style="display:flex;gap:6px;flex-wrap:wrap">${pickerCards}</div>` : '<p class="yard-head-note">지금 여유 있는 강아지·고양이가 없다.</p>'}
    ${synergies.length ? `<p class="yard-head-note" style="margin-top:6px">조합 시너지: ${synergies.map(s=>chip(s,'ok')).join(' ')}</p>` : ''}
  </section>
  <section class="yard-block" aria-label="목장 당번 배치">
    <h3 class="yard-head">목장 구역 당번 <span class="yard-head-note">· 선택한 첫 동물을 원하는 구역에 배치한다</span></h3>
    <ul style="list-style:none;margin:0;padding:0">${dutyRows}</ul>
  </section>
  <section class="yard-block" aria-label="동물 심부름 파견대">
    <h3 class="yard-head">동물 심부름 파견대 ${chip(view.expeditions.length+' / '+view.maxTeams+'팀')}<span class="yard-head-note">· 2~4마리를 골라 도시·탑 저층에 파견</span></h3>
    ${expList ? `<ul style="list-style:none;margin:0;padding:0">${expList}</ul>` : '<p class="yard-head-note">파견 중인 팀이 없다.</p>'}
    ${targetBtns ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${targetBtns}</div>` : '<p class="yard-head-note">여유 동물 2마리 이상을 모으면 파견할 수 있다.</p>'}
  </section>`;
}

// ------------------------------------------------------------------ 서브 탭 3: 가공 · 분양

function marketAndProcessSection(state,view) {
  const blocked=Boolean(view.blocked);
  const marketItems=view.market.map(m=>`<li style="display:flex;align-items:center;gap:8px;padding:4px 0;border-top:1px solid rgba(128,128,128,.16)">
    ${ranchSprite(m.sheet,RANCH_SPECIES[m.species].sprite,{size:32,row:0,col:0})}
    <span style="flex:1"><b>${h(m.breed)}</b> <small>${h(m.speciesLabel)}${m.rare ? ' · 희귀' : ''}${m.ownedInCodex ? ' · 도감 등록됨' : ''}</small></span>
    <button type="button" class="cat-btn is-mini" data-act="ranch-adopt" data-species="${h(m.species)}" data-id="${h(m.breed)}"${blocked ? ' disabled' : ''}><span>들이기 (${m.price}닢)</span></button>
  </li>`).join('');

  const recipeItems=RANCH_RECIPES.map(r=>{
    const ok=r.inputs.every(inp=>(state.items?.[inp.id] || 0)>=inp.count);
    return `<button type="button" class="cat-btn is-mini" data-act="ranch-process" data-id="${h(r.id)}"${blocked || !ok ? ' disabled' : ''}><span>${h(r.label)}</span></button>`;
  }).join(' ');

  return `<section class="yard-block" aria-label="가축 분양">
    <h3 class="yard-head">오늘의 가축 분양 ${chip('도감 '+view.codexCount+' / '+view.codexTotal)}<span class="yard-status-gap"></span>
      <button type="button" class="cat-btn is-mini" data-act="ranch-buy-hay"${blocked ? ' disabled' : ''}><span>건초 5개 사기 (5닢)</span></button>
    </h3>
    ${marketItems ? `<ul style="list-style:none;margin:0;padding:0">${marketItems}</ul>` : '<p class="yard-head-note">시설을 지으면 오늘의 분양 품종이 나타난다.</p>'}
  </section>
  <section class="yard-block" aria-label="목장 가공">
    <h3 class="yard-head">목장 가공 <span class="yard-head-note">· 솜씨꾼 성향 동물이 있으면 1/4 확률로 1개 더 완성</span></h3>
    <div style="display:flex;gap:6px;flex-wrap:wrap">${recipeItems}</div>
  </section>`;
}

// ------------------------------------------------------------------ 서브 탭 4: 122품종 도감

function codexSection(view,speciesPick='chicken') {
  const owned=new Set(view.codex || []);
  const spId=RANCH_SPECIES[speciesPick] ? speciesPick : 'chicken';
  const spTabs=RANCH_SPECIES_LIST.map(sp=>{
    const all=RANCH_ALL_BREEDS.filter(b=>b.species===sp.id);
    const have=all.filter(b=>owned.has(sp.id+'/'+b.id)).length;
    return `<button type="button" role="tab" data-act="ranch-codex-sp" data-id="${sp.id}" aria-selected="${sp.id===spId}">${h(sp.label)} <span>${have}/${all.length}</span></button>`;
  }).join('');

  const sp=RANCH_SPECIES[spId];
  const cards=RANCH_ALL_BREEDS.filter(b=>b.species===spId).map(b=>{
    const known=owned.has(spId+'/'+b.id);
    const hint=sp.eggOnly ? '공룡·용 알 부화 (70~180층 보스·파견)'
      : b.rareFloor ? b.rareFloor+'층 구역 보스 격퇴 후 분양'
        : '0층·바깥 도시 분양';
    return `<li style="display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 6px;border:1px solid rgba(128,128,128,.2);border-radius:6px;text-align:center" title="${h(hint)}">
      ${ranchSprite(b.sheet,sp.sprite,{size:36,row:0,col:0,silhouette:!known})}
      <b style="font-size:12px">${h(known ? b.id : '???')}</b>
      <small style="font-size:10px;opacity:.72">${h(known ? sp.produceLabel : hint)}</small>
    </li>`;
  }).join('');

  return `<section class="yard-block" aria-label="목장 품종 도감">
    <h3 class="yard-head">목장 품종 도감 ${chip(view.codexCount+' / '+view.codexTotal+' 품종')}<span class="yard-head-note">· 10종 가축 122품종 수집 기록</span></h3>
    <div class="yard-zones" role="tablist" aria-label="가축 종족">${spTabs}</div>
    <ul style="list-style:none;margin:8px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(108px,1fr));gap:6px">${cards}</ul>
  </section>`;
}

// ------------------------------------------------------------------ 메인 뷰

export function ranchView(state,{sub='pasture',codexSpecies='chicken',pickedPets=[]}={}) {
  const view=ranchViewData(state);
  if (!view.open) {
    return `<div class="yard-room"><div class="yard-pane"><p class="yard-notice" data-kind="blocked">목장은 ${RANCH_OPEN_FLOOR}층을 공략하면 열립니다.</p></div></div>`;
  }
  const blocked=Boolean(view.blocked);
  const readyHarvest=view.animals.filter(a=>a.produceReady).length;
  const subKey=['pasture','crew','process','codex'].includes(sub) ? sub : 'pasture';
  const subBtn=(id,label)=> `<button type="button" role="tab" data-act="ranch-sub" data-id="${id}" aria-selected="${subKey===id}">${h(label)}</button>`;
  const body=subKey==='crew' ? crewSection(state,view,pickedPets)
    : subKey==='process' ? marketAndProcessSection(state,view)
      : subKey==='codex' ? codexSection(view,codexSpecies)
        : pastureScene(state,view)+facilityCards(state,view);

  return `<div class="yard-room yard-ranch">
    <div class="yard-status">
      ${chip('가축 '+view.animals.length+'마리')}
      ${chip('건초 '+view.hay+'개')}
      ${view.travelReduction ? chip('도시 이동 -'+Math.round(view.travelReduction*100)+'%','ok') : ''}
      ${readyHarvest ? chip('수확 '+readyHarvest,'point') : ''}
      <span class="yard-status-gap"></span>
      <button type="button" class="cat-btn is-mini" data-act="ranch-feed-all"${blocked || view.hay<=0 ? ' disabled' : ''}><span>모두 먹이</span></button>
      <button type="button" class="cat-btn is-mini" data-act="ranch-harvest-all"${blocked || !readyHarvest ? ' disabled' : ''}><span>모두 거두기</span></button>
      <span class="yard-status-muted">동화 <b>${state.field?.coins ?? 0}</b>닢</span>
    </div>
    <div class="yard-pane">
      ${view.blocked ? `<p class="yard-notice" data-kind="blocked">${h(view.blocked)}</p>` : ''}
      <div class="yard-zones" role="tablist" aria-label="목장 구역">
        ${subBtn('pasture','방목장 · 시설')}
        ${subBtn('crew','당번 · 파견대 ('+view.idlePets.length+')')}
        ${subBtn('process','가공 · 분양')}
        ${subBtn('codex','품종 도감 ('+view.codexCount+'/'+view.codexTotal+')')}
      </div>
      ${body}
    </div>
  </div>`;
}
