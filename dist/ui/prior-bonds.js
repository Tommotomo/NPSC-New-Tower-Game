import {castCanon} from '../game/cast-canon-data.js';
import {BOND_STORY_LIMIT} from '../game/prior-bonds.js';
import {extraNpcPortrait,localNpcPortrait,npcPortraitUrl} from '../game/portraits.js';
import {escapeHTML as h} from './shared.js';

const names=castCanon.map(({name})=>name).sort((a,b)=>a.localeCompare(b,'ko'));
const suggestions=['소꿉친구','오랜 동료','존경하는 상관','아는 사이','친구','절친','연인','약혼자','부부','가족','스승','제자','라이벌'];
const portrait=name=>localNpcPortrait(npcPortraitUrl(name),{size:'s'}) || extraNpcPortrait('s');

function bondRow(bond,rows,playerName) {
  const choices=names.map(name=>{
    const chosen=name===bond.person;
    const taken=!chosen && (name===playerName || rows.some(row=>row.person===name));
    return '<option'+(chosen?' selected':'')+(taken?' disabled':'')+'>'+h(name)+'</option>';
  }).join('');
  return `<fieldset class="prior-bond" data-prior-bond>
    <legend>사전 인연</legend>
    <div class="prior-bond-head">
      <img width="48" height="48" alt="" data-bond-portrait src="${h(portrait(bond.person))}">
      <label class="player-question"><span>고정 인물</span><select data-bond-person aria-label="고정 인물" required>
        <option value="">인물 선택</option>${choices}</select></label>
      <button type="button" class="ds-btn ds-btn--secondary ds-btn--sm" data-act="remove-prior-bond" aria-label="${h(bond.person || '')} 인연 삭제">삭제</button>
    </div>
    <div class="prior-bond-values">
      <label class="player-question"><span>기존 관계</span><input class="ds-input ds-input--sm" data-bond-relation list="prior-bond-types" maxlength="30" required placeholder="소꿉친구" value="${h(bond.relation || '')}"></label>
      <label class="player-question"><span>시작 신뢰 (0~100)</span><input class="ds-input ds-input--sm" data-bond-trust type="number" inputmode="numeric" min="0" max="100" step="1" placeholder="기본값" value="${h(bond.trust ?? '')}"></label>
    </div>
    <label class="player-question"><span>함께한 사연</span><textarea class="ds-textarea" data-bond-story rows="3" maxlength="${BOND_STORY_LIMIT}" placeholder="둘만 아는 추억이나 약속을 적어 줘.">${h(bond.story || '')}</textarea></label>
  </fieldset>`;
}

export function bondFields(player,editing) {
  const rows=player.priorBonds || [];
  return `<div class="prior-bonds" data-prior-bonds>
    ${editing ? '<strong>사전 인연</strong>' : ''}
    <p>탑에 오르기 전부터 알던 사람은 다시 만났을 때 함께한 일을 기억해.</p>
    <div data-bond-list>${rows.map(row=>bondRow(row,rows,player.name)).join('')}</div>
    <datalist id="prior-bond-types">${suggestions.map(value=>'<option value="'+value+'"></option>').join('')}</datalist>
    <button type="button" data-act="add-prior-bond" class="ds-btn ds-btn--secondary ds-btn--sm"${rows.length>=names.length?' disabled':''}>＋ 인연 추가</button>
    <p>${editing ? '신뢰를 비워 두면 기존 기록을 따라가. 현재 신뢰는 /신뢰 남라온 +10처럼 조정할 수 있어.' : '시작 신뢰를 비우면 기본 수치를 사용해.'}</p>
  </div>`;
}

export function bondDraft(form) {
  return Array.from(form.querySelectorAll?.('[data-prior-bond]') || [],row=>{
    const trust=row.querySelector('[data-bond-trust]').value;
    return {person:row.querySelector('[data-bond-person]').value,relation:row.querySelector('[data-bond-relation]').value,
      trust:trust==='' ? null : Number(trust),story:row.querySelector('[data-bond-story]').value};
  });
}

export function refreshBonds(form) {
  const section=form.querySelector('[data-prior-bonds]');
  if (!section) return;
  const picks=[...section.querySelectorAll('[data-bond-person]')];
  const taken=new Set([form.elements.namedItem('name').value.trim(),...picks.map(el=>el.value)].filter(Boolean));
  for (const pick of picks) {
    const row=pick.closest('[data-prior-bond]');
    for (const opt of pick.options) opt.disabled=opt.value!==pick.value && taken.has(opt.value);
    pick.setCustomValidity(pick.value && pick.value===form.elements.namedItem('name').value.trim() ? '등반자와 다른 인물을 선택해 줘.' : '');
    const img=row.querySelector('[data-bond-portrait]');
    if (img.getAttribute('src')!==portrait(pick.value)) img.src=portrait(pick.value);
    row.querySelector('[data-act="remove-prior-bond"]').setAttribute('aria-label',(pick.value || '이')+' 인연 삭제');
  }
  section.querySelector('[data-act="add-prior-bond"]').disabled=picks.length>=names.length || names.every(name=>taken.has(name));
}

export function changeBondRows(form,button) {
  const section=button.closest('[data-prior-bonds]');
  const list=section.querySelector('[data-bond-list]');
  if (button.dataset.act==='add-prior-bond') {
    list.insertAdjacentHTML('beforeend',bondRow({},bondDraft(form),form.elements.namedItem('name').value.trim()));
    list.lastElementChild.querySelector('select').focus();
  } else {
    const row=button.closest('[data-prior-bond]');
    const next=row.nextElementSibling || row.previousElementSibling;
    row.remove();
    (next?.querySelector('select') || section.querySelector('[data-act="add-prior-bond"]')).focus();
  }
  refreshBonds(form);
}
