import React, { useEffect, useState } from 'react';
import api from '../api/axiosInstance';

// A white-label organisation's own site, reached from the main app's "How do you want to continue?" screen. The address carries a short-lived,
// single-use signed code in its #fragment (so it never reaches a server log); this page trades it for a session on this site and moves on.
export default function HandoffPage() {
  const [error, setError] = useState('');

  useEffect(() => {
    const code = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('code');
    // take the code out of the address bar and history straight away
    window.history.replaceState(null, '', window.location.pathname);
    if (!code) { setError('This sign-in link is not valid. Go back and choose the organisation again.'); return; }
    let cancelled = false;
    api.post('/auth/handoff', { code }, { skipAuthRedirect: true })
      .then(({ data }) => {
        if (cancelled) return;
        localStorage.setItem('token', data.token);
        localStorage.removeItem('roleName');
        window.location.replace('/');
      })
      .catch((err) => { if (!cancelled) setError(err?.response?.data?.error || 'Could not sign you in. Go back and choose the organisation again.'); });
    return () => { cancelled = true; };
  }, []);

  return (
    <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, background: 'var(--bg-base)' }}>
      <div role="status" style={{ maxWidth: 420, textAlign: 'center', color: 'var(--text-primary)' }}>
        {error ? (
          <>
            <p style={{ fontSize: 14 }}>{error}</p>
            <a className="btn btn-primary btn-sm" href="/login">Go to sign in</a>
          </>
        ) : <p style={{ fontSize: 14 }}>Signing you in…</p>}
      </div>
    </main>
  );
}
