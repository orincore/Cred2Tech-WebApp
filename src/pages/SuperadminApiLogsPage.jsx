import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-hot-toast';
import TableSkeleton from '../components/ui/TableSkeleton';
import {
  Activity, Search, ChevronDown, BarChart3, SlidersHorizontal,
  FileSpreadsheet, X, Copy, AlertTriangle,
} from 'lucide-react';
import api from '../api/axiosInstance';
import DataTable from '../components/DataTable';
import { formatDateTime } from '../utils/helpers';
import { useTheme } from '../context/ThemeContext';

import CustomSelect from '../components/CustomSelect';
import { whitelabelService } from '../api/whitelabelService';
import { saveBlob } from '../utils/saveFile';
// Responsive hook
const useResponsive = () => {
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);
  const [isTablet, setIsTablet] = useState(window.innerWidth > 768 && window.innerWidth <= 1024);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 768);
      setIsTablet(window.innerWidth > 768 && window.innerWidth <= 1024);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return { isMobile, isTablet };
};

// A responseType:'blob' request's error body also arrives as a Blob (even
// when the server sent plain JSON) — axios doesn't parse it for you on a
// failure. Without this, every export error renders as a useless generic
// message instead of the real "N logs exceed the cap" / server error text.
async function extractBlobErrorMessage(err, fallback) {
  const data = err?.response?.data;
  if (data instanceof Blob) {
    try {
      const text = await data.text();
      return JSON.parse(text)?.error || text || fallback;
    } catch {
      return fallback;
    }
  }
  return data?.error || err?.message || fallback;
}

function downloadBlobResponse(response, fallbackName) {
  const disposition = response.headers?.['content-disposition'] || '';
  const fileName = disposition.match(/filename="?([^";]+)"?/i)?.[1] || fallbackName;
  const blob = new Blob([response.data], { type: response.headers?.['content-type'] || 'application/octet-stream' });
  return saveBlob(blob, fileName);
}

// Only real filter values are ever sent, so an empty/unselected field (e.g.
// status: '') means "no filter" on the server rather than literally
// matching an empty string.
function buildQueryParams(obj) {
  const params = {};
  Object.entries(obj).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') params[key] = value;
  });
  return params;
}

// One raw JSON block inside the detail modal, with its own copy button —
// request_payload/response_payload are each shown separately so a long
// response doesn't bury a short request (or vice versa) in one scroll area.
const RawJsonBlock = ({ label, value }) => {
  const [copied, setCopied] = useState(false);
  if (value === null || value === undefined) return null;
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Clipboard unavailable');
    }
  };

  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--on-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{label}</span>
        <button
          onClick={handleCopy}
          style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: copied ? 'var(--success)' : 'var(--primary)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
        >
          <Copy size={11} /> {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre style={{
        margin: 0, padding: 12, background: 'var(--bg)', border: '1px solid var(--outline)',
        borderRadius: 0, fontSize: 12, lineHeight: 1.5, color: 'var(--on-surface)',
        maxHeight: 280, overflow: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-word',
        fontFamily: "'Fira Code', 'Courier New', monospace",
      }}>
        {text}
      </pre>
    </div>
  );
};

// Vendor spend (how much Cred2Tech pays each vendor) moved to the Wallet
// Revenue & GST page's "Vendor Spend" tab, where it sits beside revenue for a
// true cost-vs-revenue view and reuses that page's period selector. This page
// stays focused on the call logs themselves.

// Full raw record for one log — fetched on demand (not preloaded on every
// row) since request/response payloads can be several KB of vendor JSON
// each. Opened from the error-flagged rows in the table/card list below.
// Status badge colours, shared by the list and the detail panel.
function statusBadgeFor(status, isDark) {
  const amber = { bg: isDark ? '#78350f' : '#fef3c7', color: isDark ? '#fcd34d' : '#d97706' };
  switch (status) {
    case 'SUCCESS': return { bg: isDark ? '#064e3b' : '#dcfce7', color: isDark ? '#6ee7b7' : '#15803d', label: 'SUCCESS' };
    case 'FAILED': return { bg: isDark ? '#7f1d1d' : '#fee2e2', color: isDark ? '#fca5a5' : '#dc2626', label: 'FAILED' };
    case 'REFUNDED': return { bg: isDark ? '#2d2159' : '#ede9fe', color: isDark ? '#c7d2fe' : '#4f46e5', label: 'REFUNDED' };
    case 'BLOCKED_INSUFFICIENT_CREDITS': return { ...amber, label: 'BLOCKED (CREDITS)' };
    case 'BLOCKED_INACTIVE_API': return { ...amber, label: 'BLOCKED (INACTIVE)' };
    default: return { bg: isDark ? '#374151' : '#f3f4f6', color: isDark ? '#d1d5db' : '#6b7280', label: status || 'UNKNOWN' };
  }
}

// Small building blocks for the detail panel: a labelled value, a titled section, and a coloured pill.
const DetailField = ({ label, value, mono }) => (
  <div style={{ minWidth: 0 }}>
    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--on-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>{label}</div>
    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--on-surface)', wordBreak: 'break-word', fontFamily: mono ? 'monospace' : undefined }}>{value ?? '—'}</div>
  </div>
);
const DetailSection = ({ title, children }) => (
  <div style={{ marginTop: 18 }}>
    <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--on-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', paddingBottom: 6, borderBottom: '1px solid var(--outline)', marginBottom: 10 }}>{title}</div>
    {children}
  </div>
);
const Pill = ({ children, bg, color }) => (
  <span style={{ background: bg, color, padding: '2px 8px', fontSize: 10, fontWeight: 800, whiteSpace: 'nowrap', letterSpacing: '0.02em' }}>{children}</span>
);
const httpTone = (code) => {
  const n = Number(code);
  if (!n) return { bg: 'var(--error-bg)', color: 'var(--error)', label: 'No response' };
  if (n >= 200 && n < 300) return { bg: 'var(--success-bg, #dcfce7)', color: 'var(--success)', label: String(n) };
  return { bg: 'var(--error-bg)', color: 'var(--error)', label: String(n) };
};
const ROLE_TONE = {
  PRIMARY: { bg: 'var(--surface)', color: 'var(--on-muted)', label: 'Primary' },
  FALLBACK: { bg: '#fef3c7', color: '#b45309', label: 'Fallback' },
};
const inr = (n) => (n == null ? '—' : `₹${Number(n).toFixed(2)}`);

// The vendor endpoints a call hit, one compact row each: what was hit, how it answered, how long it took, which
// invoice line it is billed on, and whether it was the main vendor or the fallback that served it.
const RequestsList = ({ requests }) => {
  if (!requests || requests.length === 0) {
    return <div style={{ fontSize: 12, color: 'var(--on-muted)' }}>No vendor request is recorded for this call (it may have used saved data, or ran on our own engine).</div>;
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {requests.map((r) => <RequestCard key={r.id} r={r} />)}
    </div>
  );
};

