import axiosInstance from './axiosInstance';
import { saveBlob } from '../utils/saveFile';

export const caseService = {
  getAllCases: async () => {
    const response = await axiosInstance.get('/cases');
    return response.data;
  },

  // Pipeline (List, Filter, Sort, Pagination)
  getPipeline: async (params) => {
    const response = await axiosInstance.get('/cases/pipeline', { params });
    return response.data;
  },

  // Live bureau-consent status for the cases on the customers list: ids is a comma-separated list of case ids.
  getBureauStatus: async (ids) => {
    const response = await axiosInstance.get('/cases/bureau-status', { params: { ids } });
    return response.data;
  },

  getCaseById: async (id) => {
    const response = await axiosInstance.get(`/cases/${id}`);
    return response.data;
  },

  createCase: async (customer_id, extra = {}) => {
    const payload = typeof customer_id === 'object'
      ? customer_id
      : { customer_id, ...(typeof extra === 'object' ? extra : { product_type: extra }) };
    const response = await axiosInstance.post('/cases/create', payload);
    return response.data;
  },

  addApplicant: async (caseId, applicantData) => {
    const response = await axiosInstance.post(`/cases/${caseId}/add-applicant`, applicantData);
    return response.data;
  },

  removeApplicant: async (caseId, applicantId) => {
    const response = await axiosInstance.delete(`/cases/${caseId}/applicants/${applicantId}`);
    return response.data;
  },

  reuseApplicant: async (caseId, source_applicant_id) => {
    const response = await axiosInstance.post(`/cases/${caseId}/applicants/reuse`, { source_applicant_id });
    return response.data;
  },

  updateProduct: async (caseId, product_type) => {
    const response = await axiosInstance.patch(`/cases/${caseId}/product`, { product_type });
    return response.data;
  },

  getCaseSummary: async (caseId) => {
    const response = await axiosInstance.get(`/cases/${caseId}/summary`);
    return response.data;
  },

  getCoBorrowers: async (caseId) => {
    const response = await axiosInstance.get(`/cases/${caseId}/co-borrowers`);
    return response.data;
  },

  getActivityLog: async (caseId) => {
    const response = await axiosInstance.get(`/cases/${caseId}/activity-log`);
    return response.data;
  },

  // Phase 1 —— Product & Property
  updateProductProperty: async (caseId, payload) => {
    const response = await axiosInstance.put(`/cases/${caseId}/product-property`, payload);
    return response.data;
  },

  // Phase 1 —— Income Summary
  getIncomeSummary: async (caseId) => {
    const response = await axiosInstance.get(`/cases/${caseId}/income-summary`);
    return response.data;
  },
  addIncomeEntry: async (caseId, entry) => {
    const response = await axiosInstance.post(`/cases/${caseId}/income-entries`, entry);
    return response.data;
  },
  deleteIncomeEntry: async (caseId, entryId) => {
    const response = await axiosInstance.delete(`/cases/${caseId}/income-entries/${entryId}`);
    return response.data;
  },
  confirmIncomeSummary: async (caseId) => {
    const response = await axiosInstance.put(`/cases/${caseId}/income-summary/confirm`);
    return response.data;
  },

  // Phase 1 —— Bureau Obligations
  syncObligations: async (caseId) => {
    const response = await axiosInstance.post(`/cases/${caseId}/bureau-obligations/sync`);
    return response.data;
  },
  // Actually pulls the CIBIL/bureau report for an applicant — syncObligations
  // above only re-syncs obligations from a bureau pull that must already
  // exist for this case_id, it never triggers the external fetch itself.
  runBureauVerification: async (caseId, applicantId) => {
    const response = await axiosInstance.post(`/verification/bureau/run/${caseId}`, { applicantId });
    return response.data;
  },
  // Bureau-linked number + consent. Used when the bureau has no record for the number entered on Stage 1:
  // the server holds the report until the owner of the bureau-linked number approves. The page only shows
  // what these return; every rule is enforced server-side.
  getBureauContactState: async (caseId) => {
    const response = await axiosInstance.get(`/verification/bureau/contact/${caseId}/state`);
    return response.data;
  },
  submitBureauNumber: async (caseId, applicantId, mobile) => {
    const response = await axiosInstance.post(`/verification/bureau/contact/${caseId}/number`, { applicantId, mobile });
    return response.data;
  },
  resendBureauConsent: async (caseId, id) => {
    const response = await axiosInstance.post(`/verification/bureau/contact/${caseId}/${id}/resend`);
    return response.data;
  },
  cancelBureauConsent: async (caseId, id) => {
    const response = await axiosInstance.post(`/verification/bureau/contact/${caseId}/${id}/cancel`);
    return response.data;
  },
  approveBureauConsentSelf: async (caseId, id, otp) => {
    const response = await axiosInstance.post(`/verification/bureau/contact/${caseId}/${id}/approve-self`, { otp });
    return response.data;
  },
  getObligations: async (caseId) => {
    const response = await axiosInstance.get(`/cases/${caseId}/bureau-obligations`);
    return response.data;
  },
  addObligation: async (caseId, obligation) => {
    const response = await axiosInstance.post(`/cases/${caseId}/bureau-obligations`, obligation);
    return response.data;
  },
  updateObligation: async (caseId, oblId, data) => {
    const response = await axiosInstance.put(`/cases/${caseId}/bureau-obligations/${oblId}`, data);
    return response.data;
  },
  // Soft-deletes — backend marks the obligation CLOSED and excludes it from
  // FOIR instead of hard-deleting, so bureau-sourced rows keep their audit
  // trail. Works the same for MANUAL and bureau-pulled obligations alike.
  deleteObligation: async (caseId, oblId) => {
    const response = await axiosInstance.delete(`/cases/${caseId}/bureau-obligations/${oblId}`);
    return response.data;
  },

  // Phase 1 —— ESR
  // Body is {}, not null: the instance sends Content-Type: application/json, and
  // express.json() is strict by default, so a bare `null` body is rejected by
  // body-parser before any route middleware runs — a 400 the API's global error
  // handler then reports as a bare 500.
  generateESR: async (caseId) => {
    const response = await axiosInstance.post(`/cases/${caseId}/esr/generate`, {});
    return response.data;
  },
  // Re-runs the engine over the case's existing financial snapshot — no new
  // data pull, and deliberately unbilled on the API side. This is what
  // "Refresh Results" uses; only the first generation is a charged click.
  recalculateESR: async (caseId) => {
    const response = await axiosInstance.post(`/cases/${caseId}/esr/recalculate`, {});
    return response.data;
  },
  getESR: async (caseId) => {
    const response = await axiosInstance.get(`/cases/${caseId}/esr`);
    return response.data;
  },
  // Phase 2 —— Proposals
  createProposal: async (caseId, payload) => {
    const response = await axiosInstance.post(`/cases/${caseId}/proposals/create`, payload);
    return response.data;
  },
  listProposals: async (caseId) => {
    const response = await axiosInstance.get(`/cases/${caseId}/proposals`);
    return response.data;
  },
  getProposal: async (caseId, proposalId) => {
    const response = await axiosInstance.get(`/cases/${caseId}/proposals/${proposalId}`);
    return response.data;
  },
  updateProposal: async (caseId, proposalId, data) => {
    const response = await axiosInstance.patch(`/cases/${caseId}/proposals/${proposalId}`, data);
    return response.data;
  },
  attachProposalDocs: async (caseId, proposalId, document_ids) => {
    const response = await axiosInstance.post(`/cases/${caseId}/proposals/${proposalId}/documents`, { document_ids });
    return response.data;
  },
  detachProposalDoc: async (caseId, proposalId, docId) => {
    const response = await axiosInstance.delete(`/cases/${caseId}/proposals/${proposalId}/documents/${docId}`);
    return response.data;
  },
  submitProposal: async (caseId, proposalId) => {
    const response = await axiosInstance.post(`/cases/${caseId}/proposals/${proposalId}/submit`);
    return response.data;
  },
  // Actually dispatches the proposal email to the lender's configured
  // contact (and marks it submitted on success) — unlike submitProposal
  // above, which only flips status with no email sent. Pass contactId to
  // override the auto-resolved contact (e.g. "Send to Another Lender" —
  // this still sends the exact proposal open on screen, just to a
  // different contact, rather than finding/creating a separate proposal).
  // attachmentKeys = the items ticked on the send dialog (see getSendAttachments); omit to send everything.
  sendProposal: async (caseId, proposalId, contactId, attachmentKeys) => {
    const body = {};
    if (contactId) body.contact_id = contactId;
    if (Array.isArray(attachmentKeys)) body.attachment_keys = attachmentKeys;
    const response = await axiosInstance.post(`/cases/${caseId}/proposals/${proposalId}/send`, body);
    return response.data;
  },
  // Lender integration: does this lender have an official API connection the partner may use? Resolves to { lender_name } or null.
  // It never throws: any failure (feature off, network) means "no extra option", so the normal Send is exactly as it always was.
  // `lenderId` (a platform lender id) asks about a lender other than the proposal's own ("Send to Another Lender").
  getIntegratedDestination: async (caseId, proposalId, lenderId) => {
    try {
      const response = await axiosInstance.get(`/cases/${caseId}/proposals/${proposalId}/destinations`, lenderId ? { params: { lender_id: lenderId } } : undefined);
      return response.data?.integrated || null;
    } catch {
      return null;
    }
  },
  // Sends through the lender's integration. channels: ['API'] or ['EMAIL', 'API'] (the e-mail then goes to the partner's own contact as usual).
  // `contactId` is the partner's own contact for the e-mail leg; `lenderId` sends to a lender other than the proposal's own.
  sendProposalIntegrated: async (caseId, proposalId, channels, attachmentKeys, contactId, lenderId) => {
    const body = { channels };
    if (contactId) body.contact_id = contactId;
    if (lenderId) body.lender_id = lenderId;
    if (Array.isArray(attachmentKeys)) body.attachment_keys = attachmentKeys;
    const response = await axiosInstance.post(`/cases/${caseId}/proposals/${proposalId}/send-integrated`, body);
    return response.data;
  },
  // The conversation with the lender on a proposal that was sent through its integration (messages, queries, replies).
  // Resolves to null when the proposal did not go by API (404) so the caller can simply draw nothing.
  getLenderThread: async (caseId, proposalId) => {
    try {
      const response = await axiosInstance.get(`/cases/${caseId}/proposals/${proposalId}/lender-thread`);
      return response.data;
    } catch (e) {
      if (e?.response?.status === 404) return null;
      throw e;
    }
  },
  // What the lender offered and reported (loan terms, sanction, disbursements) on an API proposal; null when it did not go by API.
  getLenderMoney: async (caseId, proposalId) => {
    try {
      const response = await axiosInstance.get(`/cases/${caseId}/proposals/${proposalId}/lender-money`);
      return response.data;
    } catch (e) {
      if (e?.response?.status === 404) return null;
      throw e;
    }
  },
  confirmLenderMoney: async (caseId, proposalId, reportId) => {
    const response = await axiosInstance.post(`/cases/${caseId}/proposals/${proposalId}/lender-money/${reportId}/confirm`);
    return response.data;
  },
  disputeLenderMoney: async (caseId, proposalId, reportId, reason) => {
    const response = await axiosInstance.post(`/cases/${caseId}/proposals/${proposalId}/lender-money/${reportId}/dispute`, { reason });
    return response.data;
  },
  replyToLender: async (caseId, proposalId, text, inReplyTo) => {
    const body = { text };
    if (inReplyTo) body.in_reply_to = inReplyTo;
    const response = await axiosInstance.post(`/cases/${caseId}/proposals/${proposalId}/lender-thread`, body);
    return response.data;
  },
  getSendAttachments: async (caseId, proposalId) => {
    const response = await axiosInstance.get(`/cases/${caseId}/proposals/${proposalId}/send-attachments`);
    return response.data.items || [];
  },
  cloneProposal: async (caseId, proposalId, payload) => {
    const response = await axiosInstance.post(`/cases/${caseId}/proposals/${proposalId}/clone`, payload);
    return response.data;
  },

  updateCaseStage: async (id, stage) => {
    const response = await axiosInstance.patch(`/cases/${id}/stage`, { stage });
    return response.data;
  },

  rollbackCaseStage: async (id, payload) => {
    const response = await axiosInstance.post(`/cases/${id}/stage-rollback`, payload);
    return response.data;
  },

  // ─── Sanction & Disbursement Flow ──────────────────────────────────────────
  sanctionCase: async (caseId, payload) => {
    const response = await axiosInstance.post(`/cases/${caseId}/sanction`, payload);
    return response.data;
  },
  recordDisbursement: async (caseId, payload, idempotencyKey) => {
    const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {};
    const response = await axiosInstance.post(`/cases/${caseId}/disbursements`, payload, { headers });
    return response.data;
  },
  getDisbursementSummary: async (caseId) => {
    const response = await axiosInstance.get(`/cases/${caseId}/disbursements`);
    return response.data;
  },
  getPartialDisbursements: async () => {
    const response = await axiosInstance.get('/disbursements/partial');
    return response.data;
  },

  allocateDsaUser: async (caseId, userId) => {
    const response = await axiosInstance.post(`/cases/${caseId}/allocate-dsa-user`, { assigned_dsa_user_id: userId });
    return response.data;
  },

  downloadLoanApplicationSummary: async (caseId) => {
    const response = await axiosInstance.get(`/cases/${caseId}/loan-application-summary.xlsx`, {
      responseType: 'blob'
    });

    const disposition = response.headers?.['content-disposition'] || '';
    const utf8FileName = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
    const quotedFileName = disposition.match(/filename="?([^";]+)"?/i)?.[1];
    // Falls back to the same "Case <id> Loan Application Summary.xlsx" name
    // the backend itself builds (see buildReportFileName) — this only ever
    // triggers if content-disposition somehow isn't readable client-side
    // (e.g. a proxy stripping it), so it should still carry the case number
    // instead of a bare generic name with no way to tell cases apart.
    const fileName = utf8FileName
      ? decodeURIComponent(utf8FileName)
      : (quotedFileName || `Case ${caseId} Loan Application Summary.xlsx`);

    const blob = new Blob([response.data], {
      type: response.headers?.['content-type'] || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    await saveBlob(blob, fileName);
  },

  downloadBulkUploadTemplate: async () => {
    const response = await axiosInstance.get('/cases/bulk-upload/template', {
      responseType: 'blob'
    });
    const blob = new Blob([response.data], {
      type: response.headers?.['content-type'] || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    await saveBlob(blob, 'Cred2Tech_Case_Bulk_Upload_Template.xlsx');
  },

  uploadBulkCases: async (file, options = {}) => {
    const formData = new FormData();
    formData.append('file', file);
    if (options.overwrite) formData.append('overwrite', 'true');
    const response = await axiosInstance.post('/cases/bulk-upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return response.data;
  },
};
