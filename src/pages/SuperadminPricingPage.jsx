import React, { useState, useEffect, useMemo } from 'react';
import { toast } from 'react-hot-toast';
import { Save, Smartphone, DollarSign, PieChart, Building2, Plus, Trash2, Info, ChevronDown, Search, Edit, ShieldAlert, CalendarClock } from 'lucide-react';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import api from '../api/axiosInstance';
import { useTheme } from '../context/ThemeContext';
import DataTable from '../components/DataTable';
import { GATABLE_NAV_ITEMS } from '../constants/navItems';

import CustomSelect from '../components/CustomSelect';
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

// Clean, plain-English names for the Customer Pricing tab — what a
// Sourcing Partner is actually paying for, never a raw api_code. Kept
// separate from ApiPricing.api_name (which still carries vendor-specific
// wording like "— Signzy", useful on the Vendor Costs tab below) so the
// customer-facing tab never leaks a technical code or a vendor's name.
const SERVICE_LABELS = {
  PAN_FETCH: 'PAN Verification',
  GST_FETCH: 'GST Return Analysis',
  ITR_ANALYTICS: 'Income Tax Return Analysis',
  BANK_ANALYSIS: 'Bank Statement Analysis (per bank account)',
  BUREAU_PULL: 'Credit Bureau Report',
  SALARY_OCR: 'Salary Slip Reading',
  PROFILE_ADVANCE: 'Mobile Number Verification',
  ESR_GENERATION_SALARIED: 'Eligibility Report — Salaried',
  ESR_GENERATION_MSME: 'Eligibility Report — Self-Employed',
  VIRTUAL_WORKSPACE_SUBSCRIPTION: 'Virtual Workspace Subscription',
};
const serviceLabel = (p) => SERVICE_LABELS[p.api_code] || p.api_name || p.api_code;

// Clean, consistent service names for the Vendor Costs tab — the rate-card
// names, keyed by api_code. The tab already groups by vendor (a "Signzy" /
// "BEFISC" / "ScoreMe" header per section), so the service name itself does
// not need to carry the vendor too: "GST Analysis" under the ScoreMe header
// is clearer than "GST Analysis — ScoreMe". This also fixes rows whose stored
// api_name was null or stale ("GST Verification", "ITR Analytics V3",
// "Bureau Score Pull — Signzy"). Falls back to the stored name, then the raw
// code, for any api_code not mapped here.
const VENDOR_SERVICE_LABELS = {
  BUREAU_PULL: 'Cibil Report',
  BANK_ANALYSIS: 'Bank Statement Analysis',
  GST_FETCH: 'GST Analysis',
  ITR_ANALYTICS: 'ITR Analysis',
  PAN_FETCH: 'PAN All-in-One',
  PROFILE_ADVANCE: 'Mobile Number Verification',
  SALARY_OCR: 'Salary Slip Reading',
  ESR_GENERATION_SALARIED: 'Eligibility Report — Salaried',
  ESR_GENERATION_MSME: 'Eligibility Report — Self-Employed',
};
const vendorApiLabel = (p) => VENDOR_SERVICE_LABELS[p.api_code] || p.api_name || p.api_code;

// Salary Slip Reading and both ESR Generation rows are Cred2Tech's own
// product, not a real vendor call — SALARY_OCR is billed against a
// placeholder 'SIGNZY' ApiPricing row and ESR_GENERATION_* against
// 'DEFAULT' (see seed_core.js / adminApiLogs.controller.js's own
// CRED2TECH_INTERNAL_API_CODES, which this mirrors), but neither one ever
// actually reaches an external vendor. Grouped under a "Cred2Tech" section
// on the Vendor Costs tab instead of being mislabeled under Signzy or
// hidden entirely.
const CRED2TECH_INTERNAL_API_CODES = new Set(['SALARY_OCR', 'ESR_GENERATION_SALARIED', 'ESR_GENERATION_MSME']);
const vendorCostDisplayVendor = (p) => CRED2TECH_INTERNAL_API_CODES.has(p.api_code) ? 'CRED2TECH' : p.vendor;

// Clean names for whoever actually bills Cred2Tech for a vendor-served
// API — shown only on the Vendor Costs tab, never the customer-facing one.
const VENDOR_LABELS = { SIGNZY: 'Signzy', BEFISC: 'BEFISC', SCOREME: 'ScoreMe', CRED2TECH: 'Cred2Tech' };
const vendorLabel = (v) => VENDOR_LABELS[v] || v;

// vendor_cost is stored GST-inclusive (vendor rate card = "base + 18% GST",
// which is what the vendor actually invoices — see backend seed_core.js and
// adminApiLogs.controller.js#splitGstInclusive, the single source for this
// split). Shown on the Vendor Costs tab as "base + GST" so the breakdown is
// visible, not just the blended figure.
const VENDOR_GST_RATE = 0.18;
const gstSplit = (inclusive) => {
  const base = (inclusive || 0) / (1 + VENDOR_GST_RATE);
  return { base, gst: (inclusive || 0) - base };
};
const inr2 = (n) => `₹${(n || 0).toFixed(2)}`;

const formatScheduledDate = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

// Default date offered when an admin chooses to schedule rather than
// correct a price right now — the 1st of next calendar month. Still a
// plain date input underneath, so it's just a starting point, not a rule.
const nextMonthFirst = () => {
  const d = new Date();
  d.setMonth(d.getMonth() + 1, 1);
  return d.toISOString().slice(0, 10);
};

// Shown under a row that already has a queued price change — lets the
// admin see what's coming and undo it without having to re-open Edit.
const PendingPriceBadge = ({ row, onCancel }) => {
  if (!row.pending_effective_from) return null;
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 8,
      fontSize: 11.5, fontWeight: 500, color: '#B45309',
      borderRadius: 8, padding: '6px 10px', background: 'rgba(217,119,6,0.08)',
    }}>
      <CalendarClock size={12} style={{ flexShrink: 0 }} />
      <span>New price starts {formatScheduledDate(row.pending_effective_from)}</span>
      <button
        onClick={() => onCancel(row.id)}
        style={{ background: 'none', border: 'none', color: 'var(--on-muted)', textDecoration: 'underline', cursor: 'pointer', fontSize: 11, fontWeight: 500, padding: 0, marginLeft: 'auto' }}
      >
        Cancel
      </button>
    </div>
  );
};

// Shared Save controls for an editing row on either pricing tab — gives the
// admin an explicit choice every time a price changes: fix today's number
// right now, or line up a new one that only switches on a future date
// (e.g. keep billing the current rate through this month, switch on the
// 1st) without touching what's live until then.
const PriceEditControls = ({ onSaveNow, onSchedule, onCancelEdit, saving, scheduleDate, setScheduleDate, isMobile }) => (
  <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: 8, marginTop: 12, alignItems: isMobile ? 'stretch' : 'center', flexWrap: 'wrap' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <span style={{ fontSize: 11.5, color: 'var(--on-muted)', whiteSpace: 'nowrap' }}>If scheduling, apply from</span>
      <input
        type="date"
        value={scheduleDate}
        onChange={(e) => setScheduleDate(e.target.value)}
        style={{ fontSize: 12, padding: '6px 8px', border: '1px solid var(--outline)', borderRadius: 8, background: 'var(--surface)', color: 'var(--on-surface)' }}
      />
    </div>
    <div style={{ display: 'flex', gap: 6, marginLeft: isMobile ? 0 : 'auto' }}>
      <button onClick={onCancelEdit} style={{ padding: '8px 12px', background: 'transparent', border: '1px solid var(--outline)', borderRadius: 8, fontSize: 12, fontWeight: 600, color: 'var(--on-surface)', cursor: 'pointer' }}>
        Cancel
      </button>
      <button
        onClick={onSchedule}
        disabled={saving || !scheduleDate}
        title="Keeps today's price unchanged until the date above, then switches automatically — no need to come back and flip it yourself"
        style={{ padding: '8px 12px', background: 'transparent', border: '1px solid var(--primary)', borderRadius: 8, fontSize: 12, fontWeight: 600, color: 'var(--primary)', cursor: saving ? 'not-allowed' : 'pointer' }}
      >
        Schedule for later
      </button>
      <button
        onClick={onSaveNow}
        disabled={saving}
        title="Changes the live price immediately — use this to correct a mistake, not to line up a future rate"
        style={{ padding: '8px 12px', background: 'var(--primary)', border: '1px solid var(--primary)', borderRadius: 8, fontSize: 12, fontWeight: 600, color: '#fff', cursor: saving ? 'not-allowed' : 'pointer' }}
      >
        {saving ? 'Saving…' : 'Save now'}
      </button>
    </div>
  </div>
);

