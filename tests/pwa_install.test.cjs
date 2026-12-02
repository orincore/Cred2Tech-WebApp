const test = require('node:test');
const assert = require('node:assert/strict');
const { installMode, isIosDevice, isStandalone } = require('../src/lib/pwaInstall.js');

const NOW = 1_800_000_000_000;
const base = { small: true, standalone: false, isOrg: false, installedAt: 0, now: NOW, hasPrompt: false, ios: false };
const DAY = 24 * 60 * 60 * 1000;

test('a phone with the browser install prompt: one-tap install', () => {
  assert.equal(installMode({ ...base, hasPrompt: true }), 'native');
});

test('iOS has no install prompt: show the Share, Add to Home Screen steps', () => {
  assert.equal(installMode({ ...base, ios: true }), 'ios');
});

test('a phone whose browser has not offered the prompt: still shows the button, with manual steps', () => {
  assert.equal(installMode(base), 'manual');
});

test('a prompt wins over the iOS steps', () => {
  assert.equal(installMode({ ...base, hasPrompt: true, ios: true }), 'native');
});

test('nothing is shown on a wide screen, in the installed app, or on a white-label organisation host', () => {
  assert.equal(installMode({ ...base, small: false, hasPrompt: true }), 'hidden');
  assert.equal(installMode({ ...base, standalone: true, hasPrompt: true }), 'hidden');
  assert.equal(installMode({ ...base, isOrg: true, hasPrompt: true }), 'hidden');
});

test('after installing it stays hidden for 30 days, then comes back (the app may have been uninstalled)', () => {
  assert.equal(installMode({ ...base, installedAt: NOW - 2 * DAY }), 'hidden');
  assert.equal(installMode({ ...base, installedAt: NOW - 29 * DAY }), 'hidden');
  assert.equal(installMode({ ...base, installedAt: NOW - 31 * DAY }), 'manual');
});

test('iOS detection covers iPhone and iPad (iPadOS reports itself as a Mac with a touch screen)', () => {
  assert.equal(isIosDevice({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' }), true);
  assert.equal(isIosDevice({ userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 5 }), true);
  assert.equal(isIosDevice({ userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 0 }), false);
  assert.equal(isIosDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)' }), false);
});

test('standalone detection reads the iOS flag and the display-mode media queries, and never throws', () => {
  const win = (standalone, matches) => ({ navigator: { standalone }, matchMedia: (q) => ({ matches: matches.includes(q) }) });
  assert.equal(isStandalone(win(true, [])), true);
  assert.equal(isStandalone(win(false, ['(display-mode: standalone)'])), true);
  assert.equal(isStandalone(win(false, [])), false);
  assert.equal(isStandalone({}), false);
});
