// 포인트 컬러 "직접 고르기": 컬러피커에서 고른 한 색으로 테마 한 벌을 만든다.
// 미리 정한 6종과 같은 변수(포인트색·종이 위 진한 포인트색·버금색·어두운 바탕 세트)를 계산해
// [data-accent-theme="custom"] 규칙으로 만들고, 첫 화면 깜빡임이 없도록 완성된 규칙을 저장해 둔다
// (theme-init.js가 그림 그리기 전에 그대로 붙인다).

import {defaultStorage} from './shared.js';

export const ACCENT_CUSTOM_KEY = 'npsc:tower:accent-custom:v1';
export const ACCENT_CUSTOM_STYLE_ID = 'accent-custom-style';
export const DEFAULT_CUSTOM_ACCENT = '#4FB3A8';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function normalizeHex(value) {
  const text = String(value || '').trim();
  const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/iu.exec(text);
  if (!m) return null;
  const raw = m[1].length === 3 ? m[1].split('').map(c => c + c).join('') : m[1];
  return '#' + raw.toUpperCase();
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360; s = clamp(s, 0, 1); l = clamp(l, 0, 1);
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return '#' + [f(0), f(8), f(4)].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}

const rgbText = hex => hexToRgb(hex).join(',');
function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// 노을 주황의 어두운 세트(고동색)와 같은 밝기·채도 비율에서 색조만 고른 색으로 돌리고,
// 다른 테마처럼 채도를 절반으로 낮춘다. 글자색은 색조만 살짝 비친다.
const DARK_BASE = {
  g0: [0.088, 0.200], g1: [0.116, 0.220], g2: [0.147, 0.226], ls: [0.186, 0.220], ln: [0.347, 0.193],
  gp: [0.098, 0.200], gb: [0.039, 0.200], dash: [0.239, 0.212], nb: [0.069, 0.200], deep: [0.057, 0.243], back: [0.043, 0.273],
  t1: [0.888, 0.439 * 0.55], t2: [0.718, 0.25 * 0.55], t3: [0.580, 0.168 * 0.55],
};

// 대비 보정(v2.4): 어두운 바탕 위 포인트 ≥ 4.6:1(틴트 위 포함), 채움 위 글자 ≥ 4.6:1, 양피지 위 종이 포인트 ≥ 5:1(틴트 위 4.6:1).
const PAPER = '#E9DFC8', PAPER_ELEVATED = '#E2D7BE';
function contrast(a, b) {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
function mixHex(a, b, weight) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return '#' + A.map((v, i) => Math.round(v * weight + B[i] * (1 - weight)).toString(16).padStart(2, '0')).join('').toUpperCase();
}
function shiftUntil(h, s, l, step, ok, min = 0.04, max = 0.94) {
  let light = l;
  let hex = hslToHex(h, s, light);
  while (!ok(hex) && light + step >= min && light + step <= max) {
    light += step;
    hex = hslToHex(h, s, light);
  }
  return {hex, light};
}

export function customAccentPalette(value) {
  const hex = normalizeHex(value) || DEFAULT_CUSTOM_ACCENT;
  const [h, s0, l0] = rgbToHsl(hexToRgb(hex));
  const s = s0 < 0.08 ? s0 : clamp(s0, 0.35, 0.95);
  const dark = Object.fromEntries(Object.entries(DARK_BASE).map(([k, [l, sat]]) => [k, hslToHex(h, s0 < 0.08 ? 0 : sat * 0.5, l)]));
  const {hex: em, light: emLight} = shiftUntil(h, s, clamp(l0, 0.5, 0.74), 0.01,
    c => contrast(c, dark.g1) >= 4.6 && contrast(c, mixHex(c, dark.g1, 0.14)) >= 4.6);
  const darkInk = hslToHex(h, 0.1, 0.09);
  const onEm = contrast(darkInk, em) >= contrast('#FFF8F6', em) ? darkInk : '#FFF8F6';
  const emHi = hslToHex(h, s, Math.min(0.92, emLight + 0.1));
  const emHover = contrast(onEm, emHi) >= 4.6
    ? emHi
    : shiftUntil(h, s, emLight, onEm === darkInk ? 0.01 : -0.01, c => contrast(onEm, c) >= 4.6).hex;
  const emInk = shiftUntil(h, Math.min(s, 0.8), 0.38, -0.01,
    c => contrast(c, PAPER) >= 4.6 && contrast(c, PAPER_ELEVATED) >= 4.5).hex;
  const emPp = shiftUntil(h, Math.min(s, 0.78), 0.46, -0.01,
    c => contrast(c, PAPER) >= 5 && contrast(c, PAPER_ELEVATED) >= 4.6 && contrast(c, mixHex(c, PAPER, 0.14)) >= 4.6).hex;
  return {
    hex,
    em,
    emHi,
    emHover,
    emInk,
    emPp,
    sub: hslToHex(h, s * 0.7, 0.8),
    onEm,
    dark,
  };
}

