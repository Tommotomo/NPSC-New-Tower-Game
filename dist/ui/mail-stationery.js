import {dsIcon, escapeHTML as h} from './shared.js';
import {CONTINENTS, continentOf} from '../game/continents-data.js';
import {placeById} from '../game/data.js';
import {canaanUnlocked} from '../game/canaan.js';
import {MAIL_STATIONERY_FEE, mailStationeryId} from '../game/mail.js';
import {MAIL_STATIONERY as papers} from '../game/mail-stationery-data.js';

const groups = Object.values(CONTINENTS).map(({id, name}) => ({
  name, ids: Object.keys(papers).filter(town => continentOf(town) === id),
})).filter(group => group.ids.length);

function paperLabels(id, state) {
  if (id === 'plain') return {short:'일반 무지', full:'일반 무지 · 추가 비용 없음'};
  // 초대 전에는 접힌 버튼과 펼친 목록 모두 비밀 거점의 이름을 숨긴다.
  const hidden = id === 'promisehold' && !canaanUnlocked(state);
  const name = hidden ? '녹금빛 유리창' : placeById[id].name;
  const title = hidden ? name : `${name} · ${papers[id].motif}`;
  const fee = `+${MAIL_STATIONERY_FEE}닢`;
  return {short:`${name} ${fee}`, full:`${title} (${fee})`};
}

export function stationeryPicker(value, state) {
  const selected = mailStationeryId(value);
  const option = id => {
    const {short, full} = paperLabels(id, state);
    return `<option value="${id}" data-short-label="${h(short)}"${id === selected ? ' selected' : ''}>${h(full)}</option>`;
  };
  const step = (dir, label) => `<button type="button" class="cb-paper-step" data-act="mail-paper-step" data-id="${dir}" aria-label="${label}">${dsIcon('chevron-' + dir, {size:'sm'})}</button>`;
  return `<div class="cb-paper-picker">
    <label for="mail-stationery">편지지</label>
    ${step('left', '이전 편지지')}
    <select id="mail-stationery" class="ds-select ds-select--sm" data-mail-field="stationery" aria-label="편지지 선택">
      ${option('plain')}${groups.map(({name, ids}) => `<optgroup label="${h(name)} · 고급 편지지">${ids.map(option).join('')}</optgroup>`).join('')}
    </select>
    ${step('right', '다음 편지지')}
  </div>`;
}

// 읽을 때는 한 장의 종이 전체를 물들이고, 쓸 때는 편집 영역에만 미리 보여 준다.
export function stationerySurface(value) {
  const id = mailStationeryId(value);
  const sheet = papers[id];
  return sheet ? ` data-letter-paper="${id}" style="--paper:${sheet.base};--wash:${sheet.ink}"` : '';
}

export function stationeryPrint(value) {
  const id = mailStationeryId(value);
  const sheet = papers[id];
  if (!sheet) return '<div class="cb-paper-print" data-stationery="plain" aria-hidden="true"></div>';
  const fit = sheet.fit === 'full' ? ' data-fit="full"' : '';
  const art = `<img class="cb-paper-art"${fit} src="./assets/mail/stationery/${id}.webp" alt="" draggable="false">`;
  return `<div class="cb-paper-print" data-stationery="${id}" style="--paper:${sheet.base}" role="img" aria-label="${h(sheet.motif)} 편지지">${art}</div>`;
}
