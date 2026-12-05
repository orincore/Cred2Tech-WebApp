// Route -> tab title map, consumed by <RouteTitle /> in AppRouter.jsx.
//
// This is a Vite SPA: react-router navigation never triggers a document load,
// so the browser tab keeps whatever <title> was last set (index.html's static
// "Cred2Tech | Login") until something explicitly writes document.title. Before
// this map, only 9 of 46 pages did that (mostly the auth screens) — every other
// page (customers, cases, wallet, admin, financials, dashboard...) left the tab
// stuck reading "Cred2Tech | Login" for the entire session after login.
//
// Ordering matters: entries are matched top-to-bottom with react-router's
// matchPath, and the FIRST match wins — this is not react-router's own
// specificity ranking, just a linear scan. Two routes only collide when they
// have the same segment count AND one is a static literal where the other has
// a dynamic :param in that position (e.g. /customers/add vs
// /customers/:customer_id, both 2 segments) — in every such pair, the static
// route is listed first. Routes with a different segment count never collide
// under matchPath's default `end: true`, so their relative order doesn't
// matter.
export const ROUTE_TITLES = [
  // Public
  { path: '/login', title: 'Login' },
  { path: '/forgot-password', title: 'Forgot Password' },
  { path: '/reset-password', title: 'Reset Password' },
  { path: '/register-dsa', title: 'Sourcing Partner Registration' },
  { path: '/unauthorized', title: 'Unauthorized' },

  // MSME Direct Portal
  { path: '/msme/login', title: 'MSME Portal' },
  { path: '/msme/dashboard', title: 'MSME Dashboard' },
  { path: '/msme/onboarding', title: 'Loan Application' },
  { path: '/msme/cases/:caseId', title: 'Case Status' },
  { path: '/msme/cases', title: 'My Cases' },
  { path: '/msme/profile', title: 'My Profile' },
  { path: '/msme/transactions', title: 'Transactions' },

  // DSA / Admin shell
  { path: '/', title: 'Dashboard' },
  { path: '/profile', title: 'My Profile' },
  { path: '/storage/manage', title: 'Manage Storage' },
  { path: '/organization', title: 'Organization Profile' },
  { path: '/users/create', title: 'Create User' },
  { path: '/users/:id/edit', title: 'Edit User' },
  { path: '/users/:id/payout-setup', title: 'Sub-Sourcing Partner Payout Setup' },
  { path: '/users/:id', title: 'User Details' },
  { path: '/users', title: 'Users' },
  { path: '/tenants/create', title: 'Create Tenant' },
  { path: '/tenants', title: 'Tenants' },
  { path: '/hierarchy', title: 'Hierarchy' },

  // Superadmin
  { path: '/admin/vendors', title: 'Vendor Management' },
  { path: '/admin/whitelabel/new', title: 'New White-label Partner' },
  { path: '/admin/whitelabel/:id', title: 'White-label Partner' },
  { path: '/admin/whitelabel', title: 'White-label Partners' },
  { path: '/admin/pricing', title: 'Pricing' },
  { path: '/admin/wallets/:dsaId', title: 'Wallet Details' },
  { path: '/admin/wallets', title: 'Wallets' },
  { path: '/admin/logs', title: 'API Logs' },
  { path: '/admin/system-status', title: 'System Status' },
  { path: '/admin/integration-providers', title: 'API Provider Settings' },
  { path: '/admin/lenders', title: 'Lender Configuration' },
  { path: '/admin/msme-cases', title: 'MSME Cases' },
  { path: '/admin/transactions', title: 'Transactions' },
  { path: '/admin/wallet-revenue', title: 'Wallet Revenue & GST' },
  { path: '/admin/device-analytics', title: 'Device Analytics' },

  // Customers / Case journey
  { path: '/customers/add', title: 'New Customer' },
  { path: '/customers/salaried/add', title: 'New Salaried Customer' },
  { path: '/customers/:customer_id', title: 'Customer Profile' },
  { path: '/customers', title: 'Pipeline & Customers' },
  { path: '/cases/:id', title: 'Case Details' },
  { path: '/settings/lender-contacts', title: 'Lender Contacts' },

  // Disbursement / PDD / Financials
  { path: '/disbursements/partial', title: 'Partial Disbursements' },
  { path: '/pdd-management', title: 'PDD Management' },
  { path: '/financials/sales-incentive', title: 'Sales Incentive' },
  { path: '/financials/lender-commission', title: 'Lender Commission' },
  { path: '/financials/sub-dsa-payout', title: 'Sub-Sourcing Partner Payout' },
  { path: '/wallet', title: 'My Wallet' },

  // Support, reports, ESR API and the remaining admin screens (named in the phone top bar and the browser tab).
  { path: '/tickets', title: 'Support' },
  { path: '/tickets/:id', title: 'Ticket' },
  { path: '/financials/mis-reports', title: 'MIS Reports' },
  { path: '/esr-api', title: 'ESR API' },
  { path: '/esr-api/:tab', title: 'ESR API' },
  { path: '/tenants/:id', title: 'Partner Details' },
  { path: '/admin/virtual-workspace', title: 'Virtual Workspace' },
  { path: '/admin/promo-codes', title: 'Promo Codes' },
  { path: '/admin/esr-api', title: 'ESR API Clients' },
  { path: '/lender-api', title: 'Lender API' },
  { path: '/lender-api/:tab', title: 'Lender API' },
  { path: '/admin/lender-integrations/:id', title: 'Lender Integration' },
  { path: '/admin/lender-integrations', title: 'Lender Integrations' },
  { path: '/admin/esr-api/:clientId', title: 'ESR API Client' },
  { path: '/admin/msme-cases/:caseId/allocate', title: 'Allocate Case' },
  { path: '/admin/purge', title: 'Data Purge' },
  { path: '/admin/tickets', title: 'Support Tickets' },
  { path: '/admin/tickets/:id', title: 'Ticket' },
  { path: '/admin/contact-submissions', title: 'Website Leads' },
  { path: '/admin/ticket-recipients', title: 'Ticket Recipients' },
  { path: '/admin/notifications/send', title: 'Send Notification' },
  { path: '/admin/notifications/analytics', title: 'Notification Analytics' },

  // Fallbacks — must stay last so nothing above is shadowed by the wildcard.
  { path: '/404', title: 'Not Found' },
  { path: '*', title: 'Not Found' },
];