// Not using the shared `.card` class here — it's still rounded
// (`var(--radius-lg)`), and every stat/list surface on this page (and the
// pricing table/cards below) has already moved to sharp borders (`radius: 0`)
// this session. Inline styles keep this one consistent with that, and let the
// icon swatch's own corner follow the same rule.
// Minimalist stat: a soft hairline card, the accent carried only by the small
// icon glyph, the figure in a medium weight and the label in sentence case.
const StatCard = ({ icon: Icon, value, label, color, isMobile }) => (
  <div style={{
    background: 'var(--bg-surface)', border: '1px solid var(--outline)', borderRadius: 12,
    padding: isMobile ? '12px 14px' : '14px 16px',
    display: 'flex', alignItems: 'center', gap: 12,
  }}>
    <Icon size={isMobile ? 16 : 18} style={{ color, flexShrink: 0, opacity: 0.9 }} />
    <div style={{ minWidth: 0 }}>
      <p style={{ fontSize: isMobile ? 16 : 18, fontWeight: 700, color: 'var(--on-surface)', margin: 0, lineHeight: 1.15, letterSpacing: '-0.01em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</p>
      <p style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--on-muted)', margin: '2px 0 0', whiteSpace: 'nowrap' }}>{label}</p>
    </div>
  </div>
);

// Same footprint as StatCard (no extra header row added) but doubles as the
// live editor for the Direct MSME eligibility fee — click the value to swap
// it for a rupee input in place, so admins can update the real payment-gate
// price without a separate section eating vertical space.
const MsmeStatCard = ({ msmePricing, isMobile, isEditing, draft, setDraft, onStartEdit, onCancel, onSave, saving }) => (
  <div
    onClick={!isEditing ? onStartEdit : undefined}
    style={{
      background: 'var(--bg-surface)', border: '1px solid var(--outline)', borderRadius: 12,
      padding: isMobile ? '12px 14px' : '14px 16px',
      display: 'flex', alignItems: 'center', gap: 12,
      cursor: isEditing ? 'default' : 'pointer',
    }}
  >
    <Building2 size={isMobile ? 16 : 18} style={{ color: '#7C3AED', flexShrink: 0, opacity: 0.9 }} />
    <div style={{ minWidth: 0, flex: 1 }}>
      {isEditing ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }} onClick={(e) => e.stopPropagation()}>
          <span style={{ fontSize: 13, color: 'var(--on-muted)' }}>₹</span>
          <input
            type="number"
            min="1"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            autoFocus
            style={{ width: 64, fontSize: 14, fontWeight: 700, border: '1px solid var(--outline)', borderRadius: 8, background: 'var(--surface)', color: 'var(--on-surface)', padding: '4px 6px', outline: 'none' }}
          />
          <button onClick={onSave} disabled={saving} style={{ background: 'var(--primary)', border: 'none', borderRadius: 8, color: '#fff', fontSize: 11, fontWeight: 600, padding: '5px 8px', cursor: saving ? 'not-allowed' : 'pointer' }}>{saving ? '…' : 'Save'}</button>
          <button onClick={onCancel} style={{ background: 'transparent', border: '1px solid var(--outline)', borderRadius: 8, color: 'var(--on-surface)', fontSize: 11, fontWeight: 600, padding: '5px 8px', cursor: 'pointer' }}>✕</button>
        </div>
      ) : (
        <>
          <p style={{ fontSize: isMobile ? 16 : 18, fontWeight: 700, color: 'var(--on-surface)', margin: 0, lineHeight: 1.15, letterSpacing: '-0.01em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {msmePricing ? `₹${(msmePricing.default_credit_cost / 100).toFixed(0)}` : '—'}
          </p>
          <p style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--on-muted)', margin: '2px 0 0', whiteSpace: 'nowrap' }}>
            Direct MSME · tap to edit
          </p>
        </>
      )}
    </div>
  </div>
);

