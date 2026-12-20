// 안채 「의상실」 화면 (12월 18일 재디자인). 주방과 같은 틀을 쓴다.
//   왼쪽: 552×336 맵 · 마네킹 단상 띠 · 입은 옷 효과 줄
//   오른쪽: 맥락별 양피지 집중 카드 + 갈피 넷(옷장 · 거울 / 마네킹 / 동료 장비 / 재봉 · 도감)
// 거울의 차림(ui.look)은 화면 상태다. 「이 차림으로 입기」를 눌러야 저장 상태에 들어간다.
// ui = {sub, dir, anim, zoom, spin, bg, look, profile, fullPick, scope, mannequin, crewPick, sewPick, sewFilter}
// zoom = 거울 배율(2 · 3 · 4), spin = 자동 회전, fullPick = 거울에 비추는 통짜 그림 보관함 칸.
// who = 거울 앞에 세운 고정 인물(''이면 나), npcLook = 그 인물에게 입혀 보는 차림(undefined = 저장된 차림, null = 본인 옷).
// zone = 차림을 정하는 곳('other' 그 외 · 'house' 안채 · 'yard' 뒤뜰). 안채 · 뒤뜰은 나와 동거인만 따로 정한다.
// profile = 거울에 통짜 그림을 비추는 중. 정하지 않았으면(undefined) 의상실 차림을 안 입었을 때 통짜 그림부터 비춘다.
import {dsStatusBar, dsStatusChip, escapeHTML as h, formatDuration} from './shared.js';
import {dsIcon} from './ds/primitives.js';
import {
  WARDROBE_ART,WARDROBE_EMPTY_PIECES,WARDROBE_LINK_LOOK_AT,WARDROBE_MANNEQUIN_MAX,WARDROBE_MANNEQUIN_NAME_MAX,WARDROBE_MANNEQUIN_UPGRADES,
  WARDROBE_MANNEQUIN_X,wardrobeLayerId,WARDROBE_PARTS,WARDROBE_PART_LABEL,WARDROBE_STEAM_PRESS,WARDROBE_TITLE_AT,wardrobeHasArt,wardrobeHasPart,wardrobeOutfitById,WARDROBE_COPY_TRUST,WARDROBE_NPC_TRUST,wardrobeNpcLayerUrl,
} from '../game/wardrobe-data.js';
import {WARDROBE_FULL_MAX,WARDROBE_FULL_NAME_MAX,fullSheets,normalizeLook,wardrobeOpen,wardrobeState,wardrobeUnlocked} from '../game/wardrobe.js';
import {yardBlock} from '../game/yard.js';
import {yardUpgradeList} from '../game/yard-upgrades.js';
import {companionGearTable,linkLookOpen,mannequinCount,mannequinPreview,mannequins,wardrobeCollected} from '../game/wardrobe-gear.js';
import {WARDROBE_TITLE,wardrobeCodex} from '../game/wardrobe-sew.js';
import {resolveItemIcon} from '../game/icon-db.js';
import {findFixedItem} from '../game/field-kit.js';
import {lookSheetUrl,npcLookFull} from './wardrobe-render.js';
import {npcDressRoster} from '../game/wardrobe-npc.js';
import {copyableOutfits} from '../game/wardrobe-trust.js';
import {WARDROBE_ZONES,npcZoneEntry,npcZoneLook,playerZoneEntry,playerZoneLook,zoneLabel,zoneMate} from '../game/wardrobe-zones.js';
import {josa} from '../game/cats.js';
import {pngDataSize} from '../game/player-profile.js';
import {formatCompactMoney,renderMoney} from './money.js';
import {YARD_SHEET_DIR,yardSheetOf} from './yard-sheets.js';

export const WARDROBE_SUBS = Object.freeze([{id:'mirror',label:'옷장 · 거울'},{id:'mannequin',label:'마네킹'},{id:'crew',label:'동료 장비'},{id:'sew',label:'재봉 · 도감'}]);
export const WARDROBE_SCOPES = Object.freeze([{id:'set',label:'한 벌'},{id:'hat',label:'모자'},{id:'top',label:'상의'},{id:'bottom',label:'하의'}]);
export const WARDROBE_SEW_FILTERS = Object.freeze(['all','owned','todo']);
// 거울 · 의상 카드의 배경. 검은 옷은 어두운 배경에서, 흰 옷은 밝은 배경에서 묻히므로 골라 볼 수 있게 한다. 첫 칸이 기본.
export const WARDROBE_BACKDROPS = Object.freeze([{id:'wall',label:'흙벽'},{id:'night',label:'밤'},{id:'paper',label:'양피지'},{id:'snow',label:'눈밭'},{id:'grass',label:'풀밭'},{id:'water',label:'물빛'},{id:'grid',label:'격자'}]);
export const wardrobeBackdrop = ui=>WARDROBE_BACKDROPS.find(item=>item.id===ui?.bg) || WARDROBE_BACKDROPS[0];
// 물들이기 빠른 색(천연 염료 느낌의 열두 색). 색 고르기 창과 색 코드로는 아무 색이나 넣을 수 있다.
export const WARDROBE_DYE_SWATCHES = Object.freeze(['#f2ede0','#cdbe9e','#cca83d','#b5683a','#8c4f3f','#a8323a','#c98aa0','#7b8c62','#2e7373','#344973','#5d3f73','#2b2a2e']);

// 여덟 방위 → 시트 방향 줄(0 정면 · 1 정면 비스듬 · 2 옆 · 3 뒤 비스듬 · 4 뒤)과 좌우 뒤집기
export const WARDROBE_DIRS = Object.freeze([
  {label:'정면',face:0,flip:false},{label:'오른쪽 앞',face:1,flip:false},{label:'오른쪽',face:2,flip:false},{label:'오른쪽 뒤',face:3,flip:false},
  {label:'뒤',face:4,flip:false},{label:'왼쪽 뒤',face:3,flip:true},{label:'왼쪽',face:2,flip:true},{label:'왼쪽 앞',face:1,flip:true},
]);
export const WARDROBE_ANIMS = Object.freeze([{id:'idle',label:'대기',row:0},{id:'walk',label:'걷기',row:5},{id:'act',label:'손질',row:10}]);
// 거울 배율: 2배 · 3배 · 4배(한 칸 96 · 144 · 192px). 칸 크기는 --wd-cell로 넘기고 yard.css의 .wd-sprite · wd-frames · wd-spin이 그 값을 쓴다.
export const WARDROBE_ZOOMS = Object.freeze([2,3,4]);
export const WARDROBE_ZOOM_DEFAULT = 4;
const zoomOf = ui=>WARDROBE_ZOOMS.includes(ui?.zoom) ? ui.zoom : WARDROBE_ZOOM_DEFAULT;
const MIRROR_OUTFITS = [...wardrobeOutfitById.values()].filter(wardrobeHasArt);
const mirrorPieces = scope=>MIRROR_OUTFITS.filter(item=>
  scope==='set' ? !item.part : wardrobeHasPart(item,scope) && wardrobeLayerId(item.id,scope)===item.id
);

const subOf = ui=>WARDROBE_SUBS.some(item=>item.id===ui?.sub) ? ui.sub : 'mirror';
const scopeOf = ui=>WARDROBE_SCOPES.some(item=>item.id===ui?.scope) ? ui.scope : 'set';

// 처음 열 때 거울은 지금 입은 차림을 비춘다.
export function wardrobeLookFrom(state,ui) {
  const who=wardrobeWho(state,ui), zone=wardrobeZone(state,ui);
  if (who) return normalizeLook(ui.npcLook || npcZoneLook(state,who,zone) || {});
  return normalizeLook(ui?.look || playerZoneLook(state,zone));
}
// 차림을 정하는 곳. 동거인이 아닌 인물은 안채·뒤뜰을 나누지 않으나, 'guild'(길드 · 원정)는 누구든 따로 정할 수 있다.
export function wardrobeZone(state,ui) {
  const zone=ui?.zone==='house' || ui?.zone==='yard' || ui?.zone==='guild' ? ui.zone : 'other';
  const who=wardrobeWho(state,ui);
  return who && who!==zoneMate(state) && zone!=='guild' ? 'other' : zone;
}
// 거울 앞에 세운 고정 인물. 신뢰가 모자라졌거나 없는 이름이면 ''(나).
export function wardrobeWho(state,ui) {
  const name=typeof ui?.who==='string' ? ui.who : '';
  return name && npcDressRoster(state).some(row=>row.name===name && row.ok) ? name : '';
}
// 그 인물이 거울에서 본인 옷을 입고 있는가(골라서 그렇게 했거나, 입힌 차림이 없거나).
export const npcOwnView = (state,ui,who)=>ui.npcLook===null || (ui.npcLook===undefined && !npcZoneLook(state,who,wardrobeZone(state,ui)));
// 통짜 그림(머리와 옷이 한 장인 전신 시트) 보관함. 지금 다니는 한 장은 player.yardSprite, 나머지는 보관만 한다.
const profileSprite = state=>typeof state?.player?.yardSprite==='string' ? state.player.yardSprite.trim() : '';
const legacySprite = url=>{ const size=url.startsWith('data:') ? pngDataSize(url) : null; return Boolean(size) && size.width===384 && size.height===448; };
// 거울에 비출 칸: 고른 칸 → 지금 다니는 그림 → 첫 칸
function fullPick(state,ui) {
  const list=fullSheets(state);
  const index=Number.isInteger(ui?.fullPick) && list[ui.fullPick] ? ui.fullPick : Math.max(0,playerZoneLook(state,wardrobeZone(state,ui)).fullIndex ?? -1);
  return {list,index,slot:list[index] || null};
}
export function wardrobeProfileView(state,ui) {
  const list=fullSheets(state);
  if (!list.length) return false;
  if (typeof ui?.profile==='boolean') return ui.profile;
  const mine=playerZoneLook(state,wardrobeZone(state,ui));
  return !mine.on && !ui?.look && Boolean(mine.fullSrc);
}

// ------------------------------------------------------------------ 작은 조각

