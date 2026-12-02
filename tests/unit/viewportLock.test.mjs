// The page must never zoom on a phone (native-app feel). Run with:  node --test tests/unit/viewportLock.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../../src/index.css', import.meta.url), 'utf8');

test('the static viewport meta locks the scale', () => {
  const meta = html.match(/<meta name="viewport" content="([^"]+)"/)[1];
  assert.match(meta, /maximum-scale=1/);
  assert.match(meta, /user-scalable=no/);
  assert.match(meta, /viewport-fit=cover/);
});

test('the script that rewrites the viewport for phones keeps the lock in both branches', () => {
  const script = html.slice(html.indexOf('var PHONE_SCALE'));
  assert.match(script, /var LOCK = '[^']*maximum-scale=1[^']*user-scalable=no/);
  const mentions = (script.match(/\bLOCK\b/g) || []).length;
  assert.ok(mentions >= 3, `LOCK is declared once and must be appended to both the wide-phone and the default viewport (found ${mentions} mentions)`);
});

test('inputs are at least 16px on touch screens at every width (iOS zooms the page on focus below 16px)', () => {
  assert.match(css, /@media \(pointer: coarse\)[\s\S]*?input, select, textarea, \.form-control \{ font-size: 16px !important; \}/);
});

test('double-tap zoom is switched off with touch-action on every element', () => {
  assert.match(css, /\*, \*::before, \*::after \{ touch-action: pan-x pan-y; \}/);
});