const SuperadminPricingPage = () => {
  const { isMobile, isTablet } = useResponsive();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [pricing, setPricing] = useState([]);
  const [discounts, setDiscounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  
  const [editingId, setEditingId] = useState(null);
  // Info bar is collapsed by default on mobile — same reasoning as the
  // Role/Status/Level filter collapse on /users: nice-to-have context
  // shouldn't cost permanent screen space on a small viewport. Desktop
  // always shows it expanded, unaffected by this state.
  const [showInfo, setShowInfo] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [msmeEditing, setMsmeEditing] = useState(false);
  const [msmeDraft, setMsmeDraft] = useState('');
  const [freeNavItemIds, setFreeNavItemIds] = useState([]);
  const [freeUntil, setFreeUntil] = useState(''); // yyyy-mm-dd, for the date input
  // Only one row is ever in edit mode at a time (editingId), so this one
  // shared draft is enough for whichever row's "Schedule For Later" date
  // input is currently showing — reset on every startEdit.
  const [scheduleDate, setScheduleDate] = useState(nextMonthFirst());
  const [tab, setTab] = useState('customer'); // 'customer' | 'vendor' | 'discounts' | 'workspace'
  // Per-endpoint vendor rates (what the vendors' invoices bill), loaded when the Vendor costs tab is opened.
  const [endpointRates, setEndpointRates] = useState(null);
  const [showEndpointRates, setShowEndpointRates] = useState(true);
  useEffect(() => {
    if (tab !== 'vendor' || endpointRates) return undefined;
    let live = true;
    api.get('/admin/vendor-ledger/rate-card')
      .then((r) => { if (live) setEndpointRates(r.data.endpoints || []); })
      .catch(() => { if (live) setEndpointRates([]); });
    return () => { live = false; };
  }, [tab, endpointRates]);
  const [savingFreeTabs, setSavingFreeTabs] = useState(false);
  const [savingFreeUntil, setSavingFreeUntil] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [pricingRes, vwRes] = await Promise.all([
        api.get(`/admin/wallet/api-pricing`),
        api.get(`/admin/wallet/virtual-workspace-config`),
      ]);
      setPricing(pricingRes.data.pricing || []);
      setDiscounts(pricingRes.data.discounts || []);
      setFreeNavItemIds(vwRes.data.free_nav_item_ids || []);
      setFreeUntil(vwRes.data.free_until ? vwRes.data.free_until.slice(0, 10) : '');
    } catch (err) {
      toast.error('Failed to load pricing configurations');
    } finally {
      setLoading(false);
    }
  };

  const toggleFreeNavItem = (itemId) => {
    setFreeNavItemIds((prev) => (
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    ));
  };

  const handleSaveFreeTabs = async () => {
    setSavingFreeTabs(true);
    try {
      await api.put(`/admin/wallet/virtual-workspace-config`, { free_nav_item_ids: freeNavItemIds });
      toast.success('Virtual Workspace free tabs updated');
    } catch (err) {
      toast.error('Failed to save Virtual Workspace config');
    } finally {
      setSavingFreeTabs(false);
    }
  };

  // Saving a later free_until retroactively extends every subscription
  // already in flight (server-side batch job — see admin.wallet.controller
  // .js#updateVirtualWorkspaceConfig), not just future subscribers.
  const handleSaveFreeUntil = async () => {
    setSavingFreeUntil(true);
    try {
      await api.put(`/admin/wallet/virtual-workspace-config`, { free_until: freeUntil || null });
      toast.success(freeUntil ? `Virtual Workspace is now free until ${freeUntil} — existing subscriptions are being extended to match` : 'Free period cleared — Virtual Workspace billing applies immediately for new/renewing subscriptions');
    } catch (err) {
      toast.error('Failed to save the free-until date');
    } finally {
      setSavingFreeUntil(false);
    }
  };

  const startEdit = (p) => {
    setEditingId(p.id);
    setEditForm({ ...p });
    setScheduleDate(nextMonthFirst());
  };

  // `schedule: true` queues the edited values as a future change instead of
  // touching the live price (see PriceEditControls — "Correct Now" vs
  // "Schedule For Later"); the backend decides based purely on whether
  // effective_from is a future date, so omitting it here is what "now" means.
  const handleSavePricing = async (id, { schedule = false } = {}) => {
    setSaving(true);
    try {
      await api.patch(`/admin/wallet/api-pricing/${id}`, {
        api_name: editForm.api_name,
        description: editForm.description,
        vendor_cost: editForm.vendor_cost,
        credit_cost: editForm.default_credit_cost,
        actual_credit_cost: editForm.actual_credit_cost === '' ? null : editForm.actual_credit_cost,
        is_active: editForm.is_active,
        ...(schedule ? { effective_from: scheduleDate } : {}),
      });
      toast.success(schedule ? `Price change scheduled for ${formatScheduledDate(scheduleDate)}` : 'Pricing updated successfully');
      setEditingId(null);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  // Drops a queued "Schedule For Later" change — the live price is
  // untouched, this only clears what was waiting to replace it.
  const handleCancelPending = async (id) => {
    setSaving(true);
    try {
      await api.patch(`/admin/wallet/api-pricing/${id}`, { cancel_pending: true });
      toast.success('Scheduled price change cancelled');
      fetchData();
    } catch (err) {
      toast.error('Failed to cancel the scheduled change');
    } finally {
      setSaving(false);
    }
  };

  // The MSME self-service portal's payment gate (GET /msme/payment/config,
  // called by MsmePaymentGate.jsx before an eligibility check) reads this
  // exact row live on every request — no caching, no redeploy — so editing
  // it here through the same PATCH the API rate card already uses is
  // sufficient to change the real charged amount immediately. Its
  // default_credit_cost is stored in paise (Razorpay order amount), unlike
  // every other row here which stores rupees directly — pulling it into its
  // own card with a rupee-denominated input avoids an admin seeing "99900"
  // in a raw number field and misreading it as ₹99,900.
  const startMsmeEdit = () => {
    setMsmeDraft(msmePricing ? String(Math.round(msmePricing.default_credit_cost / 100)) : '');
    setMsmeEditing(true);
  };

  const handleSaveMsmePrice = async () => {
    if (!msmePricing) return;
    const inr = parseFloat(msmeDraft);
    if (!Number.isFinite(inr) || inr <= 0) {
      toast.error('Enter a valid amount greater than 0');
      return;
    }
    setSaving(true);
    try {
      await api.patch(`/admin/wallet/api-pricing/${msmePricing.id}`, {
        api_name: msmePricing.api_name,
        description: msmePricing.description,
        vendor_cost: msmePricing.vendor_cost,
        credit_cost: Math.round(inr * 100),
        is_active: msmePricing.is_active,
      });
      toast.success('Direct MSME eligibility price updated');
      setMsmeEditing(false);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const handleAddSlab = () => {
    const maxSlab = discounts.length > 0 ? Math.max(...discounts.map(d => d.min_topup_amount)) : 0;
    const newSlab = { id: Date.now(), min_topup_amount: maxSlab + 5000, bonus_percentage: 5, is_new: true };
    setDiscounts([...discounts, newSlab]);
  };

  const handleRemoveSlab = (id) => {
    setDiscounts(discounts.filter(d => d.id !== id));
  };

  const handleSlabChange = (id, field, value) => {
    setDiscounts(discounts.map(d => d.id === id ? { ...d, [field]: value } : d));
  };

  const handleSaveDiscounts = async () => {
    setSaving(true);
    try {
      await api.put(`/admin/wallet/volume-discounts`, { slabs: discounts });
      toast.success('Volume discounts updated');
      fetchData();
    } catch (err) {
      toast.error('Failed to save discounts');
    } finally {
      setSaving(false);
    }
  };

  // Split out the one-time Direct MSME eligibility fee — it's stored in
  // paise (a Razorpay order amount) while every other row here is a small
  // per-API-call rate stored directly in rupees. Averaging it in with the
  // rest (as the "Avg. Rate / Call" stat used to) let one 99900 value
  // dwarf a set of ~2-20 rupee values into a meaningless number, and it
  // isn't a per-call rate to begin with. It gets its own dedicated,
  // clearly-labeled card below instead of living inside the generic table.
  const msmePricing = useMemo(() => pricing.find(p => p.api_code === 'DIRECT_MSME_ELIGIBILITY'), [pricing]);
  // BUREAU_OBLIGATIONS is retired — the obligations/tradelines pull was
  // folded into the single BUREAU_PULL charge (bureau.controller.js no
  // longer bills it separately, and that charge is always made directly
  // against BUREAU_PULL's own Signzy/BEFISC row below — live DB price, no
  // separate placeholder to keep in sync). BUREAU_OBLIGATIONS is never
  // billed again and shouldn't show as if it were still its own chargeable
  // API. Deactivated in the DB; filtered here too so it can't reappear in
  // the list even if left active.
  const apiPricingRows = useMemo(() => pricing.filter(p =>
    p.api_code !== 'DIRECT_MSME_ELIGIBILITY' &&
    p.api_code !== 'BUREAU_OBLIGATIONS'
  ), [pricing]);

  const stats = useMemo(() => {
    const live = apiPricingRows.filter(p => p.is_active).length;
    const avgRate = apiPricingRows.reduce((acc, curr) => acc + curr.default_credit_cost, 0) / (apiPricingRows.length || 1);
    const avgMargin = apiPricingRows.reduce((acc, curr) => {
        const margin = curr.default_credit_cost - curr.vendor_cost;
        return acc + (margin / (curr.default_credit_cost || 1));
    }, 0) / (apiPricingRows.length || 1) * 100;

    return { live, avgRate, avgMargin };
  }, [apiPricingRows]);

  // One row per api_code now, not one per (api_code, vendor) — BUREAU_PULL's
  // two rows (SIGNZY/BEFISC) previously showed as two near-duplicate table
  // rows differing only by a small badge, and GST/ITR/Bank each gained their
  // own second vendor (ScoreMe) the same way. Grouped here instead, with a
  // provider dropdown on the row switching which underlying pricing row
  // (still its own real id, editable/saveable exactly as before) is shown.
  // A stable vendor order (Signzy first, matching every service's own
  // failover priority) keeps the dropdown from reordering itself between
  // renders — BEFISC/SCOREME never both appear on the same row, so their
  // relative order against each other doesn't matter.
  const VENDOR_ORDER = { SIGNZY: 0, BEFISC: 1, SCOREME: 1 };
  // PAN_FETCH moved from Signzy to BEFISC's PAN All-in-One. Until the old SIGNZY row is retired
  // it still exists, so list the live vendor first: that is the row shown (and edited) by default,
  // and the only one that actually sets the price charged.
  const LIVE_VENDOR_FIRST = { PAN_FETCH: 'BEFISC' };
  const apiPricingGroups = useMemo(() => {
    const map = new Map();
    for (const p of apiPricingRows) {
      if (!map.has(p.api_code)) map.set(p.api_code, []);
      map.get(p.api_code).push(p);
    }
    return Array.from(map.entries()).map(([api_code, rows]) => ({
      api_code,
      rows: [...rows].sort((a, b) => {
        const live = LIVE_VENDOR_FIRST[api_code];
        if (live && (a.vendor === live) !== (b.vendor === live)) return a.vendor === live ? -1 : 1;
        return (VENDOR_ORDER[a.vendor] ?? 9) - (VENDOR_ORDER[b.vendor] ?? 9);
      }),
    }));
  }, [apiPricingRows]);

  // Which vendor's row is currently shown/edited per api_code — defaults to
  // the first row in VENDOR_ORDER (Signzy where it applies) until the admin
  // picks a different one from the dropdown.
  const [selectedVendor, setSelectedVendor] = useState({});
  const getActiveRow = (group) =>
    group.rows.find(r => r.vendor === selectedVendor[group.api_code]) || group.rows[0];

  const filtered = useMemo(() => {
    return apiPricingGroups.filter((group) => {
      const q = search.toLowerCase();
      if (!q) return true;
      return group.rows.some(p =>
        serviceLabel(p).toLowerCase().includes(q) ||
        p.description?.toLowerCase().includes(q)
      );
    });
  }, [apiPricingGroups, search]);

  // Every individually vendor-billed pricing row, one per row (never
  // grouped by api_code the way Customer Pricing is above) — "each and
  // every API we're actually using," so BUREAU_PULL's Signzy and BEFISC
  // rows both show up on their own rather than behind one dropdown. A real
  // vendor row (vendor !== 'DEFAULT') always qualifies; a 'DEFAULT' row only
  // qualifies when it's actually Cred2Tech's own product (SALARY_OCR,
  // ESR_GENERATION_*) — Virtual Workspace's subscription fee is the one
  // 'DEFAULT' row left out entirely, since nothing (not even an internal
  // engine) is ever "called" to produce it.
  // PAN_FETCH's old SIGNZY row is retired (the customer journey moved to
  // BEFISC's PAN All-in-One — see seed_core.js). It lingers in the DB only
  // until a later migration drops it, but it is no longer a vendor we call,
  // so hide it here rather than show PAN twice (a live BEFISC row and a dead
  // Signzy one). Display-only filter: the row stays in the DB for pricing/
  // historical cost attribution.
  const vendorCostRows = useMemo(() => apiPricingRows.filter(p =>
    !(p.api_code === 'PAN_FETCH' && p.vendor === 'SIGNZY') &&
    (CRED2TECH_INTERNAL_API_CODES.has(p.api_code) || (p.vendor && p.vendor !== 'DEFAULT'))
  ), [apiPricingRows]);
  const filteredVendorRows = useMemo(() => {
    const q = search.toLowerCase();
    if (!q) return vendorCostRows;
    return vendorCostRows.filter(p =>
      vendorApiLabel(p).toLowerCase().includes(q) ||
      vendorLabel(vendorCostDisplayVendor(p)).toLowerCase().includes(q) ||
      p.description?.toLowerCase().includes(q)
    );
  }, [vendorCostRows, search]);

  // One section per vendor instead of one long mixed list — easier to scan
  // "everything Signzy charges us" vs "everything ScoreMe charges us" side
  // by side rather than hunting through a flat table for a vendor's name in
  // every row. Grouped by display vendor (vendorCostDisplayVendor), not the
  // raw ApiPricing.vendor column, so SALARY_OCR/ESR_GENERATION_* land under
  // "Cred2Tech" rather than under whatever placeholder billing vendor they
  // happen to be stored against. Cred2Tech's own products sort last — this
  // tab exists to track real third-party vendor spend first and foremost.
  const VENDOR_COST_GROUP_ORDER = { ...VENDOR_ORDER, CRED2TECH: 99 };
  const vendorCostGroups = useMemo(() => {
    const map = new Map();
    for (const p of filteredVendorRows) {
      const v = vendorCostDisplayVendor(p);
      if (!map.has(v)) map.set(v, []);
      map.get(v).push(p);
    }
    return [...map.entries()]
      .sort((a, b) => (VENDOR_COST_GROUP_ORDER[a[0]] ?? 9) - (VENDOR_COST_GROUP_ORDER[b[0]] ?? 9))
      .map(([vendor, rows]) => ({ vendor, rows }));
  }, [filteredVendorRows]);

  if (loading) return <LoadingSpinner fullPage />;

  return (
    <div style={{ fontFamily: "'Inter', sans-serif", height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bg)', color: 'var(--on-surface)', overflow: 'hidden' }}>
      {/* ─── Top header ─── */}
      {/* Mobile: same minimal-header treatment as /users — 68px top
          clearance (verified against AppLayout's actual 60px fixed topbar,
          not the old blanket 80px every page used), smaller title/subtitle,
          tighter padding. Desktop untouched. */}
      <div style={{ borderBottom: '1px solid var(--outline)', padding: isMobile ? '68px 16px 14px' : '20px 24px 16px 60px', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, background: 'var(--bg)', flexShrink: 0 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: isMobile ? 19 : 22, fontWeight: 700, color: 'var(--on-surface)', letterSpacing: '-0.02em' }}>
            Pricing
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: isMobile ? 12 : 13, color: 'var(--on-muted)' }}>
            What partners pay, what vendors charge, and volume discounts.
          </p>
        </div>
      </div>

      {/* ─── Info bar + Stats cards ───
          One collapsible section on mobile, not two: the toggle now reveals
          both the full explanation AND the stat cards together, collapsed by
          default. Desktop shows both always-expanded, unchanged — no toggle
          rendered there at all. */}
      {isMobile ? (
        <div style={{ borderBottom: '1px solid var(--outline)', background: 'var(--bg)', flexShrink: 0 }}>
          <button
            onClick={() => setShowInfo(v => !v)}
            style={{
              width: '100%', padding: '10px 16px', background: 'transparent', border: 'none',
              display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', textAlign: 'left',
            }}
          >
            <span style={{ flex: 1, fontSize: 12, color: 'var(--on-muted)', fontWeight: 500 }}>Overview &amp; MSME fee</span>
            <ChevronDown
              size={15}
              color="var(--on-muted)"
              style={{ flexShrink: 0, transition: 'transform 0.15s', transform: showInfo ? 'rotate(180deg)' : 'none' }}
            />
          </button>
          {showInfo && (
            <div style={{ padding: '0 16px 12px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
                <StatCard icon={Smartphone} value={stats.live} label="API types live" color="#4F46E5" isMobile />
                <StatCard icon={DollarSign} value={`₹${stats.avgRate.toFixed(1)}`} label="Avg. rate / call" color="#059669" isMobile />
                <StatCard icon={PieChart} value={`${stats.avgMargin.toFixed(1)}%`} label="Avg. gross margin" color="#D97706" isMobile />
                <MsmeStatCard
                  msmePricing={msmePricing} isMobile
                  isEditing={msmeEditing} draft={msmeDraft} setDraft={setMsmeDraft}
                  onStartEdit={startMsmeEdit} onCancel={() => setMsmeEditing(false)} onSave={handleSaveMsmePrice} saving={saving}
                />
              </div>
              <p style={{ margin: '10px 2px 0', fontSize: 11, color: 'var(--on-muted)' }}>
                Super Admin only — changes apply to every partner wallet immediately.
              </p>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* ─── Stats row ─── */}
          <div style={{
            display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 12, padding: '16px 20px 8px', background: 'var(--bg)', flexShrink: 0,
          }}>
            <StatCard icon={Smartphone} value={stats.live} label="API types live" color="#4F46E5" />
            <StatCard icon={DollarSign} value={`₹${stats.avgRate.toFixed(1)}`} label="Avg. rate / call" color="#059669" />
            <StatCard icon={PieChart} value={`${stats.avgMargin.toFixed(1)}%`} label="Avg. gross margin" color="#D97706" />
            <MsmeStatCard
              msmePricing={msmePricing}
              isEditing={msmeEditing} draft={msmeDraft} setDraft={setMsmeDraft}
              onStartEdit={startMsmeEdit} onCancel={() => setMsmeEditing(false)} onSave={handleSaveMsmePrice} saving={saving}
            />
          </div>
          <div style={{ padding: '2px 20px 12px', background: 'var(--bg)', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
            <ShieldAlert size={12} color="var(--on-muted)" style={{ flexShrink: 0 }} />
            <p style={{ margin: 0, fontSize: 11.5, color: 'var(--on-muted)', fontWeight: 400 }}>
              Super Admin only — pricing changes apply to every partner wallet immediately.
            </p>
          </div>
        </>
      )}

      {/* ─── Search ─── */}
      <div style={{ padding: isMobile ? '10px 16px' : '12px 20px', background: 'var(--bg)', flexShrink: 0 }}>
        <div style={{ position: 'relative', maxWidth: isMobile ? '100%' : 380 }}>
          <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--on-muted)' }} />
          <input
            type="text"
            placeholder="Search a service, API or description…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{
              width: '100%', padding: '9px 12px 9px 34px', fontSize: 13, fontWeight: 500,
              color: 'var(--on-surface)', background: 'var(--bg-surface)',
              border: '1px solid var(--outline)', borderRadius: 10, outline: 'none',
            }}
            onFocus={e => (e.target.style.borderColor = 'var(--primary)')}
            onBlur={e => (e.target.style.borderColor = 'var(--outline)')}
          />
        </div>
      </div>

      {/* ─── Section tabs — keeps the page short: only one of API Pricing /
          Volume Discounts / Virtual Workspace renders at a time instead of
          one long stacked scroll. ─── */}
      <div style={{ padding: isMobile ? '0 16px' : '0 20px', borderBottom: '1px solid var(--outline)', background: 'var(--bg)', display: 'flex', gap: isMobile ? 2 : 6, flexShrink: 0, overflowX: 'auto' }}>
        {[
          { id: 'customer', label: 'Customer' },
          { id: 'vendor', label: 'Vendor costs' },
          { id: 'discounts', label: 'Discounts' },
          { id: 'workspace', label: 'Workspace' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            style={{
              whiteSpace: 'nowrap', padding: '11px 12px', fontSize: 13, fontWeight: tab === t.id ? 600 : 500, cursor: 'pointer',
              background: 'transparent', border: 'none', marginBottom: -1,
              borderBottom: tab === t.id ? '2px solid var(--primary)' : '2px solid transparent',
              color: tab === t.id ? 'var(--primary)' : 'var(--on-muted)',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ─── Pricing table + Volume Discounts — ONE scrolling region ───
          The outer page shell is overflow:hidden with exactly one flex:1
          child expected to hold everything below the filter row. Volume
          Package Discounts renders after the table and has real content of
          its own (unlike the other admin list pages, which end at their
          table/card list) — if only the table got flex:1/overflow:auto while
          Discounts stayed a plain block, the two competed for space under a
          fixed-height shell: the table got squeezed toward zero height and
          Discounts had nowhere to scroll, so it was clipped outright. Wrapping
          both in one scrollable region fixes both at once. */}
      {/* Deliberately plain block flow (no display:flex here) — DataTable's own
          root div hardcodes `flex: 1`, which is only meaningful when its
          parent is itself a flex container. Making this wrapper a flex column
          would turn that into a real flex item competing for space against
          the Volume Discounts block below it, reintroducing the exact
          collapse this wrapper exists to fix. Block flow just stacks
          Sub-header → table/cards → Discounts at their natural heights, and
          overflowY:auto scrolls the stack as a whole once it doesn't fit. */}
      <div style={{ flex: 1, overflowY: 'auto', width: '100%' }}>
        {tab === 'customer' && (
        <>
        {/* Sub-header */}
        <div style={{ padding: isMobile ? '16px 16px 10px' : '18px 20px 12px', background: 'var(--bg)', flexShrink: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
            <h2 style={{ fontSize: isMobile ? 15 : 16, fontWeight: 600, color: 'var(--on-surface)', margin: 0, letterSpacing: '-0.01em' }}>What partners pay</h2>
            <span style={{ fontSize: 12, color: 'var(--on-muted)', fontWeight: 500, flexShrink: 0 }}>{filtered.length} services</span>
          </div>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--on-muted)' }}>
            One price per service, whichever vendor handles the call.
          </p>
        </div>

        {/* Mobile: card list instead of a table — same reasoning as the other
            admin list pages. Each card supports the same inline edit the
            desktop table's row already does: tap Edit, the read-only fields
            swap for inputs, PriceEditControls replaces the Edit button. */}
        {isMobile ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 12 }}>
            {filtered.map((group) => {
              const p = getActiveRow(group);
              const isEditing = editingId === p.id;
              const hasMultipleProviders = group.rows.length > 1;
              return (
                <div
                  key={group.api_code}
                  style={{ background: 'var(--bg-surface)', border: '1px solid var(--outline)', borderRadius: 12, padding: 16 }}
                >
                  {/* Identity row: clean service name on the left (never a raw
                      api_code), status pill anchored right */}
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--on-surface)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {serviceLabel(p)}
                      </div>
                      {/* Only a service actually served by more than one vendor
                          needs this — today that's Credit Bureau Report
                          (Signzy/BEFISC) and GST/ITR/Bank Statement Analysis
                          (Signzy/ScoreMe); everything else only ever has one
                          price to show. */}
                      {hasMultipleProviders && (
                        <CustomSelect
                          value={p.vendor}
                          onChange={e => {
                            setSelectedVendor(prev => ({ ...prev, [group.api_code]: e.target.value }));
                            setEditingId(null);
                          }}
                          style={{
                            fontSize: 11, fontWeight: 500, color: 'var(--primary)',
                            background: 'transparent', border: '1px solid var(--outline)',
                            borderRadius: 8, padding: '3px 8px', cursor: 'pointer', marginTop: 6,
                          }}
                        >
                          {group.rows.map(r => <option key={r.vendor} value={r.vendor}>via {vendorLabel(r.vendor)}</option>)}
                        </CustomSelect>
                      )}
                    </div>
                    <span style={{
                      display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0,
                      fontSize: 11, fontWeight: 700, color: p.is_active ? 'var(--success)' : 'var(--error)',
                    }}>
                      <div style={{ width: 6, height: 6, borderRadius: '50%', background: p.is_active ? 'var(--success)' : 'var(--error)' }} />
                      {p.is_active ? 'Live' : 'Disabled'}
                    </span>
                  </div>

                  {isEditing ? (
                    <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--outline)' }}>
                      <div style={{ marginBottom: 10 }}>
                        <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--on-muted)', marginBottom: 5 }}>Description</div>
                        <input
                          className="form-control form-control-sm"
                          value={editForm.description || ''}
                          onChange={e => setEditForm({ ...editForm, description: e.target.value })}
                          style={{ fontSize: 13, width: '100%' }}
                        />
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                        <div>
                          <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--on-muted)', marginBottom: 5 }}>Price Charged (₹)</div>
                          <input
                            type="number"
                            className="form-control form-control-sm"
                            value={editForm.default_credit_cost}
                            onChange={e => setEditForm({ ...editForm, default_credit_cost: parseInt(e.target.value) || 0 })}
                            style={{ fontSize: 13, width: '100%', fontWeight: 700, borderBottomColor: 'var(--primary)' }}
                          />
                        </div>
                        <div>
                          {/* Shown crossed out next to the real price on every pull
                              button in the app (PriceTag.jsx) whenever it's set
                              higher — blank means "no discount to advertise". */}
                          <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--on-muted)', marginBottom: 5 }}>Reference Price (₹)</div>
                          <input
                            type="number"
                            className="form-control form-control-sm"
                            placeholder="No discount"
                            value={editForm.actual_credit_cost ?? ''}
                            onChange={e => setEditForm({ ...editForm, actual_credit_cost: e.target.value === '' ? '' : (parseInt(e.target.value, 10) || 0) })}
                            style={{ fontSize: 13, width: '100%' }}
                          />
                        </div>
                      </div>
                      <PriceEditControls
                        onSaveNow={() => handleSavePricing(p.id)}
                        onSchedule={() => handleSavePricing(p.id, { schedule: true })}
                        onCancelEdit={() => setEditingId(null)}
                        saving={saving}
                        scheduleDate={scheduleDate}
                        setScheduleDate={setScheduleDate}
                        isMobile
                      />
                    </div>
                  ) : (
                    <>
                      {p.description && (
                        <div style={{ fontSize: 12, color: 'var(--on-muted)', marginTop: 8 }}>{p.description}</div>
                      )}
                      <div style={{
                        display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10,
                        marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--outline)',
                      }}>
                        <div>
                          <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--on-muted)', marginBottom: 3 }}>Price charged</div>
                          <div style={{ fontWeight: 700, fontSize: 16, color: 'var(--on-surface)', letterSpacing: '-0.01em' }}>
                            ₹{(p.default_credit_cost ?? 0).toFixed(2)}
                          </div>
                        </div>
                        <div>
                          <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--on-muted)', marginBottom: 3 }}>Reference Price</div>
                          {p.actual_credit_cost != null && p.actual_credit_cost > p.default_credit_cost ? (
                            <div style={{ fontSize: 13, fontWeight: 600, textDecoration: 'line-through', color: 'var(--on-muted)' }}>₹{p.actual_credit_cost.toFixed(2)}</div>
                          ) : (
                            <div style={{ fontSize: 13, color: 'var(--on-muted)' }}>No discount</div>
                          )}
                        </div>
                      </div>
                      <PendingPriceBadge row={p} onCancel={handleCancelPending} />
                      <button
                        onClick={() => startEdit(p)}
                        style={{
                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                          width: '100%', marginTop: 14, padding: '10px 0',
                          background: 'transparent', border: '1px solid var(--outline)', borderRadius: 8,
                          fontSize: 12.5, fontWeight: 600, color: 'var(--on-surface)', cursor: 'pointer',
                        }}
                      >
                        <Edit size={12} /> Edit
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
        <DataTable
          columns={[
            { key: 'api_name', label: 'Service', align: 'left', render: (group) => {
              const p = getActiveRow(group);
              const hasMultipleProviders = group.rows.length > 1;
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--on-surface)' }}>{serviceLabel(p)}</span>
                  {/* Same api_code can have several rows — one per vendor
                      actually serving it: Credit Bureau Report (Signzy vs
                      BEFISC) and GST/ITR/Bank Statement Analysis (Signzy vs
                      ScoreMe) each have two, with their own real price.
                      Picking a provider here swaps every other column in
                      this row to that vendor's own pricing row — still its
                      own real id underneath, saved exactly as before. */}
                  {hasMultipleProviders && (
                    <CustomSelect
                      value={p.vendor}
                      onChange={e => {
                        setSelectedVendor(prev => ({ ...prev, [group.api_code]: e.target.value }));
                        setEditingId(null);
                      }}
                      style={{
                        fontSize: 11, fontWeight: 500, color: 'var(--primary)',
                        background: 'transparent', border: '1px solid var(--outline)',
                        borderRadius: 8, padding: '3px 8px', cursor: 'pointer', width: 'fit-content',
                      }}
                    >
                      {group.rows.map(r => <option key={r.vendor} value={r.vendor}>via {vendorLabel(r.vendor)}</option>)}
                    </CustomSelect>
                  )}
                </div>
              );
            }},
            { key: 'description', label: 'Description', align: 'center', render: (group) => {
              const p = getActiveRow(group);
              const isEditing = editingId === p.id;
              return isEditing ? (
                <input
                  className="form-control form-control-sm"
                  value={editForm.description}
                  onChange={e => setEditForm({...editForm, description: e.target.value})}
                  style={{ fontSize: 12 }}
                />
              ) : (
                p.description || '—'
              );
            }},
            { key: 'default_credit_cost', label: 'Price Charged (₹)', align: 'center', render: (group) => {
              const p = getActiveRow(group);
              const isEditing = editingId === p.id;
              if (isEditing) {
                return (
                  <input
                    type="number"
                    className="form-control"
                    value={editForm.default_credit_cost}
                    onChange={e => setEditForm({...editForm, default_credit_cost: parseInt(e.target.value) || 0})}
                    style={{ width: 100, fontWeight: 700, borderBottomColor: 'var(--primary)' }}
                  />
                );
              }
              return (
                <>
                  <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--on-surface)', letterSpacing: '-0.01em' }}>
                    ₹{(p.default_credit_cost ?? 0).toFixed(2)}
                  </span>
                  <PendingPriceBadge row={p} onCancel={handleCancelPending} />
                </>
              );
            }},
            { key: 'actual_credit_cost', label: 'Reference Price (₹)', align: 'center', render: (group) => {
              const p = getActiveRow(group);
              const isEditing = editingId === p.id;
              if (isEditing) {
                return (
                  <input
                    type="number"
                    className="form-control form-control-sm"
                    placeholder="No discount"
                    value={editForm.actual_credit_cost ?? ''}
                    onChange={e => setEditForm({ ...editForm, actual_credit_cost: e.target.value === '' ? '' : (parseInt(e.target.value, 10) || 0) })}
                    style={{ width: 100, fontSize: 12 }}
                  />
                );
              }
              // Shown crossed out next to the real price on every pull button
              // in the app (PriceTag.jsx) whenever it's set higher.
              return p.actual_credit_cost != null && p.actual_credit_cost > p.default_credit_cost
                ? <span style={{ textDecoration: 'line-through', color: 'var(--on-muted)', fontSize: 13 }}>₹{p.actual_credit_cost.toFixed(2)}</span>
                : <span style={{ color: 'var(--on-muted)', fontSize: 12 }}>No discount</span>;
            }},
            { key: 'is_active', label: 'Status', align: 'center', render: (group) => {
              const p = getActiveRow(group);
              return (
                <span style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4,
                  fontSize: 11, fontWeight: 700, color: p.is_active ? '#10b981' : '#f43f5e'
                }}>
                  <div style={{ width: 6, height: 6, borderRadius: '50%', background: p.is_active ? '#10b981' : '#f43f5e' }} />
                  {p.is_active ? 'Live' : 'Disabled'}
                </span>
              );
            }},
            { key: 'action', label: 'Action', align: 'center', render: (group) => {
              const p = getActiveRow(group);
              const isEditing = editingId === p.id;
              return isEditing ? (
                <PriceEditControls
                  onSaveNow={() => handleSavePricing(p.id)}
                  onSchedule={() => handleSavePricing(p.id, { schedule: true })}
                  onCancelEdit={() => setEditingId(null)}
                  saving={saving}
                  scheduleDate={scheduleDate}
                  setScheduleDate={setScheduleDate}
                />
              ) : (
                <button
                  className="btn btn-outline btn-xs"
                  onClick={() => startEdit(p)}
                  style={{ fontSize: 11 }}
                >
                  Edit
                </button>
              );
            }},
          ]}
          data={filtered}
          rowKey="api_code"
          isMobile={isMobile}
          hoverRows={true}
        />
        )}
        </>
        )}

        {tab === 'vendor' && (
        <>
        {/* Sub-header */}
        <div style={{ padding: isMobile ? '16px 16px 10px' : '18px 20px 12px', background: 'var(--bg)', flexShrink: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
            <h2 style={{ fontSize: isMobile ? 15 : 16, fontWeight: 600, color: 'var(--on-surface)', margin: 0, letterSpacing: '-0.01em' }}>What vendors charge us</h2>
            <span style={{ fontSize: 12, color: 'var(--on-muted)', fontWeight: 500, flexShrink: 0 }}>{filteredVendorRows.length} APIs</span>
          </div>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--on-muted)' }}>
            Grouped by vendor, per product. The exact per-endpoint rates the vendors invoice are listed first; the product figures below are what one customer-facing action costs us in total (GST-inclusive). ₹0 means it hasn't been set yet.
          </p>
        </div>

        {/* Per-endpoint rates: the rates the vendors' own invoices bill, one row per endpoint. These are what the
            ledger prices every request with, so this list and the Vendor Spend bill always agree. */}
        <div style={{ padding: isMobile ? '0 16px 8px' : '0 20px 10px' }}>
          <div style={{ border: '1px solid var(--outline)', background: 'var(--bg-surface)' }}>
            <button
              onClick={() => setShowEndpointRates((v) => !v)}
              style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}
            >
              <ChevronDown size={14} style={{ transform: showEndpointRates ? 'none' : 'rotate(-90deg)', transition: 'transform .15s', color: 'var(--on-muted)' }} />
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--on-surface)' }}>Per-endpoint rates (vendor invoice basis)</span>
              <span style={{ fontSize: 11.5, color: 'var(--on-muted)' }}>{endpointRates ? `${endpointRates.length} endpoints` : ''}</span>
            </button>
            {showEndpointRates && (
              <div style={{ overflowX: 'auto', borderTop: '1px solid var(--outline)' }}>
                <p style={{ margin: 0, padding: '8px 14px', fontSize: 11.5, color: 'var(--on-muted)' }}>
                  Vendors bill per endpoint, not per product: a successful request on a billed endpoint is charged at its rate (ex-GST) plus 18% GST; failed requests are never charged. Endpoints marked "not billed" are recorded but cost nothing. "No rate" means the vendor bills it but no rate is set yet.
                </p>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', color: 'var(--on-muted)', fontSize: 11 }}>
                      {['Vendor', 'Endpoint', 'Invoice line', 'Rate (ex-GST)', 'GST 18%', 'Per request (incl. GST)'].map((h, i) => (
                        <th key={h} style={{ padding: '6px 14px', fontWeight: 600, textAlign: i >= 3 ? 'right' : 'left', whiteSpace: 'nowrap' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(endpointRates || []).filter((e) => e.vendor !== 'CRED2TECH').map((e) => (
                      <tr key={e.key} style={{ borderTop: '1px solid var(--outline)' }}>
                        <td style={{ padding: '6px 14px', whiteSpace: 'nowrap' }}>{vendorLabel(e.vendor)}</td>
                        <td style={{ padding: '6px 14px' }}>
                          <b>{e.operation}</b>
                          {e.endpoint && <span style={{ display: 'block', fontSize: 10, color: 'var(--on-muted)', fontFamily: 'monospace' }}>{e.method} {e.endpoint}</span>}
                          {e.note && <span style={{ display: 'block', fontSize: 10, color: '#b45309' }}>{e.note}</span>}
                        </td>
                        <td style={{ padding: '6px 14px' }}>{e.invoice_line || <span style={{ color: 'var(--on-muted)' }}>not billed</span>}</td>
                        <td style={{ padding: '6px 14px', textAlign: 'right' }}>{!e.billed ? '—' : e.rate_ex_gst == null ? <span style={{ color: '#b45309', fontWeight: 600 }}>No rate</span> : inr2(e.rate_ex_gst)}</td>
                        <td style={{ padding: '6px 14px', textAlign: 'right' }}>{e.rate_ex_gst == null ? '—' : inr2(e.rate_incl_gst - e.rate_ex_gst)}</td>
                        <td style={{ padding: '6px 14px', textAlign: 'right', fontWeight: 600 }}>{e.rate_incl_gst == null ? '—' : inr2(e.rate_incl_gst)}</td>
                      </tr>
                    ))}
                    {endpointRates && endpointRates.length === 0 && (
                      <tr><td colSpan={6} style={{ padding: 12, color: 'var(--on-muted)' }}>No endpoint rates available.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {vendorCostGroups.map(({ vendor, rows }) => (
          <div key={vendor} style={{ marginBottom: 4 }}>
            {/* Vendor section heading — groups every API by who actually
                charges us for it, so "everything Signzy costs" and
                "everything ScoreMe costs" can each be scanned on their own
                instead of hunting through one long mixed list. */}
            <div style={{
              display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap',
              padding: isMobile ? '14px 16px 6px' : '16px 20px 6px',
            }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--primary)', letterSpacing: '-0.01em' }}>
                {vendorLabel(vendor)}
              </span>
              <span style={{ fontSize: 11.5, color: 'var(--on-muted)', fontWeight: 500 }}>{rows.length} {rows.length === 1 ? 'API' : 'APIs'}</span>
              {vendor === 'CRED2TECH' && (
                <span style={{ fontSize: 11.5, color: 'var(--on-muted)' }}>· our own product, not a third-party call</span>
              )}
            </div>

            {isMobile ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 12 }}>
                {rows.map((p) => {
                  const isEditing = editingId === p.id;
                  const current = isEditing ? editForm : p;
                  const margin = current.default_credit_cost - current.vendor_cost;
                  const marginPct = (margin / (current.default_credit_cost || 1)) * 100;
                  return (
                    <div
                      key={p.id}
                      style={{ background: 'var(--bg-surface)', border: '1px solid var(--outline)', borderRadius: 12, padding: 16 }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                        <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--on-surface)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {vendorApiLabel(p)}
                        </div>
                        <span style={{
                          display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0,
                          fontSize: 11, fontWeight: 700, color: p.is_active ? 'var(--success)' : 'var(--error)',
                        }}>
                          <div style={{ width: 6, height: 6, borderRadius: '50%', background: p.is_active ? 'var(--success)' : 'var(--error)' }} />
                          {p.is_active ? 'Live' : 'Disabled'}
                        </span>
                      </div>

                      {isEditing ? (
                        <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--outline)' }}>
                          <div style={{ marginBottom: 10 }}>
                            <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--on-muted)', marginBottom: 5 }}>Description</div>
                            <input
                              className="form-control form-control-sm"
                              value={editForm.description || ''}
                              onChange={e => setEditForm({ ...editForm, description: e.target.value })}
                              style={{ fontSize: 13, width: '100%' }}
                            />
                          </div>
                          <div>
                            <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--on-muted)', marginBottom: 5 }}>What {vendorLabel(vendorCostDisplayVendor(p))} Charges Us (₹)</div>
                            <input
                              type="number"
                              className="form-control form-control-sm"
                              placeholder="0"
                              value={editForm.vendor_cost}
                              onChange={e => setEditForm({ ...editForm, vendor_cost: parseFloat(e.target.value) })}
                              style={{ fontSize: 13, width: '100%', fontWeight: 700 }}
                            />
                          </div>
                          <PriceEditControls
                            onSaveNow={() => handleSavePricing(p.id)}
                            onSchedule={() => handleSavePricing(p.id, { schedule: true })}
                            onCancelEdit={() => setEditingId(null)}
                            saving={saving}
                            scheduleDate={scheduleDate}
                            setScheduleDate={setScheduleDate}
                            isMobile
                          />
                        </div>
                      ) : (
                        <>
                          {p.description && (
                            <div style={{ fontSize: 12, color: 'var(--on-muted)', marginTop: 8 }}>{p.description}</div>
                          )}
                          <div style={{
                            display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10,
                            marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--outline)',
                          }}>
                            <div>
                              <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--on-muted)', marginBottom: 3 }}>Vendor Charges Us</div>
                              <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: '-0.01em', color: p.vendor_cost ? '#D97706' : 'var(--on-muted)' }}>₹{(p.vendor_cost ?? 0).toFixed(2)}</div>
                              {p.vendor_cost
                                ? <div style={{ fontSize: 10.5, color: 'var(--on-muted)', marginTop: 1 }}>{inr2(gstSplit(p.vendor_cost).base)} base + {inr2(gstSplit(p.vendor_cost).gst)} GST 18%</div>
                                : <div style={{ fontSize: 10.5, color: 'var(--on-muted)', marginTop: 1 }}>Not set yet</div>}
                            </div>
                            <div>
                              <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--on-muted)', marginBottom: 3 }}>We Charge Customer</div>
                              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--on-surface)' }}>₹{(p.default_credit_cost ?? 0).toFixed(2)}</div>
                            </div>
                            <div style={{ gridColumn: 'span 2' }}>
                              <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--on-muted)', marginBottom: 3 }}>Margin</div>
                              <span style={{ fontSize: 13, fontWeight: 600, color: '#059669' }}>
                                ₹{margin.toFixed(2)} · {marginPct.toFixed(1)}%
                              </span>
                            </div>
                          </div>
                          <PendingPriceBadge row={p} onCancel={handleCancelPending} />
                          <button
                            onClick={() => startEdit(p)}
                            style={{
                              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                              width: '100%', marginTop: 14, padding: '10px 0',
                              background: 'transparent', border: '1px solid var(--outline)', borderRadius: 8,
                              fontSize: 12.5, fontWeight: 600, color: 'var(--on-surface)', cursor: 'pointer',
                            }}
                          >
                            <Edit size={12} /> Edit
                          </button>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
            <DataTable
              columns={[
                { key: 'api_name', label: 'Vendor’s API', align: 'left', render: (p) => (
                  <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--on-surface)' }}>{vendorApiLabel(p)}</span>
                )},
                { key: 'description', label: 'Description', align: 'center', render: (p) => {
                  const isEditing = editingId === p.id;
                  return isEditing ? (
                    <input
                      className="form-control form-control-sm"
                      value={editForm.description}
                      onChange={e => setEditForm({...editForm, description: e.target.value})}
                      style={{ fontSize: 12 }}
                    />
                  ) : (
                    p.description || '—'
                  );
                }},
                { key: 'vendor_cost', label: 'Vendor Charges Us (₹)', align: 'center', render: (p) => {
                  const isEditing = editingId === p.id;
                  if (isEditing) {
                    return (
                      <input
                        type="number"
                        className="form-control form-control-sm"
                        placeholder="0"
                        value={editForm.vendor_cost}
                        onChange={e => setEditForm({...editForm, vendor_cost: parseFloat(e.target.value)})}
                        style={{ width: 90, fontSize: 12, fontWeight: 700 }}
                      />
                    );
                  }
                  return (
                    <>
                      <span style={{ fontWeight: 700, fontSize: 14, letterSpacing: '-0.01em', color: p.vendor_cost ? '#D97706' : 'var(--on-muted)' }}>₹{(p.vendor_cost ?? 0).toFixed(2)}</span>
                      {p.vendor_cost
                        ? <div style={{ fontSize: 10.5, color: 'var(--on-muted)', marginTop: 1 }}>{inr2(gstSplit(p.vendor_cost).base)} base + {inr2(gstSplit(p.vendor_cost).gst)} GST</div>
                        : <div style={{ fontSize: 10.5, color: 'var(--on-muted)', marginTop: 1 }}>Not set yet</div>}
                      <PendingPriceBadge row={p} onCancel={handleCancelPending} />
                    </>
                  );
                }},
                { key: 'default_credit_cost', label: 'We Charge Customer (₹)', align: 'center', render: (p) => (
                  <span style={{ fontSize: 13, color: 'var(--on-muted)' }}>₹{(p.default_credit_cost ?? 0).toFixed(2)}</span>
                )},
                { key: 'margin', label: 'Margin', align: 'center', render: (p) => {
                  const isEditing = editingId === p.id;
                  const current = isEditing ? editForm : p;
                  const margin = current.default_credit_cost - current.vendor_cost;
                  const marginPct = (margin / (current.default_credit_cost || 1)) * 100;
                  return (
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#059669', whiteSpace: 'nowrap' }}>
                      ₹{margin.toFixed(2)} · {marginPct.toFixed(1)}%
                    </span>
                  );
                }},
                { key: 'is_active', label: 'Status', align: 'center', render: (p) => (
                  <span style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4,
                    fontSize: 11, fontWeight: 700, color: p.is_active ? '#10b981' : '#f43f5e'
                  }}>
                    <div style={{ width: 6, height: 6, borderRadius: '50%', background: p.is_active ? '#10b981' : '#f43f5e' }} />
                    {p.is_active ? 'Live' : 'Disabled'}
                  </span>
                )},
                { key: 'action', label: 'Action', align: 'center', render: (p) => {
                  const isEditing = editingId === p.id;
                  return isEditing ? (
                    <PriceEditControls
                      onSaveNow={() => handleSavePricing(p.id)}
                      onSchedule={() => handleSavePricing(p.id, { schedule: true })}
                      onCancelEdit={() => setEditingId(null)}
                      saving={saving}
                      scheduleDate={scheduleDate}
                      setScheduleDate={setScheduleDate}
                    />
                  ) : (
                    <button
                      className="btn btn-outline btn-xs"
                      onClick={() => startEdit(p)}
                      style={{ fontSize: 11 }}
                    >
                      Edit
                    </button>
                  );
                }},
              ]}
              data={rows}
              rowKey="id"
              isMobile={isMobile}
              hoverRows={true}
            />
            )}
          </div>
        ))}
        {vendorCostGroups.length === 0 && (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--on-muted)', fontSize: 13 }}>No vendor-billed APIs match this search.</div>
        )}
        </>
        )}

        {tab === 'discounts' && (
      /* ─── Volume Package Discounts ───
          Brought in line with the rest of the page: sharp borders instead of
          rounded (`radius: 8` -> 0), theme tokens instead of hardcoded
          isDark-ternary hex, and a stacked mobile layout for each slab
          instead of forcing a 4-column grid into a phone width — the same
          reasoning behind every other card conversion on this page. Each
          slab row previously used `<td>` elements as generic containers
          outside any `<table>`, which is invalid markup that happened to
          render via the browser's default table-cell styling colliding with
          the parent's `display: grid`; replaced with plain `<div>`s. */
      <div style={{ padding: isMobile ? '10px 12px' : '16px 20px', background: 'var(--bg)', flexShrink: 0 }}>
        <div style={{
          padding: '0 2px 12px', borderBottom: '1px solid var(--outline)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 10,
          marginBottom: isMobile ? 12 : 18,
        }}>
          <div>
            <h3 style={{ fontSize: isMobile ? 15 : 16, fontWeight: 600, margin: 0, color: 'var(--on-surface)', letterSpacing: '-0.01em' }}>Volume Package Discounts</h3>
            <p style={{ fontSize: isMobile ? 10 : 11, color: 'var(--on-muted)', margin: '4px 0 0 0' }}>Bonus wallet credits when Sourcing Partner top-up crosses threshold</p>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              className="btn btn-ghost btn-sm"
              style={{ border: '1px solid var(--outline)', borderRadius: 8, fontSize: 12, color: 'var(--on-surface)' }}
              onClick={handleAddSlab}
            >
              <Plus size={14} /> Add slab
            </button>
            <button
              className="btn btn-primary btn-sm"
              onClick={handleSaveDiscounts}
              disabled={saving}
              style={{ borderRadius: 8, fontSize: 12 }}
            >
              <Save size={14} /> Save
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gap: isMobile ? 8 : 12 }}>
            {discounts.map(d => (
                isMobile ? (
                  <div key={d.id} style={{
                    display: 'flex', flexDirection: 'column', gap: 10,
                    padding: 14, background: 'var(--bg-surface)', border: '1px solid var(--outline)', borderRadius: 10,
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ color: 'var(--on-muted)', fontSize: 11 }}>₹</span>
                      <input
                        type="number"
                        className="form-control"
                        value={d.min_topup_amount}
                        onChange={e => handleSlabChange(d.id, 'min_topup_amount', parseFloat(e.target.value) || 0)}
                        style={{ flex: 1, fontWeight: 600, fontSize: 13 }}
                      />
                      <span style={{ fontSize: 10, color: 'var(--on-muted)', whiteSpace: 'nowrap' }}>and above</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input
                        type="number"
                        className="form-control"
                        value={d.bonus_percentage}
                        onChange={e => handleSlabChange(d.id, 'bonus_percentage', parseFloat(e.target.value) || 0)}
                        style={{ width: 60, textAlign: 'center', fontWeight: 700, fontSize: 13 }}
                      />
                      <span style={{ fontWeight: 600, color: 'var(--on-surface)', fontSize: 13 }}>% bonus</span>
                      <button
                        className="btn btn-ghost btn-icon"
                        style={{ marginLeft: 'auto', color: 'var(--error)' }}
                        onClick={() => handleRemoveSlab(d.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--on-muted)', paddingTop: 6, borderTop: '1px solid var(--outline)' }}>
                      Top up ₹{Number(d.min_topup_amount).toLocaleString()} → get ₹{Number(d.min_topup_amount * d.bonus_percentage / 100).toLocaleString()} bonus
                    </div>
                  </div>
                ) : (
                <div key={d.id} style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr 1fr auto',
                  gap: 12,
                  padding: '14px 16px',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--outline)',
                  borderRadius: 10,
                  alignItems: 'center'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ color: 'var(--on-muted)', fontSize: 12 }}>₹</span>
                        <input
                          type="number"
                          className="form-control"
                          value={d.min_topup_amount}
                          onChange={e => handleSlabChange(d.id, 'min_topup_amount', parseFloat(e.target.value) || 0)}
                          style={{ width: 120, fontWeight: 600, fontSize: 13 }}
                        />
                        <span style={{ fontSize: 11, color: 'var(--on-muted)' }}>and above</span>
                    </div>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <input
                              type="number"
                              className="form-control"
                              value={d.bonus_percentage}
                              onChange={e => handleSlabChange(d.id, 'bonus_percentage', parseFloat(e.target.value) || 0)}
                              style={{ width: 60, textAlign: 'center', fontWeight: 700, fontSize: 13 }}
                            />
                            <span style={{ fontWeight: 600, color: 'var(--on-surface)', fontSize: 13 }}>%</span>
                        </div>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--on-muted)' }}>
                        Top up ₹{Number(d.min_topup_amount).toLocaleString()} → get ₹{Number(d.min_topup_amount * d.bonus_percentage / 100).toLocaleString()} bonus
                    </div>
                    <div style={{ textAlign: 'right' }}>
                        <button className="btn btn-ghost btn-icon" style={{ color: 'var(--error)' }} onClick={() => handleRemoveSlab(d.id)}>
                            <Trash2 size={14} />
                        </button>
                    </div>
                </div>
                )
            ))}
        </div>
        <div style={{ padding: isMobile ? '12px 14px' : '12px 16px', background: 'var(--bg-elevated)', borderRadius: 10, marginTop: isMobile ? 12 : 18, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Info size={14} color="var(--info)" style={{ flexShrink: 0 }} />
            <p style={{ fontSize: isMobile ? 11 : 11.5, color: 'var(--on-muted)', margin: 0 }}>Discounts are added as bonus credits at top-up — they apply to wallet recharges, not individual API calls.</p>
        </div>
      </div>
        )}

        {tab === 'workspace' && (
      <>
      {/* ─── Virtual Workspace — Free Until ───
          Platform-wide "free for now" window. While set to a future date,
          subscribing never creates a real charge (see
          virtualWorkspaceSubscription.service.js#subscribe) and every
          in-flight subscription gets pulled forward to match whenever this
          is changed — see updateVirtualWorkspaceConfig's batch extend. */}
      <div style={{ padding: isMobile ? '10px 12px' : '16px 20px', background: 'var(--bg)', flexShrink: 0 }}>
        <div style={{
          padding: '0 2px 12px', borderBottom: '1px solid var(--outline)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 10,
          marginBottom: isMobile ? 12 : 18,
        }}>
          <div>
            <h3 style={{ fontSize: isMobile ? 15 : 16, fontWeight: 600, margin: 0, color: 'var(--on-surface)', letterSpacing: '-0.01em' }}>Virtual Workspace — Free Until</h3>
            <p style={{ fontSize: isMobile ? 10 : 11, color: 'var(--on-muted)', margin: '4px 0 0 0' }}>
              No tenant is charged before this date — clear it to make billing apply immediately for new/renewing subscriptions
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <input type="date" className="form-control" value={freeUntil} onChange={(e) => setFreeUntil(e.target.value)} style={{ maxWidth: 180, borderRadius: 8 }} />
          <button className="btn btn-primary btn-sm" onClick={handleSaveFreeUntil} disabled={savingFreeUntil} style={{ borderRadius: 8 }}>
            <Save size={14} /> {savingFreeUntil ? 'Saving…' : 'Save'}
          </button>
          {freeUntil && (
            <button className="btn btn-ghost btn-sm" onClick={() => setFreeUntil('')} style={{ borderRadius: 8 }}>Clear</button>
          )}
        </div>
      </div>

      {/* ─── Virtual Workspace — Free Tabs ───
          Which nav items a DSA-role user still sees when their tenant's
          Virtual Workspace isn't active (per-tenant toggle lives on
          TenantsListPage.jsx) — everything unchecked here disappears from
          their sidebar. Same header/save pattern as Volume Package
          Discounts above. */}
      <div style={{ padding: isMobile ? '10px 12px' : '16px 20px', background: 'var(--bg)', flexShrink: 0 }}>
        <div style={{
          padding: '0 2px 12px', borderBottom: '1px solid var(--outline)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 10,
          marginBottom: isMobile ? 12 : 18,
        }}>
          <div>
            <h3 style={{ fontSize: isMobile ? 15 : 16, fontWeight: 600, margin: 0, color: 'var(--on-surface)', letterSpacing: '-0.01em' }}>Virtual Workspace — Free Tabs</h3>
            <p style={{ fontSize: isMobile ? 10 : 11, color: 'var(--on-muted)', margin: '4px 0 0 0' }}>Sidebar tabs a Sourcing Partner still sees before subscribing — everything else here is unchecked = locked</p>
          </div>
          <button
            className="btn btn-primary btn-sm"
            onClick={handleSaveFreeTabs}
            disabled={savingFreeTabs}
            style={{ borderRadius: 8, fontSize: 12 }}
          >
            <Save size={14} /> Save
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
          {GATABLE_NAV_ITEMS.map((item) => {
            const checked = freeNavItemIds.includes(item.id);
            return (
              <label
                key={item.id}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '12px 14px', background: 'var(--bg-surface)', border: '1px solid var(--outline)',
                  borderRadius: 10, cursor: 'pointer', fontSize: 13, fontWeight: 500, color: 'var(--on-surface)',
                }}
              >
                <input type="checkbox" checked={checked} onChange={() => toggleFreeNavItem(item.id)} />
                {item.label}
              </label>
            );
          })}
        </div>
      </div>
      </>
        )}
      </div>
    </div>
  );
};

export default SuperadminPricingPage;
