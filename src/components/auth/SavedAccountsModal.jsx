import React, { useState } from 'react';
import { ArrowRightLeft, Check, ChevronRight, Clock, LogOut, Plus, Users, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getInitials } from '../../utils/helpers';
import { roleLabel } from '../../constants/roles';
import { isPrivileged, PRIVILEGED_KEEP_MS } from '../../utils/savedAccounts';

// "Your accounts": the logins kept in this browser. Tap an account to switch to it (no password, no code); "Add another account" signs in
// to one more and keeps both. Logging out of one account (the Logout button in the menu) carries on in the next saved account.
const keepHours = Math.round(PRIVILEGED_KEEP_MS / 3600000);

// A steady colour per person, so the same account always has the same avatar. Uses the app's own palette, no new colours.
const AVATAR_TONES = [
  { bg: 'var(--primary-subtle)', fg: 'var(--primary)' },
  { bg: 'var(--success-bg)', fg: 'var(--success)' },
  { bg: 'var(--warning-bg, rgba(217,119,6,0.12))', fg: 'var(--warning, #b45309)' },
  { bg: 'var(--error-bg)', fg: 'var(--error)' },
  { bg: 'var(--surface-low)', fg: 'var(--on-surface)' },
];
const toneFor = (key) => {
  let h = 0;
  const s = String(key || '');
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return AVATAR_TONES[h % AVATAR_TONES.length];
};

const CSS = `
.sa-row{display:flex;align-items:center;gap:6px;border:1px solid var(--outline);background:var(--surface);border-radius:12px;transition:border-color .15s,background .15s,box-shadow .15s,transform .15s}
.sa-row.sa-click:hover{border-color:var(--primary);background:var(--primary-subtle);box-shadow:0 2px 10px rgba(0,0,0,.06)}
.sa-main{flex:1;min-width:0;display:flex;align-items:center;gap:12px;padding:11px 8px 11px 12px;background:none;border:0;text-align:left;cursor:pointer;border-radius:12px;font:inherit;color:inherit}
.sa-main:focus-visible,.sa-x:focus-visible,.sa-add:focus-visible{outline:2px solid var(--primary);outline-offset:2px}
.sa-main:disabled{cursor:default;opacity:.65}
.sa-go{display:inline-flex;align-items:center;gap:2px;font-size:12px;font-weight:700;color:var(--on-muted);flex-shrink:0;transition:color .15s,transform .15s}
.sa-click:hover .sa-go{color:var(--primary);transform:translateX(2px)}
.sa-x{flex-shrink:0;margin-right:8px;width:30px;height:30px;display:inline-flex;align-items:center;justify-content:center;border-radius:8px;border:0;background:transparent;color:var(--on-muted);cursor:pointer;transition:background .15s,color .15s}
.sa-x:hover:not(:disabled){background:var(--error-bg);color:var(--error)}
.sa-add{width:100%;display:flex;align-items:center;justify-content:center;gap:8px;padding:13px;border:1.5px dashed var(--outline);border-radius:12px;background:transparent;color:var(--on-surface);font:inherit;font-size:14px;font-weight:700;cursor:pointer;transition:border-color .15s,background .15s,color .15s}
.sa-add:hover:not(:disabled){border-color:var(--primary);background:var(--primary-subtle);color:var(--primary)}
.sa-add:disabled{opacity:.5;cursor:not-allowed}
.sa-list{display:flex;flex-direction:column;gap:8px;max-height:46vh;overflow-y:auto;padding:2px}
@keyframes sa-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.sa-row{animation:sa-in .22s ease both}
@media (prefers-reduced-motion:reduce){.sa-row{animation:none}.sa-go,.sa-row{transition:none}}
`;

function Avatar({ name, seed, active }) {
  const tone = toneFor(seed || name);
  return (
    <div style={{ position: 'relative', flexShrink: 0 }}>
      <div style={{
        width: 42, height: 42, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 14, fontWeight: 800, letterSpacing: '0.02em', background: tone.bg, color: tone.fg,
        boxShadow: active ? '0 0 0 2px var(--surface), 0 0 0 4px var(--success)' : 'none',
      }}>
        {getInitials(name || 'U')}
      </div>
      {active && (
        <span aria-hidden="true" style={{
          position: 'absolute', right: -1, bottom: -1, width: 12, height: 12, borderRadius: '50%',
          background: 'var(--success)', border: '2px solid var(--surface)',
        }} />
      )}
    </div>
  );
}

function RolePill({ role }) {
  if (!role) return null;
  return (
    <span style={{
      display: 'inline-block', fontSize: 10.5, fontWeight: 700, letterSpacing: '0.02em', padding: '2px 8px', borderRadius: 999,
      background: 'var(--surface-low)', color: 'var(--on-muted)', whiteSpace: 'nowrap',
    }}>
      {roleLabel(role)}
    </span>
  );
}

