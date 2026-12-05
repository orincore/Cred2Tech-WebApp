import React, { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { pendingAdd, findSaved } from '../../utils/savedAccounts';

// Shown on the sign-in page while the person is adding another account: says who stays signed in, and lets them back out to that account.
export default function AddAccountBanner() {
  const { cancelAddAccount } = useAuth();
  const [from] = useState(() => {
    const pending = pendingAdd();
    return pending ? findSaved(pending.from) : null;
  });
  const [busy, setBusy] = useState(false);
  if (!from) return null;
  return (
    <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', marginBottom: 20, border: '1px solid var(--border)', background: 'var(--bg-elevated)' }}>
      <UserPlus size={18} aria-hidden="true" style={{ flexShrink: 0, color: 'var(--text-secondary)' }} />
      <p style={{ flex: 1, margin: 0, fontSize: 13, lineHeight: 1.4, color: 'var(--text-primary)' }}>
        Adding another account. <strong>{from.name || from.email}</strong> stays signed in.
      </p>
      <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={async () => { setBusy(true); await cancelAddAccount(); setBusy(false); }}>
        Cancel
      </button>
    </div>
  );
}
