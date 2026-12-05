import api from './axiosInstance';

// Lender integrations: the Super Admin console (/admin/lender-integrations). The secret of a new key is shown once and must never be
// kept, so this module caches nothing. Errors carry { error, code } and are shown with apiError().
// (The partner side, "where can this proposal go", lives next to the other proposal calls in caseService.js.)
const data = (r) => r.data;
export const apiError = (err, fallback = 'Something went wrong') => err?.response?.data?.error || err?.message || fallback;

/** The server answers 404 on this whole area when the feature is switched off for that environment. */
export const isFeatureOff = (err) => err?.response?.status === 404;

const A = '/admin/lender-integrations';

export const lenderApiAdmin = {
  list: () => api.get(A).then(data),
  lenders: () => api.get(`${A}/lenders`).then(data),
  create: (body) => api.post(A, body).then(data),
  get: (id) => api.get(`${A}/${id}`).then(data),
  update: (id, body) => api.patch(`${A}/${id}`, body).then(data),
  setState: (id, state, reason) => api.post(`${A}/${id}/state`, { state, reason }).then(data),
  checklist: (id) => api.get(`${A}/${id}/checklist`).then(data),
  killSwitch: (killed, reason) => api.post(`${A}/kill-switch`, { killed, reason }).then(data),

  createKey: (id, body) => api.post(`${A}/${id}/keys`, body).then(data),
  rotateKey: (id, keyId, graceHours) => api.post(`${A}/${id}/keys/${keyId}/rotate`, graceHours === undefined ? {} : { grace_hours: graceHours }).then(data),
  revokeKey: (id, keyId, reason) => api.post(`${A}/${id}/keys/${keyId}/revoke`, { reason }).then(data),

  addIp: (id, body) => api.post(`${A}/${id}/ip-allowlist`, body).then(data),
  removeIp: (id, ipId) => api.delete(`${A}/${id}/ip-allowlist/${ipId}`).then(data),

  setStatusWord: (id, lenderWord, canonical) => api.put(`${A}/${id}/status-map`, { lender_word: lenderWord, canonical }).then(data),
  removeStatusWord: (id, wordId) => api.delete(`${A}/${id}/status-map/${wordId}`).then(data),

  excludePartner: (id, tenantId, reason) => api.post(`${A}/${id}/partner-exclusions`, { tenant_id: tenantId, reason }).then(data),
  includePartner: (id, tenantId) => api.delete(`${A}/${id}/partner-exclusions/${tenantId}`).then(data),

  createSandboxCases: (id, count) => api.post(`${A}/${id}/sandbox-cases`, { count }).then(data),

  // webhooks: one endpoint per environment; the signing secret comes back once, on creation and on rotation
  webhooks: (id) => api.get(`${A}/${id}/webhooks`).then(data),
  setWebhook: (id, environment, body) => api.put(`${A}/${id}/webhooks/${environment}`, body).then(data),
  rotateWebhookSecret: (id, environment, overlapHours) => api.post(`${A}/${id}/webhooks/${environment}/rotate-secret`, overlapHours === undefined ? {} : { overlap_hours: overlapHours }).then(data),
  testWebhook: (id, environment) => api.post(`${A}/${id}/webhooks/${environment}/test`, {}).then(data),
  webhookDeliveries: (id, params) => api.get(`${A}/${id}/webhook-deliveries`, { params }).then(data),
  resendWebhookDelivery: (id, deliveryId) => api.post(`${A}/${id}/webhook-deliveries/${deliveryId}/resend`, {}).then(data),

  calls: (id, params) => api.get(`${A}/${id}/calls`, { params }).then(data),
  call: (id, requestId) => api.get(`${A}/${id}/calls/${encodeURIComponent(requestId)}`).then(data),

  // the lender's own dashboard logins: list, and invite (the same call re-sends the set-password link)
  logins: (id) => api.get(`${A}/${id}/logins`).then(data),
  inviteLogin: (id, body) => api.post(`${A}/${id}/logins`, body).then(data),
};

// The lender's own dashboard (/lender-api): the same calls as above, on routes that work only on the signed-in lender's own integration.
// Every method keeps the admin signature so the same screens serve both; the leading id is ignored (the server derives it from the login).
const P = '/lender-api-portal';
export const lenderApiPortal = {
  get: () => api.get(`${P}/me`).then(data),
  checklist: () => api.get(`${P}/checklist`).then(data),

  createKey: (_id, body) => api.post(`${P}/keys`, body).then(data),
  rotateKey: (_id, keyId, graceHours) => api.post(`${P}/keys/${keyId}/rotate`, graceHours === undefined ? {} : { grace_hours: graceHours }).then(data),
  revokeKey: (_id, keyId, reason) => api.post(`${P}/keys/${keyId}/revoke`, { reason }).then(data),

  addIp: (_id, body) => api.post(`${P}/ip-allowlist`, body).then(data),
  removeIp: (_id, ipId) => api.delete(`${P}/ip-allowlist/${ipId}`).then(data),

  setStatusWord: (_id, lenderWord, canonical) => api.put(`${P}/status-map`, { lender_word: lenderWord, canonical }).then(data),
  removeStatusWord: (_id, wordId) => api.delete(`${P}/status-map/${wordId}`).then(data),

  createSandboxCases: (_id, count) => api.post(`${P}/sandbox-cases`, { count }).then(data),

  webhooks: () => api.get(`${P}/webhooks`).then(data),
  setWebhook: (_id, environment, body) => api.put(`${P}/webhooks/${environment}`, body).then(data),
  rotateWebhookSecret: (_id, environment, overlapHours) => api.post(`${P}/webhooks/${environment}/rotate-secret`, overlapHours === undefined ? {} : { overlap_hours: overlapHours }).then(data),
  testWebhook: (_id, environment) => api.post(`${P}/webhooks/${environment}/test`, {}).then(data),
  webhookDeliveries: (_id, params) => api.get(`${P}/webhook-deliveries`, { params }).then(data),
  resendWebhookDelivery: (_id, deliveryId) => api.post(`${P}/webhook-deliveries/${deliveryId}/resend`, {}).then(data),

  calls: (_id, params) => api.get(`${P}/calls`, { params }).then(data),
  call: (_id, requestId) => api.get(`${P}/calls/${encodeURIComponent(requestId)}`).then(data),

  docs: () => api.get(`${P}/docs`).then(data),
  postman: () => api.get(`${P}/docs/postman.json`, { responseType: 'blob' }).then(data),
};
