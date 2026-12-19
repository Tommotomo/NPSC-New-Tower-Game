import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {confirmDialog, alertDialog} from '../dist/ui/confirm-dialog.js';
import {homeLeaveNotice} from '../dist/game/home-city.js';

function walkJs(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'client' || name === 'server' || name === '.openai') continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walkJs(full, out);
    else if (/\.m?js$/u.test(name)) out.push(full);
  }
  return out;
}

test('no native window.confirm, window.alert, or window.prompt calls remain in dist/', () => {
  const distDir = new URL('../dist', import.meta.url).pathname.replace(/^\/([A-Z]:)/u, '$1');
  const offenders = [];
  for (const file of walkJs(distDir)) {
    const src = readFileSync(file, 'utf8');
    if (/\b(?:window|globalThis|self)\.(?:confirm|alert|prompt)\s*\(/u.test(src)) {
      offenders.push(file);
    }
  }
  assert.deepEqual(offenders, [], 'use confirmDialog/alertDialog instead of native browser dialogs');
});

function makeMockDocument() {
  const appended = [];
  const createElement = tag => {
    const listeners = new Map();
    const attrs = new Map();
    let html = '';
    const el = {
      tagName: tag.toUpperCase(),
      className: '',
      open: false,
      disabled: false,
      isConnected: true,
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        const list = listeners.get(type) || [];
        const i = list.indexOf(fn);
        if (i >= 0) list.splice(i, 1);
      },
      dispatch(type, event = {}) {
        event.preventDefault ??= () => {};
        event.stopPropagation ??= () => {};
        for (const fn of [...(listeners.get(type) || [])]) fn(event);
      },
      set innerHTML(v) { html = String(v); },
      get innerHTML() { return html; },
      querySelector(sel) {
        if (!el._children) el._children = {};
        if (!el._children[sel]) el._children[sel] = createElement('button');
        return el._children[sel];
      },
      showModal() { el.open = true; },
      close() {
        if (!el.open) return;
        el.open = false;
        el.dispatch('close');
      },
      remove() {
        const idx = appended.indexOf(el);
        if (idx >= 0) appended.splice(idx, 1);
        el.isConnected = false;
      },
      focus() { el._focused = true; },
    };
    return el;
  };
  return {
    appended,
    body: {append(el) { appended.push(el); }},
    createElement,
    querySelector(sel) {
      if (sel === 'dialog.ds-confirm[open]') return appended.find(e => e.open) || null;
      return null;
    },
  };
}

test('confirmDialog opens an in-page modal, splits question/body, and resolves true on submit or false on cancel', async () => {
  const doc = makeMockDocument();
  const trigger = {ownerDocument: doc, isConnected: true, disabled: false, focused: false, focus() { this.focused = true; }};

  const p1 = confirmDialog({
    message: '돛나루 거처를 정리할까요? '+homeLeaveNotice(),
    code: 'HOME',
    confirmLabel: '거처 정리',
    danger: true,
    trigger,
  });
  assert.equal(doc.appended.length, 1);
  const modal1 = doc.appended[0];
  assert.equal(modal1.open, true);
  assert.match(modal1.className, /\bds-modal ds-modal--sm ds-confirm ds-confirm--danger\b/);
  assert.equal(modal1.getAttribute('role'), 'alertdialog');
  assert.ok(modal1.innerHTML.includes('돛나루 거처를 정리할까요?'));
  assert.ok(modal1.innerHTML.includes('동화 20닢으로 바로 재정착할 수 있습니다.'));
  assert.ok(modal1.innerHTML.includes('거처 정리'));
  modal1.querySelector('form').dispatch('submit');
  assert.equal(await p1, true);
  assert.equal(doc.appended.length, 0);
  assert.equal(trigger.focused, true);

  trigger.focused = false;
  const p2 = confirmDialog({message: '정말 삭제할까요?', trigger});
  const modal2 = doc.appended[0];
  modal2.querySelector('[data-ds-confirm-cancel]').dispatch('click');
  assert.equal(await p2, false);
  assert.equal(doc.appended.length, 0);
  assert.equal(trigger.focused, true);

  const p3 = alertDialog({title: '안내', message: '완료했습니다.', trigger});
  const modal3 = doc.appended[0];
  assert.ok(!modal3.innerHTML.includes('data-ds-confirm-cancel'));
  modal3.querySelector('form').dispatch('submit');
  assert.equal(await p3, true);
});
