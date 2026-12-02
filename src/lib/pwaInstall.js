// Pure helpers for the "Install app" buttons (login, register, sidebar), on phones AND desktops. No React, no window
// access at import time, so they can be unit-tested (tests/pwa_install.test.cjs).
//
// The browser's own install offer (Chrome/Edge/Samsung Internet) is captured early by the script in index.html and kept
// on window.__c2tInstall. Where there is no install API (iOS, Safari on a Mac) the button explains the manual steps.

export const INSTALLED_KEY = 'c2t_pwa_installed_at';
const HIDE_AFTER_INSTALL_MS = 30 * 24 * 60 * 60 * 1000; // if the app is uninstalled later, the button comes back

export function isStandalone(win) {
  try {
    return win.navigator.standalone === true
      || win.matchMedia('(display-mode: standalone)').matches
      || win.matchMedia('(display-mode: fullscreen)').matches
      || win.matchMedia('(display-mode: window-controls-overlay)').matches;
  } catch { return false; }
}

export function isIosDevice(nav) {
  const ua = (nav && nav.userAgent) || '';
  return /iphone|ipad|ipod/i.test(ua) || (!!nav && nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
}

/** What kind of browser this is, for choosing the right steps. */
export function platformOf(nav) {
  const ua = (nav && nav.userAgent) || '';
  const ios = isIosDevice(nav);
  const mobile = ios || /android|mobile|iemobile/i.test(ua);
  const firefox = /firefox|fxios/i.test(ua);
  const safari = /safari/i.test(ua) && !/chrome|crios|chromium|edg|opr|android|fxios/i.test(ua);
  return { ios, mobile, desktop: !mobile, firefox, safari };
}

/**
 * Which steps to show when the browser has no one-tap prompt.
 *   'ios'            Share, then Add to Home Screen
 *   'desktop-safari' File menu, then Add to Dock
 *   'desktop'        the install icon in the address bar / browser menu (Chrome, Edge, Brave)
 *   'mobile'         browser menu, then Install app / Add to Home screen
 */
export function stepsKind(p) {
  if (p.ios) return 'ios';
  if (p.desktop && p.safari) return 'desktop-safari';
  if (p.desktop) return 'desktop';
  return 'mobile';
}

/**
 * What the install button should do right now.
 *   'hidden'  nothing to offer: already running as the installed app, installed recently, a white-label host,
 *             or a desktop Firefox (it cannot install web apps)
 *   'native'  the browser's install prompt is available: one tap installs
 *   'manual'  no prompt available (yet): show the steps for this browser (see stepsKind)
 */
export function installMode({ standalone, isOrg, installedAt, now, hasPrompt, unsupported }) {
  if (standalone || isOrg || unsupported) return 'hidden';
  if (installedAt && now - installedAt < HIDE_AFTER_INSTALL_MS) return 'hidden';
  return hasPrompt ? 'native' : 'manual';
}
