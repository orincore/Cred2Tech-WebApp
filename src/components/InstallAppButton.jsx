import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, SquarePlus, X } from 'lucide-react';
import usePwaInstall from '../hooks/usePwaInstall';

// "Install app" button for phones AND computers: login pages, the register page and the sidebar.
//   variant "block"  full-width button under a form
//   variant "chip"   small button for a header
//   variant "nav"    a sidebar row (same look as the other sidebar items)
// Renders nothing inside the installed app, right after installing, on a white-label organisation's host, or on
// desktop Firefox (cannot install web apps). One tap installs when the browser offers it; otherwise a short dialog
// shows the steps for that browser.

const STEP = { display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, lineHeight: 1.45, color: 'var(--text-secondary, #475569)' };
const NUM = { width: 22, height: 22, borderRadius: 11, flexShrink: 0, background: 'var(--primary-subtle, #eef2ff)', color: 'var(--primary, #4f46e5)', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' };
const ICON = { display: 'inline', verticalAlign: '-2px' };
const LIST = { display: 'flex', flexDirection: 'column', gap: 12 };
const NOTE = { fontSize: 12.5, color: 'var(--text-tertiary, #64748b)', margin: 0 };

const Step = ({ n, children }) => <div style={STEP}><span style={NUM}>{n}</span><span>{children}</span></div>;

const InstallSteps = ({ steps }) => {
  if (steps === 'ios') {
    return (
      <div style={LIST}>
        <Step n="1">Tap the <Share size={15} style={ICON} aria-label="Share" /> Share button in your browser's toolbar.</Step>
        <Step n="2">Scroll down and tap <b>Add to Home Screen</b> <SquarePlus size={15} style={ICON} aria-hidden="true" />.</Step>
        <Step n="3">Tap <b>Add</b>. Cred2Tech now opens from your home screen like an app.</Step>
      </div>
    );
  }
  if (steps === 'desktop-safari') {
    return (
      <div style={LIST}>
        <Step n="1">In Safari's menu bar, open <b>File</b>.</Step>
        <Step n="2">Choose <b>Add to Dock…</b></Step>
        <Step n="3">Click <b>Add</b>. Cred2Tech now opens from your Dock in its own window.</Step>
        <p style={NOTE}>Needs Safari 17 (macOS Sonoma) or newer.</p>
      </div>
    );
  }
  if (steps === 'desktop') {
    return (
      <div style={LIST}>
        <Step n="1">Look for the install icon <Download size={15} style={ICON} aria-hidden="true" /> at the right end of the address bar and click it.</Step>
        <Step n="2">No icon? Open the browser menu (<b>⋮</b>), then choose <b>Install Cred2Tech</b> (Chrome: <b>Cast, save and share → Install page as app</b>; Edge: <b>Apps → Install this site as an app</b>).</Step>
        <Step n="3">Click <b>Install</b>. Cred2Tech now opens in its own window and can be pinned to your taskbar or Dock.</Step>
      </div>
    );
  }
  return (
    <div style={LIST}>
      <Step n="1">Open your browser menu (the <b>⋮</b> or <b>⋯</b> button).</Step>
      <Step n="2">Tap <b>Install app</b> or <b>Add to Home screen</b>.</Step>
      <Step n="3">Confirm. Cred2Tech now opens from your home screen like an app.</Step>
      <p style={NOTE}>Not in the menu? Open this page in Chrome and try again.</p>
    </div>
  );
};

const InstallDialog = ({ steps, desktop, onClose }) => createPortal(
  <div
    role="dialog"
    aria-modal="true"
    aria-label="Install Cred2Tech"
    onClick={onClose}
    style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: desktop ? 'center' : 'flex-end', justifyContent: 'center', padding: 12 }}
  >
    <div
      onClick={(e) => e.stopPropagation()}
      style={{ width: '100%', maxWidth: 440, background: 'var(--bg-surface, #fff)', color: 'var(--text-primary, #0a1628)', borderRadius: 18, padding: 20, paddingBottom: 'max(20px, env(safe-area-inset-bottom))', boxShadow: '0 18px 40px -14px rgba(10,22,40,0.45)' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
        <img src="/icons/icon-48.png" alt="" width="44" height="44" style={{ borderRadius: 10, flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Install Cred2Tech</p>
          <p style={{ fontSize: 12.5, margin: '2px 0 0', color: 'var(--text-tertiary, #64748b)' }}>
            {desktop ? 'Opens in its own window, one click from your taskbar or Dock' : 'Full-screen, one-tap access from your home screen'}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" style={{ width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer' }}>
          <X size={18} />
        </button>
      </div>
      <InstallSteps steps={steps} />
      <button
        type="button"
        onClick={onClose}
        style={{ marginTop: 18, width: '100%', height: 44, borderRadius: 12, border: 'none', background: 'var(--primary, #4f46e5)', color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}
      >
        Got it
      </button>
    </div>
  </div>,
  document.body,
);

const InstallAppButton = ({ variant = 'block', onAction }) => {
  const { mode, steps, desktop, install } = usePwaInstall();
  const [showSteps, setShowSteps] = useState(false);
  if (mode === 'hidden') return null;

  const handleClick = async () => {
    if (onAction) onAction(); // e.g. close the sidebar drawer
    if (mode === 'native') {
      const outcome = await install();
      if (outcome === 'unavailable') setShowSteps(true); // the browser refused: show the steps instead of doing nothing
      return;
    }
    setShowSteps(true);
  };

  let button;
  if (variant === 'nav') {
    button = (
      <div style={{ padding: '4px 12px 8px' }}>
        <button type="button" onClick={handleClick} className="nav-item" style={{ width: '100%', cursor: 'pointer', textAlign: 'left' }}>
          <Download size={16} color="var(--on-muted)" style={{ flexShrink: 0 }} />
          <span style={{ flex: 1 }}>Install app</span>
        </button>
      </div>
    );
  } else if (variant === 'chip') {
    button = (
      <button
        type="button"
        onClick={handleClick}
        className="flex items-center gap-1.5 rounded-[10px] px-3 text-[12.5px] font-bold transition-colors hover:brightness-95"
        style={{ height: 36, border: '1.5px solid var(--primary)', color: 'var(--primary)', background: 'transparent', whiteSpace: 'nowrap' }}
      >
        <Download size={14} />
        Install app
      </button>
    );
  } else {
    button = (
      <button
        type="button"
        onClick={handleClick}
        className="w-full flex items-center justify-center gap-2 py-3 rounded-[10px] text-[14px] font-bold transition-colors hover:brightness-95"
        style={{ border: '1.5px solid var(--primary)', color: 'var(--primary)', background: 'transparent', marginTop: 12 }}
      >
        <Download size={17} />
        {desktop ? 'Install app on your computer' : 'Install app on your phone'}
      </button>
    );
  }

  return (
    <>
      {button}
      {showSteps && <InstallDialog steps={steps} desktop={desktop} onClose={() => setShowSteps(false)} />}
    </>
  );
};

export default InstallAppButton;
