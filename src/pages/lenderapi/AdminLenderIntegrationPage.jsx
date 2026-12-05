import React, { createContext, useContext, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { ArrowLeft, CheckCircle2, Circle, Link2, Plus } from 'lucide-react';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import EmptyState from '../../components/ui/EmptyState';
import CustomSelect from '../../components/CustomSelect';
import CopyButton from '../../components/ui/CopyButton';
import { lenderApiAdmin, apiError, isFeatureOff } from '../../api/lenderApiService';
import { getTenants } from '../../api/tenantService';
import { Card, Field, PageFrame, Pill } from '../whitelabel/atoms';
import { ActionsCell, Modal, Notice, Pager, SecretModal, Sharp, Stat, StatRow, Table, day, dt, num, td, useAsync } from '../esrapi/common';
import { CANONICAL_STATUSES, ENV_LABEL, KEY_TONE, MONEY_MODE_LABEL, PRODUCTS, STATE_META, callTone, statusLabel } from './lenderApiUi';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'access', label: 'Keys & IP addresses' },
  { id: 'words', label: 'Status words' },
  { id: 'partners', label: 'Sourcing partners' },
  { id: 'sandbox', label: 'Test cases' },
  { id: 'webhooks', label: 'Webhooks' },
  { id: 'calls', label: 'Lender calls' },
];
const ENVS = ['UAT', 'PRODUCTION'];

// The same screens serve two audiences: the Cred2Tech Super Admin (this page, every integration) and the lender's own team (their
// dashboard, one integration, fewer powers). Each tab reaches the server only through the API object in this context, so the lender's
// dashboard gets exactly the same behaviour on routes that are locked to their own integration. `mode` hides what stays with Cred2Tech.
const ApiContext = createContext({ api: lenderApiAdmin, mode: 'admin' });
const useApi = () => useContext(ApiContext).api;
export const useLenderMode = () => useContext(ApiContext).mode;
export const LenderApiProvider = ApiContext.Provider;
export { OverviewTab as LenderOverviewTab, AccessTab as LenderAccessTab, WordsTab as LenderWordsTab, SandboxTab as LenderSandboxTab, WebhooksTab as LenderWebhooksTab, CallsTab as LenderCallsTab };

// One lender's integration: go-live checklist, keys and allowed addresses, the lender's status words, partner exclusions, sandbox cases
// and the call log. Every change here asks for a reason where it matters and is recorded in the audit trail.
export default function AdminLenderIntegrationPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useState('overview');
  const q = useAsync(() => lenderApiAdmin.get(id), [id]);
  const d = q.data;

  if (q.error && isFeatureOff(q.error) && !d) {
    return <PageFrame icon={Link2} title="Lender integration"><Sharp><Notice tone="warning" title="Not switched on">Lender integrations are not enabled on this server.</Notice></Sharp></PageFrame>;
  }
  const back = <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/admin/lender-integrations')} aria-label="Back to lender integrations"><ArrowLeft size={16} /></button>;
  const meta = d ? STATE_META[d.state] : null;
  return (
    <PageFrame icon={Link2} back={back} title={d ? d.lender.name : 'Lender integration'}
      subtitle={d ? `${meta?.label || d.state} · ${d.products.join(', ')}` : ''} tabs={TABS} tab={tab} onTab={setTab}>
      <Sharp>
        {q.loading && !d ? <LoadingSpinner /> : q.error && !d ? <Notice tone="error">{apiError(q.error)}</Notice> : (
          <>
            {tab === 'overview' && <OverviewTab d={d} reload={q.reload} />}
            {tab === 'access' && <AccessTab d={d} reload={q.reload} />}
            {tab === 'words' && <WordsTab d={d} reload={q.reload} />}
            {tab === 'partners' && <PartnersTab d={d} reload={q.reload} />}
            {tab === 'sandbox' && <SandboxTab d={d} reload={q.reload} />}
            {tab === 'webhooks' && <WebhooksTab d={d} />}
            {tab === 'calls' && <CallsTab d={d} />}
          </>
        )}
      </Sharp>
    </PageFrame>
  );
}

/** Runs a change, shows the server's own message when it is refused, and reloads. */
const useAct = (reload) => {
  const [busy, setBusy] = useState(false);
  const act = async (fn, okMessage) => {
    setBusy(true);
    try { const r = await fn(); if (okMessage) toast.success(okMessage); reload(); return r || true; }
    catch (err) { toast.error(apiError(err)); return null; }
    finally { setBusy(false); }
  };
  return { busy, act };
};

const ReasonModal = ({ title, intro, confirmLabel, onClose, onConfirm, busy }) => {
  const [reason, setReason] = useState('');
  return (
    <Modal title={title} onClose={onClose} width={520}>
      <form onSubmit={(e) => { e.preventDefault(); onConfirm(reason.trim()); }}>
        {intro && <p style={{ fontSize: 13, marginTop: 0 }}>{intro}</p>}
        <Field label="Reason" required hint="At least 10 characters. Recorded in the audit trail" htmlFor="rs-reason">
          <textarea id="rs-reason" className="form-control" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} required autoFocus />
        </Field>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy || reason.trim().length < 10}>{confirmLabel}</button>
        </div>
      </form>
    </Modal>
  );
};

