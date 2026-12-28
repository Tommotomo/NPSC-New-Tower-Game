// 경량 동물 스프라이트·아이콘 및 안채/뒤뜰 상단 배지 헬퍼.
// 무거운 동물 방/뒤뜰 창 렌더러(cats.js · yard.js)를 초기 번들에서 지연 로딩할 수 있도록 분리했다.
import {escapeHTML as h} from './shared.js';
import {activeCat, catNestState, SPECIES, talentLeft, talentLimit} from '../game/cats.js';
import {gardenReadyCount, labReadyCount, yardOpen} from '../game/yard.js';
import {ranchReadyCount} from '../game/ranch.js';
import {gateBadgeCount} from '../game/gate-notes.js';
import {kitchenReadyCount} from '../game/kitchen.js';
import {wardrobeReadyCount} from '../game/wardrobe-sew.js';

const SHEET_PATH = new URL('../assets/animals/', import.meta.url).href;

// 방향 0 아래 · 1 왼아래 · 2 왼쪽 · 3 왼위 · 4 위 · 5 오른위 · 6 오른쪽 · 7 오른아래 — 시트에 맞춰 네 방향으로 접는다.
const facing = dir => ['down', 'left', 'left', 'left', 'up', 'right', 'right', 'right'][((dir % 8) + 8) % 8];
const WALK_ROW = {down: 0, right: 1, up: 2, left: 3};

export function animalPose(sheet, pose = 'sit', dir = 0) {
  const dog = String(sheet).startsWith('dog/'), face = facing(dir), side = face === 'left' || face === 'right';
  const flip = side && face === 'left';
  const pick = (row, col = 0, frames = 1, mirror = flip) => ({row, col, frames, flip: mirror});
  switch (pose) {
    case 'walk': return pick(WALK_ROW[face], 0, 4, false);
    case 'stand': return pick(WALK_ROW[face], 0, 1, false);
    case 'look': return dog ? (side ? pick(6, 0, 3) : pick(4, 3)) : pick(5, 0, 4, false);
    case 'crouch': return dog ? pick(5, 1, 1, face === 'left') : pick(6, 1, 1, face === 'left');
    case 'pounce': return dog ? pick(8, 0, 3, face === 'left') : pick(face === 'left' ? 3 : 1, 0, 4, false);
    case 'sleep': return pick(7, 0, 2, face === 'left');
    case 'lie': return dog ? pick(7, 0, 1, face === 'left') : pick(6, 3, 1, face === 'left');
    default: return side ? (dog ? pick(6, 0) : pick(7, 2)) : pick(4, 3, 1, false);
  }
}

function poseStyle(sheet, pose, dir) {
  const p = animalPose(sheet, pose, dir);
  const rows = String(sheet).startsWith('dog/') ? SPECIES.dog.rows : SPECIES.cat.rows;
  return {p, vars: {'--cat-row': p.row, '--cat-col': p.col, '--cat-frames': p.frames, '--cat-rows': rows}};
}

export function catSprite(sheet, {size = 32, pose = 'sit', dir = 0, className = '', label = ''} = {}) {
  const {p, vars} = poseStyle(sheet, pose, dir);
  const role = label ? ` role="img" aria-label="${h(label)}"` : ' aria-hidden="true"';
  const style = Object.entries(vars).map(([k, v]) => k + ':' + v).join(';');
  return `<span class="cat-sprite is-${h(pose)}${p.frames > 1 ? ' is-anim' : ''}${p.flip ? ' is-flip' : ''}${className ? ' ' + h(className) : ''}" data-sheet="${h(sheet)}"${role} style="--cat-size:${size}px;${style};--cat-sheet:url('${SHEET_PATH}${h(sheet)}.png')"></span>`;
}

export function animalIcon(sheet, {size = 16, className = '', label = ''} = {}) {
  const role = label ? ` role="img" aria-label="${h(label)}"` : ' aria-hidden="true"';
  return `<span class="cat-sprite is-icon${className ? ' ' + h(className) : ''}" data-sheet="${h(sheet)}"${role} style="--cat-size:${size}px;--cat-sheet:url('${SHEET_PATH}${h(sheet)}Icon.png')"></span>`;
}

export function setAnimalPose(sprite, pose, dir) {
  if (!sprite) return;
  const sheet = sprite.dataset.sheet || '';
  const {p, vars} = poseStyle(sheet, pose, dir);
  for (const [k, v] of Object.entries(vars)) sprite.style.setProperty(k, String(v));
  const keep = [...sprite.classList].filter(name => !/^is-(?:sit|stand|walk|look|crouch|pounce|sleep|lie|anim|flip)$/u.test(name));
  sprite.className = [...keep, 'is-' + pose, ...(p.frames > 1 ? ['is-anim'] : []), ...(p.flip ? ['is-flip'] : [])].join(' ');
}

export function setAnimalSheet(sprite, sheet) {
  sprite.dataset.sheet = sheet;
  sprite.style.setProperty('--cat-sheet', `url('${SHEET_PATH}${sheet}.png')`);
}

// 상단 메뉴 배지: 오늘 쓸 수 있는 재주가 남아 있으면 남은 횟수.
export function catNavBadge(state) {
  const cat = activeCat(state);
  if (!cat || talentLimit(state, cat.id) === null) return '';
  const left = talentLeft(state, cat.id);
  return left > 0 ? `<span class="top-sup-badge dossier-mono" data-game-number="yard:talent" data-game-value="${left}" data-game-pad="2" data-d3-track="talent" data-d3-kind="roll" data-d3-value="${left}" aria-label="오늘 남은 재주 ${left}회"><span data-number-visual>${String(left).padStart(2, '0')}</span></span>` : '';
}

export function catNavVisible(state) {
  return catNestState(state).open;
}

// 상단 메뉴 배지: 뒤뜰(텃밭·목장·평상)에서 마무리할 일 수.
export function yardNavBadge(state) {
  const ready = yardOpen(state) ? gardenReadyCount(state) + ranchReadyCount(state) + gateBadgeCount(state) : 0;
  return ready ? `<span class="top-sup-badge dossier-mono" data-game-number="yard:count" data-game-value="${ready}" data-game-pad="2" data-d3-track="yard" data-d3-kind="roll" data-d3-value="${ready}" aria-label="뒤뜰에서 마무리할 일 ${ready}개"><span data-number-visual>${String(ready).padStart(2, '0')}</span></span>` : '';
}

// 상단 메뉴 배지: 안채(주방·연구실·의상실)에서 마무리할 일 수.
export function houseNavBadge(state) {
  const open = yardOpen(state);
  const ready = labReadyCount(state) + (open ? kitchenReadyCount(state) + wardrobeReadyCount(state) : 0);
  return ready ? `<span class="top-sup-badge dossier-mono" data-game-number="house:count" data-game-value="${ready}" data-game-pad="2" data-d3-track="house" data-d3-kind="roll" data-d3-value="${ready}" aria-label="안채에서 마무리할 일 ${ready}개"><span data-number-visual>${String(ready).padStart(2, '0')}</span></span>` : '';
}
