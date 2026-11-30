// Bottom tab bar configuration. Run with:  node --test tests/unit/mobileTabs.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { tabsForRole, tabBarVisible, TAB_BAR_HIDDEN_ON } from '../../src/constants/mobileTabs.js';
import { NAV_ITEMS, MSME_NAV_ITEMS } from '../../src/constants/navItems.js';

const ROLES_WITH_BAR = ['DSA_ADMIN', 'DSA_MEMBER', 'SUB_DSA', 'SUPER_ADMIN', 'CRED2TECH_MEMBER', 'MSME_CUSTOMER'];

test('every role with a bar gets 2 to 4 tabs, each with a real icon, a label and a unique id', () => {
  for (const role of ROLES_WITH_BAR) {
    const tabs = tabsForRole(role);
    assert.ok(tabs.length >= 2 && tabs.length <= 4, `${role}: ${tabs.length} tabs (keep the bar short: 2 to 4, plus More)`);
    assert.equal(new Set(tabs.map((t) => t.id)).size, tabs.length, `${role}: duplicate ids`);
    for (const t of tabs) {
      assert.ok(t.icon, `${role}/${t.id}: icon is undefined (a nav item id in mobileTabs.js does not exist)`);
      assert.ok(t.label && t.path.startsWith('/'), `${role}/${t.id}`);
    }
  }
});

test('API clients and unknown roles get no bar (they keep their own in-page tabs and the menu)', () => {
  assert.equal(tabsForRole('API_CLIENT_ADMIN'), null);
  assert.equal(tabsForRole('API_CLIENT_MEMBER'), null);
  assert.equal(tabsForRole(undefined), null);
});

test('a tab only points at a screen that role is actually allowed to open', () => {
  for (const role of ['DSA_ADMIN', 'DSA_MEMBER', 'SUB_DSA', 'SUPER_ADMIN', 'CRED2TECH_MEMBER']) {
    for (const t of tabsForRole(role)) {
      const item = NAV_ITEMS.find((i) => i.path === t.path && (i.roles || []).includes(role));
      // DSA_MEMBER has no dashboard in the menu: its Home tab must still land on "/" which the router serves to every dashboard role
      if (!item && t.path === '/') continue;
      assert.ok(item, `${role} is not allowed to see ${t.path} (${t.id})`);
    }
  }
  const msmePaths = new Set(MSME_NAV_ITEMS.map((i) => i.path));
  for (const t of tabsForRole('MSME_CUSTOMER')) assert.ok(msmePaths.has(t.path), `MSME tab ${t.path} is not an MSME nav item`);
});

test('the active tab follows the route, including detail screens', () => {
  const active = (role, path) => tabsForRole(role).filter((t) => t.match(path)).map((t) => t.id);
  assert.deepEqual(active('DSA_ADMIN', '/'), ['home']);
  assert.deepEqual(active('DSA_ADMIN', '/customers'), ['customers']);
  assert.deepEqual(active('DSA_ADMIN', '/cases/42'), ['customers']);       // a case belongs to Customers
  assert.deepEqual(active('DSA_ADMIN', '/wallet'), ['wallet']);
  assert.deepEqual(active('DSA_ADMIN', '/tickets/7'), []);                 // Support is in the menu, not on the bar
  assert.deepEqual(active('DSA_ADMIN', '/users'), ['team']);
  assert.deepEqual(active('DSA_MEMBER', '/users'), []);                    // members have no Team screen at all
  assert.deepEqual(active('SUPER_ADMIN', '/admin/wallet-revenue'), ['payments']);
  assert.deepEqual(active('MSME_CUSTOMER', '/msme/cases/9'), ['cases']);
  assert.deepEqual(active('MSME_CUSTOMER', '/msme/dashboard'), []);        // the MSME dashboard is in the menu now
  // never two tabs lit at once
  for (const role of ROLES_WITH_BAR) for (const p of ['/', '/customers', '/cases/1', '/wallet', '/tickets', '/users', '/msme/dashboard', '/msme/cases', '/msme/transactions', '/admin/tickets', '/tenants']) {
    assert.ok(tabsForRole(role).filter((t) => t.match(p)).length <= 1, `${role} ${p}`);
  }
});

test('the bar is hidden in the long customer wizards and nowhere else', () => {
  assert.equal(tabBarVisible('/customers/add', TAB_BAR_HIDDEN_ON), false);
  assert.equal(tabBarVisible('/customers/salaried/add', TAB_BAR_HIDDEN_ON), false);
  assert.equal(tabBarVisible('/customers/add?caseId=5&step=3', TAB_BAR_HIDDEN_ON), false);
  assert.equal(tabBarVisible('/customers', TAB_BAR_HIDDEN_ON), true);
  assert.equal(tabBarVisible('/customers/123', TAB_BAR_HIDDEN_ON), true);
  assert.equal(tabBarVisible('/', TAB_BAR_HIDDEN_ON), true);
});

test('exactly the tabs that were asked for', () => {
  assert.deepEqual(tabsForRole('DSA_ADMIN').map((t) => t.id), ['home', 'customers', 'wallet', 'team']);
  assert.deepEqual(tabsForRole('DSA_MEMBER').map((t) => t.id), ['home', 'customers', 'wallet']);
  assert.deepEqual(tabsForRole('SUB_DSA').map((t) => t.id), ['home', 'customers', 'wallet']);
  assert.deepEqual(tabsForRole('MSME_CUSTOMER').map((t) => t.id), ['cases', 'payments']);
});
