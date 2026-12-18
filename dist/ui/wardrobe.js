// 안채 「의상실」 화면 1단계: 왼쪽 552×336 맵, 오른쪽 전신 거울과 옷장.
// 거울의 차림(ui.look)은 화면 상태다. 「이 차림으로 입기」를 눌러야 저장 상태에 들어간다.
// 마네킹 · 동료 장비 · 재봉은 다음 단계에서 붙인다.
import {escapeHTML as h} from './shared.js';
import {WARDROBE_ART,WARDROBE_OUTFITS,WARDROBE_PARTS,WARDROBE_PART_LABEL,wardrobeOutfitById} from '../game/wardrobe-data.js';
import {normalizeLook,wardrobeOpen,wardrobeState,wardrobeUnlocked} from '../game/wardrobe.js';
import {yardBlock} from '../game/yard.js';
import {lookSheetUrl} from './wardrobe-render.js';

// 여덟 방위 → 시트 방향 줄(0 정면 · 1 정면 비스듬 · 2 옆 · 3 뒤 비스듬 · 4 뒤)과 좌우 뒤집기
export const WARDROBE_DIRS = Object.freeze([
  {label:'정면',face:0,flip:false},{label:'오른쪽 앞',face:1,flip:false},{label:'오른쪽',face:2,flip:false},{label:'오른쪽 뒤',face:3,flip:false},
  {label:'뒤',face:4,flip:false},{label:'왼쪽 뒤',face:3,flip:true},{label:'왼쪽',face:2,flip:true},{label:'왼쪽 앞',face:1,flip:true},
]);
export const WARDROBE_ANIMS = Object.freeze([{id:'idle',label:'대기',row:0},{id:'walk',label:'걷기',row:5},{id:'act',label:'손질',row:10}]);
const SCALE = 3, CELL = 48*SCALE;

// 처음 열 때 거울은 지금 입은 차림을 비춘다.
export function wardrobeLookFrom(state,ui) {
  return normalizeLook(ui?.look || wardrobeState(state));
}

function mirror(look,ui) {
  const url=lookSheetUrl(look);
  const dir=WARDROBE_DIRS[ui.dir|0] || WARDROBE_DIRS[0];
  const anim=WARDROBE_ANIMS.find(item=>item.id===ui.anim) || WARDROBE_ANIMS[0];
  const row=anim.row+dir.face;
  const sprite=url
    ? `<span class="wd-sprite" data-anim="${anim.id}" style="background-image:url('${h(url)}');background-size:${192*SCALE}px ${720*SCALE}px;background-position-y:${-row*CELL}px;${dir.flip ? 'transform:scaleX(-1);' : ''}"></span>`
    : '<span class="wd-sprite is-loading" aria-hidden="true"></span>';
  return `<div class="wd-mirror" aria-label="전신 거울">
    <div class="wd-mirror-glass">${sprite}</div>
    <div class="wd-mirror-turn" role="group" aria-label="방향 돌리기">
      <button type="button" class="ds-btn ds-btn--sm" data-act="wd-dir" data-id="${((ui.dir|0)+7)%8}" aria-label="왼쪽으로 돌리기">⟲</button>
      <button type="button" class="ds-btn ds-btn--sm wd-dir-label" data-act="wd-dir" data-id="0" title="정면으로">${h(dir.label)}</button>
      <button type="button" class="ds-btn ds-btn--sm" data-act="wd-dir" data-id="${((ui.dir|0)+1)%8}" aria-label="오른쪽으로 돌리기">⟳</button>
    </div>
    <div class="wd-mirror-anim yard-seg" role="group" aria-label="동작">
      ${WARDROBE_ANIMS.map(item=>`<button type="button" class="ds-chip" data-act="wd-anim" data-id="${item.id}" aria-pressed="${item.id===anim.id}">${item.label}</button>`).join('')}
    </div>
  </div>`;
}

function partOptions(state,part,current) {
  const rows=WARDROBE_OUTFITS.filter(item=>part!=='hat' || item.hasHat);
  const none=part==='hat' ? `<option value=""${current ? '' : ' selected'}>쓰지 않음</option>` : '';
  return none+rows.map(item=>{
    const lock=wardrobeUnlocked(state,item.id) ? '' : ' (미리보기)';
    return `<option value="${h(item.id)}"${item.id===current ? ' selected' : ''}>${h(item.name+lock)}</option>`;
  }).join('');
}

function partRow(state,look,part) {
  const id=look[part];
  const item=id ? wardrobeOutfitById.get(id) : null;
  const color=item ? (look.dye[part] || item.color[part]) : '#888888';
  const custom=Boolean(look.dye[part]);
  return `<div class="wd-part" data-part="${part}">
    <span class="wd-part-label">${WARDROBE_PART_LABEL[part]}</span>
    <select class="ds-select ds-select--sm" data-wd-part="${part}" aria-label="${WARDROBE_PART_LABEL[part]} 고르기">${partOptions(state,part,id)}</select>
    <label class="wd-color" title="원하는 색 넣기"><input type="color" data-wd-dye="${part}" value="${h(color)}"${item ? '' : ' disabled'} aria-label="${WARDROBE_PART_LABEL[part]} 색"></label>
    <input type="text" class="ds-input ds-input--sm wd-hex" data-wd-hex="${part}" value="${h(color)}" maxlength="7" spellcheck="false"${item ? '' : ' disabled'} aria-label="${WARDROBE_PART_LABEL[part]} 색 코드">
    <button type="button" class="ds-btn ds-btn--sm" data-act="wd-dye-reset" data-id="${part}"${custom ? '' : ' disabled'} title="이 옷의 원래 색으로">원래 색</button>
  </div>`;
}

