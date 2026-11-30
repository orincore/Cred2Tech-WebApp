import { NAV_ITEMS, MSME_NAV_ITEMS } from './navItems.js';

// Keep this list SHORT: only what people open all day (2 to 4 tabs + "More"). Everything else (support, reports, team, settings...) is in the menu.
// The bottom tab bar shown on phones (components/layout/MobileTabBar.jsx): the places each kind of user goes all day. Everything else
// stays one tap away under "More", which opens the full menu. Icons come from the nav config so the two never drift apart.

const icon = (list, id) => (list.find((i) => i.id === id) || {}).icon;
const nav = (id) => icon(NAV_ITEMS, id);
const msme = (id) => icon(MSME_NAV_ITEMS, id);

const starts = (...prefixes) => (p) => prefixes.some((x) => p === x || p.startsWith(`${x}/`));

const PARTNER_TABS = [
  { id: 'home', label: 'Dashboard', path: '/', icon: nav('dsa-dashboard'), match: (p) => p === '/' },
  { id: 'customers', label: 'Customers', path: '/customers', icon: nav('dsa-pipeline'), match: starts('/customers', '/cases') },
  { id: 'wallet', label: 'Wallet', path: '/wallet', icon: nav('dsa-wallet'), match: starts('/wallet') },
];

// Team management is for Sourcing Partner Admins only; other partner roles keep the three above.
const PARTNER_ADMIN_TABS = [
  ...PARTNER_TABS,
  { id: 'team', label: 'Team', path: '/users', icon: nav('dsa-team'), match: starts('/users') },
];

const PLATFORM_TABS = [
  { id: 'home', label: 'Home', path: '/', icon: nav('analytics'), match: (p) => p === '/' },
  { id: 'partners', label: 'Partners', path: '/tenants', icon: nav('tenants'), match: starts('/tenants') },
  { id: 'payments', label: 'Payments', path: '/admin/transactions', icon: nav('admin-transactions'), match: starts('/admin/transactions', '/admin/wallets', '/admin/wallet-revenue') },
];

// The internal team sees far less than a Super Admin: only these three destinations (plus Profile in the menu).
const TEAM_TABS = [
  { id: 'support', label: 'Support', path: '/admin/tickets', icon: nav('admin-tickets'), match: starts('/admin/tickets') },
  { id: 'leads', label: 'Leads', path: '/admin/contact-submissions', icon: nav('admin-contact-submissions'), match: starts('/admin/contact-submissions') },
  { id: 'lenders', label: 'Lenders', path: '/admin/lenders', icon: nav('admin-lenders'), match: starts('/admin/lenders') },
];

const MSME_TABS = [
  { id: 'cases', label: 'My Cases', path: '/msme/cases', icon: msme('msme-cases'), match: starts('/msme/cases', '/cases') },
  { id: 'payments', label: 'Payments', path: '/msme/transactions', icon: msme('msme-transactions'), match: starts('/msme/transactions') },
];

/** Tabs for a role, or null when that role gets no bottom bar (API clients keep their own in-page tabs + the menu). */
export function tabsForRole(role) {
  if (role === 'DSA_ADMIN') return PARTNER_ADMIN_TABS;
  if (role === 'DSA_MEMBER' || role === 'SUB_DSA') return PARTNER_TABS;
  if (role === 'SUPER_ADMIN') return PLATFORM_TABS;
  if (role === 'CRED2TECH_MEMBER') return TEAM_TABS;
  if (role === 'MSME_CUSTOMER') return MSME_TABS;
  return null;
}

// Long, full-screen journeys where a bottom bar would only be in the way (the wizards have their own step navigation).
export const TAB_BAR_HIDDEN_ON = ['/customers/add', '/customers/salaried/add'];

/** Should the bottom bar be shown on this path? (false inside the long full-screen journeys listed in `hideOn`) */
export const tabBarVisible = (pathname, hideOn = []) => !hideOn.some((p) => pathname === p || pathname.startsWith(`${p}/`) || pathname.startsWith(`${p}?`));
