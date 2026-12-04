import axios from 'axios';
import { getApiBaseUrl } from '../lib/apiBase';
import { isPwa } from '../lib/isPwa';
import { isPublicPath, rememberReturnTo } from '../utils/returnTo';

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  // Required for the cross-app SSO cookie (c2t_sso): the frontend origin
  // (app.cred2tech.com) and API origin (prod.api.cred2tech.com) are
  // different subdomains, so without credentials the browser silently
  // discards any Set-Cookie the backend sends back — including the one on
  // a normal MSME OTP verify, which is what's supposed to bootstrap SSO on
  // scheme.cred2tech.com in the first place. The backend's CORS already
  // allows credentials from every allow-listed origin, so this is safe
  // globally, not just on the sso-check/sso-logout calls.
  withCredentials: true,
});

// Request interceptor: attach Bearer token automatically
api.interceptors.request.use(
  (config) => {
    // Same-origin /api on a white-label org's site, the build-time API address on the main app (lib/apiBase.js)
    config.baseURL = getApiBaseUrl();
    // Installed app: tells the backend to issue a 90-day session instead of the browser's 1 day.
    if (isPwa()) config.headers['X-Client-Mode'] = 'pwa';
    // Don't clobber an Authorization header a caller already set explicitly —
    // the MFA setup/challenge flow (src/api/mfaService.js) authenticates with
    // its own short-lived, non-session token instead of the stored one, since
    // the user isn't fully logged in yet at that point.
    if (config.headers.Authorization) return config;
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Transient-failure retry for GET requests only (safe to repeat — never
// mutates anything): a network error or 5xx during a brief backend blip
// (a DR failover window, a deploy, momentary infra hiccup) gets retried a
// couple of times with short backoff before the caller ever sees an error,
// so a short interruption doesn't surface as a visible failure in the UI.
// Never retries 4xx (a real client error, retrying won't help) or non-GET
// requests (retrying a POST/PUT/DELETE blind risks a duplicate side
// effect). Opt out per-request with { skipRetry: true } in the request
// config, for callers that need to fail fast instead (e.g. a request
// already wrapped in its own retry/polling loop).
const RETRY_DELAYS_MS = [500, 1500];
const isRetryableFailure = (error) => {
  if (error.config?.skipRetry) return false;
  if ((error.config?.method || 'get').toLowerCase() !== 'get') return false;
  if (!error.response) return true; // network error / timeout, no response at all
  return error.response.status >= 500;
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (isRetryableFailure(error)) {
      const attempt = error.config.__retryCount || 0;
      if (attempt < RETRY_DELAYS_MS.length) {
        error.config.__retryCount = attempt + 1;
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
        return api(error.config);
      }
    }
    return Promise.reject(error);
  }
);

// Set by AuthContext's session-liveness poll the instant it detects the
// current session was revoked/banned mid-use — once true, every 401 from
// here on is left for that flow's own SessionRevokedModal to handle instead
// of this interceptor silently redirecting out from under it. Reset back to
// false (module reload on a hard refresh, or explicitly by
// AuthContext#acknowledgeSessionRevoked once the user clicks through the
// popup) so a genuine fresh-page-load 401 still gets the plain silent
// redirect below, per "if he refreshes the page directly logout the user".
let suppressAuthRedirect = false;
export const setSuppressAuthRedirect = (value) => {
  suppressAuthRedirect = value;
};

// Response interceptor: handle 401 globally
//
// Deliberately unchanged for a *revoked* session too, not just an
// expired/invalid one: a fresh page load (including the device that just
// got revoked hitting refresh) should just land back on the login page like
// any other 401 would, not pop up a modal on top of a blank booting page.
// The *live*, no-refresh-needed "your session was just revoked" experience
// (see AuthContext's session-liveness poll + SessionRevokedModal) is handled
// separately: that poll's own request opts out via `skipAuthRedirect` so its
// very first 401 never triggers this redirect, and then flips
// `suppressAuthRedirect` above so any *other* call made while the popup is
// still up doesn't race it into a silent redirect either.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      if (error.config?.skipAuthRedirect || suppressAuthRedirect) {
        return Promise.reject(error);
      }
      // Token expired or invalid — clear session and redirect to the login
      // page for whichever portal (DSA vs MSME direct) the session belongs to
      const isMsmeSession =
        localStorage.getItem('roleName') === 'MSME_CUSTOMER' ||
        window.location.pathname.startsWith('/msme');
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      localStorage.removeItem('roleName');
      const loginPath = isMsmeSession ? '/msme/login' : '/login';
      // A page opened from an e-mail/SMS link (consent, ITR/GST authorisation, password reset...) works with no session, so a dead
      // token left in the browser must never throw the person to the login page and lose the link they came for.
      if (isPublicPath(window.location.pathname)) {
        return Promise.reject(error);
      }
      if (window.location.pathname !== loginPath) {
        // Remember where they were going so signing in again brings them back to it rather than the home page.
        if (!isMsmeSession) rememberReturnTo(window.location);
        window.location.href = loginPath;
      }
    }
    return Promise.reject(error);
  }
);

export default api;
