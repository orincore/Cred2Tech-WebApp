import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { Link2, Plus, Power } from 'lucide-react';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import EmptyState from '../../components/ui/EmptyState';
import CustomSelect from '../../components/CustomSelect';
import { lenderApiAdmin, apiError, isFeatureOff } from '../../api/lenderApiService';
import { Card, Field, PageFrame, Pill } from '../whitelabel/atoms';
import { Modal, Notice, Sharp, Stat, StatRow, Table, dt, td, useAsync } from '../esrapi/common';
import { PRODUCTS, STATE_META } from './lenderApiUi';

// Super Admin: the official API integrations Cred2Tech has with lenders. One per lender; once LIVE, every sourcing partner can send
// cases through it next to their own e-mail contact. See docs/LenderApi.md in the backend repository.
export default function AdminLenderIntegrationsPage() {
  const navigate = useNavigate();
  const list = useAsync(() => lenderApiAdmin.list(), []);
  const [creating, setCreating] = useState(false);
  const [switching, setSwitching] = useState(false);

  // The whole area answers 404 when the feature is not switched on for this server.
  if (list.error && isFeatureOff(list.error)) {
    return (
      <PageFrame icon={Link2} title="Lender Integrations" subtitle="Official API connections with lenders">
        <Sharp><Notice tone="warning" title="Not switched on">Lender integrations are not enabled on this server yet, so nothing can be managed here.</Notice></Sharp>
      </PageFrame>
    );
  }

  const d = list.data;
  const live = d ? d.integrations.filter((i) => i.state === 'LIVE').length : 0;
  return (
    <PageFrame icon={Link2} title="Lender Integrations" subtitle="Official API connections with lenders, available to every sourcing partner once live"
      actions={(
        <>
          <button type="button" className={`btn btn-sm ${d?.killed ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setSwitching(true)} disabled={!d} style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
            <Power size={14} /> {d?.killed ? 'Switch API back on' : 'Emergency stop'}
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setCreating(true)} disabled={!d} style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><Plus size={14} /> New integration</button>
        </>
      )}>
      <Sharp>
        {list.loading && !d ? <LoadingSpinner /> : list.error ? <Notice tone="error">{apiError(list.error)}</Notice> : (
          <>
            {d.killed && (
              <Notice tone="error" title="All lender integrations are stopped">
                Lenders' calls are refused and sourcing partners cannot send through any integration.{d.kill_reason ? ` Reason: ${d.kill_reason}` : ''}
              </Notice>
            )}
            <StatRow>
              <Stat label="Integrations" value={d.integrations.length} sub={`${live} live`} />
              <Stat label="Lender calls" value={d.killed ? 'Stopped' : 'Allowed'} tone={d.killed ? 'error' : undefined} sub="Emergency stop covers every lender at once" />
            </StatRow>
            <Card title="Integrations">
              {!d.integrations.length ? (
                <EmptyState icon={Link2} title="No integrations yet" description="Create one for a lender, test it in the sandbox with the lender, then take it live." />
              ) : (
                <Table head={['Lender', 'State', 'Products', 'Live keys', 'Last call', 'Went live']}>
                  {d.integrations.map((i) => (
                    <tr key={i.id} onClick={() => navigate(`/admin/lender-integrations/${i.id}`)} style={{ cursor: 'pointer' }} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/admin/lender-integrations/${i.id}`); }}>
                      <td style={td}><strong>{i.lender_name}</strong></td>
                      <td style={td}><Pill tone={STATE_META[i.state]?.tone || 'neutral'}>{STATE_META[i.state]?.label || i.state}</Pill></td>
                      <td style={td}>{i.products.join(', ')}</td>
                      <td style={td}>{i.live_keys}</td>
                      <td style={td}>{dt(i.last_call_at)}</td>
                      <td style={td}>{dt(i.go_live_at)}</td>
                    </tr>
                  ))}
                </Table>
              )}
            </Card>
          </>
        )}
      </Sharp>
      {creating && (
        <NewIntegrationModal onClose={() => setCreating(false)} onCreated={(r) => { setCreating(false); toast.success('Integration created in testing.'); navigate(`/admin/lender-integrations/${r.id}`); }} />
      )}
      {switching && d && (
        <KillSwitchModal killed={d.killed} onClose={() => setSwitching(false)} onDone={() => { setSwitching(false); list.reload(); }} />
      )}
    </PageFrame>
  );
}