const chip = (text,tone='')=>dsStatusChip(text,tone);
const tag = (text,tone='')=>dsStatusChip(text,tone,'wd-tag');
// 단추: primary는 주황 채움, mini는 낮은 높이. off는 ' disabled title="…"' 꼴의 문자열.
function button(label,act,{id='',primary=false,mini=true,off='',title=''}={}) {
  return `<button type="button" class="ds-btn ${primary ? 'ds-btn--primary' : 'ds-btn--secondary'} ds-btn--sm cat-btn${primary ? ' is-primary' : ''}${mini ? ' is-mini' : ''}" data-act="${act}"${id!=='' ? ` data-id="${h(id)}"` : ''}${off || (title ? ` title="${h(title)}"` : '')}><span>${h(label)}</span></button>`;
}
const thumb = item=>`<img class="wd-thumb" src="${WARDROBE_ART}outfits/${item && wardrobeHasArt(item) ? h(item.id) : '_none'}.thumb.png" width="48" height="56" alt="" draggable="false">`;
const itemIcon = (id,size=32)=>`<img class="wd-ico" src="${h(resolveItemIcon(findFixedItem(id) || {id}))}" width="${size}" height="${size}" alt="" draggable="false">`;
const sourceLabel = item=>item.unlock==='basic' ? '기본 옷' : item.unlock==='lab' ? '연구 과제 5건' : item.unlock==='town' ? '마을 도안' : '재봉';

const span = minutes => formatDuration(minutes,{minMinute:0,keepMinutesUnderHours:Infinity,zeroHours:true});

// 인물 통합 시트의 정면 대기 첫 칸에서 몸이 있는 24×28 조각을 2배로 보여 준다(의상 카드 그림과 같은 틀).
function face(name,cls='') {
  const sheet=yardSheetOf(name);
  return sheet
    ? `<span class="wd-face${cls ? ' '+cls : ''}" style="background-image:url('${YARD_SHEET_DIR}${h(sheet.file)}')" aria-hidden="true"></span>`
    : `<span class="wd-face is-blank${cls ? ' '+cls : ''}" aria-hidden="true"></span>`;
}

function upgradeRows(state,ids) {
  const list=yardUpgradeList(state,'wardrobe').filter(u=>ids.includes(u.id));
  return `<ul class="yard-upg-list">${list.map(u=>{
    const action=u.owned
      ? `<span class="ds-badge ds-badge--status yard-upg-done dossier-mono" data-tone="success">${dsIcon('check', {size: 'xs'})}완공</span>`
      : `<button type="button" class="ds-btn ds-btn--sm ${u.canBuy ? 'ds-btn--primary is-primary' : 'ds-btn--secondary'} cat-btn is-mini" data-act="yard-upgrade-buy" data-id="${h(u.id)}"${u.canBuy ? '' : ` disabled title="${h(u.blockReason)}"`}><span>${u.reqMet ? `짓기 · ${h(formatCompactMoney(u.cost))}` : '선행 필요'}</span></button>`;
    return `<li class="yard-upg-row${u.owned ? ' is-owned' : ''}">
      <div class="yard-upg-info">
        <div class="yard-upg-top"><b>${h(u.name)}</b><span class="ds-badge ds-badge--status yard-upg-tag dossier-mono" data-tone="accent">${h(u.tag)}</span></div>
        <p class="yard-upg-desc">${h(u.desc)}</p>
        ${!u.owned && !u.reqMet ? `<small class="yard-upg-req">선행 시설: ${h(u.reqName)}</small>` : ''}
      </div>
      <div class="yard-upg-act">${action}</div>
    </li>`;
  }).join('')}</ul>`;
}

// ------------------------------------------------------------------ 왼쪽: 맵 · 마네킹 띠 · 효과 줄

// 마네킹에 걸린 장비를 몸통 위 작은 아이콘으로 보여 준다(방어구 · 무기 · 액세서리 순, 최대 셋).
const gearIcons = m=>['armor','weapon','accessory'].map(slot=>m?.slots?.[slot]).filter(Boolean).slice(0,3)
  .map((id,i)=>`<img class="wd-dummy-gear" src="${h(resolveItemIcon(findFixedItem(id) || {id}))}" style="top:${4+i*17}px" width="16" height="16" alt="" draggable="false">`).join('');

function scene(state,sub,ui,codex,crew) {
  const count=mannequinCount(state);
  const list=mannequins(state);
  const pick=Math.min(Math.max(0,ui.mannequin|0),count-1);
  const pieces=WARDROBE_EMPTY_PIECES.filter(piece=>piece.slot>=count)
    .map(piece=>`<span class="wd-empty-slot" style="left:${piece.x}px;top:${piece.y}px;width:${piece.w}px;height:${piece.h}px;background-image:url('${WARDROBE_ART}${piece.file}')" aria-hidden="true"></span>`).join('');
  const dummies=WARDROBE_MANNEQUIN_X.slice(0,count).map((x,i)=>{
    const m=list[i];
    const on=sub==='mannequin' && i===pick;
    return `<button type="button" class="wd-dummy${on ? ' is-active' : ''}${m ? ' is-filled' : ''}" data-act="wd-mannequin" data-id="${i}" style="left:${x-17}px;top:28px" aria-pressed="${on}" title="마네킹 ${i+1}${m ? ' · '+h(m.name) : ' · 비어 있음'}">
      ${gearIcons(m)}<span class="wd-dummy-tag">${i+1}</span>
    </button>`;
  }).join('');
  const sewLine=!codex.open ? '15층에서 열림' : codex.job ? (codex.job.done ? '다 됨!' : span(codex.job.left)+' 남음') : `도감 ${codex.count}/${codex.total}`;
  const spot=(id,label,line,style,tone='')=>`<button type="button" class="ds-hotspot wd-spot" data-act="wd-sub" data-id="${id}" aria-pressed="${sub===id}" style="${style}" title="${h(label)}">
      <span class="ds-hotspot__label"${tone ? ` data-tone="${tone}"` : ''}><b>${h(label)}</b><small>${h(line)}</small></span>
    </button>`;
  return `<section class="cat-nest yard-field yard-lab-scene kx-scene wd-scene" aria-label="의상실">
    <div class="cat-nest-scroll"><div class="cat-nest-stage" style="background-image:url('${WARDROBE_ART}map.png')">
      ${pieces}
      ${codex.count>=codex.total ? '<span class="wd-gold-mirror" aria-hidden="true" title="도감 완성 · 금빛 전신 거울"></span>' : ''}
      ${spot('mirror','전신 거울',wardrobeState(state).on ? '의상실 차림' : profileSprite(state) ? '통짜 그림 차림' : '차림 없음','left:14px;top:24px;width:178px;height:84px')}
      ${spot('sew','재봉틀',sewLine,'left:92px;top:170px;width:166px;height:86px',codex.job?.done ? 'done' : codex.job ? 'on' : '')}
      ${spot('crew','동료 장비',crew.rows.length ? `${crew.rows.length}명${crew.idleCount ? ' · 회수 '+crew.idleCount : ''}` : '맡긴 장비 없음','left:326px;top:172px;width:134px;height:84px',crew.idleCount ? 'on' : '')}
      <div class="wd-dummies">${dummies}</div>
      <span class="cat-nest-note" aria-hidden="true">구역을 눌러 이동</span>
    </div></div>
  </section>`;
}

function mannequinStrip(state,sub,ui) {
  const count=mannequinCount(state);
  const list=mannequins(state);
  const pick=Math.min(Math.max(0,ui.mannequin|0),count-1);
  const upgrades=yardUpgradeList(state,'wardrobe').filter(u=>WARDROBE_MANNEQUIN_UPGRADES.includes(u.id));
  const tiles=Array.from({length:WARDROBE_MANNEQUIN_MAX},(_,i)=>{
    if (i>=count) {
      const up=upgrades[i-3];
      return `<button type="button" class="wd-tile is-locked" data-act="wd-mannequin" data-id="${count-1}" title="마네킹 갈피의 단상 증설에서 늘린다">
        <span class="wd-tile-no dossier-mono">${i+1}</span><b>+ 단상 증설</b><small>${up ? h(formatCompactMoney(up.cost)) : ''}</small>
      </button>`;
    }
    const m=list[i];
    const on=sub==='mannequin' && i===pick;
    return `<button type="button" class="wd-tile${on ? ' is-selected' : ''}${m ? '' : ' is-empty'}" data-act="wd-mannequin" data-id="${i}" aria-pressed="${on}">
      <span class="wd-tile-no dossier-mono">${i+1}</span><b>${h(m?.name || '비어 있음')}</b><small>${m ? `장비 ${Object.values(m.slots).filter(Boolean).length}점${m.look ? ' · 차림' : ''}` : '지금 장비 걸기'}</small>
    </button>`;
  }).join('');
  return `<section class="kx-stove-strip wd-strip" aria-label="마네킹 단상">
    <div class="kx-strip-head">
      <div class="ds-section-head"><h3 class="ds-section-head__title">마네킹 단상</h3>${chip(list.filter(Boolean).length+' / '+count+'기')}</div>
      <span class="yard-status-gap"></span>
      <small class="wd-hint">장비 묶음을 걸어 두고 한 번에 갈아입는다</small>
    </div>
    <div class="wd-tiles">${tiles}</div>
  </section>`;
}

function effectBar(state,codex) {
  const worn=wardrobeState(state);
  const top=worn.on ? wardrobeOutfitById.get(worn.top) : null;
  const perks=codex.milestones.filter(m=>m.reached && (m.at===7 || m.at===10)).map(m=>m.label);
  if (top?.climate && wardrobeUnlocked(state,top.id)) {
    return `<div class="kx-meal-bar is-active" role="status">
      <span class="kx-meal-text"><b>입은 옷 효과 · ${h(top.name)}</b><small>${h(top.climate)}</small></span>
      ${perks.length ? `<span class="kx-meal-time">${h('도감 · '+perks.join(' · '))}</span>` : ''}
    </div>`;
  }
  return `<div class="kx-meal-bar">
    <span class="kx-meal-text"><small>${perks.length ? h('도감 효과 · '+perks.join(' · ')) : '입은 옷의 효과 없음 · 기후복을 입으면 그 지역 기후를 막는다'}</small></span>
  </div>`;
}

