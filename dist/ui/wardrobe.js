// 안채 「의상실」 화면: 왼쪽 552×336 맵, 오른쪽 세 갈피(옷장 · 거울 / 마네킹 / 동료 장비).
// 거울의 차림(ui.look)은 화면 상태다. 「이 차림으로 입기」를 눌러야 저장 상태에 들어간다.
// ui.sub = 'mirror' | 'mannequin' | 'crew' | 'sew', ui.mannequin = 고른 마네킹 번호.
import {escapeHTML as h} from './shared.js';
import {WARDROBE_ART,WARDROBE_OUTFITS,WARDROBE_PARTS,WARDROBE_PART_LABEL,wardrobeHasArt,wardrobeOutfitById} from '../game/wardrobe-data.js';
// 거울 · 옷장에서 고를 수 있는 옷: 부위 시트(그림)가 있는 옷만.
const MIRROR_OUTFITS = WARDROBE_OUTFITS.filter(wardrobeHasArt);
import {normalizeLook,wardrobeOpen,wardrobeState,wardrobeUnlocked} from '../game/wardrobe.js';
import {yardBlock} from '../game/yard.js';
import {lookSheetUrl} from './wardrobe-render.js';
import {WARDROBE_EMPTY_PIECES,WARDROBE_LINK_LOOK_AT,WARDROBE_MANNEQUIN_MAX,WARDROBE_MANNEQUIN_NAME_MAX,WARDROBE_MANNEQUIN_X} from '../game/wardrobe-data.js';
import {companionGearTable,linkLookOpen,mannequinCount,mannequinPreview,mannequins,wardrobeCollected} from '../game/wardrobe-gear.js';
import {yardUpgradeCards} from './yard-upgrades.js';
import {WARDROBE_TITLE,wardrobeCodex} from '../game/wardrobe-sew.js';
import {formatCompactMoney} from './money.js';
import {resolveItemIcon} from '../game/icon-db.js';
import {findFixedItem} from '../game/field-kit.js';

// 마네킹에 걸린 장비를 몸통 위 작은 아이콘으로 보여 준다(방어구 · 무기 · 액세서리 순, 최대 셋).
const gearIcons = m=>['armor','weapon','accessory'].map(slot=>m?.slots?.[slot]).filter(Boolean).slice(0,3)
  .map((id,i)=>`<img class="wd-dummy-gear" src="${h(resolveItemIcon(findFixedItem(id) || {id}))}" style="top:${4+i*17}px" width="16" height="16" alt="" draggable="false">`).join('');
import {YARD_SHEET_DIR,yardSheetOf} from './yard-sheets.js';

export const WARDROBE_SUBS = Object.freeze([{id:'mirror',label:'옷장 · 거울'},{id:'mannequin',label:'마네킹'},{id:'crew',label:'동료 장비'},{id:'sew',label:'재봉 · 도감'}]);
const subOf = ui=>WARDROBE_SUBS.some(item=>item.id===ui?.sub) ? ui.sub : 'mirror';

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
  const rows=MIRROR_OUTFITS.filter(item=>part!=='hat' || item.hasHat);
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