export function customAccentCSS(value) {
  const p = customAccentPalette(value);
  const d = p.dark;
  const sel = '[data-accent-theme="custom"]';
  return [
    `html[data-skin="field"][data-visual-theme="d3"]${sel}{`,
    `--d3-em:${p.em};--d3-em-hi:${p.emHi};--d3-em-hover:${p.emHover};--d3-em-text:${p.em};--d3-em-rgb:${rgbText(p.em)};`,
    `--d3-em-ink:${p.emInk};--d3-em-ink-rgb:${rgbText(p.emInk)};--d3-em-pp:${p.emPp};--d3-em-pp-rgb:${rgbText(p.emPp)};`,
    `--d3-sub:${p.sub};--d3-sub-rgb:${rgbText(p.sub)};--d3-on-em:${p.onEm};`,
    `--d3-g0:${d.g0};--d3-g1:${d.g1};--d3-g2:${d.g2};--d3-ls:${d.ls};--d3-ln:${d.ln};`,
    `--d3-t1:${d.t1};--d3-t2:${d.t2};--d3-t3:${d.t3};`,
    `--d3-gp:${d.gp};--d3-gb:${d.gb};--d3-dash:${d.dash};--d3-nb:${d.nb};--d3-deep:${d.deep};`,
    `--d3-g0-rgb:${rgbText(d.g0)};--d3-g1-rgb:${rgbText(d.g1)};--d3-deep-rgb:${rgbText(d.deep)};--d3-t1-rgb:${rgbText(d.t1)};--d3-ln-rgb:${rgbText(d.ln)};--d3-back-rgb:${rgbText(d.back)};}`,
    `html[data-skin="field"][data-visual-theme="original"]${sel}{--point:${p.em};--point-soft:rgba(${rgbText(p.em)},.14);--point-border:rgba(${rgbText(p.em)},.55);--point-text:${p.emHi};--console-alert:rgba(${rgbText(p.em)},.22);--console-on-accent:${p.onEm};}`,
    `html[data-skin="field"][data-visual-theme="original"][data-theme="day"]${sel}{--point:${p.emPp};--point-soft:rgba(${rgbText(p.emPp)},.10);--point-border:rgba(${rgbText(p.emPp)},.45);--point-text:${p.emInk};--console-alert:rgba(${rgbText(p.emPp)},.14);--console-alert-ink:${p.emInk};--console-on-accent:#ffffff;}`,
    `html[data-skin="field"][data-visual-theme="rpg"]${sel}{--point:${p.emInk};}`,
  ].join('');
}

export function savedCustomAccent(storage = defaultStorage()) {
  try {
    const saved = JSON.parse(storage?.getItem(ACCENT_CUSTOM_KEY) || 'null');
    return normalizeHex(saved?.hex) || DEFAULT_CUSTOM_ACCENT;
  } catch { return DEFAULT_CUSTOM_ACCENT; }
}

// 규칙을 문서에 붙이고(이미 있으면 바꾸고), 저장 가능하면 저장한다.
export function applyCustomAccent(value, {doc = globalThis.document, storage = defaultStorage(), persist = true} = {}) {
  const hex = normalizeHex(value) || DEFAULT_CUSTOM_ACCENT;
  const css = customAccentCSS(hex);
  if (doc?.head) {
    let node = doc.getElementById(ACCENT_CUSTOM_STYLE_ID);
    if (!node) { node = doc.createElement('style'); node.id = ACCENT_CUSTOM_STYLE_ID; doc.head.append(node); }
    node.textContent = css;
  }
  if (persist && storage) {
    try { storage.setItem(ACCENT_CUSTOM_KEY, JSON.stringify({hex, css, canvas: customAccentPalette(hex).dark.g0})); } catch { /* 저장이 막혀도 지금 화면은 바뀐다. */ }
  }
  return {hex, css, canvas: customAccentPalette(hex).dark.g0};
}
