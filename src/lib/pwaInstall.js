// Pure helpers for the "Install app" buttons (login, register, sidebar). No React, no window access at import time,
// so they can be unit-tested (tests/pwa_install.test.cjs).
//
// The browser's own install offer (Chrome/Edge/Samsung Internet) is captured early by the script in index.html and kept
// on window.__c2tInstall; iOS has no install API, so there the button explains "Share, then Add to Home Screen".

export const SMALL_SCREEN_QUERY = '(max-width: 820px)';
export const INSTALLED_KEY = 'c2t_pwa_installed_at';
const HIDE_AFTER_INSTALL_MS = 30 * 24 * 60 * 60 * 1000; // if the app is uninstalled later, the button comes back

export function isStandalone(win) {
  try {
    return win.navigator.standalone === true
      || win.matchMedia('(display-mode: standalone)').matches
      || win.matchMedia('(display-mode: fullscreen)').matches;
  } catch { return false; }
}

export function isIosDevice(nav) {
  const ua = (nav && nav.userAgent) || '';
  return /iphone|ipad|ipod/i.test(ua) || (nav && nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
}

/**
 * What the install button should do right now.
 *   'hidden'  nothing to offer: wide screen, already running as the installed app, or installed recently
 *   'native'  the browser's install prompt is available: one tap installs
 *   'ios'     show the Share, then Add to Home Screen steps
 *   'manual'  no prompt available (yet): show the browser-menu steps
 */
export function installMode({ small, standalone, isOrg, installedAt, now, hasPrompt, ios }) {
  if (!small || standalone || isOrg) return 'hidden';
  if (installedAt && now - installedAt < HIDE_AFTER_INSTALL_MS) return 'hidden';
  if (hasPrompt) return 'native';
  if (ios) return 'ios';
  return 'manual';
}
