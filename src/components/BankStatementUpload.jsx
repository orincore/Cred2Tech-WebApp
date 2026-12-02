import React, { useState, useEffect } from 'react';
import { toast } from 'react-hot-toast';
import { AlertCircle, UploadCloud, Plus, X, Download, Trash2 } from 'lucide-react';
import PullStatusTracker from './ui/PullStatusTracker';
import Skeleton from './ui/Skeleton';
import FileLimitModal from './ui/FileLimitModal';
import api from '../api/axiosInstance';
import { downloadDocument } from '../api/documentHelper';
import { useCasePullStatus, selectPullForApplicant, usePhaseTransition } from '../hooks/useCasePullStatus';

import { IS_DEV_BUILD } from '../utils/devBuild';
import PriceTag from './PriceTag';
import StorageFullNotice from './storage/StorageFullNotice';
import useStorageGate from '../hooks/useStorageGate';
// Dev-only visibility into Signzy's statementanalysis/retrieve-work-order and
// download-report entitlement gap (confirmed broken on both preprod — bad
// credentials — and production — 403 not entitled — 2026-09-02). Never shown
// in a real production build; exists so the raw provider error is visible
// on-screen for a Signzy support escalation instead of only in server logs.
// Same pattern as EsrPage.jsx's IS_DEV_BUILD — import.meta.env.DEV alone
// misses the deployed dev server (still a production Vite build).

// Rounded off for the preview grid — these are summary figures, not inputs
// (ESR pulls the unrounded values directly from the backend), so the
// paise-level decimals just added noise to a quick-glance amount.
const formatInr = (n) => n != null ? `₹${Math.round(Number(n)).toLocaleString('en-IN')}` : '—';