// One vendor request. Tap it to see why it failed: only the vendor's own message, nothing else.
const RequestCard = ({ r }) => {
  const [open, setOpen] = useState(false);
  const tone = httpTone(r.http_status);
  const role = ROLE_TONE[r.attempt_role];
  return (
    <div>
      {(() => {
        return (
          <div
            role="button" tabIndex={0}
            onClick={() => setOpen((o) => !o)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen((o) => !o); } }}
            style={{ border: '1px solid var(--outline)', padding: '8px 10px', background: 'var(--bg)', cursor: 'pointer' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Pill bg={r.success ? 'var(--success-bg, #dcfce7)' : 'var(--error-bg)'} color={r.success ? 'var(--success)' : 'var(--error)'}>{r.success ? 'OK' : 'FAILED'}</Pill>
              <Pill bg={tone.bg} color={tone.color}>{tone.label}</Pill>
              {role && r.attempt_no && <Pill bg={role.bg} color={role.color}>{role.label} · attempt {r.attempt_no}</Pill>}
              <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--on-muted)' }}>{formatDateTime(r.occurred_at)}{r.duration_ms != null ? ` · ${r.duration_ms} ms` : ''}</span>
            </div>
            <div style={{ marginTop: 6, fontFamily: 'monospace', fontSize: 12, fontWeight: 600, color: 'var(--on-surface)', wordBreak: 'break-all' }}>
              <span style={{ color: 'var(--primary)' }}>{r.method}</span> {r.endpoint}
            </div>
            <div style={{ marginTop: 4, fontSize: 11, color: 'var(--on-muted)' }}>{r.vendor} · {r.operation}</div>
            {open && (
              <div style={{
                marginTop: 8, padding: '8px 10px', fontSize: 12, lineHeight: 1.5, wordBreak: 'break-word', whiteSpace: 'pre-wrap',
                fontFamily: "'Fira Code', 'Courier New', monospace",
                background: r.success ? 'var(--surface)' : 'var(--error-bg)',
                color: r.success ? 'var(--on-muted)' : 'var(--error)',
                border: `1px solid ${r.success ? 'var(--outline)' : 'var(--error)'}`,
              }}>
                {r.success ? 'No error: the vendor accepted this request.' : (r.error_message || `No message was kept for this call${r.http_status ? ` (HTTP ${r.http_status})` : ''}: it was recorded before vendor messages were stored.`)}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
};

const LogDetailModal = ({ logId, orgId, esrRequestId, source, onClose }) => {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setDetail(null);
    setError(null);
    // A partner organisation's log lives in its own database (ids repeat across databases): say which one.
    // A call an API client made to the ESR API has its own detail (its number means nothing among the vendor logs).
    const request = esrRequestId
      ? api.get(`/admin/api-logs/esr/${esrRequestId}/detail`)
      : api.get(`/admin/api-logs/${logId}/detail`, { params: { ...(orgId ? { org_id: orgId } : {}), ...(source === 'VENDOR_CALL' || source === 'SMS' ? { source } : {}) } });
    request
      .then((res) => { if (!cancelled) setDetail(res.data); })
      .catch((err) => { if (!cancelled) setError(err.response?.data?.error || 'Failed to load log detail'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [logId, orgId, esrRequestId, source]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const { theme } = useTheme();
  const getStatusBadge = (status) => statusBadgeFor(status, theme === 'dark');

  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 20000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ background: 'var(--bg-surface)', border: '1px solid var(--outline)', width: '100%', maxWidth: 680, maxHeight: '85vh', overflowY: 'auto', padding: 20, position: 'relative' }}
      >
        <button
          onClick={onClose}
          title="Close"
          style={{ position: 'absolute', top: 14, right: 14, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--on-muted)' }}
        >
          <X size={18} />
        </button>
        {loading && <div style={{ fontSize: 13, color: 'var(--on-muted)', padding: '20px 0', textAlign: 'center' }}>Loading…</div>}
        {error && <div style={{ fontSize: 13, color: 'var(--error)', padding: '20px 0', textAlign: 'center' }}>{error}</div>}

        {detail && (() => {
          const ok = detail.status === 'SUCCESS';
          const badge = getStatusBadge(detail.status);
          const envTag = ENV_TAG[detail.environment || detail.source_env];
          const stateText = detail.status === 'REFUNDED'
            ? (detail.refunded_at
              ? `Refunded +${detail.refunded_amount ?? detail.credits_used} credits on ${formatDateTime(detail.refunded_at)}`
              : 'Refunded')
            : null;
          return (
            <>
              {/* Header: what it was, and how it ended, in one glance */}
              <div style={{ paddingRight: 28 }}>
                <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--on-surface)', letterSpacing: '-0.01em' }}>{detail.api_label || detail.api_code}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                  <Pill bg={badge.bg} color={badge.color}>{badge.label}</Pill>
                  {detail.response_status && <Pill bg={httpTone(detail.response_status).bg} color={httpTone(detail.response_status).color}>HTTP {detail.response_status}</Pill>}
                  {detail.fallback_used && <Pill bg="#fef3c7" color="#b45309">Fallback vendor served this</Pill>}
                  {envTag && <Pill bg="var(--surface)" color={envTag.color}>{envTag.label}</Pill>}
                  <span style={{ fontSize: 12, color: 'var(--on-muted)' }}>{formatDateTime(detail.timestamp)}</span>
                </div>
                {ok && <div style={{ marginTop: 8, fontSize: 12, color: 'var(--success)', fontWeight: 600 }}>This call completed successfully.</div>}
                {stateText && <div style={{ marginTop: 8, fontSize: 12, color: 'var(--on-muted)' }}>{stateText}</div>}
              </div>

              {detail.error_message && (
                <div style={{ marginTop: 12, padding: '10px 12px', background: 'var(--error-bg)', border: '1px solid var(--error)', color: 'var(--error)', fontSize: 12.5, lineHeight: 1.5, wordBreak: 'break-word', display: 'flex', gap: 8 }}>
                  <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>{detail.error_message}</span>
                </div>
              )}

              <DetailSection title="Overview">
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 12 }}>
                  <DetailField label="Vendor" value={detail.vendor} />
                  <DetailField label="API code" value={detail.api_code} mono />
                  {detail.esr && <DetailField label="Endpoint" value={detail.esr.endpoint && detail.esr.endpoint !== 'UNKNOWN' ? detail.esr.endpoint : '—'} mono />}
                  <DetailField label="Case ID" value={detail.case_reference} mono />
                  <DetailField label="Credits used" value={detail.credits_used} />
                  <DetailField label="Sourcing partner" value={detail.tenant_name} />
                  {detail.kind !== 'ENV_CALL' && detail.kind !== 'VENDOR_CALL' && <DetailField label="Triggered by" value={detail.triggered_by_user} />}
                  {detail.attempt_number != null && <DetailField label="Attempt" value={detail.attempt_number} />}
                  {detail.trigger_source && <DetailField label="Trigger" value={detail.trigger_source} />}
                  {detail.duration_ms != null && <DetailField label="Duration" value={`${detail.duration_ms} ms`} />}
                  {(detail.source_host || detail.source_ip) && <DetailField label="Made from" value={[detail.source_host, detail.source_ip].filter(Boolean).join(' · ')} />}
                  {detail.reference_id && <DetailField label="Reference" value={detail.reference_id} mono />}
                  {detail.idempotency_key && <DetailField label="Idempotency key" value={detail.idempotency_key} mono />}
                </div>
              </DetailSection>

              {Array.isArray(detail.requests) && detail.kind !== 'VENDOR_CALL' && (
                <DetailSection title={`Vendor endpoints hit (${detail.requests.length})`}>
                  <RequestsList requests={detail.requests} />
                </DetailSection>
              )}

              {Array.isArray(detail.chain) && detail.chain.length > 1 && (
                <DetailSection title="Failover chain (main vendor, then fallback)">
                  <RequestsList requests={detail.chain} />
                </DetailSection>
              )}

            </>
          );
        })()}
      </div>
    </div>
  );
};

// What an admin reads on a failed/refunded/blocked API row: the REAL reason
// (the call's recorded error_message, shown inline instead of only behind the
// "raw" link), and for a refunded call WHEN the credits went back. A refund
// does not create a log row of its own (the original row flips to REFUNDED and
// keeps its original timestamp), so without the refund time a refund posted
// minutes later looked unrelated to this call.
const BLOCKED_REASONS = {
  BLOCKED_INSUFFICIENT_CREDITS: 'Blocked: the wallet did not have enough credits for this call.',
  BLOCKED_INACTIVE_API: 'Blocked: this API is not active for the tenant.',
};
const FailureNote = ({ l, onOpen }) => {
  const recorded = String(l.error_message || '').trim();
  const reason = recorded
    || BLOCKED_REASONS[l.status]
    || (l.status === 'REFUNDED' ? 'The call did not complete. No further detail was recorded.' : 'The call failed. No further detail was recorded.');
  return (
    <div style={{ marginTop: 4 }}>
      <div title={reason} style={{ display: 'flex', alignItems: 'flex-start', gap: 4, color: 'var(--error)', fontSize: 11, fontWeight: 600, lineHeight: 1.4 }}>
        <AlertTriangle size={11} style={{ flexShrink: 0, marginTop: 2 }} />
        <span style={{ wordBreak: 'break-word' }}>{reason}</span>
      </div>
      {l.status === 'REFUNDED' && (
        <div style={{ color: 'var(--on-muted)', fontSize: 11, marginTop: 2 }}>
          {l.refunded_at
            ? `Refunded +${l.refunded_amount ?? l.credits_used} credits on ${formatDateTime(l.refunded_at)} (this row keeps the time of the original call)`
            : 'Refunded (refund time not found)'}
        </div>
      )}
      <button
        onClick={onOpen}
        style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--on-muted)', fontSize: 11, fontWeight: 700, marginTop: 3, background: 'none', border: 'none', cursor: 'pointer', padding: 0, textDecoration: 'underline' }}
        title="View the full raw request and response for this call"
      >
        View raw detail
      </button>
    </div>
  );
};

// A generated CIBIL report prints a reference number that only we know. It is
// kept on the report-generation log row so a printed report can be traced back to
// its pull. Shown as one muted line inside the existing text cell, only for those rows.
const ReportReference = ({ l }) => {
  if (l.source !== 'VENDOR_CALL' || !l.reference_id || !String(l.api_code || '').endsWith('GENERATE_REPORT_PDF')) return null;
  return (
    <div style={{ color: 'var(--on-muted)', fontSize: 11, marginTop: 2, wordBreak: 'break-all' }}>
      Report reference: <span style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--on-surface)' }}>{l.reference_id}</span>
    </div>
  );
};

// Which environment a hit came from, so one log can hold production, the dev server and
// developers' machines. A Localhost hit also says which machine (device name) and from
// which address (the IP the vendor saw, plus the machine's LAN IP). One muted line inside
// the existing text cell; rows from an older server without the field show nothing.
const ENV_TAG = {
  production: { label: 'Production', color: 'var(--success)' },
  development: { label: 'Dev server', color: 'var(--warning)' },
  local: { label: 'Localhost', color: 'var(--info, #7c5cff)' },
};
// A row that was a fallback attempt, or a step of the bureau-number consent flow, says so, and carries the
// explanation the server recorded (which vendor failed and why, or which bureau number was used / consented).
const TRIGGER_TAGS = {
  FALLBACK: { label: 'Fallback used', color: '#b45309' },
  BUREAU_CONSENT: { label: 'Bureau consent', color: '#4338ca' },
  BUREAU_NUMBER_CHECK: { label: 'Bureau number check', color: '#0f766e' },
};
const LogNote = ({ l }) => {
  const tag = TRIGGER_TAGS[l.trigger_source];
  if (!tag && !l.note) return null;
  return (
    <div style={{ marginTop: 4, wordBreak: 'break-word' }}>
      {tag && (
        <span style={{ color: tag.color, fontWeight: 800, textTransform: 'uppercase', fontSize: 10, letterSpacing: '0.04em' }}>{tag.label}</span>
      )}
      {l.note && <div style={{ fontSize: 11, color: 'var(--on-muted)', marginTop: tag ? 2 : 0 }}>{l.note}</div>}
    </div>
  );
};

const EnvironmentTag = ({ l }) => {
  const tag = ENV_TAG[l.environment];
  if (!tag) return null;
  const mono = { fontFamily: 'monospace', fontWeight: 600, color: 'var(--on-surface)' };
  return (
    <div style={{ color: 'var(--on-muted)', fontSize: 11, marginTop: 2, wordBreak: 'break-word' }}>
      <span style={{ color: tag.color, fontWeight: 800, textTransform: 'uppercase', fontSize: 10, letterSpacing: '0.04em' }}>{tag.label}</span>
      {l.environment === 'local' && (
        <>
          {/* Always both, so a missing one is visible as "unknown" instead of silently absent. */}
          {' · '}{l.source_host ? <span style={{ fontWeight: 600, color: 'var(--on-surface)' }}>{l.source_host}</span> : 'device unknown'}
          {' · IP '}{l.source_ip ? <span style={mono}>{l.source_ip}</span> : 'unknown'}
          {l.source_lan_ip && <> (LAN <span style={mono}>{l.source_lan_ip}</span>)</>}
        </>
      )}
      {l.historical && <> · earlier history</>}
    </div>
  );
};

const SuperadminApiLogsPage = () => {
  const { isMobile, isTablet } = useResponsive();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [caseSearch, setCaseSearch] = useState('');
  const [smsBalance, setSmsBalance] = useState(null);
  const [smsBalanceError, setSmsBalanceError] = useState(false);
  const [vendors, setVendors] = useState([]);
  const [exporting, setExporting] = useState(false);
  const [detailLogId, setDetailLogId] = useState(null);
  const [detailOrgId, setDetailOrgId] = useState(null);
  const [detailEsrId, setDetailEsrId] = useState(null);
  const [detailSource, setDetailSource] = useState(null);
  // Every row opens its detail (success as well as failure): a usage row, a vendor attempt, a dev/localhost call or an ESR API call.
  const openDetail = (l) => {
    setDetailLogId(l.id); setDetailOrgId(l.org_id || null);
    setDetailEsrId(l.source === 'ESR_API' ? l.reference_id : null);
    setDetailSource(l.source || null);
  };

  // White-label partners keep their logs in their own database. 'all' (default) = the main app AND every partner
  // organisation together, each row naming its organisation; 'main' = main app only; or one organisation's id.
  const [orgs, setOrgs] = useState([]);
  useEffect(() => {
    let live = true;
    whitelabelService.list({ pageSize: 100 })
      .then((d) => { if (live) setOrgs((d.items || []).filter((o) => o.status === 'ACTIVE' || o.status === 'SUSPENDED')); })
      .catch(() => {}); // not enabled / not allowed: the page simply stays main-app only
    return () => { live = false; };
  }, []);

  // Filters
  const [filters, setFilters] = useState({
    // Production by default: newer test calls from the dev server or a laptop would otherwise sit above production's own logs.
    page: 1, limit: 50, org_id: 'all', status: '', api_code: '', vendor: '', environment: 'production',
    date_from: '', date_to: '', search: '', case_id: '', sort_by: 'timestamp', sort_dir: 'desc',
  });
  const [totalPages, setTotalPages] = useState(1);
  const [showSummary, setShowSummary] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    fetchSmsBalance();
  }, []);

  // The totals and the vendor list follow the organisation selector, like the table.
  useEffect(() => {
    fetchSummary();
    fetchVendors();
  }, [filters.org_id]);

  useEffect(() => {
    fetchLogs();
  }, [filters]);

  // Debounced free-text search — merged into `filters` (not sent directly)
  // so it goes through the same server-side query as every other filter,
  // instead of the input simply doing nothing (its previous behavior: it
  // was never wired into the fetch at all).
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.search === search ? f : { ...f, search, page: 1 }));
    }, 400);
    return () => clearTimeout(t);
  }, [search]);

  // Same debounce for the Case ID filter: shows everything that happened on one case.
  useEffect(() => {
    const t = setTimeout(() => {
      const digits = caseSearch.replace(/\D/g, '');
      setFilters((f) => (f.case_id === digits ? f : { ...f, case_id: digits, page: 1 }));
    }, 400);
    return () => clearTimeout(t);
  }, [caseSearch]);

  const fetchSummary = async () => {
    try {
      const res = await api.get(`/admin/api-logs/summary`, { params: { org_id: filters.org_id } });
      setSummary(res.data);
    } catch (e) {
      console.error("Summary load fail");
    }
  };

  // Live remaining SMS credit from alots.io — separate call/state from the
  // usage-log summary above (different source, and shouldn't block or be
  // blocked by it if one of the two fails).
  const fetchSmsBalance = async () => {
    try {
      const res = await api.get(`/admin/api-logs/sms-balance`);
      setSmsBalance(res.data.walletBalance);
      setSmsBalanceError(false);
    } catch (e) {
      console.error("SMS balance load fail");
      setSmsBalanceError(true);
    }
  };

  // Distinct vendors actually present in the log table, for the Vendor
  // filter's options — read from the data so it never drifts from whichever
  // vendors are really wired up (admin-configurable, see Bureau API Settings).
  const fetchVendors = async () => {
    try {
      const res = await api.get(`/admin/api-logs/vendors`, { params: { org_id: filters.org_id } });
      setVendors(res.data.vendors || []);
    } catch (e) {
      console.error("Vendor list load fail");
    }
  };

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const q = new URLSearchParams(buildQueryParams(filters));
      const res = await api.get(`/admin/api-logs?${q.toString()}`);
      setLogs(res.data.logs || []);
      setTotalPages(res.data.totalPages || 1);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSort = useCallback((column) => {
    setFilters((f) => {
      if (f.sort_by === column) {
        return { ...f, sort_dir: f.sort_dir === 'asc' ? 'desc' : 'asc', page: 1 };
      }
      return { ...f, sort_by: column, sort_dir: column === 'timestamp' ? 'desc' : 'asc', page: 1 };
    });
  }, []);

  const handleExport = async () => {
    setExporting(true);
    try {
      const { page, limit, ...exportFilters } = filters;
      const q = new URLSearchParams(buildQueryParams(exportFilters));
      const res = await api.get(`/admin/api-logs/export.xlsx?${q.toString()}`, { responseType: 'blob' });
      downloadBlobResponse(res, `Cred2Tech_API_Logs_${new Date().toISOString().slice(0, 10)}.xlsx`);
      toast.success('Excel export downloaded');
    } catch (err) {
      const msg = await extractBlobErrorMessage(err, 'Failed to export logs');
      toast.error(msg);
    } finally {
      setExporting(false);
    }
  };

  /* ---- label style shared across filters ---- */
  // Desktop: no labels above the filters (the first option / placeholder of each says what it is), so the filter row is one slim line.
  const labelSm = isMobile
    ? { fontSize: 11, fontWeight: 700, color: 'var(--on-muted)', letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block', marginBottom: 4 }
    : { display: 'none' };
  const underlineInput = (active) => ({
    background: 'transparent', border: 'none',
    borderBottom: `2px solid ${active ? '#4f46e5' : 'var(--outline)'}`,
    outline: 'none', width: '100%', padding: isMobile ? '6px 0' : '3px 0',
    fontSize: isMobile ? 13 : 12, fontWeight: 600, color: 'var(--on-surface)',
    transition: 'border-color 0.2s',
  });

  const getStatusBadge = (status) => statusBadgeFor(status, isDark);

  // Response (HTTP-shaped) badge — distinct palette from the Status badge
  // above so "SUCCESS / 200" vs "FAILED / 500" each read as their own signal
  // rather than two copies of the same color.
  const getResponseBadge = (responseStatus) => {
    if (!responseStatus) return { bg: isDark ? '#374151' : '#f3f4f6', color: isDark ? '#9ca3af' : '#9ca3af', label: '—' };
    const code = parseInt(responseStatus, 10);
    if (!isNaN(code) && code < 400) return { bg: isDark ? '#064e3b' : '#dcfce7', color: isDark ? '#6ee7b7' : '#15803d', label: String(responseStatus) };
    return { bg: isDark ? '#7f1d1d' : '#fee2e2', color: isDark ? '#fca5a5' : '#dc2626', label: String(responseStatus) };
  };

  const hasError = (l) => !!l.error_message || l.status === 'FAILED' || l.status === 'REFUNDED' || String(l.status || '').startsWith('BLOCKED');

  const hasActiveFilters = search || filters.case_id || filters.api_code || filters.status || filters.vendor || filters.environment !== 'production' || filters.date_from || filters.date_to || filters.org_id !== 'all';

  const clearAllFilters = () => {
    setSearch('');
    setCaseSearch('');
    setFilters((f) => ({ ...f, org_id: 'all', api_code: '', status: '', vendor: '', environment: 'production', date_from: '', date_to: '', search: '', case_id: '', page: 1 }));
  };

  return (
    <div style={{ fontFamily: "'Inter', sans-serif", height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bg)', color: 'var(--on-surface)', overflow: 'hidden' }}>
      {/* ─── Top header ───
          Hidden in fullscreen mode along with the summary cards below —
          the toggle itself moves into the sub-header row so it's still
          reachable to exit. */}
      {/* One slim bar: title on the left, the headline numbers inline on desktop (on a phone they sit in the
          collapsible block below). No subtitle, no big cards: the logs get the page. */}
      <div style={{ borderBottom: '1px solid var(--outline)', padding: isMobile ? '56px 14px 6px' : '8px 20px 8px 60px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, background: 'var(--bg)', flexShrink: 0 }}>
        <h1 style={{ margin: 0, fontSize: isMobile ? 15 : 15, fontWeight: 800, color: 'var(--on-surface)', letterSpacing: '-0.01em' }}>
          API Logs
        </h1>
        {summary && !isMobile && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
            {[
              ['Calls', summary.total_api_calls.toLocaleString(), 'var(--on-surface)'],
              ['Credits used', summary.total_credits_consumed.toLocaleString(), '#4f46e5'],
              ['Refunded', summary.total_refunds.toLocaleString(), '#9333ea'],
              ['Failed', summary.total_failed_calls.toLocaleString(), '#dc2626'],
              ['SMS balance', smsBalanceError ? '—' : smsBalance == null ? '…' : `₹${smsBalance.toLocaleString(undefined, { maximumFractionDigits: 2 })}`, smsBalanceError ? 'var(--on-muted)' : '#0891b2'],
            ].map(([label, value, color]) => (
              <div key={label} style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
                <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--on-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</span>
                <span style={{ fontSize: 14, fontWeight: 800, color }}>{value}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ─── Summary Cards ───
          Mobile: collapsed by default behind a single toggle row — same
          collapse-on-mobile pattern as the Pricing page's info+stats
          section, so the metrics don't eat vertical space until asked for.
          Hidden entirely in fullscreen mode. */}
      {summary && (
        isMobile ? (
          <div style={{ borderBottom: '2px solid var(--outline)', background: 'var(--surface)', flexShrink: 0 }}>
            <button
              onClick={() => setShowSummary(v => !v)}
              style={{
                width: '100%', padding: '8px 14px', background: 'transparent', border: 'none',
                display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', textAlign: 'left',
              }}
            >
              <BarChart3 size={14} color="var(--primary)" style={{ flexShrink: 0 }} />
              <span style={{ flex: 1, fontSize: 11, color: 'var(--on-surface)', fontWeight: 700 }}>Summary Metrics</span>
              <ChevronDown
                size={13}
                color="var(--on-muted)"
                style={{ flexShrink: 0, transition: 'transform 0.15s', transform: showSummary ? 'rotate(180deg)' : 'none' }}
              />
            </button>
            {showSummary && (
              <div style={{ padding: '0 12px 10px', display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                <div style={{ background: 'var(--bg-surface)', padding: 10, borderRadius: 0, border: '1px solid var(--outline)' }}>
                  <h4 style={{ color: 'var(--on-muted)', fontSize: 9, textTransform: 'uppercase', fontWeight: 700, margin: '0 0 4px', letterSpacing: '0.02em' }}>Total API Pings</h4>
                  <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--on-surface)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{summary.total_api_calls.toLocaleString()}</div>
                </div>
                <div style={{ background: 'var(--bg-surface)', padding: 10, borderRadius: 0, border: '1px solid var(--outline)' }}>
                  <h4 style={{ color: 'var(--on-muted)', fontSize: 9, textTransform: 'uppercase', fontWeight: 700, margin: '0 0 4px', letterSpacing: '0.02em' }}>Credits Consumed</h4>
                  <div style={{ fontSize: 15, fontWeight: 800, color: '#4f46e5', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{summary.total_credits_consumed.toLocaleString()}</div>
                </div>
                <div style={{ background: 'var(--bg-surface)', padding: 10, borderRadius: 0, border: '1px solid var(--outline)' }}>
                  <h4 style={{ color: 'var(--on-muted)', fontSize: 9, textTransform: 'uppercase', fontWeight: 700, margin: '0 0 4px', letterSpacing: '0.02em' }}>Credits Refunded</h4>
                  <div style={{ fontSize: 15, fontWeight: 800, color: '#9333ea', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{summary.total_refunds.toLocaleString()}</div>
                </div>
                <div style={{ background: 'var(--bg-surface)', padding: 10, borderRadius: 0, border: '1px solid var(--outline)' }}>
                  <h4 style={{ color: 'var(--on-muted)', fontSize: 9, textTransform: 'uppercase', fontWeight: 700, margin: '0 0 4px', letterSpacing: '0.02em' }}>Failed Executions</h4>
                  <div style={{ fontSize: 15, fontWeight: 800, color: '#dc2626', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{summary.total_failed_calls.toLocaleString()}</div>
                </div>
                <div style={{ background: 'var(--bg-surface)', padding: 10, borderRadius: 0, border: '1px solid var(--outline)' }}>
                  <h4 style={{ color: 'var(--on-muted)', fontSize: 9, textTransform: 'uppercase', fontWeight: 700, margin: '0 0 4px', letterSpacing: '0.02em' }}>SMS Credits (alots.io)</h4>
                  <div style={{ fontSize: 15, fontWeight: 800, color: smsBalanceError ? 'var(--on-muted)' : '#0891b2', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {smsBalanceError ? '—' : smsBalance == null ? '…' : `₹${smsBalance.toLocaleString(undefined, { maximumFractionDigits: 2 })}`}
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : null
      )}

      {/* ─── Filter row ─── */}
      <div style={{ borderBottom: '1px solid var(--outline)', padding: isMobile ? '10px 16px' : '6px 20px 6px 60px', display: 'flex', gap: isMobile ? 12 : 12, flexWrap: 'wrap', alignItems: 'flex-end', background: 'var(--bg)', flexShrink: 0 }}>
        {/* Search */}
        <div style={{ flex: isMobile ? 1 : 2, minWidth: isMobile ? 140 : 180, maxWidth: isMobile ? 200 : 280 }}>
          <span style={{ ...labelSm, fontSize: isMobile ? 10 : 11 }}>Search</span>
          <div style={{ position: 'relative' }}>
            <Search size={isMobile ? 12 : 13} style={{ position: 'absolute', left: 0, bottom: 9, color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Sourcing Partner, customer, API, vendor…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ ...underlineInput(!!search), paddingLeft: 20, fontSize: isMobile ? 13 : 13 }}
            />
          </div>
        </div>

        {/* Case ID: every call, fallback and consent step on one case */}
        <div style={{ flex: isMobile ? 1 : 1, minWidth: isMobile ? 100 : 110, maxWidth: isMobile ? 140 : 150 }}>
          <span style={{ ...labelSm, fontSize: isMobile ? 10 : 11 }}>Case ID</span>
          <input
            type="text"
            inputMode="numeric"
            placeholder="e.g. 7891801"
            value={caseSearch}
            onChange={e => setCaseSearch(e.target.value.replace(/\D/g, '').slice(0, 9))}
            style={{ ...underlineInput(!!caseSearch), fontSize: 13, fontFamily: 'monospace' }}
          />
        </div>

        {/* Mobile: the rest of the filters collapse behind this toggle so
            the filter row is one line (Search + Filters button) until
            opened — same collapse-by-default pattern as the /users filter
            toggle. */}
        {isMobile && (
          <button
            onClick={() => setShowFilters(v => !v)}
            style={{
              display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0,
              padding: '7px 12px', marginBottom: 2, background: 'transparent',
              border: `1px solid ${hasActiveFilters ? 'var(--primary)' : 'var(--outline)'}`,
              color: hasActiveFilters ? 'var(--primary)' : 'var(--on-surface)',
              fontSize: 11, fontWeight: 700, cursor: 'pointer', borderRadius: 0,
            }}
          >
            <SlidersHorizontal size={12} />
            Filters
          </button>
        )}

        {(!isMobile || showFilters) && (
          <>
            {/* API Code */}
            <div style={{ flex: isMobile ? '1 1 45%' : 1, minWidth: isMobile ? 120 : 130 }}>
              <span style={{ ...labelSm, fontSize: isMobile ? 10 : 11 }}>API Type</span>
              <CustomSelect
                value={filters.api_code}
                onChange={e => setFilters({ ...filters, api_code: e.target.value, page: 1 })}
                style={{ ...underlineInput(!!filters.api_code), appearance: 'none', cursor: 'pointer', borderBottomColor: filters.api_code ? '#4f46e5' : 'var(--outline)', color: filters.api_code ? '#4f46e5' : 'var(--on-surface)', fontSize: isMobile ? 13 : 13 }}
              >
                <option value="">All APIs</option>
                <option value="BANK_ANALYSIS">Bank Analysis</option>
                <option value="GST_FETCH">GST Fetch</option>
                <option value="ITR_ANALYTICS">ITR Analytics</option>
                <option value="BUREAU_PULL">Bureau Pull</option>
                <option value="PAN_FETCH">PAN Verify</option>
                <option value="SALARY_OCR">Salary Slip OCR</option>
                <option value="ESR_GENERATION_SALARIED">ESR Generation — Salaried</option>
                <option value="ESR_GENERATION_MSME">ESR Generation — MSME</option>
                <option value="PROFILE_ADVANCE">Profile Advance</option>
                <option value="SMS">SMS (alots.io)</option>
              </CustomSelect>
            </div>

            {/* Vendor */}
            <div style={{ flex: isMobile ? '1 1 45%' : 1, minWidth: isMobile ? 120 : 130 }}>
              <span style={{ ...labelSm, fontSize: isMobile ? 10 : 11 }}>Vendor</span>
              <CustomSelect
                value={filters.vendor}
                onChange={e => setFilters({ ...filters, vendor: e.target.value, page: 1 })}
                style={{ ...underlineInput(!!filters.vendor), appearance: 'none', cursor: 'pointer', borderBottomColor: filters.vendor ? '#4f46e5' : 'var(--outline)', color: filters.vendor ? '#4f46e5' : 'var(--on-surface)', fontSize: isMobile ? 13 : 13 }}
              >
                <option value="">All Vendors</option>
                {vendors.map(v => <option key={v} value={v}>{v}</option>)}
              </CustomSelect>
            </div>

            {/* Organisation: the main app and/or a white-label partner organisation (only when partners exist) */}
            {orgs.length > 0 && (
              <div style={{ flex: isMobile ? '1 1 45%' : 1, minWidth: isMobile ? 120 : 130 }}>
                <span style={{ ...labelSm, fontSize: isMobile ? 10 : 11 }}>Organisation</span>
                <CustomSelect
                  value={filters.org_id}
                  onChange={e => setFilters({ ...filters, org_id: e.target.value, page: 1 })}
                  style={{ ...underlineInput(filters.org_id !== 'all'), appearance: 'none', cursor: 'pointer', borderBottomColor: filters.org_id !== 'all' ? '#4f46e5' : 'var(--outline)', color: filters.org_id !== 'all' ? '#4f46e5' : 'var(--on-surface)', fontSize: 13 }}
                >
                  <option value="all">All (main app + partners)</option>
                  <option value="main">Main app only</option>
                  {orgs.map((o) => <option key={o.id} value={o.id}>{o.display_name}{o.status === 'SUSPENDED' ? ' (suspended)' : ''}</option>)}
                </CustomSelect>
              </div>
            )}

            {/* Environment: where the hit came from */}
            <div style={{ flex: isMobile ? '1 1 45%' : 1, minWidth: isMobile ? 120 : 130 }}>
              <span style={{ ...labelSm, fontSize: isMobile ? 10 : 11 }}>Environment</span>
              <CustomSelect
                value={filters.environment}
                onChange={e => setFilters({ ...filters, environment: e.target.value, page: 1 })}
                style={{ ...underlineInput(!!filters.environment), appearance: 'none', cursor: 'pointer', borderBottomColor: filters.environment ? '#4f46e5' : 'var(--outline)', color: filters.environment ? '#4f46e5' : 'var(--on-surface)', fontSize: isMobile ? 13 : 13 }}
              >
                <option value="">All Environments</option>
                <option value="production">Production</option>
                <option value="development">Dev server</option>
                <option value="local">Localhost</option>
              </CustomSelect>
            </div>

            {/* Status */}
            <div style={{ flex: isMobile ? '1 1 45%' : 1, minWidth: isMobile ? 120 : 130 }}>
              <span style={{ ...labelSm, fontSize: isMobile ? 10 : 11 }}>Status</span>
              <CustomSelect
                value={filters.status}
                onChange={e => setFilters({ ...filters, status: e.target.value, page: 1 })}
                style={{ ...underlineInput(!!filters.status), appearance: 'none', cursor: 'pointer', borderBottomColor: filters.status ? '#4f46e5' : 'var(--outline)', color: filters.status ? '#4f46e5' : 'var(--on-surface)', fontSize: isMobile ? 13 : 13 }}
              >
                <option value="">All Statuses</option>
                <option value="SUCCESS">Success Only</option>
                <option value="FAILED">Failed Only</option>
                <option value="REFUNDED">Refunded Only</option>
                <option value="BLOCKED_INSUFFICIENT_CREDITS">Blocked (Missing Funds)</option>
                <option value="BLOCKED_INACTIVE_API">Blocked (Inactive API)</option>
              </CustomSelect>
            </div>

            {/* Date range */}
            <div style={{ flex: isMobile ? '1 1 45%' : 1, minWidth: isMobile ? 120 : 130 }}>
              <span style={{ ...labelSm, fontSize: isMobile ? 10 : 11 }}>From</span>
              <input
                type="date"
                title="From date"
                aria-label="From date"
                value={filters.date_from}
                onChange={e => setFilters({ ...filters, date_from: e.target.value, page: 1 })}
                style={{ ...underlineInput(!!filters.date_from), fontSize: isMobile ? 13 : 13 }}
              />
            </div>
            <div style={{ flex: isMobile ? '1 1 45%' : 1, minWidth: isMobile ? 120 : 130 }}>
              <span style={{ ...labelSm, fontSize: isMobile ? 10 : 11 }}>To</span>
              <input
                type="date"
                title="To date"
                aria-label="To date"
                value={filters.date_to}
                onChange={e => setFilters({ ...filters, date_to: e.target.value, page: 1 })}
                style={{ ...underlineInput(!!filters.date_to), fontSize: isMobile ? 13 : 13 }}
              />
            </div>

            {hasActiveFilters && (
              <button
                onClick={clearAllFilters}
                style={{ background: 'none', border: 'none', color: 'var(--on-muted)', fontSize: isMobile ? 11 : 12, fontWeight: 700, cursor: 'pointer', paddingBottom: 8, borderBottom: '2px solid transparent' }}
                onMouseEnter={e => e.currentTarget.style.color = '#f43f5e'}
                onMouseLeave={e => e.currentTarget.style.color = 'var(--on-muted)'}
              >
                Clear all
              </button>
            )}
          </>
        )}
      </div>

      {/* ─── Content ─── */}
      {loading ? (
        <div style={{ flex: 1, background: 'var(--bg)', overflow: 'hidden' }} role="status" aria-label="Loading logs">
          <TableSkeleton rows={10} columns={6} />
        </div>
      ) : logs.length === 0 ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)' }}>
          <Activity size={48} color="#cbd5e1" style={{ marginBottom: 16 }} />
          <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--on-surface)', margin: '0 0 6px' }}>No logs found</h3>
          <p style={{ fontSize: 13, color: 'var(--on-muted)', margin: '0 0 24px' }}>Try adjusting your filters or check back later.</p>
        </div>
      ) : (
        <>
          {/* Sub-header — also where the fullscreen toggle and Excel export live */}
          <div style={{ padding: isMobile ? '8px 16px' : '5px 20px 5px 60px', borderBottom: '1px solid var(--outline)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, background: 'var(--bg)', flexShrink: 0, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontSize: isMobile ? 12 : 13, fontWeight: 700, color: 'var(--on-surface)' }}>API Execution Logs</span>
              <span style={{ fontSize: isMobile ? 11 : 12, color: 'var(--on-muted)', fontWeight: 500 }}>Page {filters.page} of {totalPages}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                onClick={handleExport}
                disabled={exporting}
                title="Export the currently filtered logs to Excel"
                style={{
                  display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px',
                  background: 'transparent', border: '1px solid var(--outline)', borderRadius: 0,
                  fontSize: 11, fontWeight: 700, color: 'var(--on-surface)',
                  cursor: exporting ? 'not-allowed' : 'pointer', opacity: exporting ? 0.6 : 1,
                }}
              >
                <FileSpreadsheet size={13} /> {exporting ? 'Exporting…' : 'Export Excel'}
              </button>
            </div>
          </div>

          {/* Mobile: card list instead of a table — same reasoning as the
              other admin list pages. A table forced into a small viewport
              either truncates every column or becomes horizontally
              scrollable; a card puts every field for one log entry in a
              single vertical read. */}
          {isMobile ? (
            <div style={{ flex: 1, overflowY: 'auto', width: '100%', display: 'flex', flexDirection: 'column', gap: 8, padding: 10 }}>
              {logs.map((l, idx) => {
                const badge = getStatusBadge(l.status);
                const respBadge = getResponseBadge(l.response_status);
                return (
                  <div
                    key={`${l.org_id ?? 0}:${l.source}:${l.id ?? idx}`}
                    onClick={() => openDetail(l)}
                    style={{ background: 'var(--bg-surface)', border: '1px solid var(--outline)', borderRadius: 0, padding: 10, cursor: 'pointer' }}
                  >
                    {/* Identity row: timestamp + DSA on the left, status badge anchored right */}
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--on-surface)' }}>{formatDateTime(l.timestamp)}</div>
                        <div style={{ fontSize: 10, color: 'var(--on-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.tenant_name || '—'}{l.org_name ? ` · ${l.org_name}` : ''}</div>
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                        <span style={{ background: respBadge.bg, color: respBadge.color, padding: '3px 8px', borderRadius: 0, fontSize: 10, fontWeight: 800, whiteSpace: 'nowrap' }}>
                          {respBadge.label}
                        </span>
                        <span style={{ background: badge.bg, color: badge.color, padding: '3px 8px', borderRadius: 0, fontSize: 10, fontWeight: 800, whiteSpace: 'nowrap' }}>
                          {badge.label}
                        </span>
                      </div>
                    </div>

                    {/* Fields grid */}
                    <div style={{
                      display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8,
                      marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--outline)',
                    }}>
                      <div>
                        <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--on-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>API Triggered</div>
                        <div style={{ fontFamily: 'monospace', fontSize: 11, fontWeight: 600, color: 'var(--on-surface)' }}>{l.api_label || l.api_code}</div>
                        {l.esr?.endpoint && l.esr.endpoint !== 'UNKNOWN' && <div style={{ fontFamily: 'monospace', fontSize: 10, fontWeight: 600, color: 'var(--primary)', wordBreak: 'break-word' }}>{l.esr.endpoint}</div>}
                      </div>
                      <div>
                        <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--on-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>Vendor</div>
                        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--on-surface)' }}>{l.vendor || '—'}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--on-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>Cost</div>
                        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--on-surface)' }}>{l.credits_used}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--on-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>Case ID</div>
                        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--on-surface)', fontFamily: 'monospace' }}>{l.case_reference || '—'}</div>
                      </div>
                      <div style={{ gridColumn: 'span 2' }}>
                        <EnvironmentTag l={l} />
                        <ReportReference l={l} />
                        <LogNote l={l} />
                        {hasError(l) && (
                          l.source !== 'API' ? (
                            <div style={{ marginTop: 4, display: 'flex', alignItems: 'flex-start', gap: 4, color: 'var(--error)', fontSize: 11, fontWeight: 600 }}>
                              <AlertTriangle size={11} style={{ flexShrink: 0, marginTop: 1 }} /> {l.error_message || 'Failed'}
                            </div>
                          ) : (
                            <FailureNote l={l} onOpen={() => openDetail(l)} />
                          )
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
          <DataTable
            columns={[
              // Compact layout: widths add up to 100%, cells wrap instead of being cut
              // off with "…" (DataTable's default is one nowrap line), and the font and
              // padding are smaller, so every column and the full failure reason are
              // visible without horizontal scrolling.
              // Clean list: when, what, which case, who/where, how it ended. Everything else (full reason, every
              // vendor endpoint hit, billing line, raw data) is one click away in the detail panel, for every row.
              { key: 'timestamp', label: 'Time', width: '13%', sortable: true, padding: '10px 8px', whiteSpace: 'normal', render: (l) => <span style={{ fontSize: 12 }}>{formatDateTime(l.timestamp)}</span> },
              { key: 'api_code', label: 'API', width: '27%', sortable: true, padding: '10px 8px', whiteSpace: 'normal', render: (l) => (
                <div style={{ wordBreak: 'break-word' }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--on-surface)' }}>{l.api_label || l.api_code}</div>
                  <div style={{ fontSize: 11, color: 'var(--on-muted)', marginTop: 2 }}>
                    {l.vendor || '—'}
                    {l.esr?.endpoint && l.esr.endpoint !== 'UNKNOWN' && <> · <span style={{ fontFamily: 'monospace' }}>{l.esr.endpoint}</span></>}
                    {(l.trigger_source === 'FALLBACK' || l.attempt_role === 'FALLBACK') && <span style={{ marginLeft: 6, color: '#b45309', fontWeight: 800, fontSize: 10, textTransform: 'uppercase' }}>Fallback</span>}
                  </div>
                </div>
              )},
              { key: 'case_reference', label: 'Case', width: '8%', padding: '10px 8px', whiteSpace: 'normal', render: (l) => <span style={{ fontSize: 12, fontFamily: 'monospace', fontWeight: 600, wordBreak: 'break-all' }}>{l.case_reference || '—'}</span> },
              { key: 'tenant_name', label: 'Partner', width: '20%', padding: '10px 8px', whiteSpace: 'normal', render: (l) => (
                <div style={{ wordBreak: 'break-word' }}>
                  <div style={{ fontSize: 12 }}>{l.tenant_name || '—'}{l.org_name && <span style={{ color: 'var(--primary)', fontWeight: 600 }}> · {l.org_name}</span>}</div>
                  {ENV_TAG[l.environment] && <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: ENV_TAG[l.environment].color, marginTop: 2 }}>{ENV_TAG[l.environment].label}</div>}
                </div>
              ) },
              { key: 'status', label: 'Result', width: '15%', sortable: true, padding: '10px 8px', whiteSpace: 'normal', render: (l) => {
                const badge = getStatusBadge(l.status);
                const resp = getResponseBadge(l.response_status);
                return (
                  <div>
                    <span style={{ background: badge.bg, color: badge.color, padding: '3px 8px', fontSize: 10, fontWeight: 800, whiteSpace: 'nowrap' }}>{badge.label}</span>
                    {l.response_status && <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 700, color: resp.color }}>{l.response_status}</span>}
                    {hasError(l) && (
                      <div title={l.error_message || ''} style={{ marginTop: 4, fontSize: 11, color: 'var(--error)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 220 }}>
                        {l.error_message || 'No detail recorded'}
                      </div>
                    )}
                  </div>
                );
              }},
              { key: 'credits_used', label: 'Credits', width: '7%', sortable: true, padding: '10px 8px', render: (l) => <span style={{ fontSize: 12 }}>{l.credits_used}</span> },
              { key: 'open', label: '', width: '10%', padding: '10px 8px', render: () => <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--primary)', whiteSpace: 'nowrap' }}>Details ›</span> },
            ]}
            data={logs}
            onRowClick={(l) => openDetail(l)}
            isMobile={isMobile}
            hoverRows={true}
            sortBy={filters.sort_by}
            sortDir={filters.sort_dir}
            onSort={handleSort}
          />
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div style={{ padding: isMobile ? '10px 16px' : '12px 20px 12px 60px', display: 'flex', justifyContent: 'center', gap: 12, alignItems: 'center', borderTop: '1px solid var(--outline)', background: 'var(--bg)', flexShrink: 0 }}>
              <button
                disabled={filters.page === 1}
                onClick={() => setFilters({ ...filters, page: filters.page - 1 })}
                style={{
                  padding: '8px 16px', background: filters.page === 1 ? 'var(--surface)' : 'var(--primary)',
                  color: filters.page === 1 ? 'var(--on-muted)' : '#fff',
                  border: '1px solid var(--outline)', borderRadius: 8,
                  fontSize: 12, fontWeight: 700, cursor: filters.page === 1 ? 'not-allowed' : 'pointer',
                  transition: 'all 0.2s',
                }}
              >
                ← Prev
              </button>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--on-surface)' }}>
                {filters.page} of {totalPages}
              </span>
              <button
                disabled={filters.page === totalPages}
                onClick={() => setFilters({ ...filters, page: filters.page + 1 })}
                style={{
                  padding: '8px 16px', background: filters.page === totalPages ? 'var(--surface)' : 'var(--primary)',
                  color: filters.page === totalPages ? 'var(--on-muted)' : '#fff',
                  border: '1px solid var(--outline)', borderRadius: 8,
                  fontSize: 12, fontWeight: 700, cursor: filters.page === totalPages ? 'not-allowed' : 'pointer',
                  transition: 'all 0.2s',
                }}
              >
                Next →
              </button>
            </div>
          )}
        </>
      )}

      {detailLogId && <LogDetailModal logId={detailLogId} orgId={detailOrgId} esrRequestId={detailEsrId} source={detailSource} onClose={() => { setDetailLogId(null); setDetailEsrId(null); setDetailSource(null); }} />}
    </div>
  );
};

export default SuperadminApiLogsPage;
