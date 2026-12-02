import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, SquarePlus, X } from 'lucide-react';
import usePwaInstall from '../hooks/usePwaInstall';

// "Install app" button for phones: login pages, the register page and the sidebar.
//   variant "block"  full-width button under a form
//   variant "chip"   small button for a header
//   variant "nav"    a sidebar row (same look as the other sidebar items)
// Renders nothing on wide screens, inside the installed app, or right after installing.
// One tap installs when the browser offers it; otherwise a short dialog shows the steps for this phone.

const STEP = { display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, lineHeight: 1.45, color: 'var(--text-secondary, #475569)' };
const NUM = { width: 22, height: 22, borderRadius: 11, flexShrink: 0, background: 'var(--primary-subtle, #eef2ff)', color: 'var(--primary, #4f46e5)', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' };

const InstallSteps = ({ mode }) => (
  mode === 'ios' ? (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={STEP}><span style={NUM}>1</span><span>Tap the <Share size={15} style={{ display: 'inline', verticalAlign: '-2px' }} aria-label="Share" /> Share button in your browser's toolbar.</span></div>
      <div style={STEP}><span style={NUM}>2</span><span>Scroll down and tap <b>Add to Home Screen</b> <SquarePlus size={15} style={{ display: 'inline', verticalAlign: '-2px' }} aria-hidden="true" />.</span></div>
      <div style={STEP}><span style={NUM}>3</span><span>Tap <b>Add</b>. Cred2Tech now opens from your home screen like an app.</span></div>
    </div>
  ) : (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={STEP}><span style={NUM}>1</span><span>Open your browser menu (the <b>⋮</b> or <b>⋯</b> button).</span></div>
      <div style={STEP}><span style={NUM}>2</span><span>Tap <b>Install app</b> or <b>Add to Home screen</b>.</span></div>
      <div style={STEP}><span style={NUM}>3</span><span>Confirm. Cred2Tech now opens from your home screen like an app.</span></div>
      <p style={{ fontSize: 12.5, color: 'var(--text-tertiary, #64748b)', margin: 0 }}>Not in the menu? Open this page in Chrome and try again.</p>
    </div>
  )
);

const InstallDialog = ({ mode, onClose }) => createPortal(
  <div
    role="dialog"
    aria-modal="true"
    aria-label="Install Cred2Tech"
    onClick={onClose}
    style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', padding: 12 }}
  >
    <div
      onClick={(e) => e.stopPropagation()}
      style={{ width: '100%', maxWidth: 420, background: 'var(--bg-surface, #fff)', color: 'var(--text-primary, #0a1628)', borderRadius: 18, padding: 20, paddingBottom: 'max(20px, env(safe-area-inset-bottom))', boxShadow: '0 18px 40px -14px rgba(10,22,40,0.45)' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
        <img src="/icons/icon-48.png" alt="" width="44" height="44" style={{ borderRadius: 10, flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Install Cred2Tech</p>
          <p style={{ fontSize: 12.5, margin: '2px 0 0', color: 'var(--text-tertiary, #64748b)' }}>Full-screen, one-tap access from your home screen</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" style={{ width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer' }}>
          <X size={18} />
        </button>
      </div>
      <InstallSteps mode={mode} />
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
  const { mode, install } = usePwaInstall();
  const [showSteps, setShowSteps] = useState(false);
  if (mode === 'hidden') return null;

  const handleClick = async () => {
    if (onAction) onAction(); // e.g. close the sidebar drawer
    if (mode === 'native') {
      const outcome = await install();
      if (outcome === 'unavailable') setShowSteps(true); // the browser refused: show the manual steps instead of doing nothing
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
        Install app on your phone
      </button>
    );
  }

  return (
    <>
      {button}
      {showSteps && <InstallDialog mode={mode === 'native' ? 'manual' : mode} onClose={() => setShowSteps(false)} />}
    </>
  );
};

export default InstallAppButton;
