// Words and colours shared by the lender-integration admin screens. The lists mirror the backend's constants
// (Cred2Tech/src/services/lenderApi/constants.js): add to both together.

export const PRODUCTS = [
  { id: 'HL', label: 'Home loan' },
  { id: 'LAP', label: 'Loan against property' },
  { id: 'WC', label: 'Working capital' },
  { id: 'TL', label: 'Term loan' },
  { id: 'ML', label: 'Machinery loan' },
  { id: 'BL', label: 'Business loan' },
];

export const STATE_META = {
  UAT: { label: 'Testing', tone: 'info' },
  LIVE: { label: 'Live', tone: 'success' },
  PAUSED: { label: 'Paused', tone: 'warning' },
  DISABLED: { label: 'Disabled', tone: 'neutral' },
};

export const MONEY_MODE_LABEL = {
  PARTNER_CONFIRM: 'Sourcing partner confirms money',
  AUTO: 'Automatic from the lender',
};

// The lender's status words we understand. DISBURSED and PARTLY_DISBURSED are money, not status, and arrive in a later stage.
export const CANONICAL_STATUSES = [
  { id: 'ACKNOWLEDGED', label: 'Acknowledged' },
  { id: 'IN_PROGRESS', label: 'In progress' },
  { id: 'QUERY_RAISED', label: 'Query raised' },
  { id: 'APPROVED_IN_PRINCIPLE', label: 'Approved in principle' },
  { id: 'SANCTIONED', label: 'Sanctioned' },
  { id: 'REJECTED', label: 'Rejected' },
  { id: 'WITHDRAWN', label: 'Withdrawn' },
];
export const statusLabel = (s) => CANONICAL_STATUSES.find((x) => x.id === s)?.label || (s ? s.replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase()) : '—');

export const ENV_LABEL = { UAT: 'Testing (UAT)', PRODUCTION: 'Production' };
export const KEY_TONE = { ACTIVE: 'success', ROTATING: 'warning', REVOKED: 'neutral', EXPIRED: 'neutral' };
export const callTone = (code) => (code >= 500 ? 'error' : code >= 400 ? 'warning' : 'success');
