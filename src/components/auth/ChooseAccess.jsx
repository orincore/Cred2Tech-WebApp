import React, { useState } from 'react';
import { Building2, KeyRound, LogOut, Plug, Shield, Users } from 'lucide-react';

// Shown once after sign-in, only when the same e-mail and password hold more than one kind of access (a sourcing partner who is also a
// lender, an ESR API client, and so on). An account with a single kind of access never sees this: it goes straight in.
const ICONS = { LENDER: Building2, ESR_API: Plug, SOURCING_PARTNER: Users, WHITE_LABEL: Users, ADMIN: Shield };
const BLURB = {
  LENDER: 'Manage your lender API integration',
  ESR_API: 'Use the ESR eligibility API',
  SOURCING_PARTNER: 'Cases, proposals and your team',
  WHITE_LABEL: 'Your white-label workspace',
  ADMIN: 'Cred2Tech administration',
};

const idOf = (a) => (a.user_id !== null && a.user_id !== undefined ? `u${a.user_id}` : `org${a.org_id}`);

export default function ChooseAccess({ accesses, onChoose, onSignOut }) {
  const [busyId, setBusyId] = useState(null);
  const choose = async (a) => {
    setBusyId(idOf(a));
    try { await onChoose(a); } finally { setBusyId(null); }
  };
  return (
    <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, background: 'var(--bg-base)' }}>
      <section aria-labelledby="choose-access-title" style={{ width: '100%', maxWidth: 460, background: 'var(--bg-elevated)', border: '1px solid var(--border)', padding: 24 }}>
        <h1 id="choose-access-title" style={{ fontSize: 20, margin: '0 0 4px', color: 'var(--text-primary)' }}>How do you want to continue?</h1>
        <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--text-secondary)' }}>Your login has more than one kind of access. Pick one; you can sign out and choose another any time.</p>
        <div role="group" aria-label="Choose how to continue" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {accesses.map((a) => {
            const Icon = ICONS[a.kind] || KeyRound;
            return (
              <button key={idOf(a)} type="button" onClick={() => choose(a)} disabled={busyId !== null}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', padding: '12px 14px', cursor: busyId ? 'wait' : 'pointer',
                  border: '2px solid var(--border)', background: 'var(--bg-base)', color: 'var(--text-primary)', borderRadius: 0,
                }}>
                <Icon size={20} aria-hidden="true" />
                <span style={{ flex: 1 }}>
                  <span style={{ display: 'block', fontSize: 14, fontWeight: 700 }}>Continue as {a.label.toLowerCase() === 'lender' ? 'a lender' : a.label}{a.current ? ' (current)' : ''}</span>
                  <span style={{ display: 'block', fontSize: 12, color: 'var(--text-tertiary)' }}>{a.organisation ? `${a.organisation} · ` : ''}{BLURB[a.kind] || ''}</span>
                </span>
                {busyId === idOf(a) &&<span style={{ fontSize: 12 }}>Opening…</span>}
              </button>
            );
          })}
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onSignOut} style={{ marginTop: 16, display: 'inline-flex', gap: 6, alignItems: 'center' }}>
          <LogOut size={14} /> Sign out
        </button>
      </section>
    </main>
  );
}
