import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { login as loginApi, getMe, updateTourFlag as updateTourFlagApi } from '../api/authService';
import * as mfaApi from '../api/mfaService';
import api, { setSuppressAuthRedirect } from '../api/axiosInstance';
import { isPwa } from '../lib/isPwa';
import ChooseAccess from '../components/auth/ChooseAccess';
import {
  MAX_SAVED_ACCOUNTS, SAVED_ACCOUNTS_KEY, canSaveAccount, listSaved, findSaved, saveAccount, refreshSaved, removeSaved, clearSaved,
  beginAdd, endAdd, pendingAdd,
} from '../utils/savedAccounts';

const AuthContext = createContext(null);

// Auto-logout after this long with no user activity anywhere on the page.
const IDLE_TIMEOUT_MS = 60 * 60 * 1000; // 60 minutes
const ACTIVITY_EVENTS = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'click'];

// How often an actively-open tab checks whether its own session got
// revoked/banned from elsewhere (Active Sessions, Profile page). Deliberately
// a plain poll, not a socket — this app already prefers polling over a
// persistent connection for infrequent events like this one (see
// consent-status polling), and a revoked session is rare enough that a
// dedicated channel isn't worth the memory.
const SESSION_LIVENESS_POLL_MS = 20 * 1000;

// Cookie helper functions
const setCookie = (name, value, days) => {
  const expires = new Date();
  expires.setTime(expires.getTime() + days * 24 * 60 * 60 * 1000);
  const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const domain = isLocalhost ? '' : '; domain=.cred2tech.com';
  const secure = isLocalhost ? '' : '; Secure';
  const cookieValue = `${name}=${value}; expires=${expires.toUTCString()}; path=/${domain}; SameSite=Lax${secure}`;
  document.cookie = cookieValue;
};

const getCookie = (name) => {
  const nameEQ = name + "=";
  const ca = document.cookie.split(';');
  for (let i = 0; i < ca.length; i++) {
    let c = ca[i];
    while (c.charAt(0) === ' ') c = c.substring(1, c.length);
    if (c.indexOf(nameEQ) === 0) return c.substring(nameEQ.length, c.length);
  }
  return null;
};