function scene(state,sub,ui) {
  const count=mannequinCount(state);
  const list=mannequins(state);
  const pick=Math.min(Math.max(0,ui.mannequin|0),count-1);
  const pieces=WARDROBE_EMPTY_PIECES.filter(piece=>piece.slot>=count)
    .map(piece=>`<span class="wd-empty-slot" style="left:${piece.x}px;top:${piece.y}px;width:${piece.w}px;height:${piece.h}px;background-image:url('${WARDROBE_ART}${piece.file}')" aria-hidden="true"></span>`).join('');
  const dummies=WARDROBE_MANNEQUIN_X.slice(0,count).map((x,i)=>{
    const m=list[i];
    const on=sub==='mannequin' && i===pick;
    return `<button type="button" class="wd-dummy${on ? ' is-active' : ''}${m ? ' is-filled' : ''}" data-act="wd-mannequin" data-id="${i}" style="left:${x-17}px;top:28px" aria-pressed="${on}" title="마네킹 ${i+1}${m ? ' · '+h(m.name) : ' · 비어 있음'}">
      ${gearIcons(m)}
      <span class="wd-dummy-tag">${i+1}</span>
    </button>`;
  }).join('');
  const crew=companionGearTable(state);
  const filled=list.filter(Boolean).length;
  const spot=(id,label,line,style,tone='')=>`<button type="button" class="kx-spot wd-spot${sub===id ? ' is-active' : ''}" data-act="wd-sub" data-id="${id}" style="${style}" title="${h(label)}">
      <span class="kx-floor"${tone ? ` data-tone="${tone}"` : ''}><b>${h(label)}</b><small>${h(line)}</small></span>
    </button>`;
  return `<section class="cat-nest yard-field yard-lab-scene kx-scene wd-scene" aria-label="의상실">
    <div class="cat-nest-scroll"><div class="cat-nest-stage" style="background-image:url('${WARDROBE_ART}map.png')">
      ${pieces}
      ${wardrobeCollected(state)>=WARDROBE_OUTFITS.length ? '<span class="wd-gold-mirror" aria-hidden="true" title="도감 완성 · 금빛 전신 거울"></span>' : ''}
      ${spot('mirror','옷장 · 거울',wardrobeState(state).on ? '의상실 차림' : '프로필 차림','left:14px;top:24px;width:178px;height:84px')}
      ${spot('crew','동료 장비',crew.rows.length ? `${crew.rows.length}명${crew.idleCount ? ' · 회수 '+crew.idleCount : ''}` : '맡긴 장비 없음','left:326px;top:172px;width:134px;height:84px',crew.idleCount ? 'on' : '')}
      ${sewSpot(state,sub)}
      <div class="wd-dummies">${dummies}</div>
      <span class="wd-dummy-floor kx-floor"${sub==='mannequin' ? ' data-tone="on"' : ''} style="left:300px;top:110px"><b>마네킹</b><small>${filled} / ${count}기</small></span>
      <span class="cat-nest-note" aria-hidden="true">구역을 눌러 이동</span>
    </div></div>
  </section>`;
}

const span = minutes=>{
  const m=Math.max(0,Math.round(minutes));
  const d=Math.floor(m/1440), hh=Math.floor(m%1440/60), mm=m%60;
  return d ? `${d}일 ${hh}시간` : hh ? `${hh}시간${mm ? ' '+mm+'분' : ''}` : `${mm}분`;
};

function sewSpot(state,sub) {
  const codex=wardrobeCodex(state);
  const line=!codex.open ? '15층에서 열림' : codex.job ? (codex.job.done ? '다 됨!' : span(codex.job.left)+' 남음') : `도감 ${codex.count}/${codex.total}`;
  const tone=codex.job?.done ? 'on' : '';
  return `<button type="button" class="kx-spot wd-spot${sub==='sew' ? ' is-active' : ''}" data-act="wd-sub" data-id="sew" style="left:92px;top:170px;width:166px;height:86px" title="재봉 · 도감">
      <span class="kx-floor"${tone ? ` data-tone="${tone}"` : ''}><b>재봉 · 도감</b><small>${h(line)}</small></span>
    </button>`;
}