// ------------------------------------------------------------------ 갈피 1: 옷장 · 거울

function glass(look,ui,sheet='') {
  const url=sheet || lookSheetUrl(look);
  if (sheet && legacySprite(sheet)) return `<div class="wd-glass is-legacy" aria-label="전신 거울"><span class="wd-sprite-legacy" style="background-image:url('${h(sheet)}')"></span></div>`;
  const dir=WARDROBE_DIRS[ui.dir|0] || WARDROBE_DIRS[0];
  const anim=WARDROBE_ANIMS.find(item=>item.id===ui.anim) || WARDROBE_ANIMS[0];
  const zoom=zoomOf(ui), cell=48*zoom, spin=Boolean(ui.spin);
  const row=anim.row+dir.face;
  const left=sheet || lookSheetUrl(look,true);
  const images=`--wd-sheet:url('${h(url || '')}');`+(left && left!==url ? `--wd-left:url('${h(left)}');` : '');
  // --wd-base = 이 동작의 첫 방향 줄 위치(자동 회전이 여기서부터 방향 줄을 센다)
  const sprite=url
    ? `<span class="wd-sprite" data-anim="${anim.id}" style="${images}background-image:${dir.flip ? 'var(--wd-left,var(--wd-sheet))' : 'var(--wd-sheet)'};--wd-base:${-anim.row*cell}px;background-position-y:${-row*cell}px;${dir.flip ? 'transform:scaleX(-1);' : ''}"></span>`
    : '<span class="wd-sprite is-loading" aria-hidden="true"></span>';
  const next=WARDROBE_ZOOMS[(WARDROBE_ZOOMS.indexOf(zoom)+1)%WARDROBE_ZOOMS.length];
  const changed=(ui.dir|0)!==0 || anim.id!=='idle' || zoom!==WARDROBE_ZOOM_DEFAULT || spin;
  return `<div class="wd-glass${spin ? ' is-spin' : ''}" style="--wd-cell:${cell}px" aria-label="전신 거울">
    <div class="wd-hud">
      <span class="wd-frame" aria-hidden="true">60F · <span class="wd-frame-no" data-anim="${anim.id}"><span>1<br>2<br>3<br>4</span></span>/4</span>
      <span class="wd-tools" role="group" aria-label="거울 보기">
        <button type="button" class="wd-tool" data-act="wd-spin" aria-pressed="${spin}" aria-label="자동 회전" title="자동 회전 (한 바퀴씩 돌려 본다)">${dsIcon('refresh')}</button>
        <button type="button" class="wd-tool" data-act="wd-reset"${changed ? '' : ' disabled'} aria-label="처음으로" title="처음으로 (정면 · 대기 · ${WARDROBE_ZOOM_DEFAULT}배)">${dsIcon('arrow-back-up')}</button>
        <button type="button" class="wd-tool is-zoom" data-act="wd-zoom" aria-label="배율 ${zoom}배 · 누르면 ${next}배" title="배율 바꾸기 (${WARDROBE_ZOOMS.join('× → ')}×)">${zoom}×</button>
      </span>
    </div>
    ${sprite}
    <div class="wd-turn" role="group" aria-label="방향 돌리기">
      <button type="button" data-act="wd-dir" data-id="${((ui.dir|0)+7)%8}" aria-label="왼쪽으로 돌리기">${dsIcon('chevron-left')}</button>
      <button type="button" class="wd-turn-label" data-act="wd-dir" data-id="0" title="정면으로 돌리기">${spin ? '자동 회전' : h(dir.label)}</button>
      <button type="button" data-act="wd-dir" data-id="${((ui.dir|0)+1)%8}" aria-label="오른쪽으로 돌리기">${dsIcon('chevron-right')}</button>
    </div>
  </div>`;
}

// 거울 아래 동작 · 배경 고르기
function mirrorOpts(ui,{still=false}={}) {
  const anim=WARDROBE_ANIMS.find(item=>item.id===ui.anim) || WARDROBE_ANIMS[0];
  const backdrop=wardrobeBackdrop(ui);
  return `<div class="wd-opts">
          ${still ? '' : `<div class="wd-anim">
            <span class="wd-anim-label">동작</span>
            <span class="ds-segmented ds-segmented--sm wd-seg" role="group" aria-label="동작 고르기">${WARDROBE_ANIMS.map(item=>`<button type="button" data-act="wd-anim" data-id="${item.id}" aria-pressed="${item.id===anim.id}">${item.label}</button>`).join('')}</span>
          </div>`}
          <div class="wd-anim">
            <span class="wd-anim-label">배경</span>
            <span class="wd-bgs" role="group" aria-label="거울 배경 고르기">${WARDROBE_BACKDROPS.map(item=>`<button type="button" class="wd-bg-dot" data-act="wd-bg" data-id="${item.id}" aria-pressed="${item.id===backdrop.id}" aria-label="${item.label} 배경" title="${item.label}"></button>`).join('')}</span>
            <span class="wd-bg-name">${backdrop.label}</span>
          </div>
        </div>`;
}

function profileHero(state,ui,block) {
  const zone=wardrobeZone(state,ui), place=zone==='other' ? '' : zoneLabel(zone)+'에서 ';
  const worn=playerZoneLook(state,zone);
  const {index,slot}=fullPick(state,ui);
  const legacy=legacySprite(slot.src);
  const wearing=!worn.on && worn.fullIndex===index;
  const pinned=wearing && !worn.follows;      // 이곳에 따로 정해 둔 그림
  return `<section class="yard-bench ds-inspector kx-hero wd-hero" data-surface="parchment" aria-label="전신 거울">
    <div class="wd-hero-grid">
      ${glass(null,ui,slot.src)}
      <div class="wd-hero-info">
        <span class="wd-kicker">전신 거울 · ${zoneLabel(zone)} · 통짜 그림 ${index+1}번 칸</span>
        <div class="ds-inspector__title"><strong class="ds-inspector__name">${h(slot.name)}</strong>${wearing ? tag('입고 있음','ok') : slot.active && zone==='other' ? tag('벗으면 이 그림') : tag('보관 중')}${wearing && worn.follows ? tag('그 외와 같음') : ''}</div>
        <p class="kx-hero-line">머리와 옷이 한 장인 그림이다. 섞어 입거나 물들일 수 없다.${legacy ? ' 예전 규격(384×448)이라 거울에서는 첫 칸만 보인다.' : ''}</p>
        <div class="wd-anim wd-full-name"><span class="wd-anim-label">이름</span><input type="text" class="ds-input ds-input--sm wd-input" data-wd-full-name="${index}" value="${h(slot.name)}" maxlength="${WARDROBE_FULL_NAME_MAX}" autocomplete="off" spellcheck="false" aria-label="통짜 그림 칸 이름"></div>
        ${mirrorOpts(ui,{still:legacy})}
      </div>
    </div>
    <div class="ds-inspector__foot">
      ${block ? `<small class="ds-hint wd-reason">${h(block)}</small>` : ''}
      <span class="yard-status-gap"></span>
      ${button('칸 비우기','wd-full-remove',{id:String(index),title:'이 그림을 보관함에서 뺀다'})}
      ${zone==='other' ? '' : button('「그 외」와 같게','wd-zone-clear',{off:worn.follows || block ? ' disabled' : '',title:'이곳에 따로 정한 차림을 지운다'})}
      ${button((zone==='other' ? wearing : pinned) ? place+'이 그림으로 다니는 중' : place+'이 그림으로 다니기','wd-full-wear',{id:String(index),primary:true,mini:false,off:(zone==='other' ? wearing : pinned) || block ? ' disabled' : ''})}
    </div>
  </section>`;
}

function mirrorHero(state,ui,block,look) {
  if (wardrobeProfileView(state,ui)) return profileHero(state,ui,block);
  const zone=wardrobeZone(state,ui);
  const worn=playerZoneLook(state,zone);
  const pinned=!worn.follows;                 // 이곳에 따로 정해 둔 차림이 있다(「그 외」는 늘 참)
  const locked=WARDROBE_PARTS.map(part=>look[part]).filter(id=>id && !wardrobeUnlocked(state,id));
  const wearing=worn.on && JSON.stringify(normalizeLook(worn))===JSON.stringify(look);
  const top=wardrobeOutfitById.get(look.top), bottom=wardrobeOutfitById.get(look.bottom);
  const hat=look.hat ? wardrobeOutfitById.get(look.hat) : null;
  const oneSet=look.top===look.bottom && (!hat || hat.id===look.top);
  const whole=look.own || Boolean(look.copy);     // 한 장짜리 옷(내 옷 · 본뜬 옷): 부위 · 물들이기 · 효과가 없다
  const title=look.own ? '내 옷' : look.copy ? `${look.copy}의 옷` : oneSet ? top?.name || '' : '섞어 입은 차림';
  const line=whole ? (look.own ? '직접 올린 옷이다.' : `${look.copy}의 옷을 본떠 한 벌 더 지었다.`)+' 물들일 수 없고 옷의 효과는 붙지 않는다.'+(hat && !look.hatOff ? ' 모자는 '+hat.name+'.' : '')
    : oneSet ? top?.note || ''
    : [hat && !look.hatOff ? '모자 '+hat.name : '', '상의 '+(top?.name || ''), '하의 '+(bottom?.name || '')].filter(Boolean).join(' · ');
  const opts=mirrorOpts(ui);
  const reason=block || (locked.length ? `「${wardrobeOutfitById.get(locked[0]).name}」은 아직 옷장에 없어 거울로만 볼 수 있다.` : '');
  const state_tag=wearing ? tag('입고 있음','ok') : locked.length ? tag('미리보기','warn') : tag('갈아입기 전');
  return `<section class="yard-bench ds-inspector kx-hero wd-hero" data-surface="parchment" aria-label="전신 거울">
    <div class="wd-hero-grid">
      ${glass(look,ui)}
      <div class="wd-hero-info">
        <span class="wd-kicker">전신 거울 · ${zoneLabel(zone)}</span>
        <div class="ds-inspector__title"><strong class="ds-inspector__name">${h(title)}</strong>${state_tag}${wearing && worn.follows ? tag('그 외와 같음') : ''}</div>
        <p class="kx-hero-line">${h(line)}</p>
        ${top?.climate && !whole ? `<p class="kx-hero-line"><em>효과</em> ${h(top.climate)}${zone==='other' ? '' : ' (효과는 「그 외」 차림에만 붙는다)'}</p>` : ''}
        ${opts}
      </div>
    </div>
    <div class="ds-inspector__foot">
      ${reason && !wearing ? `<small class="ds-hint wd-reason">${h(reason)}</small>` : ''}
      <span class="yard-status-gap"></span>
      ${locked.length && !block ? button('재봉 · 도감에서 보기','wd-sew-pick',{id:locked[0]}) : ''}
      ${zone==='other'
        ? button('차림 벗기','wd-off',{off:worn.on && !block ? '' : ' disabled',title:profileSprite(state) ? '통짜 그림으로 돌아간다' : '다니는 통짜 그림이 없어 벗으면 뒤뜰에 나오지 않는다'})
        : button('「그 외」와 같게','wd-zone-clear',{off:worn.follows || block ? ' disabled' : '',title:'이곳에 따로 정한 차림을 지운다'})}
      ${button(wearing && pinned ? '입고 있는 차림' : zone==='other' ? '이 차림으로 입기' : zoneLabel(zone)+'에서 이 차림으로 입기','wd-wear',{primary:true,mini:false,off:(wearing && pinned) || reason ? ` disabled${reason ? ` title="${h(reason)}"` : ''}` : ''})}
    </div>
  </section>`;
}