// Client-side-only cap, tighter than Signzy's own per-file limit on the
// bank-analyze API (20MB) and the platform's pipe (50MB — nginx
// client_max_body_size, app.js's JSON limit) — enforced here so an oversized
// file is rejected instantly with clear next-step guidance instead of
// round-tripping to the server first. Deliberately set below what the
// backend/vendor would actually accept; this is a product choice, not a
// reflection of either of their real caps. Raised 5→10MB per product
// decision 2026-10-08 — keep in sync with backend's
// MAX_STATEMENT_FILE_BYTES (src/utils/statementFileLimits.js).
const MAX_STATEMENT_FILE_MB = 10;
const formatFileSize = (bytes) => bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const BankStatementUpload = ({ caseId, customerId, applicantId, applicantType, applicantName, walletBalance, analyzeCost, analyzeCostActual = null, existingStatus, onComplete, mode, disabled = false }) => {
    // MSME self-service borrowers don't see wallet-credit costs (DSA concept)
    const isMsme = mode === 'MSME_SELF_SERVICE';
    const [isMobile, setIsMobile] = useState(window.innerWidth <= 640);
    useEffect(() => {
        const onResize = () => setIsMobile(window.innerWidth <= 640);
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    // Escape hatch for the `existingStatus === undefined` skeleton below: the
    // comment on that guard assumes the parent always hands this component a
    // resolved prop (never undefined) by the time it mounts, but a case
    // reached by switching tabs client-side (ITR -> Bank, no full page load)
    // never gets a second chance to re-derive it if that assumption is ever
    // wrong for any reason — there's nothing else that flips it away from
    // undefined, so the skeleton would otherwise sit there until the user
    // manually refreshes the page. This caps that wait instead of trusting
    // it never happens.
    const [skeletonTimedOut, setSkeletonTimedOut] = useState(false);
    useEffect(() => {
        if (existingStatus !== undefined) return;
        const timer = setTimeout(() => setSkeletonTimedOut(true), 4000);
        return () => clearTimeout(timer);
    }, [existingStatus]);

    // Live server-pushed status for this case (see hooks/useCasePullStatus).
    // The server now owns the whole "analysing → generating report files →
    // ready" loop, including the retry that used to run here as AWAITING_LINKS,
    // so it keeps advancing while the user is elsewhere in the wizard.
    const { snapshot, refresh } = useCasePullStatus(caseId);
    const livePull = selectPullForApplicant(snapshot, 'bank', applicantId);

    // Local mirror, authoritative only until the first snapshot arrives.
    const [localStatus, setLocalStatus] = useState(existingStatus?.status || 'INITIATED');
    const [localReportId, setLocalReportId] = useState(existingStatus?.report_id || null);
    // documentIds: our internal stored file IDs — used for secure serving via /api/documents/:id
    const [localDocumentIds, setLocalDocumentIds] = useState({
        excel: existingStatus?.bank_excel_document_id || null,
        json: existingStatus?.bank_json_document_id || null,
    });
    // sourceUrls: vendor URLs kept as audit fallback only for pre-existing records
    const [localSourceUrls, setLocalSourceUrls] = useState({
        excel: existingStatus?.report_excel_url || null,
        json: existingStatus?.report_json_url || null,
    });
    // Preview figures — same idea as GstAnalyticsForm's turnover_preview, but
    // sourced from `existingStatus` only (case.service.js#getCaseById), not
    // the realtime socket snapshot: unlike GST's turnover (backed by a
    // pre-parsed FY summary table, cheap to look up on every tick),
    // avg_monthly_credit/total_credits only exist by parsing the raw vendor
    // JSON, which casePullSnapshot.service.js deliberately never selects on
    // every socket tick (see its own BANK_SELECT comment on why). These are
    // static once a pull completes, so a snapshot-per-poll isn't needed —
    // one read at page load is enough.
    const [localPreview, setLocalPreview] = useState({
        avg_bank_balance_latest_year: existingStatus?.avg_bank_balance_latest_year ?? null,
        avg_bank_balance_previous_year: existingStatus?.avg_bank_balance_previous_year ?? null,
        financial_year_latest: existingStatus?.financial_year_latest ?? null,
        financial_year_previous: existingStatus?.financial_year_previous ?? null,
        avg_monthly_credit: existingStatus?.avg_monthly_credit ?? null,
        total_credits: existingStatus?.total_credits ?? null,
    });

    const status = livePull?.status || localStatus;
    const reportId = livePull?.report_id || localReportId;
    const documentIds = livePull
        ? { excel: livePull.bank_excel_document_id || null, json: livePull.bank_json_document_id || null }
        : localDocumentIds;
    const sourceUrls = livePull
        ? { excel: livePull.report_excel_url || null, json: livePull.report_json_url || null }
        : localSourceUrls;
    // Live balance figures on top of localPreview (2026-09-11) — previously
    // the FY-balance preview only ever came from `existingStatus`, read once
    // at mount, so it sat blank until a full page reload re-fetched the
    // case: the pull would finish, `status` would flip to COMPLETED live via
    // the socket (correctly showing "Bank statement analysed"/Excel/Delete),
    // but the balance grid right below it stayed hidden because
    // `localPreview` itself was never touched again. The server now pushes
    // these same four fields live (casePullSnapshot.service.js's
    // `balance_preview`, cheap plain columns — see its own comment);
    // avg_monthly_credit/total_credits aren't part of that push (they need
    // the full raw vendor JSON parsed, not a cheap column read), so those
    // two still only ever come from localPreview/existingStatus.
    const preview = { ...localPreview, ...(livePull?.balance_preview || {}) };
    const phase = livePull?.phase
        || (localStatus === 'COMPLETED' ? 'COMPLETED'
            : localStatus === 'FAILED' ? 'FAILED'
                : ['ANALYZING', 'PRE_ANALYZING'].includes(localStatus) ? 'PROCESSING' : 'NOT_STARTED');
    const phaseLabel = livePull?.label || '';
    const progress = livePull?.progress ?? 0;

    // existingStatus can legitimately arrive/update after this component's
    // first render (derived from the parent case's own async load) —
    // useState's initial value only applies once, so a late-arriving prop
    // would otherwise leave this stuck showing "not started" until a full page
    // reload re-mounts everything fresh. Only adopt it while nothing has
    // happened client-side yet, so it can never clobber in-progress local
    // state with a stale snapshot.
    useEffect(() => {
        if (!existingStatus || localReportId) return;
        setLocalStatus(existingStatus.status || 'INITIATED');
        setLocalReportId(existingStatus.report_id || null);
        setLocalDocumentIds({
            excel: existingStatus.bank_excel_document_id || null,
            json: existingStatus.bank_json_document_id || null,
        });
        setLocalSourceUrls({
            excel: existingStatus.report_excel_url || null,
            json: existingStatus.report_json_url || null,
        });
        setLocalPreview({
            avg_bank_balance_latest_year: existingStatus.avg_bank_balance_latest_year ?? null,
            avg_bank_balance_previous_year: existingStatus.avg_bank_balance_previous_year ?? null,
            financial_year_latest: existingStatus.financial_year_latest ?? null,
            financial_year_previous: existingStatus.financial_year_previous ?? null,
            avg_monthly_credit: existingStatus.avg_monthly_credit ?? null,
            total_credits: existingStatus.total_credits ?? null,
        });
    }, [existingStatus, localReportId]);

    usePhaseTransition(livePull ? phase : null, {
        COMPLETED: () => toast.success('Bank analysis completed.'),
        // Prefer the real vendor reason (e.g. "File exceeds max limit of 80
        // pages allowed in Custom Plan") when the server has one — it's the
        // difference between a dead end and the user knowing exactly what to
        // fix and re-upload.
        FAILED: () => toast.error(
            livePull?.provider_message ? `Bank statement analysis failed: ${livePull.provider_message}` : 'Bank statement analysis failed at provider',
            { duration: 8000 }
        ),
    });

    const notifiedRef = React.useRef(false);
    useEffect(() => {
        if (phase !== 'COMPLETED' || notifiedRef.current) return;
        notifiedRef.current = true;
        onComplete && onComplete('COMPLETED', documentIds);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [phase]);

    // Store physical file data
    const [files, setFiles] = useState([{ fileName: '', fileBase64: '', password: '', fileSize: null, pages: null }]);
    const [loading, setLoading] = useState(false);
    const storageGate = useStorageGate();
    // Index of the file row currently being validated server-side — between
    // picking a file and it either sticking or getting rejected.
    const [validatingIndex, setValidatingIndex] = useState(null);
    // A rejected file (over the 5MB per-file limit) gets a blocking popup
    // with the fix, not a toast — there's no room in a toast to actually
    // walk someone through splitting and re-adding the statement.
    const [fileLimitModal, setFileLimitModal] = useState({ open: false, fileName: '', reasonDetail: '' });

    // UI state
    const [isUploadOpen, setIsUploadOpen] = useState(false);
    const [deleting, setDeleting] = useState(false);
    // Dev-only — raw Signzy error from the last failed retrieve-work-order/
    // download-report call, kept on screen (not just a transient toast) for
    // a Signzy support escalation. See IS_DEV_BUILD above.
    const [providerError, setProviderError] = useState(null);
    // Per-bank-account charge breakdown returned by /bank/analyze — kept after
    // the upload panel closes so the DSA can see exactly what was billed.
    const [billing, setBilling] = useState(null);

    const handleFileChange = (index, field, value) => {
        const newFiles = [...files];
        newFiles[index][field] = value;
        setFiles(newFiles);
    };

    const handleFileUpload = (index, e) => {
        const file = e.target.files[0];
        if (!file) return;

        // Compare against the size rounded to 1 decimal MB — the same
        // rounding formatFileSize uses for the rejection message below.
        // Without this, a file of e.g. 5,250,000 bytes fails a raw-byte
        // check against MAX_STATEMENT_FILE_BYTES (5,242,880) yet its own
        // rejection toast, built from that same rounded display value,
        // reads "is 5.0 MB — over the 5MB-per-file limit" — a
        // self-contradiction that looks exactly like "it's under 5MB but
        // still errors". Rounding first keeps the check and the message
        // it produces in agreement at the boundary.
        const roundedFileMB = Math.round((file.size / (1024 * 1024)) * 10) / 10;
        if (roundedFileMB > MAX_STATEMENT_FILE_MB) {
            // Reject before ever reading the file — no point base64-encoding
            // a file we already know Signzy will refuse. Clears whatever was
            // in this slot before (so a stale "Attached" checkmark from a
            // prior valid selection can't linger) and resets the input so
            // re-picking the SAME oversized file fires onChange again.
            e.target.value = '';
            const newFiles = [...files];
            newFiles[index] = { ...newFiles[index], fileName: '', fileBase64: '', fileSize: null, pages: null };
            setFiles(newFiles);
            setFileLimitModal({
                open: true,
                fileName: file.name,
                reasonDetail: `it's ${formatFileSize(file.size)}, over the ${MAX_STATEMENT_FILE_MB}MB-per-file limit`,
            });
            return;
        }

        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = async () => {
            const base64Data = reader.result.split(',')[1];

            // Server-side validation (file size; page count for PDFs is
            // returned for display only, no limit enforced on it) — runs
            // after the free client-side size check above, before this file
            // is allowed to stick, so a rejected file gets the same instant,
            // actionable rejection as an oversized one instead of only
            // failing minutes later once actually submitted to Signzy.
            setValidatingIndex(index);
            try {
                const res = await api.post('/external/bank/validate-file', {
                    fileBase64: base64Data,
                    fileName: file.name,
                    password: files[index]?.password || undefined,
                });
                if (!res.data.valid) {
                    e.target.value = '';
                    const newFiles = [...files];
                    newFiles[index] = { ...newFiles[index], fileName: '', fileBase64: '', fileSize: null, pages: null };
                    setFiles(newFiles);
                    setFileLimitModal({ open: true, fileName: file.name, reasonDetail: res.data.detail || res.data.reason });
                    return;
                }
                const newFiles = [...files];
                newFiles[index] = { ...newFiles[index], fileName: file.name, fileBase64: base64Data, fileSize: file.size, pages: res.data.pages ?? null };
                setFiles(newFiles);
            } catch (err) {
                // The check itself failing (network blip, etc.) shouldn't
                // block a legitimate upload — Signzy remains the final
                // authority on whether the file is usable either way.
                const newFiles = [...files];
                newFiles[index] = { ...newFiles[index], fileName: file.name, fileBase64: base64Data, fileSize: file.size, pages: null };
                setFiles(newFiles);
            } finally {
                setValidatingIndex(null);
            }
        };
    };

    const addFile = () => setFiles([...files, { fileName: '', fileBase64: '', password: '', fileSize: null, pages: null }]);
    const removeFile = (index) => setFiles(files.filter((_, i) => i !== index));

    const handleAnalyze = async () => {
        const validFiles = files.filter(f => f.fileName && f.fileBase64);
        if (validFiles.length === 0) {
            return toast.error("Please select a physical PDF or Excel file to upload.");
        }

        // No combined-size cap here by design — each file is already checked
        // against MAX_STATEMENT_FILE_MB above, and that per-file limit alone
        // is what governs regardless of how many files are added together.
        setLoading(true);
        try {
            const payload = {
                customer_id: customerId,
                case_id: caseId,
                applicant_id: applicantId,
                files: validFiles
            };

            const res = await api.post(`/external/bank/analyze`, payload);
            const data = res.data;

            toast.success(data.billing && data.billing.units > 1
                ? `Bank Analysis Scheduled — ${data.billing.units} bank accounts`
                : "Bank Analysis Successfully Scheduled");
            setBilling(data.billing || null);
            setLocalReportId(data.bankRequest.report_id);
            setLocalStatus('ANALYZING');
            setIsUploadOpen(false); // Close the inline drop-down securely
            // Collapse the wait for the next server tick.
            refresh();
        } catch (error) {
            // The per-file pre-check above makes a real 413 unlikely from a
            // single file, but with no combined-size cap, several files
            // added together can still hit the platform's own pipe limit
            // (nginx client_max_body_size / app.js's JSON limit) — surface
            // something actionable instead of axios's raw "Network Error"
            // (which is what a 413/oversized-body rejection looks like from
            // here — no JSON body to read a message out of).
            const providerMessage = error.response?.data?.error || '';
            if (error.response?.status === 413 || (!error.response && /network/i.test(error.message || ''))) {
                toast.error(
                    'The upload was rejected as too large. Split the statement into smaller parts '
                    + `(under ${MAX_STATEMENT_FILE_MB}MB each) and add each part separately.`,
                    { duration: 8000 }
                );
            } else if (/name match failed/i.test(providerMessage)) {
                // Signzy validates that every file in one submission belongs
                // to the same account holder before it'll produce a single
                // consolidated report — a mismatch here means two different
                // people's statements were added as parts of the same pull.
                toast.error(
                    `${providerMessage} — every file added to one submission must be a statement for the same account holder. `
                    + `Remove the mismatched file and submit it as a separate pull instead.`,
                    { duration: 9000 }
                );
            } else {
                toast.error(providerMessage || error.message);
            }
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async () => {
        if (!reportId) return;
        if (!window.confirm('Delete this bank statement analysis and remove its stored files? This cannot be undone. Shared copies may be retained. You can upload a fresh one afterwards.')) return;
        setDeleting(true);
        try {
            await api.post('/external/bank/delete', { report_id: reportId });
            toast.success('Bank statement deleted');
            setLocalStatus('INITIATED');
            setLocalReportId(null);
            setLocalDocumentIds({ excel: null, json: null });
            setLocalSourceUrls({ excel: null, json: null });
            notifiedRef.current = false;
            refresh();
        } catch (error) {
            toast.error(error.response?.data?.error || 'Failed to delete bank statement');
        } finally {
            setDeleting(false);
        }
    };

    // Manual escape hatch for the ANALYZING phase itself (2026-09-11) —
    // distinct from fetchDownloads below, which only covers the later

    // Manual escape hatch only. The provider can take minutes to finish
    // generating the report files after analysis itself completes; the server's
    // per-case supervisor now retries that automatically (and keeps retrying
    // while the user is on a different step), so this is no longer on a timer
    // here — it just lets someone force an immediate attempt.
    const fetchDownloads = async () => {
        try {
            const res = await api.post(`/external/bank/download`, { report_id: reportId });
            const data = res.data;

            if (res.status === 202 || data.success === false) {
                // Still generating — the server keeps retrying; nothing to do.
                return;
            }

            setProviderError(null);
            setLocalDocumentIds(data.documentIds || { excel: null, json: null });
            setLocalSourceUrls(data.sourceUrls || { excel: null, json: null });
            setLocalStatus('COMPLETED');
            refresh();
        } catch (error) {
            toast.error(error.response?.data?.error || error.message);
            if (IS_DEV_BUILD) {
                setProviderError({
                    endpoint: 'POST /external/bank/download → Signzy statementanalysis/retrieve-work-order + download-report',
                    status: error.response?.status,
                    message: error.response?.data?.error || error.message,
                });
            }
        }
    };

    const roleLabel = applicantType === 'PRIMARY' ? 'Primary Borrower' : 'Co-Applicant';

    // `existingStatus` is a synchronous prop (the parent wizard already
    // awaited the case load before this ever mounts) — this is true on the
    // very first render in the normal case, no artificial delay. Guards the
    // rare tick where it genuinely hasn't arrived yet, showing a skeleton
    // instead of a default "Upload PDF" state that would otherwise flash
    // before snapping to the real one. Falls through to the real UI (as
    // "not started") after skeletonTimedOut regardless — see that state's
    // own comment.
    if (existingStatus === undefined && !skeletonTimedOut) {
        return (
            <div style={{ border: '1px solid var(--border)', borderRadius: 0, overflow: 'hidden', padding: isMobile ? '14px 16px' : '16px 24px' }}>
                <Skeleton width={140} height={13} style={{ marginBottom: 6 }} />
                <Skeleton width={90} height={11} />
            </div>
        );
    }

    // RENDER HORIZONTAL ROW
    return (
        <>
        <div style={{ backgroundColor: 'var(--bg-base)', border: '1px solid var(--warning)', borderRadius: 0, overflow: 'hidden' }}>
            {status !== 'COMPLETED' && (
                <StorageFullNotice gate={storageGate} service="bank statement analysis" style={{ margin: isMobile ? '12px 16px 0' : '16px 24px 0' }} />
            )}
            {/* Summary Row */}
            <div className="bank-summary" style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'minmax(200px, 1fr) minmax(200px, 2fr) auto', gap: isMobile ? 10 : 16, alignItems: 'center', padding: isMobile ? '14px 16px' : '16px 24px', backgroundColor: 'var(--bg-base)' }}>
                {/* Left: Name and Type */}
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>{applicantName}</span>
                    <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{roleLabel}</span>
                </div>

                

                {/* Right: Actions */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, justifyContent: isMobile ? 'flex-start' : 'flex-end', flexWrap: 'wrap' }}>

                    {/* Live status — pushed from the server, animated while work is in flight */}
                    <PullStatusTracker phase={phase} label={phaseLabel} progress={progress} />

                    {/* Action Buttons */}
                    {status === 'COMPLETED' ? (
                        <div style={{ display: 'flex', gap: 8 }}>
                            {/* Prefer internal document IDs; fall back to source URL for legacy records */}
                            {(documentIds.excel || sourceUrls.excel) && (
                                documentIds.excel ? (
                                    <button
                                        type="button"
                                        className="btn btn-secondary btn-sm"
                                        style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '0 10px' }}
                                        onClick={() => downloadDocument(documentIds.excel, 'bank_statement.xlsx').catch(e => toast.error(e.message))}
                                    >
                                        <Download size={14} /> Excel
                                    </button>
                                ) : (
                                    <a href={sourceUrls.excel} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm" style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '0 10px' }}>
                                        <Download size={14} /> Excel
                                    </a>
                                )
                            )}
                            {/* The provider is still generating the files. The server
                                retries on its own — this only forces an early attempt. */}
                            {(!documentIds.excel && !documentIds.json && !sourceUrls.excel && !sourceUrls.json) && (
                                <button type="button" className="btn btn-ghost btn-sm" onClick={fetchDownloads}>
                                    Check now
                                </button>
                            )}
                            <button type="button" className="btn btn-danger btn-sm" onClick={handleDelete} disabled={deleting}
                                style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                <Trash2 size={14} /> {deleting ? 'Deleting…' : 'Delete'}
                            </button>
                        </div>
                    ) : ['ANALYZING', 'PRE_ANALYZING'].includes(status) ? (
                        <div style={{ display: 'flex', gap: 8 }}>
                            {/* Resets this request back to INITIATED so the panel
                                returns to the normal upload flow. Re-uses the same
                                handleDelete the COMPLETED state already exposes;
                                nothing bank-specific is lost by resetting since a
                                stuck ANALYZING request never had any data ingested
                                in the first place. */}
                            <button type="button" className="btn btn-ghost btn-sm" onClick={handleDelete} disabled={deleting}
                                style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                <Trash2 size={14} /> {deleting ? 'Resetting…' : 'Reset & re-upload'}
                            </button>
                        </div>
                    ) : (
                        <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => setIsUploadOpen(!isUploadOpen)}
                            disabled={disabled || storageGate.blocked}
                            title={disabled ? 'Live bank statement analysis is disabled for this test/injected case.' : undefined}
                        >
                            {isMsme ? 'Upload PDF' : <PriceTag label="Upload PDF (per bank)" actual={analyzeCostActual} discounted={analyzeCost} />}
                        </button>
                    )}
                </div>
            </div>

            {/* Turnover-preview-style summary — same idea and layout as
                GstAnalyticsForm's own preview grid, so GST and Bank read as
                one consistent design instead of GST alone having a preview.
                `preview` prefers the live socket push (see its own comment
                above) so this appears the instant the pull completes, not
                only after a page reload. */}
            {status === 'COMPLETED' && (preview.avg_bank_balance_latest_year != null || preview.total_credits != null) && (
                <div style={{
                    display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 14,
                    padding: isMobile ? '14px 16px' : '16px 24px', borderTop: '1px solid var(--border)',
                }}>
                    <div>
                        <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Daily Average Balance</div>
                        <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)', marginTop: 2 }}>{formatInr(preview.avg_bank_balance_latest_year)}</div>
                        <div style={{ fontSize: 10, color: 'var(--text-tertiary)', marginTop: 1 }}>{preview.financial_year_latest || '—'}</div>
                    </div>
                    <div>
                        <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Last 12 Months Bank Credit</div>
                        <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)', marginTop: 2 }}>{formatInr(preview.total_credits)}</div>
                    </div>
                </div>
            )}

            {/* Dev-only diagnostic — Signzy retrieve-work-order/download-report
                entitlement gap, kept visible (not just a toast) for a vendor
                escalation. Never renders in a production build. */}
            {IS_DEV_BUILD && providerError && (
                <div style={{ margin: '0 16px 16px', padding: 12, borderRadius: 0, background: 'var(--error-bg)', color: 'var(--error)', fontSize: 12, fontFamily: 'monospace', border: '1px dashed var(--error)' }}>
                    <div style={{ fontWeight: 700, marginBottom: 4 }}>
                        [DEV ONLY] Signzy provider call failed (manual "Check now"){providerError.status ? ` — HTTP ${providerError.status}` : ''}
                    </div>
                    <div>{providerError.endpoint}</div>
                    <div style={{ marginTop: 4 }}>{providerError.message}</div>
                </div>
            )}

            {!isMsme && billing && billing.accounts?.length > 0 && (
                <div style={{ padding: isMobile ? '14px 16px' : '16px 24px', borderTop: '1px solid var(--border)', fontSize: 13 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>
                        Charge breakdown — per bank account
                    </div>
                    {billing.accounts.map((a, i) => (
                        <div key={`${a.ifscCode}-${a.accountNumber}-${i}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '4px 0', color: 'var(--text-primary)' }}>
                            <span>{a.bankName || 'Bank'} · A/c ••••{String(a.accountNumber || '').slice(-4)}{a.ifscCode ? ` · ${a.ifscCode}` : ''}</span>
                            {billing.perUnit != null && <span style={{ fontWeight: 700 }}>{billing.perUnit} credits</span>}
                        </div>
                    ))}
                    {billing.failedFiles?.length > 0 && (
                        <div style={{ color: 'var(--text-tertiary)', marginTop: 6 }}>
                            Not charged — couldn't be read: {billing.failedFiles.map(f => f.fileName || 'file').join(', ')}
                        </div>
                    )}
                    {billing.totalCredits != null && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border)', fontWeight: 800 }}>
                            <span>Total ({billing.units} {billing.units === 1 ? 'account' : 'accounts'})</span>
                            <span>{billing.totalCredits} credits</span>
                        </div>
                    )}
                </div>
            )}

            {/* Expando File UI (Only visible when isUploadOpen is true) */}
            {isUploadOpen && (
                <div style={{ padding: '24px', backgroundColor: 'var(--bg-elevated)', borderTop: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                        <UploadCloud size={18} color="var(--text-tertiary)" />
                        <span style={{ fontWeight: 600, fontSize: 14 }}>Upload Statements Securely</span>
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 16, lineHeight: 1.5 }}>
                        Each file must be under <span style={{ color: 'var(--warning)' }}>{MAX_STATEMENT_FILE_MB}MB</span>. If your statement is larger, split it
                        into smaller parts (e.g. one file per half-year) and add each part below with
                        "Add Another File" — we'll combine them into one full year's analysis.
                    </div>

                    {!isMsme && (
                        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-tertiary)', marginBottom: 16, lineHeight: 1.5 }}>
                            Charged once per bank account — several files from the same account cost one analysis.
                            Files that can't be read are not charged.
                        </div>
                    )}

                    {!isMsme && walletBalance < analyzeCost && (
                        <div style={{ padding: 12, borderRadius: 0, background: 'var(--error-bg)', color: 'var(--error)', fontSize: 13, display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, marginBottom: 16 }}>
                            <AlertCircle size={16} /> Insufficient credits. Wallet has {walletBalance}, needs {analyzeCost}.
                        </div>
                    )}

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {files.map((file, index) => (
                            <div key={index} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', background: 'var(--bg-base)', padding: 16, borderRadius: 0, border: '1px solid var(--border)' }}>
                                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                        <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>
                                            Select Bank Statement <span style={{ fontWeight: 700, color: 'var(--warning)' }}>(Max {MAX_STATEMENT_FILE_MB}MB)</span>
                                        </label>
                                        <input
                                            type="file"
                                            accept=".pdf,.xlsx,.xls"
                                            className="form-control"
                                            title={`Max file size: ${MAX_STATEMENT_FILE_MB}MB`}
                                            disabled={validatingIndex === index}
                                            onChange={e => handleFileUpload(index, e)}
                                            style={{ backgroundColor: 'var(--bg-elevated)', border: '1px dashed var(--border-strong)', padding: '10px' }}
                                        />
                                        {validatingIndex === index && (
                                            <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 4 }}>
                                                Checking file size and page count…
                                            </div>
                                        )}
                                        {file.fileName && (
                                            <div style={{ fontSize: 12, color: 'var(--success)', marginTop: 4 }}>
                                                ✓ Attached: {file.fileName}{file.fileSize != null ? ` (${formatFileSize(file.fileSize)}${file.pages != null ? `, ${file.pages} pages` : ''})` : ''}
                                            </div>
                                        )}
                                    </div>

                                    <input
                                        type="text"
                                        className="form-control"
                                        placeholder="PDF Password (Optional - if your bank locks the statement)"
                                        value={file.password}
                                        onChange={e => handleFileChange(index, 'password', e.target.value)}
                                    />
                                </div>
                                {files.length > 1 && (
                                    <button type="button" className="btn btn-sm btn-ghost" style={{ color: 'var(--error)', padding: '4px' }} onClick={() => removeFile(index)}>
                                        <X size={16} />
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 }}>
                        <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', gap: 4 }} onClick={addFile}>
                            <Plus size={16} /> Add Another File
                        </button>
                        <div style={{ display: 'flex', gap: 12 }}>
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setIsUploadOpen(false)}>Cancel</button>
                            <button type="button" className="btn btn-secondary btn-sm" onClick={handleAnalyze} disabled={loading || storageGate.blocked || validatingIndex !== null || (!isMsme && walletBalance < analyzeCost)}>
                                {loading ? 'Wait...' : validatingIndex !== null ? 'Checking file…' : isMsme ? 'Analyze' : <PriceTag label="Analyze (per bank)" actual={analyzeCostActual} discounted={analyzeCost} />}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
        <FileLimitModal
            isOpen={fileLimitModal.open}
            fileName={fileLimitModal.fileName}
            reasonDetail={fileLimitModal.reasonDetail}
            onClose={() => setFileLimitModal({ open: false, fileName: '', reasonDetail: '' })}
        />
        </>
    );
};

export default BankStatementUpload;