function sewPanel(state,block) {
  const codex=wardrobeCodex(state);
  const job=codex.job;
  const off=block ? ` disabled title="${h(block)}"` : '';
  const bench=!codex.open
    ? `<p class="wd-note">${h(codex.block)}</p>`
    : job
      ? `<div class="wd-sew-job${job.done ? ' is-done' : ''}">
          <b>${h(job.outfit.name)}</b>
          <span class="kx-bar"><i style="width:${Math.round(job.progress*100)}%"></i></span>
          <small>${job.done ? '다 지었다! 받아서 옷장에 건다.' : h(span(job.left))+' 남음'}</small>
          <div class="wd-hero-actions">
            ${job.done ? `<button type="button" class="ds-btn ds-btn--primary" data-act="wd-sew-claim"${off}>받기</button>` : `<button type="button" class="ds-btn" data-act="wd-sew-cancel"${off} title="재료와 동화를 돌려받는다">내리기</button>`}
          </div>
        </div>`
      : '<p class="wd-note">재봉틀이 비어 있다. 아래 도안에서 지을 옷을 고른다. 한 번 지은 옷은 영구히 옷장에 남는다.</p>';
  const cards=codex.rows.map(row=>{
    const item=row.item;
    const r=row.recipe;
    const mats=r ? `<ul class="wd-sew-mats">${r.mats.map(spec=>`<li class="${spec.ok ? 'is-ok' : 'is-short'}">${h(spec.label)} <span class="dossier-mono">${spec.owned}/${spec.qty}</span></li>`).join('')}<li><span class="dossier-mono">${h(formatCompactMoney(r.coins))} · ${h(span(r.minutes))}</span></li></ul>` : '';
    const act=row.owned ? '<span class="ds-badge ds-badge--status dossier-mono" data-tone="success">✓ 옷장</span>'
      : row.sewing ? '<span class="ds-badge ds-badge--status dossier-mono" data-tone="accent">재봉 중</span>'
      : row.art===false ? '<span class="ds-badge ds-badge--status dossier-mono">그림 준비 중</span>'
      : row.buy ? `<button type="button" class="ds-btn ds-btn--sm${row.buy.can ? ' ds-btn--primary' : ''}" data-act="wd-pattern" data-id="${h(item.id)}"${row.buy.can ? '' : ` disabled title="${h(row.buy.reason)}"`}>도안 ${h(formatCompactMoney(row.buy.price))}</button>`
      : r ? `<button type="button" class="ds-btn ds-btn--sm ${row.canSew ? 'ds-btn--primary' : ''}" data-act="wd-sew-start" data-id="${h(item.id)}"${row.canSew ? '' : ` disabled title="${h(row.reason)}"`}>짓기</button>`
      : '<span class="ds-badge ds-badge--status dossier-mono">미보유</span>';
    return `<li class="wd-sew-card${row.owned ? ' is-owned' : ''}">
      <div class="wd-sew-top"><b>${h(item.name)}</b>${act}</div>
      <small class="wd-sew-how">${h(row.how)}</small>
      ${item.climate ? `<small class="wd-sew-effect">효과 · ${h(item.climate)}</small>` : ''}
      ${!row.owned && !row.sewing ? mats : ''}
      ${!row.owned && r && row.reason ? `<small class="wd-note">${h(row.reason)}</small>` : ''}
    </li>`;
  }).join('');
  const titled=state?.player?.sheet?.title===WARDROBE_TITLE;
  const titleBtn=m=>m.at===13 && m.reached ? `<button type="button" class="ds-btn ds-btn--sm" data-act="wd-title"${titled ? ' disabled' : ''}>${titled ? '칭호 다는 중' : '칭호로 달기'}</button>` : '';
  const miles=codex.milestones.map(m=>`<li class="wd-mile${m.reached ? ' is-reached' : ''}"><span class="dossier-mono">${m.at}벌</span><b>${h(m.label)}</b><small>${h(m.text)}</small>${titleBtn(m)}</li>`).join('');
  return `<section class="yard-bench kx-hero wd-sew" data-surface="parchment" aria-label="재봉 작업대">
      <h3 class="yard-head">재봉 작업대 ${codex.steam ? '<span class="yard-chip" data-tone="point">증기 다림질 −25%</span>' : ''}</h3>
      ${bench}
      <h3 class="yard-head">의상 도감 <span class="yard-chip">${codex.count} / ${codex.total}벌</span></h3>
      <ol class="wd-miles">${miles}</ol>
      <ul class="wd-sew-list">${cards}</ul>
    </section>`;
}

function subTabs(sub) {
  return `<div class="yard-seg wd-subs" role="group" aria-label="의상실 갈피">${WARDROBE_SUBS.map(item=>`<button type="button" class="ds-chip" data-act="wd-sub" data-id="${item.id}" data-wd-sub="${item.id}" aria-pressed="${item.id===sub}">${h(item.label)}</button>`).join('')}</div>`;
}