// 직접 올린 그림으로 만든 카드 그림(시트 첫 칸). 예전 규격 통짜 그림은 64px 칸이라 따로 맞춘다.
// over = 그 위에 겹쳐 보일 시트(내 옷 카드에 머리를 얹어 사람 꼴로 보이게).
// --sheet는 yard.css에서 쓰이므로 상대 주소('./assets/…')는 페이지 기준 절대 주소로 바꿔 넘긴다(스타일시트 기준으로 풀리면 그림이 안 뜬다).
const pageUrl = url=>typeof document!=='undefined' && url.startsWith('./') ? new URL(url,document.baseURI).href : url;
const sheetPic = (url,legacy=false,over='')=>`<span class="wd-card-pic is-sheet${legacy ? ' is-legacy' : ''}" style="--sheet:url('${h(pageUrl(url))}');${over ? `--over:url('${h(pageUrl(over))}');` : ''}"></span>`;

function outfitCard(state,look,scope,item,profile=false,wornLook=null) {
  const worn=wornLook || wardrobeState(state);
  const owned=wardrobeUnlocked(state,item.id);
  const body=scope!=='hat';   // 몸에 입는 부위: 내 옷이나 통짜 그림을 고른 동안에는 도감 옷이 고른 것이 아니다
  const selected=!profile && !(body && (look.own || look.copy)) && (scope==='set' ? look.top===item.id && look.bottom===item.id : wardrobeLayerId(look[scope],scope)===item.id);
  const wearing=worn.on && !(body && (worn.own || worn.copy)) && (scope==='set' ? worn.top===item.id && worn.bottom===item.id : wardrobeLayerId(worn[scope],scope)===item.id);
  return `<button type="button" class="wd-card${selected ? ' is-selected' : ''}${owned ? '' : ' is-locked'}${wearing ? ' is-worn' : ''}" data-act="wd-piece" data-id="${h(item.id)}" aria-pressed="${selected}">
    <span class="wd-card-pic">${thumb(item)}</span>
    <span class="wd-card-meta"><b>${h(item.name)}</b><small>${wearing ? '입는 중' : owned ? '옷장에 있음' : h(sourceLabel(item))+' · 미보유'}</small></span>
  </button>`;
}

function dyeRow(look,part) {
  const item=look[part] ? wardrobeOutfitById.get(look[part]) : null;
  if (!item) return '';
  const attached=part==='bottom' && item.backLayer;
  const label=attached==='cape' ? '하의·망토' : attached==='quiver' ? '하의·화살통' : WARDROBE_PART_LABEL[part];
  const color=look.dye[part] || item.color[part];
  const custom=Boolean(look.dye[part]);
  const dots=WARDROBE_DYE_SWATCHES.map(c=>`<button type="button" class="wd-dot" style="--c:${c}" data-act="wd-swatch" data-id="${part}|${c}" aria-pressed="${c===color}" aria-label="${label} ${c}" title="${c}"></button>`).join('');
  return `<div class="wd-dye" data-part="${part}">
    <span class="wd-dye-part"><b>${label}</b><small>${h(item.name)}</small></span>
    <label class="wd-swatch" style="--c:${h(color)}" title="색 고르기 창 열기"><input type="color" data-wd-dye="${part}" value="${h(color)}" aria-label="${label} 색 고르기"></label>
    <input type="text" class="ds-input ds-input--sm wd-hex" data-wd-hex="${part}" value="${h(color)}" maxlength="7" spellcheck="false" autocomplete="off" aria-label="${label} 색 코드">
    <span class="wd-palette" role="group" aria-label="${label} 빠른 색">${dots}</span>
    <button type="button" class="wd-icon-btn" data-act="wd-dye-reset" data-id="${part}"${custom ? '' : ' disabled'} aria-label="${label} 원래 색으로" title="원래 색으로">${dsIcon('arrow-back-up')}</button>
  </div>`;
}

function headSlot(look,key,label,hint) {
  const has=Boolean(look[key]);
  const using=key==='body' ? (look.own ? '입고 있는 옷' : '옷장에 넣어 둠') : '올린 시트를 쓰는 중';
  return `<div class="wd-head${has ? '' : ' is-empty'}">
    <span class="wd-head-pic${key==='body' ? ' is-body' : ''}"${has ? ` style="background-image:url('${h(look[key])}')"` : ''} aria-hidden="true"></span>
    <span class="wd-head-meta"><b>${label}</b><small>${has ? using : hint}</small></span>
    <span class="wd-head-acts">
      ${button(has ? '바꾸기' : '올리기','wd-upload',{id:key})}
      ${has ? button('빼기','wd-sheet-clear',{id:key}) : ''}
    </span>
    <input type="file" class="wd-file" accept="image/png" data-wd-sheet="${key}" tabindex="-1" aria-hidden="true" hidden>
  </div>`;
}

// 거울 앞에 설 사람: 나, 그리고 신뢰가 닿은 고정 인물들
function whoStrip(state,ui) {
  const roster=npcDressRoster(state);
  const ready=roster.filter(row=>row.ok);
  const who=wardrobeWho(state,ui);
  const near=roster.find(row=>!row.ok && row.score>0);
  // 신뢰가 닿은 사람이 수십 명이어도 되도록 고르기 칸(드롭다운)으로 둔다. 신뢰 높은 순.
  const options=[`<option value=""${who ? '' : ' selected'}>나</option>`,
    ...ready.map(row=>`<option value="${h(row.name)}"${who===row.name ? ' selected' : ''}>${h(row.name)} · 신뢰 ${row.score}${row.look ? ' · 입힌 차림 있음' : ''}</option>`)].join('');
  const dressed=ready.filter(row=>row.look).length;
  // 안내는 두 줄: 윗줄은 지금 몇 명인지, 아랫줄은 규칙.
  const hint=ready.length
    ? [`신뢰 ${WARDROBE_NPC_TRUST} 이상 ${ready.length}명${dressed ? ` · 옷을 입힌 사람 ${dressed}명` : ''}`,'관계와 상관없이 갈아입힐 수 있다']
    : [`신뢰가 ${WARDROBE_NPC_TRUST} 이상인 고정 인물은 여기서 옷을 갈아입힐 수 있다`,near ? `가장 가까운 사람: ${near.name} ${near.score}` : ''];
  return `<div class="wd-who">
      <span class="wd-who-label">거울 앞</span>
      <span class="kx-selects"><select class="ds-select ds-select--sm wd-who-select" data-wd-who${ready.length ? '' : ' disabled'} aria-label="거울 앞에 설 사람">${options}</select></span>
      <small class="wd-hint">${hint.filter(Boolean).map(h).join('<br>')}</small>
    </div>`;
}

// 차림을 정할 곳: 그 외 · 안채 · 뒤뜰. 따로 정해 둔 곳에는 점이 붙는다. 동거인이 아닌 인물은 곳을 나누지 않는다.
function zoneStrip(state,ui) {
  const who=wardrobeWho(state,ui), zone=wardrobeZone(state,ui);
  const allowed=!who || who===zoneMate(state);
  const pinned=id=>Boolean(who ? npcZoneEntry(state,who,id) : playerZoneEntry(state,id));
  const chips=WARDROBE_ZONES.map(item=>`<button type="button" class="ds-chip wd-zone-chip${pinned(item.id) ? ' is-pinned' : ''}" data-act="wd-zone" data-id="${item.id}" aria-pressed="${item.id===zone}"${allowed || item.id==='other' || item.id==='guild' ? '' : ' disabled'}${pinned(item.id) ? ' title="따로 정해 둔 차림이 있다"' : ''}>${item.label}</button>`).join('');
  const hint=allowed ? ['안채 · 뒤뜰 · 길드(원정 겸용) 차림을 따로 정한다','정하지 않은 곳은 「그 외」 차림을 따른다'] : ['안채 · 뒤뜰은 동거인 전용이며, 길드 · 원정 제복은 누구든 따로 정한다'];
  return `<div class="wd-who wd-zone">
      <span class="wd-who-label">입을 곳</span>
      <span class="yard-seg" role="group" aria-label="차림을 정할 곳">${chips}</span>
      <small class="wd-hint">${hint.map(h).join('<br>')}</small>
    </div>`;
}

