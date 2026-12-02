import { useCallback, useEffect, useState } from 'react';
import { INSTALLED_KEY, installMode, isStandalone, platformOf, stepsKind } from '../lib/pwaInstall';

const readInstalledAt = () => {
  try { const n = Number(localStorage.getItem(INSTALLED_KEY)); return Number.isFinite(n) && n > 0 ? n : 0; } catch { return 0; }
};
const writeInstalledAt = () => {
  const now = Date.now();
  try { localStorage.setItem(INSTALLED_KEY, String(now)); } catch { /* private mode: the button just may show again */ }
  return now;
};

// Shared by every Install button, so installing from one hides all of them.
export default function usePwaInstall() {
  const [deferred, setDeferred] = useState(() => window.__c2tInstall || null);
  const [installedAt, setInstalledAt] = useState(readInstalledAt);

  useEffect(() => {
    const onReady = () => setDeferred(window.__c2tInstall || null);
    const onInstalled = () => { window.__c2tInstall = null; setDeferred(null); setInstalledAt(writeInstalledAt()); };
    window.addEventListener('c2t-install-ready', onReady);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('c2t-install-ready', onReady);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const platform = platformOf(window.navigator);
  const mode = installMode({
    standalone: isStandalone(window),
    isOrg: document.documentElement.classList.contains('c2t-org'), // set by index.html on a white-label organisation's host
    installedAt,
    now: Date.now(),
    hasPrompt: !!deferred,
    unsupported: platform.desktop && platform.firefox, // desktop Firefox cannot install web apps
  });

  // Runs the browser's own install prompt. Returns 'accepted' | 'dismissed' | 'unavailable'.
  const install = useCallback(async () => {
    const evt = deferred;
    if (!evt) return 'unavailable';
    let outcome = 'dismissed';
    try {
      await evt.prompt();
      const choice = await evt.userChoice;
      if (choice && choice.outcome === 'accepted') { outcome = 'accepted'; setInstalledAt(writeInstalledAt()); }
    } catch { outcome = 'unavailable'; /* the browser refused to show it twice */ }
    window.__c2tInstall = null; // a prompt event can be used once; the browser fires a new one when it is allowed to
    setDeferred(null);
    return outcome;
  }, [deferred]);

  return { mode, steps: stepsKind(platform), desktop: platform.desktop, install };
}
