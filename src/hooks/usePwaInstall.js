import { useCallback, useEffect, useState } from 'react';
import { INSTALLED_KEY, SMALL_SCREEN_QUERY, installMode, isIosDevice, isStandalone } from '../lib/pwaInstall';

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
  const [small, setSmall] = useState(() => window.matchMedia(SMALL_SCREEN_QUERY).matches);
  const [installedAt, setInstalledAt] = useState(readInstalledAt);

  useEffect(() => {
    const onReady = () => setDeferred(window.__c2tInstall || null);
    const onInstalled = () => { window.__c2tInstall = null; setDeferred(null); setInstalledAt(writeInstalledAt()); };
    const mq = window.matchMedia(SMALL_SCREEN_QUERY);
    const onMq = (e) => setSmall(e.matches);
    window.addEventListener('c2t-install-ready', onReady);
    window.addEventListener('appinstalled', onInstalled);
    mq.addEventListener('change', onMq);
    return () => {
      window.removeEventListener('c2t-install-ready', onReady);
      window.removeEventListener('appinstalled', onInstalled);
      mq.removeEventListener('change', onMq);
    };
  }, []);

  const mode = installMode({
    small,
    standalone: isStandalone(window),
    isOrg: document.documentElement.classList.contains('c2t-org'), // set by index.html on a white-label organisation's host
    installedAt,
    now: Date.now(),
    hasPrompt: !!deferred,
    ios: isIosDevice(window.navigator),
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

  return { mode, install };
}