function npcHero(state,ui,block,who,look) {
  const zone=wardrobeZone(state,ui);
  const saved=npcZoneLook(state,who,zone);                               // 그곳에서 지금 입는 차림(null = 본인 옷)
  const pinned=zone==='other' || Boolean(npcZoneEntry(state,who,zone));  // 이곳에 따로 정해 둔 차림이 있다
  const own=npcOwnView(state,ui,who);
  const sheet=yardSheetOf(who);
  const locked=own ? [] : WARDROBE_PARTS.map(part=>look[part]).filter(id=>id && !wardrobeUnlocked(state,id));
  const same=!own && saved && JSON.stringify(normalizeLook(saved))===JSON.stringify(look);
  const top=wardrobeOutfitById.get(look.top), bottom=wardrobeOutfitById.get(look.bottom);
  const hat=look.hat ? wardrobeOutfitById.get(look.hat) : null;
  const oneSet=look.top===look.bottom && (!hat || hat.id===look.top);
  const title=own ? '본인 옷' : oneSet ? top?.name || '' : '섞어 입은 차림';
  const line=own ? `${josa(who,'이','가')} 늘 입는 옷이다.`
    : oneSet ? top?.note || ''
    : [hat && !look.hatOff ? '모자 '+hat.name : '', '상의 '+(top?.name || ''), '하의 '+(bottom?.name || '')].filter(Boolean).join(' · ');
  const reason=block || (locked.length ? `「${wardrobeOutfitById.get(locked[0]).name}」은 아직 옷장에 없어 거울로만 볼 수 있다.` : '');
  const wearing=own ? !saved : same;
  const stateTag=wearing ? tag('입고 있음','ok') : locked.length ? tag('미리보기','warn') : tag('갈아입히기 전');
  return `<section class="yard-bench ds-inspector kx-hero wd-hero" data-surface="parchment" aria-label="전신 거울">
    <div class="wd-hero-grid">
      ${own ? glass(null,ui,YARD_SHEET_DIR+sheet.file) : glass(npcLookFull(who,look),ui)}
      <div class="wd-hero-info">
        <span class="wd-kicker">전신 거울 · ${h(who)} · ${zoneLabel(zone)}</span>
        <div class="ds-inspector__title"><strong class="ds-inspector__name">${h(title)}</strong>${stateTag}${wearing && !pinned ? tag('그 외와 같음') : ''}</div>
        <p class="kx-hero-line">${h(line)}</p>
        <p class="kx-hero-line">옷의 효과는 등반자에게만 붙는다. 여기서는 겉모습만 바꾼다.</p>
        ${mirrorOpts(ui)}
      </div>
    </div>
    <div class="ds-inspector__foot">
      ${reason && !wearing ? `<small class="ds-hint wd-reason">${h(reason)}</small>` : ''}
      <span class="yard-status-gap"></span>
      ${zone==='other'
        ? button('원래 옷으로','wd-npc-off',{off:saved && !block ? '' : ' disabled',title:'입힌 차림을 벗기고 본인 옷으로 돌린다'})
        : button('「그 외」와 같게','wd-zone-clear',{off:!pinned || block ? ' disabled' : '',title:'이곳에 따로 정한 차림을 지운다'})}
      ${button(wearing && pinned ? '입고 있는 차림' : (zone==='other' ? '' : zoneLabel(zone)+'에서 ')+(own ? '원래 옷으로 입히기' : '이 차림으로 입히기'),'wd-wear',{primary:true,mini:false,off:(wearing && pinned) || reason ? ` disabled${reason ? ` title="${h(reason)}"` : ''}` : ''})}
    </div>
  </section>`;
}

function npcBody(state,ui,who,look) {
  const scope=scopeOf(ui);
  const saved=npcZoneLook(state,who,wardrobeZone(state,ui));
  const own=npcOwnView(state,ui,who);
  const sheet=yardSheetOf(who);
  const worn=saved ? {on:true,...normalizeLook(saved)} : {on:false};
  const pool=mirrorPieces(scope);
  const ownCard=scope==='set'
    ? `<button type="button" class="wd-card is-mine${own ? ' is-selected' : ''}${saved ? '' : ' is-worn'}" data-act="wd-npc-own" aria-pressed="${own}">
        ${sheetPic(YARD_SHEET_DIR+sheet.file)}<span class="wd-card-meta"><b>본인 옷</b><small>${saved ? '원래 입던 옷' : '입는 중'}</small></span>
      </button>`
    : '';
  const none=scope==='hat'
    ? `<button type="button" class="wd-card is-none${!own && !look.hat ? ' is-selected' : ''}" data-act="wd-piece" data-id="" aria-pressed="${!own && !look.hat}">
        <span class="wd-card-pic">${thumb(null)}</span><span class="wd-card-meta"><b>쓰지 않음</b><small>맨머리</small></span>
      </button>`
    : '';
  const hint=scope==='set' ? `옷을 누르면 ${who}에게 한 벌로 입혀 본다` : `${WARDROBE_SCOPES.find(s=>s.id===scope).label}만 바꿔 섞어 입힌다`;
  const dyeParts=own ? [] : WARDROBE_PARTS.filter(part=>look[part]);
  return `${whoStrip(state,ui)}${zoneStrip(state,ui)}
    <div class="kx-controls">
      <span class="yard-seg" role="group" aria-label="입힐 부위">${WARDROBE_SCOPES.map(item=>`<button type="button" class="ds-chip" data-act="wd-scope" data-id="${item.id}" aria-pressed="${item.id===scope}">${item.label}</button>`).join('')}</span>
      <small class="wd-hint">${h(hint)}</small>
    </div>
    <div class="wd-grid">${ownCard}${none}${pool.map(item=>outfitCard(state,look,scope,item,own,worn)).join('')}</div>
    <section class="wd-block" aria-label="물들이기">
      <div class="wd-block-head"><b>물들이기</b><small>부위마다 따로 · 색 칸을 누르거나 색 코드를 넣는다</small></div>
      ${own ? '<p class="wd-note">본인 옷은 물들이지 않는다. 위에서 옷을 고르면 부위마다 물들일 수 있다.</p>' : `<div class="wd-dyes">${dyeParts.map(part=>dyeRow(look,part)).join('')}</div>`}
      ${look.hat && !own ? `<div class="wd-inline"><button type="button" class="ds-chip" data-act="wd-hatoff" aria-pressed="${look.hatOff}">모자 벗고 다니기</button></div>` : ''}
    </section>`;
}