// ───────────────────────────────────────────────────── Overview
function OverviewTab({ d, reload }) {
  const lenderApiAdmin = useApi();
  const portal = useLenderMode() === 'portal';
  const { busy, act } = useAct(reload);
  const [stateChange, setStateChange] = useState(null);   // { state, label, intro }
  const [editing, setEditing] = useState(false);
  const cases = (env) => d.cases.filter((c) => c.environment === env).reduce((n, c) => n + c.count, 0);

  // Going live, pausing and disabling stay with Cred2Tech: the lender's dashboard shows the checklist but not these buttons.
  const transitions = portal ? [] : {
    UAT: [{ state: 'LIVE', label: 'Take live', primary: true, intro: 'Sourcing partners will see this lender\'s integration in the Send dialog and the lender\'s production key starts working.' }, { state: 'DISABLED', label: 'Disable', intro: 'The integration is switched off. Keys stop working.' }],
    LIVE: [{ state: 'PAUSED', label: 'Pause', intro: 'Partners stop seeing the option and the lender\'s calls are refused. Cases already sent stay as they are.' }],
    PAUSED: [{ state: 'LIVE', label: 'Resume', primary: true, intro: 'Partners see the option again and the lender\'s calls are accepted.' }, { state: 'DISABLED', label: 'Disable', intro: 'The integration is switched off. Keys stop working.' }],
    DISABLED: [{ state: 'UAT', label: 'Move back to testing', intro: 'Only the lender\'s sandbox keys work; partners do not see it.' }],
  }[d.state] || [];

  return (
    <>
      <StatRow>
        <Stat label="State" value={STATE_META[d.state]?.label || d.state} sub={d.go_live_at ? `Live since ${day(d.go_live_at)}` : 'Not live yet'} />
        <Stat label="Cases sent (production)" value={num(cases('PRODUCTION'))} sub={`${num(cases('UAT'))} test cases`} />
        <Stat label="Last call" value={d.last_call ? day(d.last_call.received_at) : '—'}
          sub={d.last_call ? `${new Date(d.last_call.received_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} · ${d.last_call.status_code} on ${d.last_call.endpoint}` : 'The lender has not called yet'} />
        <Stat label="Money reports" value={d.money_mode === 'AUTO' ? 'Automatic' : 'Partner confirms'} sub="Used when disbursement reporting is added" />
      </StatRow>

      <Card title="Go-live checklist" subtitle="Every line must be done before the integration can go live"
        actions={transitions.map((t) => (
          <button key={t.state} type="button" className={`btn btn-sm ${t.primary ? 'btn-primary' : 'btn-secondary'}`} disabled={busy} onClick={() => setStateChange(t)}>{t.label}</button>
        ))}>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {d.go_live.items.map((i) => (
            <li key={i.key} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '6px 0', fontSize: 13 }}>
              {i.ok ? <CheckCircle2 size={16} color="var(--success)" /> : <Circle size={16} color="var(--text-tertiary)" />}
              <span style={{ color: i.ok ? 'var(--text-primary)' : 'var(--text-secondary)' }}>{i.label}</span>
            </li>
          ))}
        </ul>
        {d.state === 'LIVE' && <p style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--text-tertiary)' }}>Live since {dt(d.go_live_at)}.</p>}
        {portal && d.state !== 'LIVE' && <p style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--text-tertiary)' }}>When every line is done, tell Cred2Tech and we will take the integration live.</p>}
      </Card>

      {portal && d.api_base && (
        <>
          <div style={{ height: 16 }} />
          <Card title="Your API address" subtitle="Call this address from your CRM, with your key in the Authorization header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
              <code style={{ wordBreak: 'break-all' }}>{d.api_base}/lender/v1</code>
              <CopyButton text={`${d.api_base}/lender/v1`} label="Address copied" />
            </div>
          </Card>
        </>
      )}

      {!portal && <><div style={{ height: 16 }} /><LoginsCard d={d} /></>}

      <div style={{ height: 16 }} />
      <Card title="Settings" actions={portal ? undefined : <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(true)}>Edit</button>}>
        <dl style={{ display: 'grid', gridTemplateColumns: 'minmax(150px, 220px) 1fr', rowGap: 8, margin: 0, fontSize: 13 }}>
          <dt style={{ color: 'var(--text-tertiary)' }}>Products</dt><dd style={{ margin: 0 }}>{d.products.map((p) => PRODUCTS.find((x) => x.id === p)?.label || p).join(', ')}</dd>
          <dt style={{ color: 'var(--text-tertiary)' }}>Money reports</dt><dd style={{ margin: 0 }}>{MONEY_MODE_LABEL[d.money_mode] || d.money_mode}</dd>
          <dt style={{ color: 'var(--text-tertiary)' }}>Operations mailbox</dt><dd style={{ margin: 0 }}>{d.ops_mailbox || '—'}</dd>
          <dt style={{ color: 'var(--text-tertiary)' }}>Notes</dt><dd style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{d.notes || '—'}</dd>
        </dl>
      </Card>

      {stateChange && (
        <ReasonModal title={`${stateChange.label}: ${d.lender.name}`} intro={stateChange.intro} confirmLabel={stateChange.label} busy={busy} onClose={() => setStateChange(null)}
          onConfirm={async (reason) => { if (await act(() => lenderApiAdmin.setState(d.id, stateChange.state, reason), 'Done')) setStateChange(null); }} />
      )}
      {editing && <SettingsModal d={d} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); reload(); }} />}
    </>
  );
}

