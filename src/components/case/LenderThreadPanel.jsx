import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MessageSquare, RefreshCw, Send, CornerDownRight } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { caseService } from '../../api/caseService';
import LoadingSpinner from '../ui/LoadingSpinner';
import ConfirmModal from '../ui/ConfirmModal';

const MAX_CHARS = 4000;
const inr = (s) => `₹${Number(s).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const MONEY_STATUS = {
  HELD: { label: 'Waiting for you', color: 'var(--warning)', bg: 'var(--warning-bg)' },
  APPLYING: { label: 'Applying…', color: 'var(--info)', bg: 'var(--info-bg)' },
  APPLIED: { label: 'On the case', color: 'var(--success)', bg: 'var(--success-bg)' },
  APPLY_FAILED: { label: 'Could not be applied', color: 'var(--error)', bg: 'var(--error-bg)' },
  DISPUTED: { label: 'Disputed', color: 'var(--error)', bg: 'var(--error-bg)' },
  SUPERSEDED: { label: 'Replaced', color: 'var(--text-tertiary)', bg: 'var(--bg-elevated)' },
  REVERSED: { label: 'Reversed', color: 'var(--text-tertiary)', bg: 'var(--bg-elevated)' },
};

/**
 * What the lender offered and reported on this proposal: its latest loan terms, and the sanction and disbursements it says it made.
 * In "partner confirms" mode a report waits here until the sourcing partner confirms it (it is then recorded on the case through the
 * platform's own sanction / disbursement flow) or disputes it with a reason.
 */
function LenderMoney({ caseId, proposalId, lenderName, data, onChanged }) {
  const [confirming, setConfirming] = useState(null);
  const [disputing, setDisputing] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const offer = data?.offers?.[0];
  const rows = data?.money || [];
  if (!offer && rows.length === 0) return null;

  const run = async (fn, okMessage) => {
    setBusy(true);
    try {
      await fn();
      toast.success(okMessage);
      setConfirming(null); setDisputing(null); setReason('');
    } catch (e) {
      toast.error(e?.response?.data?.error || 'Could not save your decision. Try again.');
    } finally {
      setBusy(false);
      onChanged();
    }
  };
  const kindLabel = (m) => (m.kind === 'SANCTION' ? 'Sanction' : m.kind === 'REVERSAL' ? 'Reversal' : 'Disbursement');

  return (
    <div style={{ marginBottom: 14, border: '1px solid var(--border)', background: 'var(--bg-elevated)' }}>
      <div style={{ padding: '8px 12px', fontSize: 12, fontWeight: 800, letterSpacing: 0.3, textTransform: 'uppercase', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border)' }}>
        Reported by {lenderName || 'the lender'}
      </div>
      {offer && (
        <div style={{ padding: '10px 12px', fontSize: 13, color: 'var(--text-primary)', borderBottom: rows.length ? '1px solid var(--border)' : 'none' }}>
          <strong>Loan terms (offer {offer.version})</strong>: {inr(offer.amount)} at {Number(offer.roi_percent).toFixed(2)}% for {offer.tenure_months} months
          {offer.processing_fee ? `, processing fee ${inr(offer.processing_fee)}` : ''}; EMI about {inr(offer.emi_computed)}
          {offer.valid_until ? `, valid until ${offer.valid_until}` : ''}.
          {offer.remarks && <div style={{ color: 'var(--text-tertiary)', marginTop: 2 }}>{offer.remarks}</div>}
        </div>
      )}
      {rows.map((m) => {
        const st = MONEY_STATUS[m.status] || MONEY_STATUS.HELD;
        const waiting = m.status === 'HELD' || m.status === 'APPLY_FAILED';
        return (
          <div key={m.id} style={{ padding: '10px 12px', borderTop: '1px solid var(--border)', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ minWidth: 0, fontSize: 13, color: 'var(--text-primary)' }}>
              <strong>{kindLabel(m)}</strong> of {inr(m.amount)}
              {m.kind === 'SANCTION' && m.roi_percent ? ` at ${Number(m.roi_percent).toFixed(2)}%` : ''}
              {m.kind === 'REVERSAL' && m.remarks && <div style={{ color: 'var(--text-tertiary)', fontSize: 12 }}>Lender's reason: {m.remarks}</div>}
              <span style={{ color: 'var(--text-tertiary)' }}> · {m.date}{m.reference ? ` · ${m.reference}` : ''}</span>
              {m.status === 'DISPUTED' && m.decision_note && <div style={{ color: 'var(--text-tertiary)', fontSize: 12 }}>Your reason: {m.decision_note}</div>}
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 10, fontWeight: 700, padding: '3px 8px', color: st.color, background: st.bg, border: `1px solid ${st.color}`, whiteSpace: 'nowrap' }}>{st.label}</span>
              {waiting && !data.closed && (
                <>
                  <button type="button" className="btn btn-primary" style={{ height: 30, padding: '0 12px', fontSize: 12, fontWeight: 700 }} onClick={() => setConfirming(m)} disabled={busy}>
                    {m.status === 'APPLY_FAILED' ? 'Try again' : 'Confirm'}
                  </button>
                  <button type="button" className="btn btn-secondary" style={{ height: 30, padding: '0 12px', fontSize: 12 }} onClick={() => { setDisputing(m); setReason(''); }} disabled={busy}>
                    Dispute
                  </button>
                </>
              )}
            </div>
            {disputing?.id === m.id && (
              <div style={{ flex: '1 1 100%', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  value={reason} onChange={(e) => setReason(e.target.value.slice(0, 500))} placeholder="Why do you dispute this? The lender will see your reason."
                  style={{ flex: '1 1 240px', minWidth: 0, padding: '7px 10px', borderRadius: 0, border: '1px solid var(--border-strong)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 13 }}
                />
                <button type="button" className="btn btn-primary" style={{ height: 34, padding: '0 14px', fontWeight: 700 }} disabled={busy || reason.trim().length < 3}
                  onClick={() => run(() => caseService.disputeLenderMoney(caseId, proposalId, m.id, reason.trim()), 'Dispute sent to the lender')}>
                  Send dispute
                </button>
                <button type="button" className="btn btn-secondary" style={{ height: 34, padding: '0 12px' }} onClick={() => setDisputing(null)} disabled={busy}>Cancel</button>
              </div>
            )}
          </div>
        );
      })}
      <ConfirmModal
        isOpen={!!confirming}
        onClose={() => !busy && setConfirming(null)}
        onConfirm={() => run(() => caseService.confirmLenderMoney(caseId, proposalId, confirming.id), `${confirming ? kindLabel(confirming) : 'Report'} recorded on the case`)}
        isLoading={busy}
        danger={confirming?.kind === 'REVERSAL'}
        title={confirming ? (confirming.kind === 'REVERSAL' ? 'Reverse this disbursement on the case?' : `Record this ${kindLabel(confirming).toLowerCase()} on the case?`) : ''}
        message={confirming
          ? (confirming.kind === 'REVERSAL'
            ? `${lenderName || 'The lender'} says a disbursement of ${inr(confirming.amount)} was reported by mistake (${confirming.remarks || 'no reason given'}). Confirming cancels that disbursement, takes it out of the case totals, steps the case stage back, and reverses its commission entry. This is recorded in the case history.`
            : `${lenderName || 'The lender'} reports a ${kindLabel(confirming).toLowerCase()} of ${inr(confirming.amount)}${confirming.reference ? ` (reference ${confirming.reference})` : ''}. Confirming records it on this case${confirming.kind === 'DISBURSEMENT' ? ' as a disbursement and moves the case stage' : ' and moves the case to Approved'}. Only confirm if it matches what you know.`)
          : ''}
        confirmLabel={confirming?.kind === 'REVERSAL' ? 'Confirm reversal' : 'Confirm and record'}
      />
    </div>
  );
}
const REFRESH_MS = 60 * 1000;

const when = (iso) => {
  try {
    return new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch { return ''; }
};

/** The small tag that says a proposal went through the lender's official integration. */
export function SentViaBadge({ style }) {
  return (
    <span
      title="Delivered to the lender's own system through its integration with Cred2Tech"
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', borderRadius: 0,
        fontSize: 10, fontWeight: 700, background: 'var(--primary-subtle)', color: 'var(--primary-dark)',
        border: '1px solid var(--primary)', whiteSpace: 'nowrap', ...style,
      }}
    >
      Sent via Cred2Tech
    </span>
  );
}

/**
 * The conversation with the lender on a proposal that was sent through its integration: the lender's queries and
 * messages, and the sourcing partner's replies. Draws nothing for a proposal that did not go by API.
 */
export default function LenderThreadPanel({ caseId, proposalId, lenderName }) {
  const [thread, setThread] = useState(undefined); // undefined = loading, null = not an API proposal
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [sending, setSending] = useState(false);
  const [moneyData, setMoneyData] = useState(null);
  const endRef = useRef(null);

  const load = useCallback(async (silent) => {
    try {
      const t = await caseService.getLenderThread(caseId, proposalId);
      setThread(t);
      setError('');
      // the terms and money the lender reported; a failure here never hides the conversation
      caseService.getLenderMoney(caseId, proposalId).then(setMoneyData).catch(() => {});
    } catch {
      if (!silent) setError('Could not load the conversation. Try again in a moment.');
      setThread((cur) => (cur === undefined ? null : cur));
    }
  }, [caseId, proposalId]);

  useEffect(() => {
    load(false);
    const timer = setInterval(() => load(true), REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const count = thread?.messages?.length || 0;
  useEffect(() => {
    if (count && endRef.current) endRef.current.scrollIntoView({ block: 'nearest' });
  }, [count]);

  if (thread === undefined) return null;
  if (thread === null && !error) return null;

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      await caseService.replyToLender(caseId, proposalId, body, replyTo?.id);
      setText('');
      setReplyTo(null);
      await load(true);
    } catch (e) {
      toast.error(e?.response?.data?.error || 'Could not send your message. Try again.');
    } finally {
      setSending(false);
    }
  };

  const messages = thread?.messages || [];
  const openQueries = thread?.open_queries || 0;

  return (
    <div
      id="pp-section-lender-thread"
      style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 0, marginBottom: 20, overflow: 'hidden' }}
    >
      <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <MessageSquare size={16} color="var(--primary)" />
          <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--primary)' }}>Conversation with {lenderName || 'the lender'}</span>
          <SentViaBadge />
          {openQueries > 0 && (
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--warning)', background: 'var(--warning-bg)', border: '1px solid var(--warning)', padding: '2px 8px', borderRadius: 0 }}>
              {openQueries} open {openQueries === 1 ? 'query' : 'queries'}
            </span>
          )}
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => load(false)} style={{ height: 30, padding: '0 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <RefreshCw size={12} /> Refresh
        </button>
      </div>

      <div style={{ padding: '14px 18px' }}>
        {error && <div style={{ color: 'var(--error)', fontSize: 13, marginBottom: 10 }}>{error}</div>}
        {moneyData && <LenderMoney caseId={caseId} proposalId={proposalId} lenderName={lenderName} data={moneyData} onChanged={() => load(true)} />}
        {messages.length === 0 ? (
          <div style={{ color: 'var(--text-tertiary)', fontSize: 13, textAlign: 'center', padding: '10px 0' }}>
            Nothing yet. If {lenderName || 'the lender'} has a question or sends a message it will show here, and you will get a notification.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 380, overflowY: 'auto', paddingRight: 2 }}>
            {messages.map((m) => {
              const mine = m.author === 'PARTNER';
              const isQuery = m.kind === 'QUERY';
              return (
                <div key={m.id} style={{ display: 'flex', flexDirection: 'column', alignItems: mine ? 'flex-end' : 'flex-start' }}>
                  <div style={{
                    maxWidth: 'min(560px, 92%)', padding: '9px 12px', borderRadius: 0, fontSize: 13, lineHeight: 1.45,
                    background: mine ? 'var(--primary-subtle)' : 'var(--bg-elevated)',
                    border: `1px solid ${isQuery && m.status === 'OPEN' ? 'var(--warning)' : 'var(--border)'}`,
                    color: 'var(--text-primary)', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
                  }}>
                    {isQuery && (
                      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 0.4, textTransform: 'uppercase', marginBottom: 4, color: m.status === 'OPEN' ? 'var(--warning)' : 'var(--text-tertiary)' }}>
                        Query · {m.status === 'OPEN' ? 'waiting for your reply' : 'answered'}
                      </div>
                    )}
                    {m.text}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 3, display: 'flex', gap: 8, alignItems: 'center' }}>
                    <span>{mine ? 'You' : (lenderName || 'Lender')} · {when(m.created_at)}</span>
                    {isQuery && m.status === 'OPEN' && !thread.closed && (
                      <button type="button" onClick={() => setReplyTo(m)} style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', fontSize: 11, fontWeight: 700, padding: 0, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                        <CornerDownRight size={11} /> Reply
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={endRef} />
          </div>
        )}

        {thread?.closed ? (
          <div style={{ marginTop: 12, fontSize: 12, color: 'var(--text-tertiary)' }}>This proposal is closed, so the conversation is read-only.</div>
        ) : (
          <div style={{ marginTop: 12 }}>
            {replyTo && (
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span>Replying to: “{replyTo.text.length > 70 ? `${replyTo.text.slice(0, 70)}…` : replyTo.text}”</span>
                <button type="button" onClick={() => setReplyTo(null)} style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', fontSize: 12, fontWeight: 700, padding: 0 }}>Cancel</button>
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value.slice(0, MAX_CHARS))}
                rows={2}
                placeholder={replyTo ? 'Write your reply…' : `Write a message to ${lenderName || 'the lender'}…`}
                style={{ flex: '1 1 240px', minWidth: 0, resize: 'vertical', padding: '8px 10px', borderRadius: 0, border: '1px solid var(--border-strong)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 13, fontFamily: 'inherit' }}
              />
              <button type="button" className="btn btn-primary" onClick={send} disabled={sending || !text.trim()} style={{ height: 38, padding: '0 16px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {sending ? <LoadingSpinner size={14} /> : <Send size={14} />} Send
              </button>
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4, textAlign: 'right' }}>{text.length}/{MAX_CHARS}</div>
          </div>
        )}
      </div>
    </div>
  );
}