function mirrorPanel(state,ui,block) {
  const worn=wardrobeState(state);
  const look=wardrobeLookFrom(state,ui);
  const locked=WARDROBE_PARTS.map(part=>look[part]).filter(id=>id && !wardrobeUnlocked(state,id));
  const wearing=worn.on && JSON.stringify(normalizeLook(worn))===JSON.stringify(look);
  const hatItem=look.hat ? wardrobeOutfitById.get(look.hat) : null;
  const topItem=wardrobeOutfitById.get(look.top);
  const wearReason=block || (locked.length ? `「${wardrobeOutfitById.get(locked[0]).name}」은 아직 지을 수 없는 옷이라 거울로만 볼 수 있다.` : '');
  return `<section class="yard-bench kx-hero wd-hero" data-surface="parchment" aria-label="전신 거울">
      ${mirror(look,ui)}
      <div class="wd-hero-info">
        <strong class="wd-hero-title">${h(topItem?.name || '')}${hatItem && hatItem.id!==topItem?.id ? ' · '+h(hatItem.name)+' 모자' : ''}</strong>
        <p class="wd-hero-note">${h(topItem?.note || '')}</p>
        ${topItem?.climate ? `<span class="yard-chip" data-tone="point">${h(topItem.climate)}</span>` : ''}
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
        <div class="wd-set-list">${MIRROR_OUTFITS.map(item=>`<button type="button" class="ds-chip" data-act="wd-set" data-id="${h(item.id)}" aria-pressed="${look.top===item.id && look.bottom===item.id}">${h(item.name)}${wardrobeUnlocked(state,item.id) ? '' : ' (미리보기)'}</button>`).join('')}</div>
      </div>
    </section>`;
}

const STATUS = {
  same:['그대로',''],worn:['바꿔 낌','success'],cleared:['비움',''],reclaimed:['회수해서 낌','accent'],
  missing:['가방에 없음 · 기존 유지','danger'],busy:['동료 착용 중','warning'],unrecorded:['기록 안 함',''],
};
const lookLabel = look=>{
  if (!look) return '';
  const top=wardrobeOutfitById.get(look.top)?.name || '';
  const hat=look.hat && !look.hatOff ? wardrobeOutfitById.get(look.hat)?.name : '';
  return top+(hat && look.hat!==look.top ? ' · '+hat+' 모자' : '');
};