const deleteCookie = (name) => {
  const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const domain = isLocalhost ? '' : '; domain=.cred2tech.com';
  const secure = isLocalhost ? '' : '; Secure';
  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/${domain}; SameSite=Lax${secure}`;
};

// Shared by initializeAuth, login-success, and MFA-completion paths so the
// user object always ends up in the same normalized shape regardless of
// which flow produced it.
const normalizeUser = (rawUser) => {
  const finalUser = rawUser.user || rawUser;
  if (finalUser && finalUser.tenant && !finalUser.tenant_type) {
    finalUser.tenant_type = finalUser.tenant.type;
  }
  // Gates the DSA sidebar (see Sidebar.jsx) — only present once /auth/me has
  // returned the tenant's virtual_workspace relation, which the login/MFA
  // response shapes don't carry yet; persistSession's background getMe()
  // call fills it in moments after login.
  finalUser.virtual_workspace_active = !!finalUser.tenant?.virtual_workspace?.is_active;
  if (finalUser && finalUser.role) {
    if (typeof finalUser.role === 'object' && finalUser.role.name) {
      finalUser.role = finalUser.role.name;
    }
    if (typeof finalUser.role === 'string') {
      finalUser.role = finalUser.role.toUpperCase();
    }
  }
  // MFA is mandatory for every account that reaches this normalizer (MSME
  // customers use a separate context/login entirely) — ProtectedRoute reads
  // this flag to force the setup screen for accounts that don't have it yet.
  finalUser.mfaEnabled = !!(finalUser.mfa_email_enabled || finalUser.mfa_totp_enabled || finalUser.mfa_passkey_enabled);
  // Gates PageTour.jsx's first-time-visit overlay — defaults to {} so every
  // read site can do a plain `user.tour_flags[pageKey]` without a null check,
  // whether this came from a fresh account (column default) or an older
  // response shape that predates the field entirely.
  finalUser.tour_flags = finalUser.tour_flags || {};
  return finalUser;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [accessChoice, setAccessChoice] = useState(null);   // the person's accesses, set only when there is more than one to choose from
  // Several different logins kept in this browser (see utils/savedAccounts.js). Not the same thing as the access chooser below, which is for
  // ONE e-mail and password that holds more than one kind of access.
  const [savedAccounts, setSavedAccounts] = useState(() => listSaved());
  const [accessCount, setAccessCount] = useState(1);       // how many kinds of access this login has; the "Switch account" button shows only above 1
  const [token, setToken] = useState(() => localStorage.getItem('token') || getCookie('cred2tech_token'));
  const [isLoading, setIsLoading] = useState(true);
  // True the instant the liveness poll (below) finds this exact session was
  // revoked or banned while the tab was open — drives SessionRevokedModal.
  // Deliberately does NOT itself clear token/user: doing so would flip
  // isAuthenticated false and let ProtectedRoute silently redirect out from
  // under the popup before the user ever sees it or gets to pick Login vs
  // Sign Up. That only happens once they click through the modal (see
  // acknowledgeSessionRevoked).
  const [sessionRevoked, setSessionRevoked] = useState(false);

  // Re-reads whatever token is currently in localStorage/cookie and
  // rehydrates user/token state from it. Exposed (not just used on mount)
  // because this context and MsmeAuthContext are two independent React
  // contexts that both read/write the same `token` localStorage slot —
  // MsmeAuthContext.login() writes a fresh token there directly, but has no
  // way to update *this* context's own in-memory state. Without calling
  // this afterward, an MSME customer who navigates to a shared route like
  // /tickets (served by AppLayout, which uses this context) would hit a
  // stale isAuthenticated:false from before they logged in and get bounced
  // to /login — i.e. appear to "log out" even though their session is fine.
  // A failed /auth/me is only proof the token is bad when the backend
  // actually said so (401). A network error, timeout, or 5xx just means the
  // backend was briefly unreachable — during a DR failover window, a
  // deploy, or any other transient blip — and must NOT be treated as "log
  // this person out". Retries with backoff first, since most blips this is
  // built to ride out resolve within a few seconds; only a genuine 401 (at
  // any attempt) clears the session immediately.
  const syncFromStorage = useCallback(async () => {
    const storedToken = localStorage.getItem('token') || getCookie('cred2tech_token');
    if (!storedToken) {
      setToken(null);
      setUser(null);
      return null;
    }

    const delaysMs = [0, 1000, 2000, 3000]; // ~6s of total retry budget
    let lastError = null;
    for (const delay of delaysMs) {
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
      try {
        // skipAuthRedirect: a dead token is handled right below (cleared, "not signed in"), which lets ProtectedRoute send the
        // person to /login WITH the page they wanted. The shared interceptor's hard redirect would drop that page, and would
        // throw people opening an e-mail/SMS link (reset password, consent, ITR/GST authorisation) off the link entirely.
        const userData = await getMe({ skipAuthRedirect: true });
        const finalUser = normalizeUser(userData);
        setToken(storedToken);
        setUser(finalUser);
        // an account kept in the saved list stays current (name, role) whenever it is the one in use
        if (refreshSaved(finalUser, storedToken)) setSavedAccounts(listSaved());
        return finalUser;
      } catch (err) {
        lastError = err;
        if (err.response?.status === 401) break; // definitively invalid — no point retrying
      }
    }

    if (lastError?.response?.status === 401) {
      // Token is genuinely invalid/expired — clear everything
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      deleteCookie('cred2tech_token');
      setToken(null);
      setUser(null);
      return null;
    }

    // Backend still unreachable after retries: keep the token (it may well
    // still be valid) and keep isLoading true rather than rendering routes
    // against a null user — schedule another attempt rather than giving up.
    setTimeout(() => { syncFromStorage(); }, 10000);
    return undefined;
  }, []);

  // On mount, try to rehydrate current user from stored token. Only clears
  // the loading state once syncFromStorage has actually resolved to a
  // definite answer (authenticated or genuinely not) — a transient failure
  // re-schedules itself internally rather than resolving early, so this
  // intentionally does not use .finally().
  useEffect(() => {
    (async () => {
      const result = await syncFromStorage();
      if (result !== undefined) setIsLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persists a real session the same way every completed-auth path ends up
  // (fresh login + MFA, trusted-device skip, or first-time MFA setup
  // completion) — extracted so every call site stays in sync instead of
  // duplicating the storage logic.
  const persistSession = useCallback((newToken, rawUser) => {
    localStorage.setItem('token', newToken);
    // Clear any MSME-portal session marker so 401 handling routes to /login
    localStorage.removeItem('roleName');
    setCookie('cred2tech_token', newToken, 7); // 7 days expiry
    setToken(newToken);
    const finalUser = normalizeUser(rawUser);
    setUser(finalUser);

    // "Add another account": this sign-in is the new account, so keep it next to the one the person came from. Any other sign-in just
    // refreshes the entry if that account is already saved. Nothing is ever saved unless the person started "Add another account".
    if (pendingAdd()) {
      endAdd();
      const saved = saveAccount(finalUser, newToken);
      if (saved.ok) toast.success(`${finalUser.name || 'Account'} added. Switch between accounts from "Accounts" in the menu.`);
      else if (saved.reason === 'full') toast.error(`You can keep up to ${MAX_SAVED_ACCOUNTS} accounts. Remove one first; this sign-in was not saved.`);
      else toast.error('This account cannot be kept in the saved list.');
    } else {
      refreshSaved(finalUser, newToken);
    }
    setSavedAccounts(listSaved());

    // virtual_workspace_active / virtual_workspace_restricted_nav_item_ids
    // aren't on this login/MFA response shape (see normalizeUser's comment
    // above) — without a follow-up, Sidebar.jsx's Virtual Workspace gate
    // reads them as false/[], which for a restricted (Free-plan, or a
    // limited-feature paid plan) DSA tenant means an entirely EMPTY sidebar
    // right after login, correcting only on the next full page reload
    // (syncFromStorage's mount-time getMe() call).
    // React Router's client-side navigate() after login never triggers
    // that reload, so without this the gap wasn't "moments" at all — it
    // was the whole session. Fire-and-forget here so it's fixed within
    // moments instead, without blocking the synchronous return below that
    // callers use for their own immediate post-login redirect.
    getMe().then((full) => setUser(normalizeUser(full))).catch(() => {});

    // One e-mail and password can hold several kinds of access (sourcing partner, lender, ESR API client ...). Only then is the chooser shown;
    // an account with a single access (the normal case) goes straight in. A failure here must never block a login.
    api.get('/auth/accesses').then((r) => {
      const list = (r.data && r.data.accesses) || [];
      if (list.length > 1) setAccessChoice(list);
    }).catch(() => {});

    return finalUser;
  }, []);

  // Knows how many accesses the signed-in login has (for the "Switch account" button). Re-checked whenever the session changes; a failure
  // just leaves the count at 1, so nothing extra is drawn.
  useEffect(() => {
    if (!token) { setAccessCount(1); return undefined; }
    let off = false;
    api.get('/auth/accesses', { skipAuthRedirect: true })
      .then((r) => { if (!off) setAccessCount(((r.data && r.data.accesses) || []).length || 1); })
      .catch(() => {});
    return () => { off = true; };
  }, [token]);

  // "Switch account": shows the same chooser again, from inside the app.
  const openAccessSwitcher = useCallback(async () => {
    try {
      const r = await api.get('/auth/accesses');
      const list = (r.data && r.data.accesses) || [];
      if (list.length > 1) setAccessChoice(list);
    } catch { toast.error('Could not load your accounts. Try again.'); }
  }, []);

  // Continue as the access the person picked: a fresh session for it, then a clean start so nothing from the other access is left on screen.
  const chooseAccess = useCallback(async (picked) => {
    const current = (accessChoice || []).find((a) => a.current);
    if (current && picked.user_id !== null && current.user_id === picked.user_id) { setAccessChoice(null); return; }
    try {
      // A white-label organisation lives on its own site: the server gives the address to open, with a short-lived single-use code.
      if (picked.org_id) {
        const { data } = await api.post('/auth/org-handoff', { org_id: picked.org_id });
        window.location.assign(data.url);
        return;
      }
      const { data } = await api.post('/auth/switch-access', { user_id: picked.user_id });
      localStorage.setItem('token', data.token);
      localStorage.removeItem('roleName');
      setCookie('cred2tech_token', data.token, 7);
      window.location.assign('/');
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Could not open that access. Try again.');
    }
  }, [accessChoice]);

  // Every staff/DSA/admin account now requires MFA, so this never returns a
  // logged-in user directly anymore — it returns either an mfaRequired
  // (already has a method set up) or mfaSetupRequired (first time) shape,
  // which LoginPage branches on to navigate to /mfa-challenge or /mfa-setup.
  const login = useCallback(async (email, password) => {
    return await loginApi(email, password);
  }, []);

  const verifyMfaChallenge = useCallback(async ({ challengeToken, method, code, trustDevice = false }) => {
    let data;
    if (method === 'TOTP') data = await mfaApi.challengeVerifyTotp(challengeToken, code, trustDevice);
    else if (method === 'EMAIL_OTP') data = await mfaApi.challengeVerifyEmailOtp(challengeToken, code, trustDevice);
    else if (method === 'MOBILE_OTP') data = await mfaApi.challengeVerifyMobileOtp(challengeToken, code, trustDevice);
    else if (method === 'BACKUP_CODE') data = await mfaApi.challengeVerifyBackupCode(challengeToken, code, trustDevice);
    else if (method === 'PASSKEY') data = await mfaApi.challengePasskeyVerify(challengeToken, code, trustDevice);   // `code` is the device's signed answer
    else throw new Error('Unknown verification method');
    return persistSession(data.token, data.user);
  }, [persistSession]);

  // Local-dev only — mirrors verifyMfaChallenge but skips real code
  // verification entirely (mfaApi.challengeDevBypass's backend hard-refuses
  // once NODE_ENV === 'production').
  const devBypassMfaChallenge = useCallback(async (challengeToken) => {
    const data = await mfaApi.challengeDevBypass(challengeToken);
    return persistSession(data.token, data.user);
  }, [persistSession]);

  // Called once at least one MFA method has been confirmed during forced
  // first-time setup — the setup endpoints (mfa.service.js finalizeSetupSuccess)
  // return the same {token, user} shape a completed challenge does.
  const completeMfaSetup = useCallback((data) => {
    if (!data.setupComplete) return null;
    return persistSession(data.token, data.user);
  }, [persistSession]);

  // Called when /auth/login itself returns loginComplete: true — this
  // browser presented a still-valid "trust this device" cookie for this
  // exact account, so the backend skipped the MFA challenge entirely and
  // already issued a real session (auth.service.js loginUser +
  // mfa.service.js finalizeTrustedDeviceLogin). Same {token, user} shape as
  // a completed challenge/setup.
  const applyTrustedDeviceLogin = useCallback((data) => {
    if (!data.loginComplete) return null;
    return persistSession(data.token, data.user);
  }, [persistSession]);

  // Re-fetches /auth/me and updates the in-memory user — used after an
  // already-authenticated old-session account (no setupToken, redirected
  // here by ProtectedRoute) completes MFA setup via the /manage/* endpoints,
  // so mfaEnabled flips to true without needing a fresh login.
  const refreshUser = useCallback(async () => {
    const userData = await getMe();
    const finalUser = normalizeUser(userData);
    setUser(finalUser);
    return finalUser;
  }, []);

  // Called by PageTour.jsx once a screen's walkthrough is finished/skipped.
  // Updates the in-memory user immediately (every PageTour instance reads
  // `user.tour_flags` straight from this context, so this alone is enough
  // to stop any other mounted tour for the same pageKey from starting) and
  // fires the tiny PATCH in the background — a failed request just means
  // this one completion doesn't sync to other devices; it still won't
  // re-show on THIS device since the in-memory/next-getMe state already has
  // it, and the next successful call elsewhere corrects the account either
  // way, so there's nothing to retry or surface an error for here.
  const markTourSeen = useCallback((pageKey, value = true) => {
    setUser((prev) => (prev ? { ...prev, tour_flags: { ...prev.tour_flags, [pageKey]: value } } : prev));
    updateTourFlagApi(pageKey, value).catch(() => {});
  }, []);

  // Ends one session on the server (best effort: the browser forgets it either way). Nothing waits for it and nothing depends on it.
  const endServerSession = useCallback((tok) => {
    if (!tok) return;
    api.post('/auth/logout', {}, { headers: { Authorization: `Bearer ${tok}` }, skipAuthRedirect: true }).catch(() => {});
  }, []);

  // Forgets the login currently in use, leaving the saved list as it is.
  const clearActive = useCallback(() => {
    endServerSession(localStorage.getItem('token'));
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('roleName');
    deleteCookie('cred2tech_token');
    setToken(null);
    setUser(null);
  }, [endServerSession]);

  // Signs out of everything in this browser: the login in use AND every saved account (idle sign-out and "log out of all accounts").
  const logout = useCallback(() => {
    listSaved().forEach((a) => endServerSession(a.token));
    clearSaved();
    setSavedAccounts([]);
    endAdd();
    clearActive();
  }, [clearActive, endServerSession]);

  // ---- Saved accounts (several different logins in one browser) ----

  // Makes `tok` the login in use and starts the app fresh on it (a full load, so nothing of the previous account stays in memory).
  const activateToken = useCallback((tok) => {
    localStorage.setItem('token', tok);
    localStorage.removeItem('user');
    localStorage.removeItem('roleName');
    setCookie('cred2tech_token', tok, 7);
    window.location.assign('/');
  }, []);

  // Asks the server whether a stored session is still good, with THAT token (the shared request layer keeps an explicit header).
  const checkToken = useCallback(async (tok) => {
    try {
      const res = await api.get('/auth/me', { headers: { Authorization: `Bearer ${tok}` }, skipAuthRedirect: true });
      return { ok: true, user: normalizeUser(res.data) };
    } catch (err) {
      return { ok: false, expired: err?.response?.status === 401 };
    }
  }, []);

  // Switch to a saved account: check its session is still alive, keep the account being left so the person can come back, then reload on it.
  const switchToSavedAccount = useCallback(async (id) => {
    const target = findSaved(id);
    if (!target) return false;
    if (user && String(user.id) === String(id)) return true;
    if (user) {
      const kept = saveAccount(user, localStorage.getItem('token') || token);
      if (!kept.ok && kept.reason === 'full') {
        toast.error(`You can keep up to ${MAX_SAVED_ACCOUNTS} accounts. Remove one first, then switch.`);
        return false;
      }
    }
    const check = await checkToken(target.token);
    if (!check.ok) {
      if (check.expired) {
        removeSaved(target.id);
        setSavedAccounts(listSaved());
        toast.error(`${target.name || 'That account'}'s login has expired. Use "Add another account" to sign in to it again.`);
      } else {
        toast.error('Could not reach the server. Check your connection and try again.');
      }
      return false;
    }
    refreshSaved(check.user, target.token);
    activateToken(target.token);
    return true;
  }, [user, token, checkToken, activateToken]);

  // "Add another account": keep the account in use, step to the sign-in page, and (once the new sign-in completes) keep that one too.
  const addAnotherAccount = useCallback(() => {
    if (!user || !canSaveAccount(user)) { toast.error('This account cannot be kept in the saved list.'); return; }
    const kept = saveAccount(user, localStorage.getItem('token') || token);
    if (!kept.ok) {
      toast.error(kept.reason === 'full' ? `You can keep up to ${MAX_SAVED_ACCOUNTS} accounts. Remove one first.` : 'This account cannot be kept in the saved list.');
      return;
    }
    beginAdd(user.id);
    // only this browser forgets the login in use; its server session stays alive because it is saved
    localStorage.removeItem('token'); localStorage.removeItem('user'); localStorage.removeItem('roleName');
    deleteCookie('cred2tech_token');
    window.location.assign('/login');
  }, [user, token]);

  // Backs out of "Add another account": return to the account the person came from.
  const cancelAddAccount = useCallback(async () => {
    const pending = pendingAdd();
    endAdd();
    const back = pending && findSaved(pending.from);
    if (back) {
      const check = await checkToken(back.token);
      if (check.ok) { activateToken(back.token); return; }
      if (check.expired) { removeSaved(back.id); setSavedAccounts(listSaved()); }
    }
    window.location.assign('/login');
  }, [checkToken, activateToken]);

  // Signs out of the account in use only. If other accounts are saved, carry on in the first one that is still signed in.
  // Returns 'switched' (the page is reloading onto another account) or 'signed_out' (nobody is left; the caller sends the person to /login).
  const logoutCurrentAccount = useCallback(async () => {
    const leaving = user ? user.id : null;
    if (leaving !== null) removeSaved(leaving);
    endServerSession(localStorage.getItem('token'));
    for (const next of listSaved()) {
      const check = await checkToken(next.token);
      if (check.ok) {
        refreshSaved(check.user, next.token);
        activateToken(next.token);
        return 'switched';
      }
      if (check.expired) removeSaved(next.id);
    }
    setSavedAccounts(listSaved());
    // nobody else is signed in here: an ordinary full sign-out (the saved list is already empty, or holds only unreachable accounts which are kept)
    localStorage.removeItem('token'); localStorage.removeItem('user'); localStorage.removeItem('roleName');
    deleteCookie('cred2tech_token');
    setToken(null);
    setUser(null);
    return 'signed_out';
  }, [user, endServerSession, checkToken, activateToken]);

  // Removes a saved account that is not the one in use (this ends its server session too).
  const removeSavedAccount = useCallback((id) => {
    if (user && String(user.id) === String(id)) return;
    const target = findSaved(id);
    if (target) endServerSession(target.token);
    removeSaved(id);
    setSavedAccounts(listSaved());
  }, [user, endServerSession]);

  // The saved list is shared by every tab of this browser: keep this tab's copy current when another tab changes it.
  useEffect(() => {
    const onStorage = (e) => { if (e.key === SAVED_ACCOUNTS_KEY || e.key === null) setSavedAccounts(listSaved()); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Live "your session was revoked/banned" check — a real login (an actual
  // UserSession row auth.middleware.js checks on every request), not the
  // idle timer above, can be killed from another device via Active Sessions
  // at any moment. Polls while a tab is open and authenticated; skips its
  // own request's 401 past the shared interceptor's silent redirect
  // (skipAuthRedirect) so this handler decides what happens instead.
  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;

    const checkLiveness = async () => {
      try {
        // a liveness probe, not a profile fetch: same 401-on-revoked contract, no user lookup behind it
        await api.get('/auth/session-status', { skipAuthRedirect: true });
      } catch (err) {
        if (cancelled || err?.response?.status !== 401) return;
        // Suppress the shared interceptor for any other in-flight/future
        // call too, not just this one — otherwise a second call 401ing a
        // moment later could still silently redirect the popup away.
        setSuppressAuthRedirect(true);
        setSessionRevoked(true);
      }
    };

    const intervalId = setInterval(checkLiveness, SESSION_LIVENESS_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, [token]);

  // SessionRevokedModal's Login/Sign Up buttons both call this before
  // navigating — it's the only place sessionRevoked actually triggers the
  // real logout (clearing token/user, which is what lets ProtectedRoute
  // send them to /login on the next render) and re-arms the shared
  // interceptor for the next session.
  const acknowledgeSessionRevoked = useCallback(() => {
    setSuppressAuthRedirect(false);
    setSessionRevoked(false);
    // only the revoked account goes; another saved account (if any) carries on, otherwise this is a plain sign-out
    logoutCurrentAccount();
  }, [logoutCurrentAccount]);

  // Auto-logout after IDLE_TIMEOUT_MS with zero activity anywhere on the
  // page — a single setTimeout that gets cleared and restarted on every
  // activity event, rather than a polling interval, so it costs nothing
  // between events regardless of how bursty mousemove/scroll get. Only
  // armed while actually signed in — no point running it on /login itself,
  // and it must disarm immediately on logout (this session's own action or
  // a previous idle-timeout) so it can't loop.
  useEffect(() => {
    // Installed app: stays signed in for its 90-day session, so no idle auto-logout.
    if (!token || isPwa()) return undefined;

    let timeoutId;
    const handleIdle = () => {
      logout();
      toast.error("You've been signed out due to inactivity.");
    };
    const resetTimer = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(handleIdle, IDLE_TIMEOUT_MS);
    };

    resetTimer();
    ACTIVITY_EVENTS.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));

    return () => {
      clearTimeout(timeoutId);
      ACTIVITY_EVENTS.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [token, logout]);

  const value = {
    user,
    token,
    isLoading,
    isAuthenticated: !!token,
    accessCount,
    openAccessSwitcher,
    savedAccounts,
    maxSavedAccounts: MAX_SAVED_ACCOUNTS,
    canSaveCurrentAccount: canSaveAccount(user),
    switchToSavedAccount,
    addAnotherAccount,
    cancelAddAccount,
    logoutCurrentAccount,
    removeSavedAccount,
    login,
    verifyMfaChallenge,
    devBypassMfaChallenge,
    completeMfaSetup,
    applyTrustedDeviceLogin,
    refreshUser,
    syncFromStorage,
    markTourSeen,
    logout,
    sessionRevoked,
    acknowledgeSessionRevoked,
    hasRole: (roles) => {
      if (!user?.role) return false;
      return Array.isArray(roles)
        ? roles.includes(user.role)
        : user.role === roles;
    },
    hasTenantType: (types) => {
      if (!user?.tenant_type) return false;
      return Array.isArray(types)
        ? types.includes(user.tenant_type)
        : user.tenant_type === types;
    }
  };

  return (
    <AuthContext.Provider value={value}>
      {accessChoice && token
        ? <ChooseAccess accesses={accessChoice} onChoose={chooseAccess} onSignOut={() => { setAccessChoice(null); logout(); }} />
        : children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