function NewIntegrationModal({ onClose, onCreated }) {
  const lenders = useAsync(() => lenderApiAdmin.lenders(), []);
  const [lenderId, setLenderId] = useState('');
  const [products, setProducts] = useState([]);
  const [mailbox, setMailbox] = useState('');
  const [loginName, setLoginName] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const free = (lenders.data?.lenders || []).filter((l) => !l.integration_id);
  const toggle = (id) => setProducts((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const submit = async (e) => {
    e.preventDefault();
    if (!lenderId) { toast.error('Choose the lender.'); return; }
    if (!products.length) { toast.error('Choose at least one product.'); return; }
    setBusy(true);
    try {
      const made = await lenderApiAdmin.create({
        lender_id: lenderId, products, ops_mailbox: mailbox.trim() || undefined,
        login_name: loginName.trim() || undefined, login_email: loginEmail.trim() || undefined,
      });
      if (made.invite_error) toast.error(`Integration created, but the login invitation failed: ${made.invite_error}`);
      else if (made.invite_sent === false) toast.error('Integration created, but the invitation e-mail could not be sent. Use "Send link again" on its page.');
      else if (made.invite_sent && made.linked_existing) toast.success(`${loginEmail.trim()} already had a login: lender access was added to it and a notice was sent. No new password is needed.`);
      else if (made.invite_sent) toast.success(`Set-password link sent to ${loginEmail.trim()}`);
      onCreated(made);
    }
    catch (err) { toast.error(apiError(err)); setBusy(false); }
  };
  return (
    <Modal title="New lender integration" onClose={onClose} width={560}>
      {lenders.loading ? <LoadingSpinner /> : (
        <form onSubmit={submit}>
          <Field label="Lender" required htmlFor="li-lender" hint="Only lenders without an integration are listed">
            <CustomSelect id="li-lender" name="lender" className="form-control" searchable searchPlaceholder="Search lender" placeholder="Select a lender" style={{ width: '100%' }} value={lenderId} onChange={(e) => setLenderId(e.target.value)}>
              <option value="">Select a lender</option>
              {free.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </CustomSelect>
          </Field>
          <Field label="Products it accepts" required hint="Partners see the integration only for cases of these products">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
              {PRODUCTS.map((p) => (
                <label key={p.id} style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
                  <input type="checkbox" checked={products.includes(p.id)} onChange={() => toggle(p.id)} /> {p.label}
                </label>
              ))}
            </div>
          </Field>
          <Field label="Lender operations mailbox" hint="Optional. Where we reach the lender about this integration" htmlFor="li-mail">
            <input id="li-mail" type="email" className="form-control" value={mailbox} onChange={(e) => setMailbox(e.target.value)} />
          </Field>
          <Field label="Lender contact's name" htmlFor="li-login-name" hint="The person who will manage the lender's API access">
            <input id="li-login-name" className="form-control" value={loginName} onChange={(e) => setLoginName(e.target.value)} maxLength={120} required={!!loginEmail.trim()} />
          </Field>
          <Field label="Lender contact's e-mail" htmlFor="li-login-email" hint="We send a set-password link here. They then sign in and create their own keys, addresses and webhook. Leave blank to add a login later">
            <input id="li-login-email" type="email" className="form-control" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} required={!!loginName.trim()} />
          </Field>
          <p style={{ fontSize: 12, color: 'var(--text-tertiary)', margin: '0 0 12px' }}>It starts in testing: only the lender's sandbox keys work, and no sourcing partner sees it, until you take it live.</p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Create integration</button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function KillSwitchModal({ killed, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const stopping = !killed;
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await lenderApiAdmin.killSwitch(stopping, reason); toast.success(stopping ? 'All lender integrations stopped.' : 'Lender integrations are back on.'); onDone(); }
    catch (err) { toast.error(apiError(err)); setBusy(false); }
  };
  return (
    <Modal title={stopping ? 'Stop every lender integration?' : 'Switch lender integrations back on?'} onClose={onClose} width={520}>
      <form onSubmit={submit}>
        <p style={{ fontSize: 13, marginTop: 0 }}>
          {stopping
            ? 'Every lender call is refused at once and sourcing partners cannot send through any integration. Cases already sent stay as they are. Use this if something is wrong.'
            : 'Lenders can call the API again and sourcing partners can send through integrations that are live.'}
        </p>
        <Field label="Reason" required hint="Recorded in the audit trail" htmlFor="ks-reason">
          <textarea id="ks-reason" className="form-control" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} required minLength={10} autoFocus />
        </Field>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy || reason.trim().length < 10}>{stopping ? 'Stop all' : 'Switch back on'}</button>
        </div>
      </form>
    </Modal>
  );
}
