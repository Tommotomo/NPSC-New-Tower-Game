import {escapeHTML as h} from './shared.js';

export const KEYBOARD_SHORTCUTS = Object.freeze([
  Object.freeze({
    group: '입력 · 진행',
    items: Object.freeze([
      Object.freeze({keys: ['/'], label: '행동·대사 입력창 포커스'}),
      Object.freeze({keys: ['1', '2'], label: '행동 선택지 바로 고르기'}),
      Object.freeze({keys: ['Enter'], label: '입력 제출 (Shift+Enter 줄바꿈)'}),
    ]),
  }),
  Object.freeze({
    group: '창 열기 · 닫기',
    items: Object.freeze([
      Object.freeze({keys: ['Q'], label: '의뢰창 열기'}),
      Object.freeze({keys: ['B'], label: '가방 열기'}),
      Object.freeze({keys: ['M'], label: '탐색 지도 열기 / 포커스'}),
      Object.freeze({keys: ['J'], label: '일지 열기'}),
      Object.freeze({keys: ['C'], label: '등반자 프로필 열기'}),
      Object.freeze({keys: ['N'], label: '등반자 수첩 열기 / 닫기'}),
      Object.freeze({keys: ['P'], label: '동반자 열기'}),
      Object.freeze({keys: ['H'], label: '안채 열기'}),
      Object.freeze({keys: ['Y'], label: '뒤뜰 열기'}),
      Object.freeze({keys: ['Esc'], label: '열린 팝업 · 창 닫기'}),
      Object.freeze({keys: ['?'], label: '설정의 단축키 탭 열기'}),
    ]),
  }),
]);

const renewalLayout = () => globalThis.document?.documentElement?.dataset?.visualTheme === 'd3';

// 게임 설정 「단축키」 탭. 리뉴얼(d3)에서는 프로필·동반자·의뢰 창이 등반자 수첩으로 합쳐져 같은 글쇠가 수첩의 해당 쪽을 연다.
export function shortcutSettingsCards({renewal = renewalLayout()} = {}) {
  const bookLabels = renewal ? {Q:'임무 보기 (등반자 수첩 Ⅲ)', C:'능력 · 장비 보기 (등반자 수첩 Ⅰ)', P:'인연 보기 (등반자 수첩 Ⅲ)'} : {};
  const card = ({group, items}, note = '') => {
    const rows = items.map(({keys, label}) => `<li class="shortcut-help-row"><span class="shortcut-help-label">${h(bookLabels[keys[0]] || label)}</span><span class="shortcut-help-keys">${keys.map(k => `<kbd class="ds-kbd dossier-mono">${h(k)}</kbd>`).join('<span class="shortcut-help-sep" aria-hidden="true">·</span>')}</span></li>`).join('');
    return `<section class="settings-card settings-shortcuts"><h3>${h(group)}</h3><ul class="shortcut-help-list">${rows}</ul>${note}</section>`;
  };
  const [first, ...rest] = KEYBOARD_SHORTCUTS;
  const note = '<p class="shortcut-help-note">입력창에 커서가 있을 때는 문자 단축키가 동작하지 않아.</p>';
  return card(first, note) + rest.map(group => card(group)).join('');
}