function Who({ name, email, role, extra }) {
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 14.5, fontWeight: 700, color: 'var(--on-surface)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name || 'User'}</p>
        <RolePill role={role} />
      </div>
      <p style={{ margin: '3px 0 0', fontSize: 12, color: 'var(--on-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{email}</p>
      {extra}
    </div>
  );
}

export default function SavedAccountsModal({ isOpen, onClose, onLogoutAll }) {
  const { user, savedAccounts, maxSavedAccounts, canSaveCurrentAccount, switchToSavedAccount, addAnotherAccount, removeSavedAccount } = useAuth();
  const [busyId, setBusyId] = useState(null);
  if (!isOpen) return null;

  // The account in use always leads the list, even when it is not saved yet (it is saved the moment the person switches or adds).
  const others = savedAccounts.filter((a) => !user || String(a.id) !== String(user.id));
  const used = (user ? 1 : 0) + others.length;
  const full = used >= maxSavedAccounts;

  const doSwitch = async (a) => {
    setBusyId(a.id);
    try { await switchToSavedAccount(a.id); } finally { setBusyId(null); }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <style>{CSS}</style>
      <div className="modal-box" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="saved-accounts-title"
        style={{ maxWidth: 460, width: '100%', borderRadius: 16, padding: 0, overflow: 'hidden' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '20px 20px 16px', borderBottom: '1px solid var(--outline)' }}>
          <div style={{ width: 40, height: 40, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--primary-subtle)', color: 'var(--primary)', flexShrink: 0 }}>
            <Users size={20} aria-hidden="true" />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 id="saved-accounts-title" style={{ fontSize: 17, fontWeight: 700, color: 'var(--on-surface)', margin: 0 }}>Your accounts</h2>
            <p style={{ fontSize: 12.5, color: 'var(--on-muted)', margin: '2px 0 0' }}>Switch instantly, no password or code needed.</p>
          </div>
          <span title={`${used} of ${maxSavedAccounts} accounts on this device`} style={{ fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 999, background: 'var(--surface-low)', color: 'var(--on-surface)', flexShrink: 0 }}>
            {used} / {maxSavedAccounts}
          </span>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close" style={{ flexShrink: 0 }}><X size={18} /></button>
        </div>

        <div style={{ padding: 20 }}>
          <div className="sa-list">
            {user && (
              <div className="sa-row" style={{ borderColor: 'var(--success)', background: 'var(--success-bg)', padding: '11px 14px', gap: 12 }}>
                <Avatar name={user.name} seed={user.id} active />
                <Who name={user.name} email={user.email} role={user.role} />
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5, fontWeight: 800, color: 'var(--success)', flexShrink: 0 }}>
                  <Check size={14} aria-hidden="true" /> Active
                </span>
              </div>
            )}

            {others.map((a, i) => (
              <div key={a.id} className={`sa-row${busyId === null ? ' sa-click' : ''}`} style={{ animationDelay: `${(i + 1) * 40}ms` }}>
                <button type="button" className="sa-main" onClick={() => doSwitch(a)} disabled={busyId !== null} aria-label={`Switch to ${a.name || 'this account'}`}>
                  <Avatar name={a.name} seed={a.id} />
                  <Who
                    name={a.name}
                    email={a.email}
                    role={a.role}
                    extra={isPrivileged(a) ? (
                      <p style={{ margin: '4px 0 0', display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--on-muted)' }}>
                        <Clock size={11} aria-hidden="true" /> Kept for {keepHours} hours
                      </p>
                    ) : null}
                  />
                  <span className="sa-go">
                    {busyId === a.id ? 'Switching…' : (<>Switch <ChevronRight size={15} aria-hidden="true" /></>)}
                  </span>
                </button>
                <button type="button" className="sa-x" onClick={() => removeSavedAccount(a.id)} disabled={busyId !== null}
                  aria-label={`Remove ${a.name || 'account'} from this device`} title="Sign out of this account and remove it from this device">
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            ))}

            {others.length === 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 4px 4px', color: 'var(--on-muted)' }}>
                <ArrowRightLeft size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
                <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>
                  Add a second account to jump between them in one tap, like switching profiles.
                </p>
              </div>
            )}
          </div>

          <div style={{ marginTop: 14 }}>
            <button type="button" className="sa-add" onClick={addAnotherAccount} disabled={!canSaveCurrentAccount || full || busyId !== null}>
              <Plus size={17} aria-hidden="true" /> Add another account
            </button>
            {full && <p style={{ fontSize: 12, color: 'var(--on-muted)', margin: '8px 0 0', textAlign: 'center' }}>You have {maxSavedAccounts} accounts on this device. Remove one to add another.</p>}
            {!canSaveCurrentAccount && <p style={{ fontSize: 12, color: 'var(--on-muted)', margin: '8px 0 0', textAlign: 'center' }}>This kind of account cannot be kept in the saved list.</p>}
          </div>
        </div>

        {/* Footer */}
        <div style={{ padding: '12px 20px 16px', background: 'var(--surface-low)', borderTop: '1px solid var(--outline)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <p style={{ fontSize: 11.5, color: 'var(--on-muted)', margin: 0, lineHeight: 1.5, flex: 1, minWidth: 200 }}>
            Tick "Save login on this device for 30 days" when you verify, and that account will not ask for a code here again.
          </p>
          {others.length > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onLogoutAll}
              style={{ display: 'inline-flex', gap: 6, alignItems: 'center', color: 'var(--error)', flexShrink: 0 }}>
              <LogOut size={14} aria-hidden="true" /> Log out of all
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
