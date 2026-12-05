import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronsUpDown, LogOut, Plus, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getInitials } from '../../utils/helpers';
import { roleLabel } from '../../constants/roles';
import { isPrivileged, PRIVILEGED_KEEP_MS } from '../../utils/savedAccounts';

// Account switcher for the sidebar footer: a small icon button next to Logout that opens a flat menu just above the profile, listing the
// logins kept on this device. One tap on a row switches to it (no password, no code). Same look as the rest of the sidebar: square
// corners, thin outline, the app's own tokens.
const keepHours = Math.round(PRIVILEGED_KEEP_MS / 3600000);

const CSS = `
.asm-row{display:flex;align-items:center;gap:10px;width:100%;padding:9px 12px;background:transparent;border:0;border-left:2px solid transparent;text-align:left;cursor:pointer;font:inherit;color:inherit;transition:background .12s}
.asm-row:hover:not(:disabled){background:var(--surface-low)}
.asm-row:disabled{cursor:default}
.asm-row.asm-current{border-left-color:var(--primary);cursor:default}
.asm-act{display:flex;align-items:center;gap:10px;width:100%;padding:10px 12px;background:transparent;border:0;text-align:left;cursor:pointer;font:inherit;font-size:12.5px;font-weight:600;color:var(--on-surface);transition:background .12s}
.asm-act:hover:not(:disabled){background:var(--surface-low)}
.asm-act:disabled{opacity:.45;cursor:not-allowed}
.asm-x{flex-shrink:0;width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;border:0;background:transparent;color:var(--on-muted);cursor:pointer;opacity:.7;transition:background .12s,color .12s,opacity .12s}
.asm-x:hover:not(:disabled){background:var(--error-bg);color:var(--error);opacity:1}
.asm-row:focus-visible,.asm-act:focus-visible,.asm-x:focus-visible,.asm-toggle:focus-visible{outline:2px solid var(--primary);outline-offset:-2px}
@keyframes asm-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.asm-menu{animation:none!important}}
`;

const Avatar = ({ name, active }) => (
  <div style={{
    width: 30, height: 30, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 11, fontWeight: 700, background: active ? 'var(--on-surface)' : 'var(--surface-low)',
    color: active ? 'var(--surface)' : 'var(--on-surface)', border: active ? 'none' : '1px solid var(--outline)',
  }}>
    {getInitials(name || 'U')}
  </div>
);

export default function AccountSwitcherMenu({ onLogoutAll }) {
  const { user, savedAccounts, maxSavedAccounts, canSaveCurrentAccount, switchToSavedAccount, addAnotherAccount, removeSavedAccount } = useAuth();
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const wrap = useRef(null);

  // Close on outside click and Escape.
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!canSaveCurrentAccount && (savedAccounts || []).length === 0) return null;

  const others = (savedAccounts || []).filter((a) => !user || String(a.id) !== String(user.id));
  const used = (user ? 1 : 0) + others.length;
  const full = used >= maxSavedAccounts;

  const doSwitch = async (a) => {
    setBusyId(a.id);
    try { await switchToSavedAccount(a.id); } finally { setBusyId(null); }
  };

  return (
    <div ref={wrap} style={{ flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
      <style>{CSS}</style>
      <button
        type="button"
        className="asm-toggle"
        data-tour="sidebar-accounts"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Switch account"
        aria-label={others.length ? `Switch account (${used} signed in)` : 'Switch or add an account'}
        style={{
          position: 'relative', width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
          background: open ? 'var(--surface)' : 'transparent', border: '1px solid transparent', color: open ? 'var(--primary)' : 'var(--on-muted)',
          transition: 'all 0.15s ease',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--surface)'; e.currentTarget.style.color = 'var(--primary)'; }}
        onMouseLeave={(e) => { if (!open) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--on-muted)'; } }}
      >
        <ChevronsUpDown size={15} />
        {others.length > 0 && (
          <span aria-hidden="true" style={{
            position: 'absolute', top: 1, right: 0, minWidth: 14, height: 14, padding: '0 3px', fontSize: 9, fontWeight: 800, lineHeight: '14px',
            textAlign: 'center', background: 'var(--primary)', color: '#fff',
          }}>{used}</span>
        )}
      </button>

      {open && (
        <div
          className="asm-menu"
          role="menu"
          aria-label="Accounts on this device"
          style={{
            // Anchored to the profile row (the nearest positioned parent), so it spans the sidebar's width and opens straight above the profile.
            position: 'absolute', left: 12, right: 12, bottom: '100%', marginBottom: 4, zIndex: 60,
            background: 'var(--bg-surface)', border: '1px solid var(--outline)', boxShadow: 'var(--shadow-lg)', animation: 'asm-in .14s ease',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px 8px', borderBottom: '1px solid var(--outline)' }}>
            <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--on-muted)' }}>Accounts</span>
            <span style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--on-muted)' }}>{used} of {maxSavedAccounts}</span>
          </div>

          <div style={{ maxHeight: 280, overflowY: 'auto' }}>
            {user && (
              <div className="asm-row asm-current" role="menuitem" aria-current="true" style={{ background: 'var(--primary-subtle)' }}>
                <Avatar name={user.name} active />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: 'var(--on-surface)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.name || 'User'}</p>
                  <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--on-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {user.role ? roleLabel(user.role) : user.email}
                  </p>
                </div>
                <Check size={15} style={{ color: 'var(--primary)', flexShrink: 0 }} aria-label="Signed in" />
              </div>
            )}

            {others.map((a) => (
              <div key={a.id} style={{ display: 'flex', alignItems: 'center' }}>
                <button type="button" role="menuitem" className="asm-row" onClick={() => doSwitch(a)} disabled={busyId !== null} style={{ flex: 1, minWidth: 0 }}>
                  <Avatar name={a.name} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: 'var(--on-surface)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name || 'User'}</p>
                    <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--on-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {busyId === a.id ? 'Switching…' : `${a.role ? roleLabel(a.role) : a.email}${isPrivileged(a) ? ` · kept ${keepHours} h` : ''}`}
                    </p>
                  </div>
                </button>
                <button type="button" className="asm-x" onClick={() => removeSavedAccount(a.id)} disabled={busyId !== null}
                  aria-label={`Remove ${a.name || 'account'} from this device`} title="Sign out of this account and remove it from this device" style={{ marginRight: 8 }}>
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>

          <div style={{ borderTop: '1px solid var(--outline)' }}>
            <button type="button" role="menuitem" className="asm-act" onClick={() => { setOpen(false); addAnotherAccount(); }} disabled={!canSaveCurrentAccount || full || busyId !== null}
              title={full ? `You have ${maxSavedAccounts} accounts on this device. Remove one to add another.` : undefined}>
              <Plus size={15} aria-hidden="true" style={{ color: 'var(--primary)' }} /> Add another account
            </button>
            {others.length > 0 && (
              <button type="button" role="menuitem" className="asm-act" onClick={() => { setOpen(false); onLogoutAll(); }} style={{ color: 'var(--error)' }}>
                <LogOut size={15} aria-hidden="true" /> Log out of all accounts
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