function mirrorBody(state,ui,look) {
  const scope=scopeOf(ui);
  const zone=wardrobeZone(state,ui);
  const worn=playerZoneLook(state,zone);
  const profile=wardrobeProfileView(state,ui);
  const pool=mirrorPieces(scope);
  const none=scope==='hat'
    ? `<button type="button" class="wd-card is-none${look.hat ? '' : ' is-selected'}" data-act="wd-piece" data-id="" aria-pressed="${!look.hat}">
        <span class="wd-card-pic">${thumb(null)}</span><span class="wd-card-meta"><b>쓰지 않음</b><small>맨머리</small></span>
      </button>`
    : '';
  // 통짜 그림 보관함: 고르면 거울에 비치고, 거울 카드에서 그 그림으로 갈아입는다
  const full=fullPick(state,ui);
  const fullCards=full.list.map((slot,i)=>{
    const picked=profile && i===full.index;
    const wearing=!worn.on && worn.fullIndex===i;
    return `<button type="button" class="wd-card is-mine${picked ? ' is-selected' : ''}${wearing ? ' is-worn' : ''}" data-act="wd-full-pick" data-id="${i}" aria-pressed="${picked}">
      ${sheetPic(slot.src,legacySprite(slot.src))}<span class="wd-card-meta"><b>${h(slot.name)}</b><small>${wearing ? '입는 중' : slot.active && zone==='other' ? '벗으면 이 그림' : '보관 중'}</small></span>
    </button>`;
  }).join('');
  const fullRoom=full.list.length<WARDROBE_FULL_MAX;
  const ownOn=!profile && Boolean(look.own);
  const ownCard=scope!=='set' ? ''
    : look.body
      ? `<button type="button" class="wd-card is-mine${ownOn ? ' is-selected' : ''}${worn.on && worn.own ? ' is-worn' : ''}" data-act="wd-own" aria-pressed="${ownOn}">
          ${sheetPic(look.body,false,look.head)}<span class="wd-card-meta"><b>내 옷</b><small>${worn.on && worn.own ? '입는 중' : '직접 올린 옷'}</small></span>
        </button>`
      : `<button type="button" class="wd-card is-mine is-add" data-act="wd-upload" data-id="body">
          <span class="wd-card-pic is-add" aria-hidden="true">+</span><span class="wd-card-meta"><b>내 옷 올리기</b><small>직접 그린 옷 한 장</small></span>
        </button>`;
  // 본뜬 옷: 신뢰가 닿은 사람의 옷을 본떠 지은 한 벌(신뢰 높은 순). 지금 입고 있는 옷은 신뢰가 내려가도 목록에 남는다.
  const copies=copyableOutfits(state);
  for (const name of [look.copy,worn.copy]) if (name && !copies.some(row=>row.name===name)) copies.push({name,score:null});
  const copyCards=copies.map(row=>{
    const picked=!profile && look.copy===row.name;
    const wearing=worn.on && worn.copy===row.name;
    return `<button type="button" class="wd-card is-mine${picked ? ' is-selected' : ''}${wearing ? ' is-worn' : ''}" data-act="wd-copy" data-id="${h(row.name)}" aria-pressed="${picked}">
      ${sheetPic(wardrobeNpcLayerUrl(row.name,'body'),false,look.head)}<span class="wd-card-meta"><b>${h(row.name)}의 옷</b><small>${wearing ? '입는 중' : row.score===null ? '지어 둔 옷' : '신뢰 '+row.score}</small></span>
    </button>`;
  }).join('');
  const hint=scope==='set' ? '옷을 누르면 한 벌로 거울에 비친다' : `${WARDROBE_SCOPES.find(s=>s.id===scope).label}만 바꿔 섞어 입는다`;
  const whole=look.own || Boolean(look.copy);
  const dyeParts=profile ? [] : WARDROBE_PARTS.filter(part=>look[part] && !(whole && part!=='hat'));
  const dyeNote=profile ? '통짜 그림은 한 장이라 물들이지 않는다. 위에서 옷을 고르면 부위마다 물들일 수 있다.'
    : whole ? (look.own ? '직접 올린 옷은 그린 색 그대로 입는다.' : '본뜬 옷은 그 사람이 입는 색 그대로 입는다.')+(dyeParts.length ? ' 모자는 물들일 수 있다.' : '') : '';
  return `${whoStrip(state,ui)}${zoneStrip(state,ui)}
    <div class="kx-controls">
      <span class="yard-seg" role="group" aria-label="입힐 부위">${WARDROBE_SCOPES.map(item=>`<button type="button" class="ds-chip" data-act="wd-scope" data-id="${item.id}" aria-pressed="${item.id===scope}">${item.label}</button>`).join('')}</span>
      <small class="wd-hint">${h(hint)}</small>
    </div>
    <div class="wd-grid">${ownCard}${none}${pool.map(item=>outfitCard(state,look,scope,item,profile,worn)).join('')}</div>
    <section class="wd-block wd-copies" aria-label="본뜬 옷">
      <div class="wd-block-head"><b>본뜬 옷 <span class="dossier-mono">${copies.length}</span></b><small>신뢰 ${WARDROBE_COPY_TRUST} 이상인 사람의 옷을 본떠 한 벌 더 지어 입는다</small></div>
      ${copies.length ? `<div class="wd-grid">${copyCards}</div>` : `<p class="wd-note">아직 옷을 본뜰 만큼 가까운 사람이 없다. 고정 인물과의 신뢰가 ${WARDROBE_COPY_TRUST}에 닿으면 그 사람의 옷이 여기에 걸린다.</p>`}
    </section>
    <section class="wd-block wd-fulls" aria-label="통짜 그림 보관함">
      <div class="wd-block-head"><b>통짜 그림 보관함 <span class="dossier-mono">${full.list.length}/${WARDROBE_FULL_MAX}</span></b>
        <span class="wd-block-acts"><small>머리 + 옷이 한 장인 전신 시트 · 올리면 바로 저장</small>${button('+ PNG 칸 추가','wd-upload',{id:'full',off:fullRoom ? '' : ' disabled',title:fullRoom ? '192×720 통합 시트(PNG)를 새 칸에 올린다' : `보관함은 ${WARDROBE_FULL_MAX}칸까지다. 안 쓰는 칸을 비우고 올린다`})}</span>
      </div>
      ${full.list.length ? `<div class="wd-grid">${fullCards}</div>` : '<p class="wd-note">보관한 통짜 그림이 없다. 직접 그린 전신 시트를 올려 두면 옷을 갈아입어도 지워지지 않고, 언제든 그 그림으로 다닐 수 있다.</p>'}
      <input type="file" class="wd-file" accept="image/png" data-wd-sheet="full" tabindex="-1" aria-hidden="true" hidden>
    </section>
    <section class="wd-block" aria-label="물들이기">
      <div class="wd-block-head"><b>물들이기</b><small>부위마다 따로 · 색 칸을 누르거나 색 코드를 넣는다</small></div>
      ${dyeNote ? `<p class="wd-note">${h(dyeNote)}</p>` : ''}
      ${dyeParts.length ? `<div class="wd-dyes">${dyeParts.map(part=>dyeRow(look,part)).join('')}</div>` : ''}
    </section>
    <section class="wd-block" aria-label="내 그림">
      <div class="wd-block-head"><b>내 그림</b><small>192×720 통합 시트(PNG) · 「이 차림으로 입기」를 눌러야 저장된다</small></div>
      <p class="wd-note">첫 칸에는 머리 · 얼굴과 맨몸을 한 장에 그려 올린다. 맨몸 틀과 같은 자리 · 같은 자세로 그리면 옷 밖으로 드러나는 팔 · 다리가 그 인물의 피부색으로 나온다. 머리만 올리면 기본 몸을 쓴다.</p>
      <div class="wd-heads">
        ${headSlot(look,'head','머리 · 얼굴 + 맨몸','맨몸까지 그리면 피부색 반영')}
        ${headSlot(look,'backhair','뒷머리','몸 뒤로 넘어가는 머리')}
        ${headSlot(look,'body','내 옷','머리 없는 몸 · 옷 한 장')}
      </div>
      ${look.hat && !profile ? `<div class="wd-inline"><button type="button" class="ds-chip" data-act="wd-hatoff" aria-pressed="${look.hatOff}">모자 벗고 다니기</button><small class="wd-hint">벗어도 옷의 효과는 그대로다</small></div>` : ''}
    </section>`;
}

// ------------------------------------------------------------------ 갈피 2: 마네킹

const SLOT_STATE = {
  same:['지금과 같음','is-short'],worn:['바꿔 낌','is-ok'],cleared:['비움','is-short'],reclaimed:['회수해서 낌','is-buy'],
  missing:['가방에 없음','is-lock'],busy:['동료 착용 중','is-buy'],unrecorded:['기록 안 함','is-lock'],
};
const lookLabel = look=>{
  if (!look) return '';
  if (look.own) return '내 옷';
  if (look.copy) return look.copy+'의 옷';
  const top=wardrobeOutfitById.get(look.top)?.name || '';
  const bottom=wardrobeOutfitById.get(look.bottom)?.name || '';
  return look.top===look.bottom ? top : top+' + '+bottom;
};

function mannequinHero(state,ui,block,p,pick) {
  const off=block ? ` disabled title="${h(block)}"` : '';
  if (p.empty) {
    return `<section class="yard-bench ds-inspector ds-inspector--empty kx-hero wd-hero" data-surface="parchment" aria-label="마네킹 ${pick+1}">
      <span class="wd-kicker">마네킹 ${pick+1}</span>
      <div class="ds-inspector__title"><strong class="ds-inspector__name">비어 있는 마네킹</strong></div>
      <p class="kx-hero-line">지금 낀 무기 · 방어구 · 액세서리 · 마력석 두 점을 그대로 기억해 두었다가 한 번에 갈아입는다. 장비를 따로 보관하지 않으므로 가방 수량은 그대로다.</p>
      <div class="ds-inspector__foot"><span class="yard-status-gap"></span>${button('지금 장비 걸기','wd-mq-record',{id:pick,primary:true,mini:false,off})}</div>
    </section>`;
  }
  const stats=p.stats.map(row=>`<span class="wd-stat"${row.delta ? ` data-tone="${row.delta>0 ? 'up' : 'down'}"` : ''}><small>${h(row.key)}</small><b>${row.delta>0 ? '+'+row.delta : row.delta<0 ? row.delta : '±0'}</b></span>`).join('');
  const changes=p.slots.filter(slot=>['worn','cleared','reclaimed'].includes(slot.status)).length;
  return `<section class="yard-bench ds-inspector kx-hero wd-hero" data-surface="parchment" aria-label="마네킹 ${pick+1}">
    <span class="wd-kicker">마네킹 ${pick+1} · 지금 장비와 비교</span>
    <div class="ds-inspector__title"><strong class="ds-inspector__name">${h(p.name)}</strong>${changes ? tag(changes+'칸 바뀜','ok') : tag('지금 장비와 같음')}${p.look ? tag('차림 · '+lookLabel(p.look),linkLookOpen(state) ? 'warn' : '') : ''}</div>
    <div class="wd-stats" aria-label="갈아입으면 바뀌는 능력치">${stats}</div>
    <div class="ds-inspector__foot">
      ${button('지금 장비로 덮어쓰기','wd-mq-record',{id:pick,off})}
      <span class="yard-status-gap"></span>
      ${p.busy ? button('회수 후 갈아입기','wd-mq-apply-reclaim',{id:pick,off:off || ' title="동료가 끼고 있는 장비를 빼서 입는다"'}) : ''}
      ${button('이 장비로 갈아입기','wd-mq-apply',{id:pick,primary:true,mini:false,off:off || (changes ? '' : ' disabled title="지금 장비와 같다"')})}
    </div>
  </section>`;
}

function mannequinBody(state,ui,block,p,pick) {
  const count=mannequinCount(state);
  const off=block ? ` disabled title="${h(block)}"` : '';
  const m=mannequins(state)[pick];
  const rows=p.empty ? '' : p.slots.map(slot=>{
    const [label,cls]=SLOT_STATE[slot.status] || SLOT_STATE.same;
    const name=slot.recorded ? (slot.id ? slot.name : '비워 둠') : '기록하지 않은 칸';
    const sub=slot.status==='busy' && slot.holder ? `${slot.holder}이(가) 끼고 있다` : slot.currentName && slot.currentName!==slot.name ? `지금 · ${slot.currentName}` : slot.status==='missing' ? '기존 장비를 유지한다' : '';
    return `<li class="ds-list-row ds-list-row--boxed kx-row wd-slot">
      <span class="ds-list-row__media kx-row-ico">${slot.id ? itemIcon(slot.id,36) : '<span class="wd-ico-none" aria-hidden="true"></span>'}</span>
      <span class="ds-list-row__body"><span class="ds-list-row__head"><span class="kx-row-tag">${h(slot.label)}</span><b class="ds-list-row__title">${h(name)}</b></span>${sub ? `<small class="ds-list-row__meta">${h(sub)}</small>` : ''}</span>
      <span class="kx-row-state ${cls}">${h(label)}</span>
    </li>`;
  }).join('');
  const linkNote=m?.look && !linkLookOpen(state) ? `옷을 ${WARDROBE_LINK_LOOK_AT}벌 모으면 갈아입을 때 연결한 차림도 함께 입는다 (지금 ${wardrobeCollected(state)}벌).` : '';
  const tools=p.empty ? '' : `<section class="wd-block" aria-label="마네킹 관리">
      <div class="wd-block-head"><b>이 마네킹</b>${linkNote ? `<small>${h(linkNote)}</small>` : ''}</div>
      <div class="wd-tools">
        <label class="wd-field"><span>이름</span><input type="text" class="ds-input ds-input--sm wd-input" data-wd-mq-name="${pick}" value="${h(m.name)}" maxlength="${WARDROBE_MANNEQUIN_NAME_MAX}" autocomplete="off" aria-label="마네킹 이름"${block ? ' disabled' : ''}></label>
        <span class="yard-status-gap"></span>
        ${m.look
          ? button('차림 연결 떼기','wd-mq-unlook',{id:pick,off})
          : button('지금 차림도 함께 기억','wd-mq-record-look',{id:pick,off:off || (wardrobeState(state).on ? '' : ' disabled title="의상실 차림을 입고 있을 때 함께 기억할 수 있다"')})}
        ${button('비우기','wd-mq-clear',{id:pick,off})}
      </div>
    </section>`;
  return `${p.empty ? '<p class="ds-empty ds-empty--compact yard-empty" data-empty-art="hanger">걸어 둔 장비가 없다. 지금 장비를 걸면 칸마다 무엇이 바뀌는지 여기서 미리 볼 수 있다.</p>' : `<ul class="ds-list ds-list--boxed kx-list wd-slots">${rows}</ul>`}
    ${tools}
    <section class="wd-block" aria-label="단상 증설">
      <div class="wd-block-head"><b>단상 증설</b><small>${count} / ${WARDROBE_MANNEQUIN_MAX}기</small></div>
      ${upgradeRows(state,WARDROBE_MANNEQUIN_UPGRADES)}
    </section>`;
}