// Cred2Tech admin only: who at the lender can sign in to the lender's own dashboard. We only create access (an e-mailed set-password link);
// the lender's people then manage keys, addresses and webhooks themselves. This is also the fallback when a lender cannot get in:
// "Send link again" re-issues the link for someone who has not signed in yet.
function LoginsCard({ d }) {
  const lenderApiAdmin = useApi();
  const q = useAsync(() => lenderApiAdmin.logins(d.id), [d.id]);
  const { busy, act } = useAct(q.reload);
  const [adding, setAdding] = useState(false);
  const logins = q.data?.logins || [];
  const send = async (name, email) => {
    const r = await act(() => lenderApiAdmin.inviteLogin(d.id, { name, email }));
    if (r && r.invite_sent === false) toast.error('The login was created but the e-mail could not be sent. Try "Send link again".');
    else if (r && r.linked_existing) toast.success(`${email} already had a login: lender access was added to it and a notice was sent. They sign in as usual and choose "Lender".`);
    else if (r) toast.success(`Set-password link sent to ${email}`);
    return !!r;
  };
  return (
    <>
      <Card title="Lender dashboard logins" subtitle="The lender's own people sign in with these, set their password from an e-mailed link, and manage keys, addresses and webhooks themselves"
        actions={<button type="button" className="btn btn-secondary btn-sm" onClick={() => setAdding(true)} style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><Plus size={14} /> Add person</button>}>
        {q.loading && !q.data ? <LoadingSpinner /> : q.error ? <Notice tone="error">{apiError(q.error)}</Notice> : !logins.length ? (
          <EmptyState icon={Link2} title="No one can sign in yet" description="Add the lender's contact. They get an e-mail to set a password, then manage their own API access." />
        ) : (
          <Table head={['Name', 'E-mail', 'Role', 'Last sign-in', '']}>
            {logins.map((u) => (
              <tr key={u.id}>
                <td style={td}>{u.name}</td><td style={td}>{u.email}</td><td style={td}>{u.role === 'LENDER_API_ADMIN' ? 'Administrator' : 'Read-only'}</td>
                <td style={td}>{u.last_login_at ? dt(u.last_login_at) : 'Not yet'}</td>
                <td style={td}>{!u.last_login_at && u.role === 'LENDER_API_ADMIN' && (
                  <ActionsCell><button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => send(u.name, u.email)}>{u.shared_login ? 'Send notice again' : 'Send link again'}</button></ActionsCell>
                )}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {adding && <AddLoginModal onClose={() => setAdding(false)} busy={busy} onSend={async (n, e) => { if (await send(n, e)) setAdding(false); }} />}
    </>
  );
}

function AddLoginModal({ onClose, onSend, busy }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  return (
    <Modal title="Add a person at the lender" onClose={onClose} width={480}>
      <form onSubmit={(e) => { e.preventDefault(); onSend(name.trim(), email.trim()); }}>
        <Field label="Name" required htmlFor="ll-name"><input id="ll-name" className="form-control" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} autoFocus /></Field>
        <Field label="E-mail" required hint="The set-password link is sent here" htmlFor="ll-email"><input id="ll-email" type="email" className="form-control" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy || name.trim().length < 2 || !email.trim()}>Send invitation</button>
        </div>
      </form>
    </Modal>
  );
}

function SettingsModal({ d, onClose, onSaved }) {
  const lenderApiAdmin = useApi();
  const [products, setProducts] = useState(d.products);
  const [mailbox, setMailbox] = useState(d.ops_mailbox || '');
  const [notes, setNotes] = useState(d.notes || '');
  const [mode, setMode] = useState(d.money_mode);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const modeChanged = mode !== d.money_mode;
  const toggle = (id) => setProducts((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const submit = async (e) => {
    e.preventDefault();
    if (!products.length) { toast.error('Choose at least one product.'); return; }
    setBusy(true);
    try {
      const body = { products, ops_mailbox: mailbox.trim(), notes };
      if (modeChanged) { body.money_mode = mode; body.reason = reason.trim(); }
      await lenderApiAdmin.update(d.id, body); toast.success('Saved'); onSaved();
    } catch (err) { toast.error(apiError(err)); setBusy(false); }
  };
  return (
    <Modal title="Integration settings" onClose={onClose} width={560}>
      <form onSubmit={submit}>
        <Field label="Products it accepts" required>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
            {PRODUCTS.map((p) => <label key={p.id} style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={products.includes(p.id)} onChange={() => toggle(p.id)} /> {p.label}</label>)}
          </div>
        </Field>
        <Field label="Operations mailbox" htmlFor="st-mail"><input id="st-mail" type="email" className="form-control" value={mailbox} onChange={(e) => setMailbox(e.target.value)} /></Field>
        <Field label="Money reports" htmlFor="st-mode" hint="Automatic is allowed only on a live integration, after test disbursements are reconciled">
          <select id="st-mode" className="form-control" value={mode} onChange={(e) => setMode(e.target.value)}>
            {Object.entries(MONEY_MODE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        {modeChanged && <Field label="Reason for changing money reports" required htmlFor="st-reason" hint="At least 10 characters"><textarea id="st-reason" className="form-control" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} required /></Field>}
        <Field label="Notes" htmlFor="st-notes"><textarea id="st-notes" className="form-control" rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy || (modeChanged && reason.trim().length < 10)}>Save</button>
        </div>
      </form>
    </Modal>
  );
}

// ───────────────────────────────────────────────────── Keys & IP addresses
function AccessTab({ d, reload }) {
  const lenderApiAdmin = useApi();
  const { busy, act } = useAct(reload);
  const [newKey, setNewKey] = useState(null);       // environment
  const [secret, setSecret] = useState(null);
  const [rotating, setRotating] = useState(null);
  const [revoking, setRevoking] = useState(null);
  const [addingIp, setAddingIp] = useState(null);   // environment

  return (
    <>
      <Notice tone="info">A key works only from an address on its environment's allow-list. There is no way around this: add the lender's server addresses first, then give them the key.</Notice>
      {ENVS.map((env) => {
        const keys = d.keys.filter((k) => k.environment === env);
        const ips = d.ips.filter((i) => i.environment === env);
        return (
          <div key={env} style={{ marginBottom: 16 }}>
            <Card title={ENV_LABEL[env]} subtitle={env === 'UAT' ? 'The sandbox: synthetic cases only, nothing real' : 'Real cases; works only after go-live'}
              actions={<button type="button" className="btn btn-primary btn-sm" onClick={() => setNewKey(env)} style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><Plus size={14} /> New key</button>}>
              <h4 style={{ margin: '0 0 6px', fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-tertiary)' }}>Keys</h4>
              {!keys.length ? <p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>No keys yet.</p> : (
                <Table head={['Name', 'Key', 'Status', 'Last used', 'Expires', '']}>
                  {keys.map((k) => (
                    <tr key={k.id}>
                      <td style={td}>{k.name}</td>
                      <td style={{ ...td, fontFamily: 'ui-monospace, monospace' }}>{k.prefix}…</td>
                      <td style={td}><Pill tone={KEY_TONE[k.status] || 'neutral'}>{k.status}</Pill>{k.status === 'ROTATING' && k.grace_until && <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>works until {dt(k.grace_until)}</div>}</td>
                      <td style={td}>{k.last_used_at ? <>{dt(k.last_used_at)}<div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{k.last_used_ip}</div></> : 'Never'}</td>
                      <td style={td}>{k.expires_at ? day(k.expires_at) : 'No expiry'}</td>
                      <ActionsCell>
                        {k.status === 'ACTIVE' && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setRotating(k)}>Rotate</button>}
                        {(k.status === 'ACTIVE' || k.status === 'ROTATING') && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setRevoking(k)}>Revoke</button>}
                      </ActionsCell>
                    </tr>
                  ))}
                </Table>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '18px 0 6px' }}>
                <h4 style={{ margin: 0, fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-tertiary)' }}>Allowed IP addresses</h4>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAddingIp(env)}>Add address</button>
              </div>
              {!ips.length ? <Notice tone="warning">No address yet: keys for this environment cannot be used.</Notice> : (
                <Table head={['Address', 'Label', 'Added', '']}>
                  {ips.map((i) => (
                    <tr key={i.id}>
                      <td style={{ ...td, fontFamily: 'ui-monospace, monospace' }}>{i.cidr}</td>
                      <td style={td}>{i.label || '—'}</td>
                      <td style={td}>{day(i.created_at)}</td>
                      <ActionsCell><button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act(() => lenderApiAdmin.removeIp(d.id, i.id), 'Removed')}>Remove</button></ActionsCell>
                    </tr>
                  ))}
                </Table>
              )}
            </Card>
          </div>
        );
      })}

      {newKey && <NewKeyModal d={d} environment={newKey} onClose={() => setNewKey(null)} onCreated={(r) => { setNewKey(null); setSecret({ title: 'The lender\'s new key', key: r.key, warnings: r.warnings || [] }); reload(); }} />}
      {secret && <SecretModal title={secret.title} secret={secret.key} warnings={secret.warnings} onClose={() => setSecret(null)} />}
      {addingIp && <AddIpModal d={d} environment={addingIp} onClose={() => setAddingIp(null)} onAdded={() => { setAddingIp(null); reload(); }} />}
      {rotating && (
        <Modal title="Rotate this key?" onClose={() => setRotating(null)} width={500}
          footer={(
            <>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRotating(null)}>Cancel</button>
              <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={async () => { const k = rotating; const r = await act(() => lenderApiAdmin.rotateKey(d.id, k.id)); setRotating(null); if (r && r.key) setSecret({ title: 'The replacement key', key: r.key, warnings: [] }); }}>Rotate</button>
            </>
          )}>
          <p style={{ fontSize: 13, margin: 0 }}>A replacement key is created. <strong>{rotating.name}</strong> keeps working for 24 hours so the lender can switch over, then stops.</p>
        </Modal>
      )}
      {revoking && (
        <ReasonModal title={`Revoke ${revoking.name}?`} intro="The key stops working immediately. This cannot be undone." confirmLabel="Revoke" busy={busy} onClose={() => setRevoking(null)}
          onConfirm={async (reason) => { if (await act(() => lenderApiAdmin.revokeKey(d.id, revoking.id, reason), 'Key revoked')) setRevoking(null); }} />
      )}
    </>
  );
}

function NewKeyModal({ d, environment, onClose, onCreated }) {
  const lenderApiAdmin = useApi();
  const [name, setName] = useState('');
  const [expires, setExpires] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { onCreated(await lenderApiAdmin.createKey(d.id, { environment, name, expires_at: expires || undefined })); }
    catch (err) { toast.error(apiError(err)); setBusy(false); }
  };
  return (
    <Modal title={`New ${ENV_LABEL[environment]} key`} onClose={onClose} width={500}>
      <form onSubmit={submit}>
        <Field label="Name" required hint="For your records, e.g. the lender's system or team" htmlFor="nk-name"><input id="nk-name" className="form-control" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required autoFocus /></Field>
        <Field label="Expires on" hint="Optional. At most 2 years from today" htmlFor="nk-exp"><input id="nk-exp" type="date" className="form-control" value={expires} onChange={(e) => setExpires(e.target.value)} /></Field>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !name.trim()}>Create key</button>
        </div>
      </form>
    </Modal>
  );
}