function headRow(look) {
  const slot=(key,label)=>`<label class="wd-head-slot"><span>${label}</span>
      <input type="file" accept="image/png" data-wd-sheet="${key}" aria-label="${label} 시트 올리기">
      <small>${look[key] ? '올림' : '비어 있음'}</small>
      ${look[key] ? `<button type="button" class="ds-btn ds-btn--sm" data-act="wd-sheet-clear" data-id="${key}">비우기</button>` : ''}
    </label>`;
  return `<div class="wd-heads">${slot('head','머리')}${slot('backhair','뒷머리')}</div>
    <small class="wd-note">머리 · 뒷머리는 192×720 통합 시트(dir5, 맨몸 틀과 같은 칸)로 올린다. 뒷머리는 몸 뒤에 깔리고, 뒤통수를 덮는 모자를 쓰면 감춰진다.</small>`;
}

export function wardrobeView(state,ui={}) {
  if (!wardrobeOpen(state)) return `<div class="yard-room"><p class="yard-notice">녹종의 숲(1~10층)을 공략하면 의상실이 열린다.</p></div>`;
  const worn=wardrobeState(state);
  const look=wardrobeLookFrom(state,ui);
  const block=yardBlock(state);
  const locked=WARDROBE_PARTS.map(part=>look[part]).filter(id=>id && !wardrobeUnlocked(state,id));
  const wearing=worn.on && JSON.stringify(normalizeLook(worn))===JSON.stringify(look);
  const hatItem=look.hat ? wardrobeOutfitById.get(look.hat) : null;
  const topItem=wardrobeOutfitById.get(look.top);
  const wearReason=block || (locked.length ? `「${wardrobeOutfitById.get(locked[0]).name}」은 아직 지을 수 없는 옷이라 거울로만 볼 수 있다.` : '');
  const unlockedCount=WARDROBE_OUTFITS.filter(item=>wardrobeUnlocked(state,item.id)).length;
  return `<div class="yard-room yard-wardrobe wd-root">
    <div class="yard-status">
      <span class="yard-chip" data-tone="${worn.on ? 'point' : ''}">${worn.on ? '의상실 차림을 입는 중' : '프로필 스프라이트로 다니는 중'}</span>
      <span class="yard-chip">옷장 ${unlockedCount} / ${WARDROBE_OUTFITS.length}벌</span>
      <span class="yard-status-gap"></span><span class="yard-status-muted">마네킹 · 동료 장비 · 재봉은 다음 단계에서 열린다</span>
    </div>
    <div class="yard-pane is-pet-layout is-kitchen-layout">
      ${block ? `<p class="yard-notice" data-kind="blocked">${h(block)}</p>` : ''}
      <div class="yard-pet-left">
        <section class="cat-nest yard-field yard-lab-scene kx-scene wd-scene" aria-label="의상실">
          <div class="cat-nest-scroll"><div class="cat-nest-stage" style="background-image:url('${WARDROBE_ART}map.png')">
            <span class="cat-nest-note" aria-hidden="true">전신 거울 앞에서 차림을 고른다</span>
          </div></div>
        </section>
      </div>
      <div class="yard-pet-right">
        <section class="yard-bench kx-hero wd-hero" data-surface="parchment" aria-label="전신 거울">
          ${mirror(look,ui)}
          <div class="wd-hero-info">
            <strong class="wd-hero-title">${h(topItem?.name || '')}${hatItem && hatItem.id!==topItem?.id ? ' · '+h(hatItem.name)+' 모자' : ''}</strong>
            <p class="wd-hero-note">${h(topItem?.note || '')}</p>
            ${topItem?.climate ? `<span class="yard-chip" data-tone="point">${h(topItem.climate)} (효과는 재봉 단계에서)</span>` : ''}
            <div class="wd-hero-actions">
              <button type="button" class="ds-btn ds-btn--primary" data-act="wd-wear"${wearing || wearReason ? ' disabled' : ''}${wearReason ? ` title="${h(wearReason)}"` : ''}>${wearing ? '입고 있는 차림' : '이 차림으로 입기'}</button>
              <button type="button" class="ds-btn" data-act="wd-off"${worn.on && !block ? '' : ' disabled'}>의상실 차림 벗기</button>
            </div>
            ${wearReason && !wearing ? `<small class="wd-note">${h(wearReason)}</small>` : ''}
          </div>
        </section>
        <section class="yard-pet-subpanel kx-subpanel wd-closet" aria-label="옷장">
          <div class="wd-parts">${WARDROBE_PARTS.map(part=>partRow(state,look,part)).join('')}</div>
          ${hatItem ? `<label class="yard-home-check"><input type="checkbox" class="ds-checkbox-native ds-checkbox--sm" data-wd-hatoff${look.hatOff ? ' checked' : ''}><span>모자 벗기 (효과는 그대로)</span></label>` : ''}
          ${headRow(look)}
          <div class="wd-sets">
            <span class="wd-part-label">한 벌로 고르기</span>
            <div class="wd-set-list">${WARDROBE_OUTFITS.map(item=>`<button type="button" class="ds-chip" data-act="wd-set" data-id="${h(item.id)}" aria-pressed="${look.top===item.id && look.bottom===item.id}">${h(item.name)}${wardrobeUnlocked(state,item.id) ? '' : ' (미리보기)'}</button>`).join('')}</div>
          </div>
        </section>
      </div>
    </div>
  </div>`;
}
