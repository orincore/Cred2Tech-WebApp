// Links opened from an e-mail or SMS must never be thrown to /login by a dead token, and a mid-session 401 must remember where the person was.
const test = require('node:test');
const assert = require('node:assert/strict');

const store = new Map();
global.sessionStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const { isPublicPath, rememberReturnTo, peekReturnTo, clearReturnTo } = require('../src/utils/returnTo.js');
test.beforeEach(() => store.clear());

test('every link page people open from e-mail/SMS is public', () => {
  for (const p of ['/reset-password', '/forgot-password', '/SUNBY/CONabc123', '/c/ITRxyz', '/customer-consent', '/itr-auth', '/gst-auth', '/login', '/mfa-challenge', '/msme/login', '/register-dsa']) {
    assert.equal(isPublicPath(p), true, p);
  }
});

test('app pages are not public, and look-alike prefixes do not match', () => {
  for (const p of ['/', '/dashboard', '/customers/add', '/cases/9239656', '/admin/tickets/4', '/msme/dashboard', '/loginx', '/reset-passwordx', '/cx/1']) {
    assert.equal(isPublicPath(p), false, p);
  }
});

test('the page being left is remembered with its query and hash, and read back until cleared', () => {
  rememberReturnTo({ pathname: '/customers/add', search: '?caseId=9239656', hash: '#step2' });
  assert.deepEqual(peekReturnTo(), { pathname: '/customers/add', search: '?caseId=9239656', hash: '#step2' });
  assert.ok(peekReturnTo());
  clearReturnTo();
  assert.equal(peekReturnTo(), null);
});

test('nothing unsafe or pointless is remembered: home, login, public link pages, other hosts', () => {
  for (const pathname of ['/', '/login', '/reset-password', '//evil.example/x', 'https://evil.example/x', '', undefined]) {
    rememberReturnTo({ pathname, search: '', hash: '' });
    assert.equal(peekReturnTo(), null, String(pathname));
  }
});

test('a stale remembered target expires', () => {
  store.set('c2t_return_to', JSON.stringify({ pathname: '/customers/add', search: '', hash: '', at: Date.now() - 16 * 60 * 1000 }));
  assert.equal(peekReturnTo(), null);
});