function AddIpModal({ d, environment, onClose, onAdded }) {
  const lenderApiAdmin = useApi();
  const [cidr, setCidr] = useState('');
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await lenderApiAdmin.addIp(d.id, { environment, cidr: cidr.trim(), label: label.trim() || undefined }); toast.success('Address added'); onAdded(); }
    catch (err) { toast.error(apiError(err)); setBusy(false); }
  };
  return (
    <Modal title={`Allow an address: ${ENV_LABEL[environment]}`} onClose={onClose} width={500}>
      <form onSubmit={submit}>
        <Field label="IP address or range" required hint="A public address such as 203.0.113.7, or a small range such as 203.0.113.0/28" htmlFor="ip-cidr"><input id="ip-cidr" className="form-control" value={cidr} onChange={(e) => setCidr(e.target.value)} required autoFocus /></Field>
        <Field label="Label" hint="Optional, e.g. the lender's office or data centre" htmlFor="ip-label"><input id="ip-label" className="form-control" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} /></Field>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !cidr.trim()}>Add address</button>
        </div>
      </form>
    </Modal>
  );
}

// ───────────────────────────────────────────────────── Status words
function WordsTab({ d, reload }) {
  const lenderApiAdmin = useApi();
  const { busy, act } = useAct(reload);
  const [word, setWord] = useState('');
  const [canonical, setCanonical] = useState('IN_PROGRESS');
  return (
    <>
      <Notice tone="info">The lender can always use our own words ({CANONICAL_STATUSES.map((s) => s.id).join(', ')}). If its system uses different words, map each one here and it is understood without any change on their side.</Notice>
      <Card title="The lender's words">
        <form onSubmit={async (e) => { e.preventDefault(); if (await act(() => lenderApiAdmin.setStatusWord(d.id, word.trim(), canonical), 'Saved')) setWord(''); }} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 14 }}>
          <div style={{ flex: '1 1 200px' }}><label className="form-label" htmlFor="sw-word">Lender's word</label><input id="sw-word" className="form-control" value={word} onChange={(e) => setWord(e.target.value)} maxLength={60} placeholder="e.g. under credit" /></div>
          <div style={{ flex: '1 1 200px' }}><label className="form-label" htmlFor="sw-canon">Means</label>
            <CustomSelect id="sw-canon" name="canonical" className="form-control" style={{ width: '100%' }} value={canonical} onChange={(e) => setCanonical(e.target.value)}>
              {CANONICAL_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </CustomSelect>
          </div>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !word.trim()}>Add</button>
        </form>
        {!d.status_map.length ? <p style={{ fontSize: 13, color: 'var(--text-tertiary)', margin: 0 }}>No custom words. The lender uses ours.</p> : (
          <Table head={['Lender\'s word', 'Means', '']}>
            {d.status_map.map((m) => (
              <tr key={m.id}><td style={td}>{m.lender_word}</td><td style={td}>{statusLabel(m.canonical)}</td>
                <ActionsCell><button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act(() => lenderApiAdmin.removeStatusWord(d.id, m.id), 'Removed')}>Remove</button></ActionsCell></tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}

// ───────────────────────────────────────────────────── Sourcing partners
function PartnersTab({ d, reload }) {
  const lenderApiAdmin = useApi();
  const { busy, act } = useAct(reload);
  const [adding, setAdding] = useState(false);
  return (
    <>
      <Notice tone="info">Every sourcing partner can use a live integration. Exclude a partner here only if the lender or Cred2Tech has a reason; they simply stop seeing the option, and their other lenders are not affected.</Notice>
      <Card title="Excluded partners" actions={<button type="button" className="btn btn-secondary btn-sm" onClick={() => setAdding(true)}>Exclude a partner</button>}>
        {!d.partner_exclusions.length ? <EmptyState icon={Link2} title="No exclusions" description="All sourcing partners can use this integration once it is live." /> : (
          <Table head={['Partner', 'Reason', 'Since', '']}>
            {d.partner_exclusions.map((r) => (
              <tr key={r.id}><td style={td}><strong>{r.tenant_name || `Partner ${r.tenant_id}`}</strong></td><td style={td}>{r.reason}</td><td style={td}>{day(r.created_at)}</td>
                <ActionsCell><button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act(() => lenderApiAdmin.includePartner(d.id, r.tenant_id), 'Partner can use it again')}>Allow again</button></ActionsCell></tr>
            ))}
          </Table>
        )}
      </Card>
      {adding && <ExcludeModal d={d} onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload(); }} />}
    </>
  );
}