// ------------------------------------------------------------------ 갈피 3: 동료 장비

function crewHero(state,block,table,row) {
  const off=block ? ` disabled title="${h(block)}"` : '';
  const reclaim=button(`비동행 동료 장비 일괄 회수${table.idleCount ? ` (${table.idleCount})` : ''}`,'wd-crew-reclaim',{off:table.idleCount ? off : ' disabled title="동행하지 않는 동료가 끼고 있는 장비가 없다"'});
  if (!row) {
    return `<section class="yard-bench ds-inspector ds-inspector--empty kx-hero wd-hero" data-surface="parchment" aria-label="동료 장비">
      <span class="wd-kicker">동료 장비</span>
      <div class="ds-inspector__title"><strong class="ds-inspector__name">장비를 맡길 동료가 없다</strong></div>
      <p class="kx-hero-line">신뢰 60 이상인 고정 인물과 동행하면 여기서 한 번에 장비를 맡기고 돌려받을 수 있다.</p>
    </section>`;
  }
  const plan=row.summary?.plan;
  const slots=row.slots.map(slot=>{
    const opts=[`<option value=""${slot.item ? '' : ' selected'}>비움</option>`]
      .concat(slot.options.map(o=>`<option value="${h(o.id)}"${o.worn ? ' selected' : ''}${!o.worn && !row.canEquip ? ' disabled' : ''}>${h(o.name)}${o.worn ? '' : o.spare ? ` · 여분 ${o.spare}` : o.holder ? ` · ${o.holder}에게서` : ''}</option>`)).join('');
    return `<label class="wd-crew-slot"><span>${h(slot.label)}</span>
      <select class="ds-select ds-select--sm" data-wd-crew="${h(row.name)}" data-slot="${h(slot.id)}"${block || (!row.canEquip && !slot.item) ? ' disabled' : ''} aria-label="${h(row.name)} ${h(slot.label)}">${opts}</select></label>`;
  }).join('');
  return `<section class="yard-bench ds-inspector kx-hero wd-hero" data-surface="parchment" aria-label="${h(row.name)} 장비">
    <div class="ds-inspector__top">
      <div class="ds-inspector__media kx-hero-pic wd-pic">${face(row.name)}</div>
      <div class="ds-inspector__head">
        <span class="wd-kicker">동료 장비 · ${h(row.scoreLabel)} ${row.score}</span>
        <div class="ds-inspector__title"><strong class="ds-inspector__name">${h(row.name)}</strong>${row.travelling ? tag('동행 중','ok') : tag('비동행')}${plan?.roleLabel ? tag(plan.roleLabel) : ''}</div>
        <p class="kx-hero-line"><em>장착 합산</em> ${h(row.summary?.statSummary || '장비 보너스 없음')}</p>
        ${row.summary?.effectsSummary ? `<p class="kx-hero-line"><em>효과</em> ${h(row.summary.effectsSummary)}</p>` : ''}
        ${plan ? `<p class="kx-hero-line"><em>성장</em> ${h(plan.roleStat+' · '+plan.second)}</p>` : ''}
      </div>
    </div>
    <div class="wd-crew-edit">${slots}</div>
    <div class="ds-inspector__foot">
      ${!row.canEquip && row.reason ? `<small class="ds-hint wd-reason">${h(row.reason)}</small>` : ''}
      <span class="yard-status-gap"></span>${reclaim}
    </div>
  </section>`;
}

function crewBody(table,picked) {
  if (!table.rows.length) return '<p class="ds-empty ds-empty--compact yard-empty" data-empty-art="frame">장비를 맡긴 동료도, 지금 함께 다니는 동료도 없다.</p>';
  const rows=table.rows.map(row=>{
    const gears=row.slots.filter(slot=>['weapon','armor','accessory'].includes(slot.id)).map(slot=>slot.item
      ? `<span class="wd-gear">${itemIcon(slot.item.id,18)}<span>${h(slot.item.name)}</span></span>`
      : `<span class="wd-gear is-empty"><span>${h(slot.label)} 비어 있음</span></span>`).join('');
    const stones=row.slots.filter(slot=>/^stone/u.test(slot.id) && slot.item).length;
    const on=row.name===picked?.name;
    return `<li class="ds-list-item kx-list-item"><button type="button" class="wd-crew-row${on ? ' is-selected' : ''}" data-act="wd-crew-pick" data-id="${h(row.name)}" aria-pressed="${on}">
      <span class="wd-crew-who">
        ${face(row.name,'is-sm')}
        <span class="ds-list-row__body"><span class="ds-list-row__head"><b class="ds-list-row__title">${h(row.name)}</b>${row.summary?.plan?.roleLabel ? `<span class="kx-row-tag">${h(row.summary.plan.roleLabel)}</span>` : ''}${row.travelling ? '<span class="kx-row-buff">동행</span>' : ''}</span>
          <small class="ds-list-row__meta">${h(row.scoreLabel)} ${row.score} · 장비 ${row.equippedCount}점${stones ? ' · 마력석 '+stones : ''}</small></span>
      </span>
      <span class="wd-gears">${gears}</span>
    </button></li>`;
  }).join('');
  return `<ul class="ds-list ds-list--boxed kx-list">${rows}</ul>
    <small class="wd-hint">새 장비는 동행 중이고 신뢰 60 이상인 동료에게만 맡길 수 있다. 다른 동료가 낀 장비를 고르면 그 동료에게서 빼 와서 끼운다.</small>`;
}

// ------------------------------------------------------------------ 갈피 4: 재봉 · 도감

function sewState(row,job) {
  if (row.owned) return ['보유','is-ok'];
  if (row.sewing) return [job?.done ? '다 지음' : '재봉 중','is-buy'];
  if (row.art===false) return ['그림 준비 중','is-lock'];
  if (!row.recipe) return ['미보유','is-lock'];
  if (row.pattern===false) return [row.buy?.can ? '도안 살 수 있음' : '도안 필요','is-' + (row.buy?.can ? 'buy' : 'lock')];
  if (row.canSew) return ['지을 수 있음','is-ok'];
  return ['재료 부족','is-short'];
}

function sewHero(state,block,codex,row) {
  const {item,recipe}=row;
  const job=codex.job;
  const off=block ? ` disabled title="${h(block)}"` : '';
  const [label,cls]=sewState(row,job);
  const needs=recipe && !row.owned && !row.sewing
    ? `<div class="kx-hero-needs">
        ${recipe.mats.map(spec=>`<span class="kx-need" data-ok="${spec.ok}">${dsIcon(spec.ok ? 'check' : 'x', {size: 'xs'})} ${h(spec.label)} ${spec.owned}/${spec.qty}</span>`).join('')}
        <span class="wd-cost dossier-mono">${h(formatCompactMoney(recipe.coins))} · ${h(span(recipe.minutes))}</span>
      </div>`
    : '';
  let act='', note='';
  if (row.owned) note='옷장에 걸려 있다. 옷장 · 거울에서 입는다.';
  else if (row.sewing) {
    act=job.done ? button('받아서 옷장에 걸기','wd-sew-claim',{primary:true,mini:false,off})
      : button('재봉틀에서 내리기','wd-sew-cancel',{off:off || ' title="재료와 동화를 돌려받는다"'});
    note=job.done ? '다 지었다.' : span(job.left)+' 남음';
  } else if (row.art===false) note='옷 그림을 준비하는 중이다. 그림이 들어오면 도안과 재봉이 열린다.';
  else if (!recipe) note=row.how;
  else if (row.pattern===false) {
    act=button(`도안 사기 · ${formatCompactMoney(row.buy.price)}`,'wd-pattern',{id:item.id,primary:row.buy.can,mini:false,off:row.buy.can ? off : ` disabled title="${h(row.buy.reason)}"`});
    note=row.buy.reason;
  } else {
    act=button('재봉틀에 올리기','wd-sew-start',{id:item.id,primary:row.canSew,mini:false,off:row.canSew ? '' : ` disabled title="${h(row.reason)}"`});
    note=row.reason;
  }
  return `<section class="yard-bench ds-inspector kx-hero wd-hero" data-surface="parchment" aria-label="${h(item.name)}">
    <div class="ds-inspector__top">
      <div class="ds-inspector__media kx-hero-pic wd-pic wd-backdrop${row.owned ? '' : ' is-locked'}">${thumb(item)}</div>
      <div class="ds-inspector__head">
        <span class="wd-kicker">${h(row.how || sourceLabel(item))}</span>
        <div class="ds-inspector__title"><strong class="ds-inspector__name">${h(item.name)}</strong>${tag(label,cls==='is-ok' ? 'ok' : cls==='is-buy' ? 'warn' : '')}</div>
        <p class="kx-hero-line">${h(item.note || '')}</p>
        ${item.climate ? `<p class="kx-hero-line"><em>효과</em> ${h(item.climate)}</p>` : ''}
      </div>
    </div>
    ${needs}
    <div class="ds-inspector__foot">
      ${note ? `<small class="ds-hint wd-reason">${h(note)}</small>` : ''}
      <span class="yard-status-gap"></span>
      ${row.owned ? button('거울에 비춰 보기','wd-piece-set',{id:item.id}) : ''}
      ${act}
    </div>
  </section>`;
}

