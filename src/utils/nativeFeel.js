// Native-app feel on touch devices (phones / tablets / the installed PWA). Desktop mice are untouched.
//
//  1. The PAGE never zooms: no pinch (iOS ignores user-scalable=no, so its gesture events are cancelled here), no
//     double-tap zoom (CSS touch-action does it; a small fallback covers old iOS), and if a zoom ever sticks anyway
//     (older iOS focusing a field) it is snapped back. Anything that really needs zoom opts in with [data-allow-zoom]
//     (the org chart zooms its own canvas and does not need this).
//  2. Typing: <html> gets `c2t-typing` while a text field has focus (CSS hides the tab bar / floating button), and a
//     field hidden behind the keyboard is scrolled into view.
//  3. Small native touches: a light haptic tick on tab/FAB taps (Android), and no long-press "context menu" on app chrome.
//
// Every listener is passive or only acts on a rare event (a pinch, a quick second tap), so scrolling is never held up.

const ALLOW_ZOOM = '[data-allow-zoom]';
const INTERACTIVE = 'a, button, input, select, textarea, label, summary, [role="button"], [role="tab"], [role="menuitem"], [role="option"], [contenteditable="true"]';
const TEXT_FIELD = /^(text|search|tel|url|email|password|number|date|datetime-local|month|time|week)$/i;

const isField = (el) => !!el && ((el.tagName === 'INPUT' && TEXT_FIELD.test(el.type || 'text')) || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
const within = (target, selector) => !!(target && target.closest && target.closest(selector));

export function initNativeFeel() {
  if (typeof window === 'undefined' || window.__c2tNativeFeel) return;
  window.__c2tNativeFeel = true;

  const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  if (!coarse && !((navigator.maxTouchPoints || 0) > 0)) return; // a plain desktop: nothing to do

  const root = document.documentElement;
  root.classList.add('c2t-touch');

  // ── 1. No page zoom ───────────────────────────────────────────────────────────────
  // iOS Safari / the installed iOS app: pinch arrives as gesture events and ignores user-scalable=no.
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((name) => {
    document.addEventListener(name, (e) => { if (!within(e.target, ALLOW_ZOOM)) e.preventDefault(); }, { passive: false });
  });

  // Double-tap zoom is switched off by `touch-action` (index.css). For browsers that still honour it, a quick SECOND tap on
  // something that is not a control is cancelled. Controls and anything clickable are never touched, so no tap is ever lost.
  let lastTouchEnd = 0;
  document.addEventListener('touchend', (e) => {
    const now = Date.now();
    const quickSecondTap = now - lastTouchEnd < 320;
    lastTouchEnd = now;
    if (!quickSecondTap || e.touches.length > 0 || within(e.target, INTERACTIVE) || within(e.target, ALLOW_ZOOM)) return;
    try { if (window.getComputedStyle(e.target).cursor === 'pointer') return; } catch { /* keep going */ }
    e.preventDefault();
  }, { passive: false });

  // If the visual viewport ever ends up zoomed (an old iOS focus-zoom), put it back by re-applying the locked viewport.
  const vv = window.visualViewport;
  if (vv) {
    let fixing = false;
    const resetZoom = () => {
      if (fixing || vv.scale <= 1.02 || within(document.activeElement, ALLOW_ZOOM)) return;
      const meta = document.querySelector('meta[name="viewport"]');
      if (!meta) return;
      fixing = true;
      const content = meta.getAttribute('content');
      meta.setAttribute('content', content.replace(/maximum-scale=[^,]+/, 'maximum-scale=1') + ', ');
      requestAnimationFrame(() => { meta.setAttribute('content', content); fixing = false; });
    };
    vv.addEventListener('resize', resetZoom, { passive: true });
  }

  // ── 2. Typing ─────────────────────────────────────────────────────────────────────
  let leaveTimer = null;
  const reveal = (el) => {
    // After the keyboard has had time to open: only scroll when the field is actually hidden or off the top.
    setTimeout(() => {
      if (document.activeElement !== el || !el.getBoundingClientRect) return;
      const r = el.getBoundingClientRect();
      const viewHeight = (vv && vv.height) || window.innerHeight;
      if (r.bottom > viewHeight - 12 || r.top < 8) {
        try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch { el.scrollIntoView(); }
      }
    }, 320);
  };
  document.addEventListener('focusin', (e) => {
    clearTimeout(leaveTimer);
    if (isField(e.target)) { root.classList.add('c2t-typing'); reveal(e.target); }
  });
  document.addEventListener('focusout', () => {
    clearTimeout(leaveTimer);
    // Moving from one field to the next must not flash the bar back.
    leaveTimer = setTimeout(() => { if (!isField(document.activeElement)) root.classList.remove('c2t-typing'); }, 120);
  });

  // ── 3. Small native touches ───────────────────────────────────────────────────────
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduced && typeof navigator.vibrate === 'function') {
    document.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' && within(e.target, '.c2t-tab, .c2t-fab')) { try { navigator.vibrate(6); } catch { /* not allowed here */ } }
    }, { passive: true });
  }
  // Long-press on app chrome (buttons, icons, tab bar) must not open the browser's menu; text, fields and images in documents keep theirs.
  document.addEventListener('contextmenu', (e) => {
    if (within(e.target, 'input, textarea, [contenteditable="true"], [data-allow-save]')) return;
    if (within(e.target, 'button, [role="button"], svg, nav, .c2t-tabbar')) e.preventDefault();
  });
}