function ExcludeModal({ d, onClose, onDone }) {
  const lenderApiAdmin = useApi();
  const tenants = useAsync(() => getTenants(), []);
  const [tenantId, setTenantId] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const taken = new Set(d.partner_exclusions.map((r) => r.tenant_id));
  const options = (Array.isArray(tenants.data) ? tenants.data : []).filter((t) => t.type === 'DSA' && !taken.has(t.id));
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await lenderApiAdmin.excludePartner(d.id, Number(tenantId), reason.trim()); toast.success('Partner excluded'); onDone(); }
    catch (err) { toast.error(apiError(err)); setBusy(false); }
  };
  return (
    <Modal title="Exclude a sourcing partner" onClose={onClose} width={520}>
      {tenants.loading ? <LoadingSpinner /> : (
        <form onSubmit={submit}>
          <Field label="Sourcing partner" required htmlFor="ex-t">
            <CustomSelect id="ex-t" name="tenant" className="form-control" searchable searchPlaceholder="Search partner" placeholder="Select a partner" style={{ width: '100%' }} value={tenantId} onChange={(e) => setTenantId(e.target.value)}>
              <option value="">Select a partner</option>
              {options.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </CustomSelect>
          </Field>
          <Field label="Reason" required hint="At least 10 characters. Recorded in the audit trail" htmlFor="ex-r"><textarea id="ex-r" className="form-control" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} required /></Field>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !tenantId || reason.trim().length < 10}>Exclude</button>
          </div>
        </form>
      )}
    </Modal>
  );
}

