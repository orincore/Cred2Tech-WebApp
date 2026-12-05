// Saved accounts: several logins kept side by side in this browser so a person can switch between them without signing in again.
//
// Only the browser's own list lives here (no server change). Each entry holds that account's own session token, exactly the kind of
// token the app already keeps for the one active login, so a stored account is as powerful as a signed-in one: treat it that way.
//  - Saving is always the person's own choice ("Add another account"); nothing is saved silently.
//  - Sourcing partner accounts and Cred2Tech admin/staff accounts can both be saved. There is no password re-check on switching yet, so a
//    saved Cred2Tech admin/staff login is only kept for PRIVILEGED_KEEP_MS (it then drops off the list and needs a fresh sign-in).
//  - MSME customers use their own login and are not part of this.
//  - Idle sign-out and "Log out of all accounts" empty the list.

export const SAVED_ACCOUNTS_KEY = 'c2t_saved_accounts';
const PENDING_ADD_KEY = 'c2t_add_account';            // sessionStorage: this tab is in the middle of "Add another account"
const PENDING_ADD_TTL_MS = 20 * 60 * 1000;
export const MAX_SAVED_ACCOUNTS = 5;

// Roles that never use this feature (their own separate login).
const NEVER_SAVED_ROLES = ['MSME_CUSTOMER'];
// Cred2Tech's own staff and admins: allowed, but kept only for a working day.
const PRIVILEGED_ROLES = ['SUPER_ADMIN', 'ADMIN', 'CRED2TECH_MEMBER'];
export const PRIVILEGED_KEEP_MS = 8 * 60 * 60 * 1000;

/** True for a Cred2Tech admin/staff account (given a user or a saved entry). */
export const isPrivileged = (u) => !!u && (u.tenant_type === 'CRED2TECH' || PRIVILEGED_ROLES.includes(String(u.role || '').toUpperCase()));

/** True when this signed-in user's account may be kept in the saved list. */
export const canSaveAccount = (user) => {
  if (!user || user.id === undefined || user.id === null) return false;
  return !NEVER_SAVED_ROLES.includes(String(user.role || '').toUpperCase());
};

const read = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_ACCOUNTS_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    const now = Date.now();
    const valid = raw.filter((a) => a && a.id !== undefined && typeof a.token === 'string' && a.token);
    // a saved admin/staff login past its short keep time drops off the list for good
    const live = valid.filter((a) => !isPrivileged(a) || now - (a.saved_at || 0) < PRIVILEGED_KEEP_MS);
    if (live.length !== raw.length) write(live);
    return live;
  } catch { return []; }
};
const write = (list) => {
  if (list.length) localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(list));
  else localStorage.removeItem(SAVED_ACCOUNTS_KEY);
};

/** The saved accounts, most recently used first. */
export const listSaved = () => read();

export const findSaved = (id) => read().find((a) => String(a.id) === String(id)) || null;

/** The entry as it is kept: who it is, never anything else from the user record. */
const entryFor = (user, token) => ({
  id: user.id,
  name: user.name || '',
  email: user.email || '',
  role: String(user.role || '').toUpperCase(),
  tenant: (user.tenant && user.tenant.name) || user.tenant_name || '',
  tenant_type: user.tenant_type || '',
  token,
  saved_at: Date.now(),
});

/**
 * Adds or refreshes an account. Returns { ok: true } or { ok: false, reason: 'not_allowed' | 'full' }.
 * An account already in the list is refreshed (new token, new name) and moved to the front, so it never counts twice.
 */
export const saveAccount = (user, token) => {
  if (!canSaveAccount(user) || !token) return { ok: false, reason: 'not_allowed' };
  const list = read();
  const without = list.filter((a) => String(a.id) !== String(user.id));
  if (without.length >= MAX_SAVED_ACCOUNTS) return { ok: false, reason: 'full' };
  // an account already saved keeps its original saved time, so re-saving it never stretches a Cred2Tech admin's short keep time
  const before = list.find((a) => String(a.id) === String(user.id));
  write([{ ...entryFor(user, token), ...(before && before.saved_at ? { saved_at: before.saved_at } : {}) }, ...without]);
  return { ok: true };
};

/** Refreshes the token and name of an account that is already saved; does nothing for one that is not. */
export const refreshSaved = (user, token) => {
  if (!user || !token) return false;
  const list = read();
  const at = list.findIndex((a) => String(a.id) === String(user.id));
  if (at < 0) return false;
  list[at] = { ...entryFor(user, token), saved_at: list[at].saved_at };
  write(list);
  return true;
};

export const removeSaved = (id) => write(read().filter((a) => String(a.id) !== String(id)));
export const clearSaved = () => localStorage.removeItem(SAVED_ACCOUNTS_KEY);

// ---- "Add another account" is a short journey across the login pages (password, MFA); this tab remembers it ----
export const beginAdd = (fromUserId) => sessionStorage.setItem(PENDING_ADD_KEY, JSON.stringify({ from: fromUserId, at: Date.now() }));
export const endAdd = () => sessionStorage.removeItem(PENDING_ADD_KEY);
/** { from } while this tab is adding an account (and it has not gone stale), otherwise null. */
export const pendingAdd = () => {
  try {
    const p = JSON.parse(sessionStorage.getItem(PENDING_ADD_KEY) || 'null');
    if (!p || Date.now() - p.at > PENDING_ADD_TTL_MS) { endAdd(); return null; }
    return p;
  } catch { return null; }
};
