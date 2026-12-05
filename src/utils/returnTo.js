// Where a person was heading when a session ended, so the login detour brings them back to it instead of the home page,
// and which pages must never be bounced to /login at all (links people open from an e-mail or SMS).

const KEY = 'c2t_return_to';
const TTL_MS = 15 * 60 * 1000;

// Pages that are opened from a link and must work with no session (or with an old, dead one left in the browser).
const PUBLIC_PREFIXES = [
  '/login', '/handoff', '/forgot-password', '/reset-password', '/mfa-setup', '/mfa-challenge',
  '/SUNBY/', '/c/', '/customer-consent', '/itr-auth', '/gst-auth', '/register-dsa', '/unauthorized', '/msme/login',
];

export const isPublicPath = (pathname) => {
  const p = String(pathname || '');
  return PUBLIC_PREFIXES.some((prefix) => (prefix.endsWith('/') ? p.startsWith(prefix) : p === prefix || p.startsWith(`${prefix}/`)));
};

// Only an in-app path: starts with a single "/", never "//host" or a scheme, and never a page that is itself public.
const safe = (loc) => {
  const pathname = loc && typeof loc.pathname === 'string' ? loc.pathname : '';
  if (!pathname.startsWith('/') || pathname.startsWith('//') || pathname === '/') return null;
  if (isPublicPath(pathname)) return null;
  return { pathname, search: typeof loc.search === 'string' ? loc.search : '', hash: typeof loc.hash === 'string' ? loc.hash : '' };
};

export const rememberReturnTo = (loc) => {
  const s = safe(loc);
  if (!s) return;
  try { sessionStorage.setItem(KEY, JSON.stringify({ ...s, at: Date.now() })); } catch { /* private mode: best effort */ }
};

export const peekReturnTo = () => {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (!v || Date.now() - Number(v.at) > TTL_MS) { sessionStorage.removeItem(KEY); return null; }
    return safe(v);
  } catch { return null; }
};

export const clearReturnTo = () => { try { sessionStorage.removeItem(KEY); } catch { /* ignore */ } };