// ───────────────────────────────────────────────────── Test cases
function SandboxTab({ d, reload }) {
  const lenderApiAdmin = useApi();
  const { busy, act } = useAct(reload);
  const [count, setCount] = useState(2);
  const [made, setMade] = useState([]);
  const uat = d.cases.filter((c) => c.environment === 'UAT');
  return (
    <>
      <Notice tone="info">Test cases are made-up businesses that appear only in the lender's sandbox. They let the lender practise reading a case and reporting its status before going live. No real case or customer is involved.</Notice>
      <Card title="Create test cases">
        <form onSubmit={async (e) => { e.preventDefault(); const r = await act(() => lenderApiAdmin.createSandboxCases(d.id, Number(count)), 'Test cases created'); if (r && r.refs) setMade(r.refs); }} style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div><label className="form-label" htmlFor="sb-n">How many (1 to 5)</label><input id="sb-n" type="number" min={1} max={5} className="form-control" style={{ width: 110 }} value={count} onChange={(e) => setCount(e.target.value)} /></div>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Create</button>
        </form>
        {made.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 6 }}>Created now (the lender also finds them by listing its cases):</div>
            {made.map((r) => <div key={r} style={{ display: 'flex', gap: 6, alignItems: 'center', fontFamily: 'ui-monospace, monospace', fontSize: 12.5 }}>{r} <CopyButton text={r} label="Copied" size={13} /></div>)}
          </div>
        )}
      </Card>
      <div style={{ height: 16 }} />
      <Card title="Test cases by status">
        {!uat.length ? <p style={{ margin: 0, fontSize: 13, color: 'var(--text-tertiary)' }}>None yet.</p> : (
          <Table head={['Status', 'Cases']}>{uat.map((c) => <tr key={c.status}><td style={td}>{statusLabel(c.status)}</td><td style={td}>{c.count}</td></tr>)}</Table>
        )}
      </Card>
    </>
  );
}

// ───────────────────────────────────────────────────── Webhooks
const HOOK_LIMIT = 25;
const HOOK_TONE = { PENDING: 'warning', SENDING: 'info', DELIVERED: 'success', DEAD: 'error' };
const HOOK_LABEL = { PENDING: 'Waiting', SENDING: 'Sending', DELIVERED: 'Delivered', DEAD: 'Gave up' };

