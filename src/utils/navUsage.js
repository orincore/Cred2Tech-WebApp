// Counts how often each sidebar option is opened, per signed-in user, in this browser.
// Used by the admin home page to show the five most-used options as shortcuts.
// Stored locally (only ids and counts, no personal data), so nothing is sent to the server.

const KEY_PREFIX = 'c2t_nav_usage_v1:';
const CHANGE_EVENT = 'c2t-nav-usage-changed';

const keyFor = (userId) => `${KEY_PREFIX}${userId}`;

function read(userId) {
  try {
    const raw = JSON.parse(localStorage.getItem(keyFor(userId)) || '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

export function recordNavUsage(userId, navId) {
  if (!userId || !navId) return;
  try {
    const data = read(userId);
    const prev = data[navId] || { count: 0, last: 0 };
    data[navId] = { count: (Number(prev.count) || 0) + 1, last: Date.now() };
    localStorage.setItem(keyFor(userId), JSON.stringify(data));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Storage full or blocked (private mode): shortcuts just stay empty.
  }
}

// Most used first; equal counts: the one opened most recently first.
export function getTopNavIds(userId, allowedIds, limit = 5) {
  if (!userId) return [];
  const allowed = new Set(allowedIds);
  return Object.entries(read(userId))
    .filter(([id, v]) => allowed.has(id) && Number(v?.count) > 0)
    .sort((a, b) => (b[1].count - a[1].count) || ((b[1].last || 0) - (a[1].last || 0)))
    .slice(0, limit)
    .map(([id, v]) => ({ id, count: v.count }));
}

export const NAV_USAGE_CHANGE_EVENT = CHANGE_EVENT;