function sewBody(state,ui,block,codex,picked) {
  const job=codex.job;
  const off=block ? ` disabled title="${h(block)}"` : '';
  const bench=!codex.open
    ? `<div class="ds-work-slot wd-job" data-state="empty"><span class="ds-work-slot__plus" aria-hidden="true">+</span><span class="ds-work-slot__info"><b class="ds-work-slot__title">재봉틀 · 잠김</b><small class="ds-work-slot__meta">${h(codex.block)}</small></span></div>`
    : job
      ? `<div class="ds-work-slot wd-job" data-state="${job.done ? 'done' : 'running'}">
          <div class="ds-work-slot__top"><span class="ds-work-slot__media wd-job-ico">${thumb(job.outfit)}</span>
            <span class="ds-work-slot__info"><b class="ds-work-slot__title">${h(job.outfit.name)}</b><small class="ds-work-slot__meta">재봉틀 · ${job.done ? '완성!' : h(span(job.left))+' 남음'}</small></span></div>
          <div class="ds-work-slot__foot"><span class="ds-progress"${job.done ? ' data-done="true"' : ''}><i style="width:${Math.round(job.progress*100)}%"></i></span>
            ${job.done ? button('받기','wd-sew-claim',{primary:true,off}) : button('내리기','wd-sew-cancel',{off:off || ' title="재료와 동화를 돌려받는다"'})}</div>
        </div>`
      : `<div class="ds-work-slot wd-job" data-state="empty"><span class="ds-work-slot__plus" aria-hidden="true">+</span><span class="ds-work-slot__info"><b class="ds-work-slot__title">재봉틀 · 비어 있음</b><small class="ds-work-slot__meta">아래 도감에서 지을 옷을 고른다${codex.steam ? ' · 증기 다림질 −25%' : ''}</small></span></div>`;
  const titled=state?.player?.sheet?.title===WARDROBE_TITLE;
  const miles=codex.milestones.map(m=>`<li class="wd-mile${m.reached ? ' is-reached' : ''}" title="${h(m.text)}">
      <span class="dossier-mono">${m.reached ? dsIcon('check', {size: 'xs'}) : ''}${m.at}벌</span><b>${h(m.label)}</b>
      ${m.at===WARDROBE_TITLE_AT && m.reached ? `<button type="button" class="wd-mile-act" data-act="wd-title"${titled ? ' disabled' : ''}>${titled ? '다는 중' : '칭호 달기'}</button>` : ''}
    </li>`).join('');
  const filter=WARDROBE_SEW_FILTERS.includes(ui.sewFilter) ? ui.sewFilter : 'all';
  const counts={all:codex.rows.length,owned:codex.rows.filter(r=>r.owned).length,todo:codex.rows.filter(r=>!r.owned).length};
  const list=codex.rows.filter(row=>filter==='all' || (filter==='owned')===row.owned);
  const rows=list.map(row=>{
    const [label,cls]=sewState(row,job);
    const on=row.item.id===picked?.item.id;
    return `<li class="ds-list-item kx-list-item"><button type="button" class="ds-list-row ds-list-row--interactive ds-list-row--boxed kx-row wd-sew-row${row.owned ? '' : ' is-todo'}" data-act="wd-sew-pick" data-id="${h(row.item.id)}" aria-pressed="${on}">
      <span class="ds-list-row__media kx-row-ico wd-row-pic">${thumb(row.item)}</span>
      <span class="ds-list-row__body"><span class="ds-list-row__head"><b class="ds-list-row__title">${h(row.item.name)}</b><span class="kx-row-tag">${h(sourceLabel(row.item))}</span></span>
        <small class="ds-list-row__meta">${h(row.item.climate || row.item.note || '')}</small></span>
      <span class="kx-row-state ${cls}">${h(label)}</span>
    </button></li>`;
  }).join('');
  return `${bench}
    <ol class="wd-miles" aria-label="도감 마일스톤">${miles}</ol>
    <div class="kx-controls">
      <span class="yard-seg" role="group" aria-label="도감 걸러 보기">${[['all','전체'],['owned','보유'],['todo','미보유']].map(([id,label])=>`<button type="button" class="ds-chip" data-act="wd-sew-filter" data-id="${id}" aria-pressed="${id===filter}">${label} ${counts[id]}</button>`).join('')}</span>
      <small class="wd-hint">한 번 지은 옷은 옷장에 영구히 남는다</small>
    </div>
    ${rows ? `<ul class="ds-list ds-list--boxed kx-list">${rows}</ul>` : '<p class="ds-empty ds-empty--compact yard-empty" data-empty-art="hanger">이 조건에 맞는 옷이 없다.</p>'}
    <section class="wd-block" aria-label="재봉틀 개량">
      <div class="wd-block-head"><b>재봉틀 개량</b></div>
      ${upgradeRows(state,[WARDROBE_STEAM_PRESS])}
    </section>`;
}

// ------------------------------------------------------------------ 조립

export function wardrobeView(state,ui={}) {
  if (!wardrobeOpen(state)) return `<div class="yard-room"><p class="ds-alert yard-notice" data-tone="info" role="status">녹종의 숲(1~10층)을 공략하면 의상실이 열린다.</p></div>`;
  const worn=wardrobeState(state);
  const block=yardBlock(state);
  const sub=subOf(ui);
  const codex=wardrobeCodex(state);
  const crew=companionGearTable(state);
  const count=mannequinCount(state);
  const filled=mannequins(state).filter(Boolean).length;

  let hero='', body='';
  if (sub==='mannequin') {
    const pick=Math.min(Math.max(0,ui.mannequin|0),count-1);
    const p=mannequinPreview(state,pick);
    hero=mannequinHero(state,ui,block,p,pick);
    body=mannequinBody(state,ui,block,p,pick);
  } else if (sub==='crew') {
    const row=crew.rows.find(r=>r.name===ui.crewPick) || crew.rows[0] || null;
    hero=crewHero(state,block,crew,row);
    body=crewBody(crew,row);
  } else if (sub==='sew') {
    const row=codex.rows.find(r=>r.item.id===ui.sewPick)
      || (codex.job && codex.rows.find(r=>r.item.id===codex.job.id))
      || codex.rows.find(r=>r.canSew) || codex.rows.find(r=>!r.owned && r.recipe && r.art!==false) || codex.rows[0];
    hero=sewHero(state,block,codex,row);
    body=sewBody(state,ui,block,codex,row);
  } else {
    const look=wardrobeLookFrom(state,ui);
    const who=wardrobeWho(state,ui);
    hero=who ? npcHero(state,ui,block,who,look) : mirrorHero(state,ui,block,look);
    body=who ? npcBody(state,ui,who,look) : mirrorBody(state,ui,look);
  }
  const badge=id=>id==='mannequin' ? `<span class="ds-badge ds-badge--count" data-tone="${sub==='mannequin' ? 'accent' : 'neutral'}">${filled}</span>`
    : id==='crew' && crew.idleCount ? `<span class="ds-badge ds-badge--count" data-tone="${sub==='crew' ? 'accent' : 'neutral'}">${crew.idleCount}</span>`
    : id==='sew' && codex.job?.done ? '<span class="ds-badge ds-badge--dot yard-dot" aria-label="다 지은 옷 있음"></span>' : '';
  const tabs=WARDROBE_SUBS.map(item=>`<button type="button" id="wd-subtab-${item.id}" aria-controls="wd-subpanel" tabindex="${item.id===sub ? 0 : -1}" class="yard-pet-subtab" role="tab" data-act="wd-sub" data-id="${item.id}" data-wd-sub="${item.id}" aria-selected="${item.id===sub}"><span class="ds-tab__label">${item.label}</span>${badge(item.id)}</button>`).join('');
  const sewChip=codex.job ? chip(codex.job.done ? '재봉 완료 · '+codex.job.outfit.name : '재봉 중 · '+span(codex.job.left)+' 남음',codex.job.done ? 'point' : '') : '';
  return `<div class="yard-room yard-wardrobe kx-root wd-root" data-sub="${sub}" data-wd-bg="${wardrobeBackdrop(ui).id}">
    ${dsStatusBar({className:'yard-status',start:`${chip(worn.on ? '의상실 차림' : profileSprite(state) ? '통짜 그림 차림' : '차림 없음',worn.on ? 'point' : '')}${chip('의상 도감 '+codex.count+' / '+codex.total)}${chip('마네킹 '+filled+' / '+count)}${sewChip}`,end:`<span class="yard-status-muted">${renderMoney(state.field?.coins ?? 0,{all:true})}</span>`})}
    <div class="yard-pane is-pet-layout is-kitchen-layout" data-ds-split="stage-aside">
      ${block ? `<p class="ds-alert yard-notice" data-tone="accent" data-kind="blocked" role="status">${h(block)}</p>` : ''}
      <div class="yard-pet-left" data-ds-split-part="main">
        ${scene(state,sub,ui,codex,crew)}
        ${mannequinStrip(state,sub,ui)}
        ${effectBar(state,codex)}
      </div>
      <div class="yard-pet-right" data-ds-split-part="aside">
        ${hero}
        <section class="yard-pet-subpanel kx-subpanel" aria-label="의상실 작업">
          <div class="yard-pet-subtabs is-four" data-ds-tabs="panel" data-layout="fixed" role="tablist" aria-label="의상실 메뉴">${tabs}</div>
          <div class="yard-pet-subbody kx-subbody wd-subbody" role="tabpanel" id="wd-subpanel" aria-labelledby="wd-subtab-${h(sub)}">${body}</div>
        </section>
      </div>
    </div>
  </div>`;
}