function mannequinPanel(state,ui,block) {
  const count=mannequinCount(state);
  const list=mannequins(state);
  const pick=Math.min(Math.max(0,ui.mannequin|0),count-1);
  const off=block ? ` disabled title="${h(block)}"` : '';
  const cards=list.map((m,i)=>`<button type="button" class="wd-mq-card${i===pick ? ' is-active' : ''}${m ? '' : ' is-empty'}" data-act="wd-mannequin" data-id="${i}" aria-pressed="${i===pick}">
      <span class="wd-mq-no dossier-mono">${i+1}</span>
      <span class="wd-mq-name"><b>${h(m?.name || '비어 있음')}</b><small>${m ? `장비 ${Object.values(m.slots).filter(Boolean).length}점${m.look ? ' · 차림 연결' : ''}` : '지금 장비를 걸어 둔다'}</small></span>
    </button>`).join('');
  const p=mannequinPreview(state,pick);
  const m=list[pick];
  let detail;
  if (p.empty) {
    detail=`<p class="wd-note">비어 있는 마네킹이다. 지금 낀 무기 · 방어구 · 액세서리 · 마력석 두 점을 그대로 기억해 두었다가 한 번에 갈아입을 수 있다. 장비를 따로 보관하지는 않는다.</p>
      <div class="wd-hero-actions">
        <button type="button" class="ds-btn ds-btn--primary" data-act="wd-mq-record" data-id="${pick}"${off}>지금 장비 걸기</button>
      </div>`;
  } else {
    const rows=p.slots.map(slot=>{
      const [label,tone]=STATUS[slot.status] || STATUS.same;
      const now=slot.currentName && slot.currentName!==slot.name ? `<small class="wd-mq-now">지금: ${h(slot.currentName)}</small>` : '';
      return `<li class="wd-mq-slot">
        <span class="wd-part-label">${h(slot.label)}</span>
        <span class="wd-mq-item">${slot.recorded ? (slot.id ? h(slot.name) : '<em>비움</em>') : '<em>기록 안 함</em>'}${now}</span>
        <span class="ds-badge ds-badge--status dossier-mono"${tone ? ` data-tone="${tone}"` : ''}>${h(slot.status==='busy' && slot.holder ? slot.holder+' 착용 중' : label)}</span>
      </li>`;
    }).join('');
    const stats=p.stats.filter(row=>row.delta).map(row=>`<span class="ds-badge ds-badge--status dossier-mono" data-tone="${row.delta>0 ? 'success' : 'danger'}">${h(row.label)} ${row.delta>0 ? '+' : ''}${row.delta}</span>`).join('') || '<span class="yard-status-muted">능력치 변화 없음</span>';
    const linkOpen=linkLookOpen(state);
    const lookLine=m.look
      ? `<span class="yard-chip">연결 차림 · ${h(lookLabel(m.look))}</span>${linkOpen ? '' : `<small class="wd-note">옷을 ${WARDROBE_LINK_LOOK_AT}벌 모으면 갈아입을 때 이 차림도 함께 입는다 (지금 ${wardrobeCollected(state)}벌).</small>`}
         <button type="button" class="ds-btn ds-btn--sm" data-act="wd-mq-unlook" data-id="${pick}"${off}>차림 연결 떼기</button>`
      : '';
    detail=`<ul class="wd-mq-slots">${rows}</ul>
      <div class="wd-mq-stats" aria-label="지금 장비와 비교한 능력치">${stats}</div>
      ${lookLine ? `<div class="wd-mq-look">${lookLine}</div>` : ''}
      <div class="wd-hero-actions">
        <button type="button" class="ds-btn ds-btn--primary" data-act="wd-mq-apply" data-id="${pick}"${off}>이 장비로 갈아입기</button>
        ${p.busy ? `<button type="button" class="ds-btn" data-act="wd-mq-apply-reclaim" data-id="${pick}"${off} title="동료가 끼고 있는 장비를 빼서 입는다">회수 후 갈아입기</button>` : ''}
      </div>
      <div class="wd-mq-tools">
        <button type="button" class="ds-btn ds-btn--sm" data-act="wd-mq-record" data-id="${pick}"${off} title="지금 장비로 덮어쓴다">지금 장비로 다시 걸기</button>
        <button type="button" class="ds-btn ds-btn--sm" data-act="wd-mq-record-look" data-id="${pick}"${off || (wardrobeState(state).on ? '' : ' disabled title="의상실 차림을 입고 있을 때 함께 기억할 수 있다"')}>지금 장비 + 차림 걸기</button>
        <label class="wd-mq-rename"><input type="text" class="ds-input ds-input--sm" data-wd-mq-name="${pick}" value="${h(m.name)}" maxlength="${WARDROBE_MANNEQUIN_NAME_MAX}" aria-label="마네킹 이름"${block ? ' disabled' : ''}></label>
        <button type="button" class="ds-btn ds-btn--sm" data-act="wd-mq-clear" data-id="${pick}"${off}>비우기</button>
      </div>`;
  }
  const upg=yardUpgradeCards(state,'wardrobe');
  return `<section class="yard-bench kx-hero wd-mq" data-surface="parchment" aria-label="마네킹">
      <div class="wd-mq-cards" data-count="${count}">${cards}</div>
      <div class="wd-mq-detail">
        <h3 class="yard-head">마네킹 ${pick+1}${p.empty ? '' : ' · '+h(p.name)}</h3>
        ${detail}
      </div>
    </section>
    <section class="yard-pet-subpanel kx-subpanel" aria-label="마네킹 단상 증설">
      <h3 class="yard-head">마네킹 단상 <span class="yard-chip">${count} / ${WARDROBE_MANNEQUIN_MAX}기</span></h3>
      ${upg.html}
    </section>`;
}

function miniSprite(name) {
  const sheet=yardSheetOf(name);
  if (!sheet) return '<span class="wd-crew-face is-blank" aria-hidden="true"></span>';
  return `<span class="wd-crew-face" style="background-image:url('${YARD_SHEET_DIR}${h(sheet.file)}')" aria-hidden="true"></span>`;
}

