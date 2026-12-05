import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { RefreshCw, ChevronRight } from 'lucide-react';
import api from '../api/axiosInstance';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { formatDateTime } from '../utils/helpers';

// Every vendor, every endpoint, every hit, for one month or a date range, across ALL environments (production, dev
// server, localhost). Built so the counts can be put next to a vendor's own dashboard / invoice and compared.
//
// Layout, top to bottom: filter bar -> where the hits came from (one card per environment) -> vendor tabs ->
// one table per vendor with five columns: Endpoint | Hits | Where from | Billed | Vendor invoice.
// Tap a row to open the record of its individual hits (all / successful / failed).

const VENDOR_LABELS = { SIGNZY: 'Signzy', BEFISC: 'BEFISC', SCOREME: 'ScoreMe', ALOTS: 'Alots (SMS)', CRED2TECH: 'Cred2Tech' };
const ENV_LABELS = { production: 'Production', development: 'Dev server', local: 'Localhost' };
const ENV_SHORT = { production: 'Prod', development: 'Dev', local: 'Local' };
const nf = (n) => (n == null ? '—' : Number(n).toLocaleString('en-IN'));
const inr = (n) => (n == null ? '—' : `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const thisMonth = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 7);
// PAN_TO_GSTN_LIST -> "Pan To Gstn List": a readable name when the endpoint is not an invoice line.
const humanise = (op) => String(op || '').toLowerCase().split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
const endpointName = (e) => e.invoice_line || humanise(e.operation);

const GREEN = 'var(--success)';
const RED = 'var(--error)';
const AMBER = '#b45309';

const field = { background: 'var(--bg-surface)', border: '1px solid var(--outline)', color: 'var(--on-surface)', padding: '5px 8px', fontSize: 12, fontWeight: 600 };
const th = { padding: '8px 12px', fontSize: 10, fontWeight: 800, color: 'var(--on-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'left', whiteSpace: 'nowrap', borderBottom: '1px solid var(--outline)', background: 'var(--surface)' };
const td = { padding: '10px 12px', fontSize: 12, borderBottom: '1px solid var(--outline)', verticalAlign: 'top' };

// A thin bar: how many of the hits worked and how many failed.
const OutcomeBar = ({ success, failed }) => {
  const total = success + failed;
  if (!total) return <div style={{ height: 4, background: 'var(--outline)', width: 120 }} />;
  return (
    <div style={{ display: 'flex', height: 4, width: 120, background: 'var(--outline)' }} title={`${success} successful, ${failed} failed`}>
      <div style={{ width: `${(success / total) * 100}%`, background: GREEN }} />
      <div style={{ width: `${(failed / total) * 100}%`, background: RED }} />
    </div>
  );
};

const Chip = ({ children, color }) => (
  <span style={{ display: 'inline-block', fontSize: 10, fontWeight: 700, padding: '1px 6px', border: `1px solid ${color || 'var(--outline)'}`, color: color || 'var(--on-muted)', marginRight: 4 }}>{children}</span>
);

// The record of individual hits of one endpoint, newest first, filterable to successful or failed hits only.
const HitRecords = ({ vendor, operation, params, initialResult }) => {
  const [result, setResult] = useState(initialResult || 'all');
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const PAGE = 50;

  useEffect(() => { setResult(initialResult || 'all'); }, [initialResult]);
  useEffect(() => { setRows([]); setPage(0); }, [result, vendor, operation, params]);
  useEffect(() => {
    let live = true;
    setLoading(true);
    api.get('/admin/vendor-ledger/hits/records', { params: { ...params, vendor, operation, result, limit: PAGE, offset: page * PAGE } })
      .then((r) => { if (live) { setTotal(r.data.total); setRows((prev) => (page === 0 ? r.data.records : [...prev, ...r.data.records])); } })
      .catch((e) => { if (live) toast.error(e.response?.data?.error || 'Could not load the hits'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [result, vendor, operation, params, page]);

  const tab = (id, label) => (
    <button key={id} onClick={() => setResult(id)} style={{ ...field, cursor: 'pointer', fontWeight: result === id ? 800 : 600, color: result === id ? 'var(--primary)' : 'var(--on-muted)', borderColor: result === id ? 'var(--primary)' : 'var(--outline)' }}>{label}</button>
  );
  const billing = (r) => (r.billing_status === 'BILLABLE' ? `Billed ${inr(r.rate_ex_gst)}` : r.billing_status === 'NOT_BILLED_FAILED' ? 'Failed: not billed' : r.billing_status === 'NOT_BILLABLE' ? 'Not a billed endpoint' : r.billing_status === 'UNPRICED' ? 'No rate set' : 'Earlier history');

  return (
    <div style={{ padding: '10px 14px 12px 28px', background: 'var(--bg)', borderBottom: '1px solid var(--outline)' }}>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
        {tab('all', 'All hits')}{tab('success', 'Successful')}{tab('failed', 'Failed')}
        <span style={{ fontSize: 11, color: 'var(--on-muted)', marginLeft: 6 }}>{nf(total)} record(s), newest first</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {rows.map((r) => (
          <div key={r.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,150px) minmax(0,100px) minmax(0,130px) minmax(0,1fr)', gap: 10, minWidth: 0, alignItems: 'start', padding: '6px 10px', border: '1px solid var(--outline)', background: 'var(--bg-surface)', fontSize: 12 }}>
            <div>
              <div style={{ fontWeight: 600 }}>{formatDateTime(r.occurred_at)}</div>
              <div style={{ fontSize: 10, color: 'var(--on-muted)' }}>{r.duration_ms != null ? `${nf(r.duration_ms)} ms` : ''}{r.case_id ? ` · case ${r.case_id}` : ''}</div>
            </div>
            <div>
              <span style={{ fontWeight: 800, fontSize: 11, color: r.success ? GREEN : RED }}>{r.success ? 'SUCCESS' : 'FAILED'}</span>
              <div style={{ fontSize: 10, color: 'var(--on-muted)' }}>HTTP {r.http_status ?? 'none'}{r.attempt_role === 'FALLBACK' ? ' · fallback' : ''}</div>
            </div>
            <div>
              <div>{ENV_LABELS[r.environment] || r.environment}</div>
              <div style={{ fontSize: 10, color: 'var(--on-muted)' }}>{r.historical ? 'earlier history' : (r.source_host || '')}</div>
            </div>
            <div style={{ wordBreak: 'break-word' }}>
              <div style={{ color: r.success ? 'var(--on-muted)' : RED, fontWeight: r.success ? 400 : 600 }}>
                {r.success ? (r.vendor_request_id ? `Vendor reference ${r.vendor_request_id}` : 'Accepted by the vendor') : (r.error_message || 'No message recorded')}
              </div>
              <div style={{ fontSize: 10, color: 'var(--on-muted)' }}>{billing(r)}</div>
            </div>
          </div>
        ))}
        {!loading && rows.length === 0 && <div style={{ fontSize: 12, color: 'var(--on-muted)' }}>No hits in this view.</div>}
      </div>
      {loading && <div style={{ fontSize: 12, color: 'var(--on-muted)', padding: '6px 0' }}>Loading…</div>}
      {!loading && rows.length < total && (
        <button onClick={() => setPage((p) => p + 1)} style={{ ...field, cursor: 'pointer', marginTop: 8 }}>Show more ({nf(total - rows.length)} left)</button>
      )}
    </div>
  );
};

const VendorTable = ({ v, data, params, onlyHit, open, setOpen }) => {
  const eps = v.endpoints.filter((e) => !onlyHit || e.total > 0);
  const showInvoice = !!data.month;
  return (
    <div style={{ border: '1px solid var(--outline)', background: 'var(--bg-surface)', marginBottom: 16 }}>
      <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--outline)', display: 'flex', flexWrap: 'wrap', gap: '4px 18px', alignItems: 'baseline' }}>
        <b style={{ fontSize: 14 }}>{VENDOR_LABELS[v.vendor] || v.vendor}</b>
        <span style={{ fontSize: 12 }}><b>{nf(v.total)}</b> hits</span>
        <span style={{ fontSize: 12, color: GREEN }}>{nf(v.success)} successful</span>
        <span style={{ fontSize: 12, color: v.failed ? RED : 'var(--on-muted)' }}>{nf(v.failed)} failed</span>
        <span style={{ fontSize: 12, color: 'var(--on-muted)' }}>billed {nf(v.billed_qty)} · {inr(v.amount)} ex-GST</span>
        {v.legacy > 0 && <span style={{ fontSize: 11, color: 'var(--on-muted)' }}>{nf(v.legacy)} earlier hits counted but not priced</span>}
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
        <colgroup>
          <col style={{ width: showInvoice ? '32%' : '38%' }} />
          <col style={{ width: '20%' }} />
          <col style={{ width: '18%' }} />
          <col style={{ width: showInvoice ? '16%' : '24%' }} />
          {showInvoice && <col style={{ width: '14%' }} />}
        </colgroup>
        <thead>
          <tr>
            <th style={th}>Endpoint</th>
            <th style={th}>Hits</th>
            <th style={th}>Where from</th>
            <th style={th}>Billed</th>
            {showInvoice && <th style={th}>Vendor invoice</th>}
          </tr>
        </thead>
        <tbody>
          {eps.map((e) => {
            const key = `${e.vendor}|${e.operation}`;
            const isOpen = open && open.key === key;
            const diff = e.vendor_invoice_qty != null && e.line_billed_qty != null ? e.line_billed_qty - e.vendor_invoice_qty : null;
            const envs = Object.entries(e.by_environment).filter(([, n]) => n > 0);
            return (
              <React.Fragment key={key}>
                <tr
                  onClick={() => e.total > 0 && setOpen(isOpen ? null : { key, result: 'all' })}
                  style={{ cursor: e.total > 0 ? 'pointer' : 'default', background: isOpen ? 'var(--surface)' : undefined, opacity: e.total === 0 ? 0.55 : 1 }}
                  title={e.total > 0 ? 'Click to see every hit of this endpoint' : 'No hits in this period'}
                >
                  <td style={td}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 4 }}>
                      <ChevronRight size={13} style={{ marginTop: 2, flexShrink: 0, color: 'var(--on-muted)', transform: isOpen ? 'rotate(90deg)' : 'none', transition: 'transform .15s', visibility: e.total > 0 ? 'visible' : 'hidden' }} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 13 }}>{endpointName(e)}</div>
                        <div style={{ fontSize: 10, color: 'var(--on-muted)', fontFamily: 'monospace', wordBreak: 'break-all' }}>{e.endpoint || e.operation}</div>
                        {!e.billed_endpoint && <Chip>Not billed</Chip>}
                      </div>
                    </div>
                  </td>
                  <td style={td}>
                    <div style={{ fontSize: 18, fontWeight: 800, lineHeight: 1.1 }}>{nf(e.total)}</div>
                    <OutcomeBar success={e.success} failed={e.failed} />
                    <div style={{ marginTop: 3, fontSize: 11 }}>
                      <span
                        role="button" tabIndex={0}
                        style={{ color: e.success ? GREEN : 'var(--on-muted)', fontWeight: 700, cursor: e.success ? 'pointer' : 'default', textDecoration: e.success ? 'underline' : 'none' }}
                        onClick={(ev) => { if (e.success) { ev.stopPropagation(); setOpen({ key, result: 'success' }); } }}
                      >{nf(e.success)} successful</span>
                      <span style={{ color: 'var(--on-muted)' }}> · </span>
                      <span
                        role="button" tabIndex={0}
                        style={{ color: e.failed ? RED : 'var(--on-muted)', fontWeight: 700, cursor: e.failed ? 'pointer' : 'default', textDecoration: e.failed ? 'underline' : 'none' }}
                        onClick={(ev) => { if (e.failed) { ev.stopPropagation(); setOpen({ key, result: 'failed' }); } }}
                      >{nf(e.failed)} failed</span>
                    </div>
                  </td>
                  <td style={td}>
                    {envs.length === 0 ? <span style={{ color: 'var(--on-muted)' }}>—</span> : envs.map(([env, n]) => (
                      <div key={env} style={{ fontSize: 11 }}><span style={{ color: 'var(--on-muted)' }}>{ENV_SHORT[env] || env}</span> <b>{nf(n)}</b></div>
                    ))}
                  </td>
                  <td style={td}>
                    {!e.billed_endpoint ? <span style={{ color: 'var(--on-muted)' }}>—</span> : e.rate_ex_gst == null ? (
                      <div><b>{nf(e.billed_qty)}</b> billed<div style={{ color: AMBER, fontWeight: 700, fontSize: 11 }}>No rate set</div></div>
                    ) : (
                      <div>
                        <div><b>{nf(e.billed_qty)}</b> × {inr(e.rate_ex_gst)}</div>
                        <div style={{ fontWeight: 800 }}>{inr(e.amount)}</div>
                        <div style={{ fontSize: 10, color: 'var(--on-muted)' }}>ex-GST</div>
                      </div>
                    )}
                  </td>
                  {showInvoice && (
                    <td style={td}>
                      {e.vendor_invoice_qty == null ? <span style={{ color: 'var(--on-muted)' }}>—</span> : (
                        <div>
                          <div style={{ fontWeight: 800 }}>{nf(e.vendor_invoice_qty)}</div>
                          <div style={{ fontSize: 11, fontWeight: 700, color: diff === 0 ? GREEN : RED }}>
                            {diff === 0 ? '✓ matches' : `ours ${nf(e.line_billed_qty)} (${diff > 0 ? '+' : ''}${nf(diff)})`}
                          </div>
                        </div>
                      )}
                    </td>
                  )}
                </tr>
                {isOpen && (
                  <tr><td colSpan={showInvoice ? 5 : 4} style={{ padding: 0 }}>
                    <HitRecords vendor={e.vendor} operation={e.operation} params={params} initialResult={open.result} />
                  </td></tr>
                )}
              </React.Fragment>
            );
          })}
          {eps.length === 0 && (
            <tr><td colSpan={showInvoice ? 5 : 4} style={{ ...td, color: 'var(--on-muted)' }}>No endpoint of this vendor was hit in this period.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
};

const SuperadminVendorHitsPage = () => {
  const [mode, setMode] = useState('month'); // 'month' | 'range'
  const [month, setMonth] = useState(thisMonth());
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [environment, setEnvironment] = useState('');
  const [vendorTab, setVendorTab] = useState('ALL');
  const [onlyHit, setOnlyHit] = useState(true);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState(null); // { key: 'VENDOR|OPERATION', result } of the endpoint whose record of hits is open

  const params = useMemo(() => {
    const p = {};
    if (mode === 'month') p.month = month;
    else if (from && to) { p.from = from; p.to = to; }
    else return null;
    if (environment) p.environment = environment;
    return p;
  }, [mode, month, from, to, environment]);

  // A different period / environment closes whichever endpoint's record of hits was open.
  useEffect(() => { setOpen(null); }, [params]);

  useEffect(() => {
    if (!params) return undefined;
    let live = true;
    setLoading(true);
    api.get('/admin/vendor-ledger/hits', { params })
      .then((r) => { if (live) setData(r.data); })
      .catch((e) => { if (live) { setData(null); toast.error(e.response?.data?.error || 'Could not load the hit counts'); } })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [params, tick]);

  const allVendors = data?.vendors || [];
  const shown = vendorTab === 'ALL' ? allVendors : allVendors.filter((v) => v.vendor === vendorTab);

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bg)', color: 'var(--on-surface)', overflow: 'hidden', fontFamily: "'Inter', sans-serif" }}>
      {/* Filter bar */}
      <div style={{ borderBottom: '1px solid var(--outline)', padding: '8px 20px 8px 60px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, flexShrink: 0 }}>
        <h1 style={{ margin: '0 10px 0 0', fontSize: 15, fontWeight: 800 }}>API Hits</h1>
        <select value={mode} onChange={(e) => setMode(e.target.value)} style={field} aria-label="Period type">
          <option value="month">Month</option>
          <option value="range">Date range</option>
        </select>
        {mode === 'month'
          ? <input type="month" value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)} style={field} aria-label="Month" />
          : (<>
            <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} style={field} aria-label="From date" />
            <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} style={field} aria-label="To date" />
          </>)}
        <select value={environment} onChange={(e) => setEnvironment(e.target.value)} style={field} aria-label="Environment">
          <option value="">All environments</option>
          {Object.entries(ENV_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 5, color: 'var(--on-muted)' }}>
          <input type="checkbox" checked={onlyHit} onChange={(e) => setOnlyHit(e.target.checked)} /> Hide endpoints with no hits
        </label>
        <button onClick={() => setTick((t) => t + 1)} title="Refresh" style={{ ...field, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5, marginLeft: 'auto' }}><RefreshCw size={12} /> Refresh</button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', minWidth: 0, padding: '14px 20px 28px 60px' }}>
        {mode === 'range' && !params && <div style={{ fontSize: 13, color: 'var(--on-muted)', padding: 16 }}>Pick a From and To date.</div>}
        {loading && !data && <div style={{ padding: 30, textAlign: 'center' }}><LoadingSpinner /></div>}

        {data && (
          <>
            {/* Headline numbers + one card per environment (every environment is shown, even with no hits) */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
              <div style={{ border: '1px solid var(--outline)', background: 'var(--bg-surface)', padding: '10px 14px', minWidth: 210 }}>
                <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--on-muted)' }}>All vendors, selected period</div>
                <div style={{ fontSize: 22, fontWeight: 800 }}>{nf(data.totals.total)} <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--on-muted)' }}>hits</span></div>
                <div style={{ fontSize: 12 }}>
                  <span style={{ color: GREEN, fontWeight: 700 }}>{nf(data.totals.success)} successful</span>
                  <span style={{ color: 'var(--on-muted)' }}> · </span>
                  <span style={{ color: data.totals.failed ? RED : 'var(--on-muted)', fontWeight: 700 }}>{nf(data.totals.failed)} failed</span>
                </div>
                <div style={{ fontSize: 11, color: 'var(--on-muted)' }}>billed {nf(data.totals.billed_qty)} · {inr(data.totals.amount)} ex-GST</div>
              </div>
              {data.environments.map((e) => (
                <div key={e.environment} style={{ border: '1px solid var(--outline)', background: 'var(--bg-surface)', padding: '10px 14px', minWidth: 170 }}>
                  <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--on-muted)' }}>{ENV_LABELS[e.environment] || e.environment}</div>
                  <div style={{ fontSize: 22, fontWeight: 800 }}>{nf(e.hits)}</div>
                  <div style={{ fontSize: 11, color: 'var(--on-muted)' }}>{e.last_hit_ever ? `last hit ${formatDateTime(e.last_hit_ever)}` : 'no hit recorded yet'}</div>
                </div>
              ))}
            </div>
            {data.not_yet_sent_to_production > 0 && (
              <div style={{ fontSize: 12, color: AMBER, marginBottom: 12 }}>
                {nf(data.not_yet_sent_to_production)} request(s) from this server are waiting to be sent to production. They appear in production's page once sent (every 30 seconds).
              </div>
            )}

            {/* Vendor tabs */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
              {[{ vendor: 'ALL', total: data.totals.total }, ...allVendors].map((v) => {
                const active = vendorTab === v.vendor;
                return (
                  <button key={v.vendor} onClick={() => { setVendorTab(v.vendor); setOpen(null); }}
                    style={{ ...field, cursor: 'pointer', fontWeight: active ? 800 : 600, color: active ? 'var(--primary)' : 'var(--on-surface)', borderColor: active ? 'var(--primary)' : 'var(--outline)' }}>
                    {v.vendor === 'ALL' ? 'All vendors' : (VENDOR_LABELS[v.vendor] || v.vendor)} <span style={{ color: 'var(--on-muted)', fontWeight: 600 }}>· {nf(v.total)}</span>
                  </button>
                );
              })}
            </div>

            {shown.map((v) => <VendorTable key={v.vendor} v={v} data={data} params={params} onlyHit={onlyHit} open={open} setOpen={setOpen} />)}

            {data.vendor_invoice_lines_without_endpoint?.length > 0 && (
              <div style={{ fontSize: 12, color: 'var(--on-muted)', border: '1px solid var(--outline)', padding: '8px 12px', background: 'var(--bg-surface)', marginBottom: 12 }}>
                <b style={{ color: 'var(--on-surface)' }}>On the vendor invoice, but no request of ours is mapped to it:</b>
                <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                  {data.vendor_invoice_lines_without_endpoint.map((l) => <li key={`${l.vendor}|${l.invoice_line}`}>{VENDOR_LABELS[l.vendor] || l.vendor} · {l.invoice_line}: {nf(l.vendor_invoice_qty)} billed by the vendor</li>)}
                </ul>
              </div>
            )}

            <p style={{ fontSize: 11, color: 'var(--on-muted)', lineHeight: 1.6, maxWidth: 900 }}>
              How to read this: <b>Hits</b> counts every request we sent to the vendor, successful or failed. <b>Billed</b> is only successful requests on an endpoint the vendor invoices, times its rate (ex-GST; 18% GST is added on the invoice). <b>Vendor invoice</b> (month view) is what the vendor billed for that line; several endpoints can share one line. Hits from the dev server and localhost are sent to production every 30 seconds, so production shows all three environments.
            </p>
          </>
        )}
      </div>
    </div>
  );
};

export default SuperadminVendorHitsPage;
