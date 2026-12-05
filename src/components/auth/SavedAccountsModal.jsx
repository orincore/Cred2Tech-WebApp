import React, { useState } from 'react';
import { Check, LogOut, Plus, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getInitials } from '../../utils/helpers';
import { roleLabel } from '../../constants/roles';
import { isPrivileged, PRIVILEGED_KEEP_MS } from '../../utils/savedAccounts';

// "Your accounts": the logins kept in this browser. Tap one to switch to it (no password, no code); "Add another account" signs in to one more
// and keeps both. Sign-out of one account (the Logout button in the menu) carries on in the next saved account.
const keepHours = Math.round(PRIVILEGED_KEEP_MS / 3600000);

export default function SavedAccountsModal({ isOpen, onClose, onLogoutAll }) {
  const { user, savedAccounts, maxSavedAccounts, canSaveCurrentAccount, switchToSavedAccount, addAnotherAccount, removeSavedAccount } = useAuth();
  const [busyId, setBusyId] = useState(null);
  if (!isOpen) return null;

  // The account in use always leads the list, even when it is not saved yet (it is saved the moment the person switches or adds).
  const others = savedAccounts.filter((a) => !user || String(a.id) !== String(user.id));
  const full = (user ? others.length + 1 : others.length) >= maxSavedAccounts;

  const doSwitch = async (a) => {
    setBusyId(a.id);
    try { await switchToSavedAccount(a.id); } finally { setBusyId(null); }
  };

  const row = { display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', border: '1px solid var(--outline)', background: 'var(--surface)' };
  const avatar = (name, active) => (
    <div style={{ width: 36, height: 36, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700,
      background: active ? 'var(--on-surface)' : 'var(--surface-low)', color: active ? 'var(--surface)' : 'var(--on-surface)' }}>
      {getInitials(name || 'U')}
    </div>
  );
  const text = (name, sub) => (
    <div style={{ flex: 1, minWidth: 0 }}>
      <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--on-surface)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name || 'User'}</p>
      <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--on-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sub}</p>
    </div>
  );

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="saved-accounts-title" style={{ maxWidth: 440, width: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 6 }}>
          <h2 id="saved-accounts-title" style={{ fontSize: 17, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Your accounts</h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 16px', lineHeight: 1.5 }}>
          Switch between accounts without signing in again. You can keep up to {maxSavedAccounts} on this device.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: '45vh', overflowY: 'auto' }}>
          {user && (
            <div style={{ ...row, borderColor: 'var(--on-surface)' }}>
              {avatar(user.name, true)}
              {text(user.name, `${user.email || ''}${user.role ? ` · ${roleLabel(user.role)}` : ''}`)}
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: 'var(--success)', flexShrink: 0 }}><Check size={14} /> In use</span>
            </div>
          )}
          {others.map((a) => (
            <div key={a.id} style={row}>
              {avatar(a.name, false)}
              {text(a.name, `${a.email || ''}${a.role ? ` · ${roleLabel(a.role)}` : ''}${isPrivileged(a) ? ` · kept ${keepHours} h` : ''}`)}
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => doSwitch(a)} disabled={busyId !== null} style={{ flexShrink: 0 }}>
                {busyId === a.id ? 'Switching…' : 'Switch'}
              </button>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => removeSavedAccount(a.id)} disabled={busyId !== null}
                aria-label={`Remove ${a.name || 'account'} from this device`} title="Sign out of this account and remove it from this device" style={{ flexShrink: 0 }}>
                <X size={16} />
              </button>
            </div>
          ))}
        </div>

        <button type="button" className="btn btn-primary" onClick={addAnotherAccount} disabled={!canSaveCurrentAccount || full || busyId !== null}
          style={{ width: '100%', marginTop: 14, display: 'inline-flex', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
          <Plus size={16} aria-hidden="true" /> Add another account
        </button>
        {full && <p style={{ fontSize: 12, color: 'var(--on-muted)', margin: '8px 0 0' }}>You have {maxSavedAccounts} accounts on this device. Remove one to add another.</p>}
        {!canSaveCurrentAccount && <p style={{ fontSize: 12, color: 'var(--on-muted)', margin: '8px 0 0' }}>This kind of account cannot be kept in the saved list.</p>}
        <p style={{ fontSize: 12, color: 'var(--on-muted)', margin: '10px 0 0', lineHeight: 1.5 }}>
          Tick "Save login on this device for 30 days" when you verify, and the next sign-in to that account will not ask for a code.
        </p>

        {others.length > 0 && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onLogoutAll}
            style={{ marginTop: 14, display: 'inline-flex', gap: 6, alignItems: 'center', color: 'var(--error)' }}>
            <LogOut size={14} aria-hidden="true" /> Log out of all accounts
          </button>
        )}
      </div>
    </div>
  );
}