function crewPanel(state,block) {
  const table=companionGearTable(state);
  const off=block ? ` disabled title="${h(block)}"` : '';
  if (!table.rows.length) {
    return `<section class="yard-bench kx-hero wd-crew" data-surface="parchment" aria-label="동료 장비">
      <p class="wd-note">장비를 맡긴 동료도, 지금 함께 다니는 동료도 없다. 신뢰 60 이상인 고정 인물과 동행하면 여기서 한 번에 장비를 맡기고 돌려받을 수 있다.</p>
    </section>`;
  }
  const rows=table.rows.map(row=>{
    const slots=row.slots.map(slot=>{
      const opts=[`<option value=""${slot.item ? '' : ' selected'}>비움</option>`]
        .concat(slot.options.map(o=>`<option value="${h(o.id)}"${o.worn ? ' selected' : ''}${!o.worn && !row.canEquip ? ' disabled' : ''}>${h(o.name)}${o.worn ? '' : o.spare ? ` · 여분 ${o.spare}` : o.holder ? ` · ${o.holder}에게서` : ''}</option>`)).join('');
      return `<label class="wd-crew-slot"><span class="wd-part-label">${h(slot.label)}</span>
        <select class="ds-select ds-select--sm" data-wd-crew="${h(row.name)}" data-slot="${h(slot.id)}"${block || (!row.canEquip && !slot.item) ? ' disabled' : ''} aria-label="${h(row.name)} ${h(slot.label)}">${opts}</select></label>`;
    }).join('');
    const role=row.summary?.plan?.roleLabel || '';
    const plan=row.summary?.plan ? `${row.summary.plan.roleStat} · ${row.summary.plan.second}` : '';
    return `<li class="wd-crew-row${row.travelling ? ' is-travelling' : ''}">
      <div class="wd-crew-who">
        ${miniSprite(row.name)}
        <span class="wd-crew-name"><b>${h(row.name)}</b>
          <small>${row.travelling ? '<span class="yard-chip" data-tone="point">동행 중</span>' : '<span class="yard-chip">비동행</span>'} ${role ? `<span class="yard-chip">${h(role)}</span>` : ''} <span class="dossier-mono">${h(row.scoreLabel)} ${row.score}</span>${plan ? ` · ${h(plan)}` : ''}</small>
        </span>
      </div>
      <div class="wd-crew-slots">${slots}</div>
      <small class="wd-crew-sum">${h(row.summary?.statSummary || '장비 보너스 없음')}${row.summary?.effectsSummary ? ' · '+h(row.summary.effectsSummary) : ''}${!row.canEquip && row.reason ? ` · <em>${h(row.reason)}</em>` : ''}</small>
    </li>`;
  }).join('');
  return `<section class="yard-bench kx-hero wd-crew" data-surface="parchment" aria-label="동료 장비">
      <div class="kx-strip-head">
        <h3 class="yard-head">동료 장비 <span class="yard-chip">${table.rows.length}명</span></h3>
        <span class="yard-status-gap"></span>
        <button type="button" class="ds-btn ds-btn--sm" data-act="wd-crew-reclaim"${table.idleCount ? off : ' disabled title="동행하지 않는 동료가 끼고 있는 장비가 없다"'}>비동행 동료 장비 일괄 회수${table.idleCount ? ` (${table.idleCount})` : ''}</button>
      </div>
      <ul class="wd-crew-list">${rows}</ul>
      <small class="wd-note">새 장비는 동행 중이고 신뢰 60 이상인 동료에게만 맡길 수 있다. 다른 동료가 끼고 있는 장비를 고르면 그 동료에게서 빼 와서 끼운다.</small>
    </section>`;
}

export function wardrobeView(state,ui={}) {
  if (!wardrobeOpen(state)) return `<div class="yard-room"><p class="yard-notice">녹종의 숲(1~10층)을 공략하면 의상실이 열린다.</p></div>`;
  const worn=wardrobeState(state);
  const block=yardBlock(state);
  const sub=subOf(ui);
  const unlockedCount=WARDROBE_OUTFITS.filter(item=>wardrobeUnlocked(state,item.id)).length;
  const panel=sub==='mannequin' ? mannequinPanel(state,ui,block) : sub==='crew' ? crewPanel(state,block) : sub==='sew' ? sewPanel(state,block) : mirrorPanel(state,ui,block);
  return `<div class="yard-room yard-wardrobe wd-root" data-sub="${sub}">
    <div class="yard-status">
      <span class="yard-chip" data-tone="${worn.on ? 'point' : ''}">${worn.on ? '의상실 차림을 입는 중' : '프로필 스프라이트로 다니는 중'}</span>
      <span class="yard-chip">옷장 ${unlockedCount} / ${WARDROBE_OUTFITS.length}벌</span>
      <span class="yard-chip">마네킹 ${mannequins(state).filter(Boolean).length} / ${mannequinCount(state)}기</span>
      <span class="yard-status-gap"></span>
    </div>
    <div class="yard-pane is-pet-layout is-kitchen-layout">
      ${block ? `<p class="yard-notice" data-kind="blocked">${h(block)}</p>` : ''}
      <div class="yard-pet-left">${scene(state,sub,ui)}</div>
      <div class="yard-pet-right">
        ${subTabs(sub)}
        ${panel}
      </div>
    </div>
  </div>`;
}