// The lender's endpoint for pushed events, per environment. The signing secret is shown once. Events are also always available by pulling
// GET /events, so a dead delivery loses nothing: fix the endpoint and re-send it from the log below.
function WebhooksTab({ d }) {
  const lenderApiAdmin = useApi();
  const q = useAsync(() => lenderApiAdmin.webhooks(d.id), [d.id]);
  const { busy, act } = useAct(q.reload);
  const [editing, setEditing] = useState(null);        // { environment, current }
  const [toggling, setToggling] = useState(null);      // { environment, enable }
  const [rotating, setRotating] = useState(null);
  const [secret, setSecret] = useState(null);
  const [testResult, setTestResult] = useState({});
  const [env, setEnv] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const log = useAsync(() => lenderApiAdmin.webhookDeliveries(d.id, { environment: env || undefined, status: status || undefined, page, page_size: HOOK_LIMIT }), [d.id, env, status, page]);
  const reloadAll = () => { q.reload(); log.reload(); };

  const runTest = async (environment) => {
    const r = await act(() => lenderApiAdmin.testWebhook(d.id, environment));
    if (r && r.delivery) { setTestResult((t) => ({ ...t, [environment]: r })); log.reload(); }
  };
  const eps = q.data?.endpoints || {};
  return (
    <>
      <Notice tone="info">The platform sends each event to the lender's web address, signed so the lender can check it came from us. Events are also always available to pull, so nothing is lost if the lender's server is down: a delivery is retried for about a day and a half, then marked "Gave up" and raised as an alarm, and you can re-send it from the log.</Notice>
      {q.loading && !q.data ? <LoadingSpinner /> : q.error ? <Notice tone="error">{apiError(q.error)}</Notice> : ENVS.map((environment) => {
        const ep = eps[environment];
        const counts = ep?.deliveries || {};
        const result = testResult[environment];
        return (
          <div key={environment} style={{ marginBottom: 16 }}>
            <Card title={ENV_LABEL[environment]} subtitle={environment === 'UAT' ? 'Receives events about the synthetic test cases' : 'Receives events about real cases'}
              actions={!ep ? <button type="button" className="btn btn-primary btn-sm" onClick={() => setEditing({ environment, current: null })} style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><Plus size={14} /> Add webhook</button> : null}>
              {!ep ? <p style={{ margin: 0, fontSize: 13, color: 'var(--text-tertiary)' }}>No webhook yet. The lender can still pull events.</p> : (
                <>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
                    <Pill tone={ep.enabled ? 'success' : 'neutral'}>{ep.enabled ? 'Switched on' : 'Switched off'}</Pill>
                    {ep.consecutive_failures >= 3 && <Pill tone="error">{ep.consecutive_failures} failures in a row</Pill>}
                  </div>
                  <p style={{ margin: '0 0 6px', fontFamily: 'ui-monospace, monospace', fontSize: 12.5, wordBreak: 'break-all' }}>{ep.url}</p>
                  <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--text-tertiary)' }}>
                    Signing secret {ep.secret_hint}{ep.secret_rotating_until ? ` · the old secret also signs until ${dt(ep.secret_rotating_until)}` : ''}
                    {' · '}Last success {ep.last_success_at ? dt(ep.last_success_at) : 'never'}{ep.last_failure_at ? ` · last failure ${dt(ep.last_failure_at)}` : ''}
                    {' · '}Delivered {counts.DELIVERED || 0}, waiting {(counts.PENDING || 0) + (counts.SENDING || 0)}, gave up {counts.DEAD || 0}
                  </p>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setEditing({ environment, current: ep })}>Change address</button>
                    <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setToggling({ environment, enable: !ep.enabled })}>{ep.enabled ? 'Switch off' : 'Switch on'}</button>
                    <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setRotating(environment)}>Rotate secret</button>
                    <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => runTest(environment)}>Send a test</button>
                  </div>
                  {result && (
                    <div style={{ marginTop: 10 }}>
                      <Notice tone={result.delivered ? 'success' : 'error'} title={result.delivered ? 'The test was delivered' : 'The test failed'}>
                        {result.delivered ? `The lender's server answered ${result.delivery.last_status_code} in ${result.delivery.last_duration_ms} ms.` : (result.delivery.last_error || 'No answer.')}
                      </Notice>
                    </div>
                  )}
                </>
              )}
            </Card>
          </div>
        );
      })}

      <Card title="Deliveries" subtitle="Newest first. Each row is one event sent to the lender's address.">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <select className="form-control" style={{ width: 'auto' }} value={env} onChange={(e) => { setPage(1); setEnv(e.target.value); }} aria-label="Environment"><option value="">Both environments</option><option value="UAT">Testing</option><option value="PRODUCTION">Production</option></select>
          <select className="form-control" style={{ width: 'auto' }} value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }} aria-label="Status">
            <option value="">Any status</option>{Object.entries(HOOK_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {log.loading && !log.data ? <LoadingSpinner /> : log.error ? <Notice tone="error">{apiError(log.error)}</Notice> : !log.data.deliveries.length ? (
          <EmptyState icon={Link2} title="No deliveries" description="Nothing has been sent to a webhook yet." />
        ) : (
          <>
            <Table head={['Created', 'Environment', 'Event', 'Case', 'Status', 'Tries', 'Last answer', '']}>
              {log.data.deliveries.map((x) => (
                <tr key={x.id}>
                  <td style={td}>{dt(x.created_at)}</td>
                  <td style={td}>{x.environment === 'PRODUCTION' ? 'Production' : 'Testing'}</td>
                  <td style={{ ...td, fontFamily: 'ui-monospace, monospace', fontSize: 12 }}>{x.type}{x.test ? ' (test)' : ''}{x.resent_count ? <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>re-sent {x.resent_count}×</div> : null}</td>
                  <td style={{ ...td, fontFamily: 'ui-monospace, monospace', fontSize: 12 }}>{x.ref || '—'}</td>
                  <td style={td}><Pill tone={HOOK_TONE[x.status] || 'neutral'}>{HOOK_LABEL[x.status] || x.status}</Pill>{x.status === 'PENDING' && x.next_attempt_at && <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>next try {dt(x.next_attempt_at)}</div>}</td>
                  <td style={td}>{x.attempts}</td>
                  <td style={{ ...td, maxWidth: 260 }}>{x.last_status_code ? <Pill tone={callTone(x.last_status_code)}>{x.last_status_code}</Pill> : '—'}{x.last_error && <div style={{ fontSize: 11, color: 'var(--text-tertiary)', whiteSpace: 'normal' }}>{x.last_error}</div>}</td>
                  <ActionsCell>
                    {(x.status === 'DEAD' || x.status === 'DELIVERED') && !x.test && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={async () => { if (await act(() => lenderApiAdmin.resendWebhookDelivery(d.id, x.id), 'Sent again')) log.reload(); }}>Re-send</button>}
                  </ActionsCell>
                </tr>
              ))}
            </Table>
            <Pager total={log.data.total} limit={HOOK_LIMIT} offset={(page - 1) * HOOK_LIMIT} onOffset={(o) => setPage(Math.floor(o / HOOK_LIMIT) + 1)} />
          </>
        )}
      </Card>

      {editing && <WebhookAddressModal d={d} editing={editing} onClose={() => setEditing(null)} onSaved={(r) => { setEditing(null); reloadAll(); if (r?.secret) setSecret({ title: 'The webhook signing secret', key: r.secret, warnings: ['Give this to the lender so it can verify our signature. It cannot be shown again; rotate it to get a new one.'] }); }} />}
      {toggling && (
        toggling.environment === 'PRODUCTION'
          ? <ReasonModal title={toggling.enable ? 'Switch the production webhook on?' : 'Switch the production webhook off?'} intro={toggling.enable ? 'New events will be sent to the lender\'s address.' : 'No new events are sent. Events stay available to pull.'} confirmLabel={toggling.enable ? 'Switch on' : 'Switch off'} busy={busy} onClose={() => setToggling(null)}
            onConfirm={async (reason) => { if (await act(() => lenderApiAdmin.setWebhook(d.id, 'PRODUCTION', { enabled: toggling.enable, reason }), toggling.enable ? 'Webhook switched on' : 'Webhook switched off')) { setToggling(null); log.reload(); } }} />
          : (
            <Modal title={toggling.enable ? 'Switch the test webhook on?' : 'Switch the test webhook off?'} onClose={() => setToggling(null)} width={460}
              footer={(<><button type="button" className="btn btn-secondary btn-sm" onClick={() => setToggling(null)}>Cancel</button><button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={async () => { if (await act(() => lenderApiAdmin.setWebhook(d.id, toggling.environment, { enabled: toggling.enable }), 'Saved')) setToggling(null); }}>{toggling.enable ? 'Switch on' : 'Switch off'}</button></>)}>
              <p style={{ fontSize: 13, margin: 0 }}>{toggling.enable ? 'Events about test cases will be sent to the address.' : 'No new test events are sent.'}</p>
            </Modal>
          )
      )}
      {rotating && (
        <Modal title="Rotate the signing secret?" onClose={() => setRotating(null)} width={500}
          footer={(
            <>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRotating(null)}>Cancel</button>
              <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={async () => { const e = rotating; const r = await act(() => lenderApiAdmin.rotateWebhookSecret(d.id, e)); setRotating(null); if (r && r.secret) setSecret({ title: 'The new signing secret', key: r.secret, warnings: ['The old secret also signs for 24 hours, so the lender can switch over without losing an event.'] }); }}>Rotate</button>
            </>
          )}>
          <p style={{ fontSize: 13, margin: 0 }}>A new secret is created. During the next 24 hours every event carries a signature made with each secret, so the lender can switch to the new one without downtime.</p>
        </Modal>
      )}
      {secret && <SecretModal title={secret.title} secret={secret.key} warnings={secret.warnings} onClose={() => setSecret(null)} />}
    </>
  );
}

