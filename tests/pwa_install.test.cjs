const test = require('node:test');
const assert = require('node:assert/strict');
const { installMode, isIosDevice, isStandalone, platformOf, stepsKind } = require('../src/lib/pwaInstall.js');

const NOW = 1_800_000_000_000;
const base = { standalone: false, isOrg: false, installedAt: 0, now: NOW, hasPrompt: false, unsupported: false };
const DAY = 24 * 60 * 60 * 1000;

const UA = {
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  chromeWin: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
  edgeWin: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36 Edg/126.0',
  safariMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  firefoxWin: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:127.0) Gecko/20100101 Firefox/127.0',
};
const nav = (userAgent, extra = {}) => ({ userAgent, platform: 'x', maxTouchPoints: 0, ...extra });

test('a browser with the install prompt: one-click install (phone or computer)', () => {
  assert.equal(installMode({ ...base, hasPrompt: true }), 'native');
});

test('no prompt available: still shows the button, with steps for the browser', () => {
  assert.equal(installMode(base), 'manual');
});

test('nothing is shown in the installed app, on a white-label organisation host, or where installing is impossible', () => {
  assert.equal(installMode({ ...base, standalone: true, hasPrompt: true }), 'hidden');
  assert.equal(installMode({ ...base, isOrg: true, hasPrompt: true }), 'hidden');
  assert.equal(installMode({ ...base, unsupported: true }), 'hidden');
});

test('wide screens are no longer excluded: a desktop gets the button too', () => {
  // installMode has no screen-width input any more; platformOf decides what kind of steps to show
  assert.equal(installMode({ ...base, hasPrompt: true }), 'native');
  assert.equal(platformOf(nav(UA.chromeWin)).desktop, true);
});

test('after installing it stays hidden for 30 days, then comes back (the app may have been uninstalled)', () => {
  assert.equal(installMode({ ...base, installedAt: NOW - 2 * DAY }), 'hidden');
  assert.equal(installMode({ ...base, installedAt: NOW - 29 * DAY }), 'hidden');
  assert.equal(installMode({ ...base, installedAt: NOW - 31 * DAY }), 'manual');
});

test('which steps are shown for each browser', () => {
  assert.equal(stepsKind(platformOf(nav(UA.iphone))), 'ios');
  assert.equal(stepsKind(platformOf(nav(UA.android))), 'mobile');
  assert.equal(stepsKind(platformOf(nav(UA.chromeWin))), 'desktop');
  assert.equal(stepsKind(platformOf(nav(UA.edgeWin))), 'desktop');
  assert.equal(stepsKind(platformOf(nav(UA.safariMac))), 'desktop-safari');
  // iPadOS reports itself as a Mac with a touch screen: it is iOS, not desktop Safari
  assert.equal(stepsKind(platformOf(nav(UA.safariMac, { platform: 'MacIntel', maxTouchPoints: 5 }))), 'ios');
});

test('desktop Firefox is recognised (it cannot install web apps); Firefox on Android still can add to the home screen', () => {
  const p = platformOf(nav(UA.firefoxWin));
  assert.equal(p.desktop && p.firefox, true);
  const phone = platformOf(nav('Mozilla/5.0 (Android 14; Mobile; rv:127.0) Gecko/127.0 Firefox/127.0'));
  assert.equal(phone.desktop, false);
  assert.equal(phone.firefox, true);
});

test('Chrome on Windows is not mistaken for Safari', () => {
  assert.equal(platformOf(nav(UA.chromeWin)).safari, false);
  assert.equal(platformOf(nav(UA.edgeWin)).safari, false);
  assert.equal(platformOf(nav(UA.safariMac)).safari, true);
});

test('iOS detection covers iPhone and iPad (iPadOS reports itself as a Mac with a touch screen)', () => {
  assert.equal(isIosDevice({ userAgent: UA.iphone }), true);
  assert.equal(isIosDevice({ userAgent: UA.safariMac, platform: 'MacIntel', maxTouchPoints: 5 }), true);
  assert.equal(isIosDevice({ userAgent: UA.safariMac, platform: 'MacIntel', maxTouchPoints: 0 }), false);
  assert.equal(isIosDevice({ userAgent: UA.android }), false);
});

test('standalone detection reads the iOS flag and the display-mode media queries, and never throws', () => {
  const win = (standalone, matches) => ({ navigator: { standalone }, matchMedia: (q) => ({ matches: matches.includes(q) }) });
  assert.equal(isStandalone(win(true, [])), true);
  assert.equal(isStandalone(win(false, ['(display-mode: standalone)'])), true);
  assert.equal(isStandalone(win(false, ['(display-mode: window-controls-overlay)'])), true);
  assert.equal(isStandalone(win(false, [])), false);
  assert.equal(isStandalone({}), false);
});