function WebhookAddressModal({ d, editing, onClose, onSaved }) {
  const lenderApiAdmin = useApi();
  const [url, setUrl] = useState(editing.current?.url || 'https://');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const isNew = !editing.current;
  const needsReason = !isNew && editing.environment === 'PRODUCTION';
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { onSaved(await lenderApiAdmin.setWebhook(d.id, editing.environment, { url: url.trim(), ...(needsReason ? { reason: reason.trim() } : {}) })); toast.success(isNew ? 'Webhook added (switched off until you switch it on)' : 'Address changed'); }
    catch (err) { toast.error(apiError(err)); setBusy(false); }
  };
  return (
    <Modal title={isNew ? `Add a ${editing.environment === 'UAT' ? 'test' : 'production'} webhook` : 'Change the webhook address'} onClose={onClose} width={560}>
      <form onSubmit={submit}>
        <Field label="Address" required hint="Must start with https:// and be a public address (not a local or private one). We check it before saving." htmlFor="wh-url">
          <input id="wh-url" className="form-control" value={url} onChange={(e) => setUrl(e.target.value)} maxLength={500} required autoFocus placeholder="https://lender.example.com/cred2tech/events" />
        </Field>
        {needsReason && (
          <Field label="Reason" required hint="At least 10 characters. Recorded in the audit trail" htmlFor="wh-reason">
            <textarea id="wh-reason" className="form-control" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} required />
          </Field>
        )}
        {isNew && <Notice tone="info">A signing secret is created and shown once after saving. The webhook starts switched off.</Notice>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy || url.trim().length < 12 || (needsReason && reason.trim().length < 10)}>{isNew ? 'Add webhook' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}

// ───────────────────────────────────────────────────── Lender calls
const CALL_LIMIT = 50;
function CallsTab({ d }) {
  const lenderApiAdmin = useApi();
  const [env, setEnv] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);
  const q = useAsync(() => lenderApiAdmin.calls(d.id, { environment: env || undefined, status: status || undefined, page, page_size: CALL_LIMIT }), [d.id, env, status, page]);
  const openCall = async (c) => {
    try { setOpen({ loading: true, request_id: c.request_id }); setOpen(await lenderApiAdmin.call(d.id, c.request_id)); }
    catch (err) { toast.error(apiError(err)); setOpen(null); }
  };
  return (
    <>
      <Card title="Calls from the lender" subtitle="Newest first. Opening a call shows what was sent and answered, and is recorded in the audit trail. Payloads are kept for 90 days.">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <select className="form-control" style={{ width: 'auto' }} value={env} onChange={(e) => { setPage(1); setEnv(e.target.value); }} aria-label="Environment"><option value="">Both environments</option><option value="UAT">Testing</option><option value="PRODUCTION">Production</option></select>
          <input className="form-control" style={{ width: 130 }} inputMode="numeric" maxLength={3} placeholder="Status, e.g. 401" value={status} onChange={(e) => { setPage(1); setStatus(e.target.value.replace(/\D/g, '')); }} aria-label="Status code" />
        </div>
        {q.loading && !q.data ? <LoadingSpinner /> : q.error ? <Notice tone="error">{apiError(q.error)}</Notice> : !q.data.calls.length ? (
          <EmptyState icon={Link2} title="No calls" description="Nothing matches yet." />
        ) : (
          <>
            <Table head={['When', 'Environment', 'Call', 'Case', 'From', 'Result', 'Time']}>
              {q.data.calls.map((c) => (
                <tr key={c.request_id} onClick={() => openCall(c)} style={{ cursor: 'pointer' }} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') openCall(c); }}>
                  <td style={td}>{dt(c.received_at)}</td>
                  <td style={td}>{c.environment === 'PRODUCTION' ? 'Production' : 'Testing'}</td>
                  <td style={{ ...td, fontFamily: 'ui-monospace, monospace', fontSize: 12 }}>{c.endpoint}</td>
                  <td style={{ ...td, fontFamily: 'ui-monospace, monospace', fontSize: 12 }}>{c.ref || '—'}</td>
                  <td style={td}>{c.ip || '—'}</td>
                  <td style={td}><Pill tone={callTone(c.status_code)}>{c.status_code}</Pill>{c.error_code && <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{c.error_code}</div>}</td>
                  <td style={td}>{c.latency_ms != null ? `${c.latency_ms} ms` : '—'}</td>
                </tr>
              ))}
            </Table>
            <Pager total={q.data.total} limit={CALL_LIMIT} offset={(page - 1) * CALL_LIMIT} onOffset={(o) => setPage(Math.floor(o / CALL_LIMIT) + 1)} />
          </>
        )}
      </Card>
      {open && (
        <Modal title="Call detail" onClose={() => setOpen(null)} width={760}>
          {open.loading ? <LoadingSpinner /> : (
            <>
              <p style={{ fontSize: 12.5, margin: '0 0 10px' }}><strong>{open.endpoint}</strong> · {dt(open.received_at)} · {open.status_code}{open.error_code ? ` (${open.error_code})` : ''}</p>
              {open.purged_at && <Notice tone="warning">The request and answer were removed after 90 days; only this summary is kept.</Notice>}
              <h4 style={{ margin: '8px 0 4px', fontSize: 12 }}>Request</h4>
              <pre style={{ margin: 0, padding: 10, background: 'var(--bg-elevated)', border: '1px solid var(--border)', maxHeight: 220, overflow: 'auto', fontSize: 12 }}>{open.request ? JSON.stringify(open.request, null, 2) : '—'}</pre>
              <h4 style={{ margin: '12px 0 4px', fontSize: 12 }}>Answer</h4>
              <pre style={{ margin: 0, padding: 10, background: 'var(--bg-elevated)', border: '1px solid var(--border)', maxHeight: 260, overflow: 'auto', fontSize: 12 }}>{open.response ? JSON.stringify(open.response, null, 2) : '—'}</pre>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
