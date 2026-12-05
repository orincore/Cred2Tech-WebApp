import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { NotificationProvider } from '../context/NotificationContext';
import NotificationPanel from '../components/notifications/NotificationPanel';
import AppLayout from '../layouts/AppLayout';
import ProtectedRoute from './ProtectedRoute';
import RouteTitle from './RouteTitle';
import MainAppOnly from './MainAppOnly';
import SessionRevokedModal from '../components/SessionRevokedModal';
import InstallPrompt from '../components/InstallPrompt';
import { DASHBOARD_ROLES, API_CLIENT_ROLES, LENDER_API_ROLES } from '../constants/roles';

// Lazy-load pages for better performance
const LoginPage = lazy(() => import('../pages/LoginPage'));
const MfaSetupPage = lazy(() => import('../pages/MfaSetupPage'));
const MfaChallengePage = lazy(() => import('../pages/MfaChallengePage'));
const ForgotPasswordPage = lazy(() => import('../pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('../pages/ResetPasswordPage'));
const HandoffPage = lazy(() => import('../pages/HandoffPage'));
const ConsentPage = lazy(() => import('../pages/ConsentPage'));
const ItrAuthPage = lazy(() => import('../pages/ItrAuthPage'));
const GstAuthPage = lazy(() => import('../pages/GstAuthPage'));
const DashboardPage = lazy(() => import('../pages/DashboardPage'));
const ProfilePage = lazy(() => import('../pages/ProfilePage'));
const ManageStoragePage = lazy(() => import('../pages/ManageStoragePage'));
const UsersListPage = lazy(() => import('../pages/UsersListPage'));
const UserDetailPage = lazy(() => import('../pages/UserDetailPage'));
const CreateUserPage = lazy(() => import('../pages/CreateUserPage'));
const CreateTenantPage = lazy(() => import('../pages/CreateTenantPage'));
const TenantsListPage = lazy(() => import('../pages/TenantsListPage'));
const OrganizationProfilePage = lazy(() => import('../pages/OrganizationProfilePage'));
const EditUserPage = lazy(() => import('../pages/EditUserPage'));
const SubDsaPayoutSetupPage = lazy(() => import('../pages/SubDsaPayoutSetupPage'));
const HierarchyPage = lazy(() => import('../pages/HierarchyPage'));
const UnauthorizedPage = lazy(() => import('../pages/UnauthorizedPage'));
const NotFoundPage = lazy(() => import('../pages/NotFoundPage'));
const DSARegisterPage = lazy(() => import('../pages/DSARegisterPage'));
const CustomersListPage = lazy(() => import('../pages/CustomersListPage'));
const AddCustomerWizardPage = lazy(() => import('../pages/AddCustomerWizardPage'));
const AddSalariedCustomerWizardPage = lazy(() => import('../pages/AddSalariedCustomerWizardPage'));
const SuperadminPricingPage = lazy(() => import('../pages/SuperadminPricingPage'));
const AdminPromoCodesPage = lazy(() => import('../pages/AdminPromoCodesPage'));
const AdminWhitelabelListPage = lazy(() => import('../pages/AdminWhitelabelListPage'));
const AdminWhitelabelCreatePage = lazy(() => import('../pages/AdminWhitelabelCreatePage'));
const AdminWhitelabelDetailPage = lazy(() => import('../pages/AdminWhitelabelDetailPage'));
const AdminTenantManagePage = lazy(() => import('../pages/AdminTenantManagePage'));
const AdminSubscriptionPlansPage = lazy(() => import('../pages/AdminSubscriptionPlansPage'));
const SuperadminWalletManager = lazy(() => import('../pages/SuperadminWalletManager'));
const SuperadminWalletDetail = lazy(() => import('../pages/SuperadminWalletDetail'));
const SuperadminApiLogsPage = lazy(() => import('../pages/SuperadminApiLogsPage'));
// ESR Public API: the client's own dashboard and the Super Admin console
const EsrApiPortalPage = lazy(() => import('../pages/esrapi/EsrApiPortalPage'));
const EsrApiProfilePage = lazy(() => import('../pages/esrapi/EsrApiProfilePage'));
const LenderApiPortalPage = lazy(() => import('../pages/lenderapi/LenderApiPortalPage'));
const AdminEsrApiPage = lazy(() => import('../pages/esrapi/AdminEsrApiPage'));
const AdminEsrApiClientPage = lazy(() => import('../pages/esrapi/AdminEsrApiClientPage'));
const AdminLenderIntegrationsPage = lazy(() => import('../pages/lenderapi/AdminLenderIntegrationsPage'));
const AdminLenderIntegrationPage = lazy(() => import('../pages/lenderapi/AdminLenderIntegrationPage'));
const SystemStatusPage = lazy(() => import('../pages/SystemStatusPage'));
const AdminIntegrationProviderSettingsPage = lazy(() => import('../pages/AdminIntegrationProviderSettingsPage'));
const VendorManagementPage = lazy(() => import('../pages/VendorManagementPage'));
const LenderConfigPage = lazy(() => import('../pages/LenderConfigPage'));
const CaseDetailPage = lazy(() => import('../pages/CaseDetailPage'));
const DSALenderContactsPage = lazy(() => import('../pages/DSALenderContactsPage'));
const AdminMsmeCasesPage = lazy(() => import('../pages/AdminMsmeCasesPage'));
const AdminMsmeCaseAllocatePage = lazy(() => import('../pages/AdminMsmeCaseAllocatePage'));
const PartDisbursementPage = lazy(() => import('../pages/PartDisbursementPage'));
const PddManagementPage = lazy(() => import('../pages/PddManagementPage'));
const SalesIncentivePage = lazy(() => import('../pages/SalesIncentivePage'));
const LenderCommissionPage = lazy(() => import('../pages/LenderCommissionPage'));
const SubDsaPayoutPage = lazy(() => import('../pages/SubDsaPayoutPage'));
const MisReportsPage = lazy(() => import('../pages/MisReportsPage'));
const MyWalletPage = lazy(() => import('../pages/MyWalletPage'));
const MyTicketsPage = lazy(() => import('../pages/MyTicketsPage'));
const MyTicketDetailPage = lazy(() => import('../pages/MyTicketDetailPage'));
const AdminTicketsListPage = lazy(() => import('../pages/AdminTicketsListPage'));
const AdminContactSubmissionsPage = lazy(() => import('../pages/AdminContactSubmissionsPage'));
const AdminTicketDetailPage = lazy(() => import('../pages/AdminTicketDetailPage'));
const AdminTicketRecipientsPage = lazy(() => import('../pages/AdminTicketRecipientsPage'));
const AdminTransactionsPage = lazy(() => import('../pages/AdminTransactionsPage'));
const AdminWalletRevenuePage = lazy(() => import('../pages/AdminWalletRevenuePage'));
const AdminDeviceAnalyticsPage = lazy(() => import('../pages/AdminDeviceAnalyticsPage'));
const AdminDataPurgePage = lazy(() => import('../pages/AdminDataPurgePage'));
const AdminSendNotificationPage = lazy(() => import('../pages/AdminSendNotificationPage'));
const AdminNotificationAnalyticsPage = lazy(() => import('../pages/AdminNotificationAnalyticsPage'));

// MSME Direct Portal
const MsmeLayout = lazy(() => import('../layouts/MsmeLayout'));
const MsmeProtectedRoute = lazy(() => import('./MsmeProtectedRoute'));
const MsmeLoginPage = lazy(() => import('../pages/msme/MsmeLoginPage'));
const MsmeDashboardPage = lazy(() => import('../pages/msme/MsmeDashboardPage'));
const MsmeCasesPage = lazy(() => import('../pages/msme/MsmeCasesPage'));
const MsmeCaseDetailPage = lazy(() => import('../pages/msme/MsmeCaseDetailPage'));
const MsmeTransactionsPage = lazy(() => import('../pages/msme/MsmeTransactionsPage'));
const MsmePaymentGate = lazy(() => import('../components/MsmePaymentGate'));

// Fires only while a lazy route's own JS chunk is still downloading —
// typically sub-100ms after the first visit (cached thereafter), and
// immediately followed by that page's own tailored loading skeleton once it
// mounts and starts fetching its data. Deliberately a blank, not a second,
// differently-shaped generic skeleton: three different skeleton treatments
// flashing in sequence (this one, ProtectedRoute's, then the real page's)
// read as broken, not as "loading" — this is the one of those three that
// carries no useful shape of its own to preserve, so it's the one dropped.
// ESR API clients land on their own dashboard; everyone else gets the existing home page, unchanged.
const HomeForRole = () => {
  const { hasRole } = useAuth();
  if (hasRole(LENDER_API_ROLES)) return <Navigate to="/lender-api" replace />;
  return hasRole(API_CLIENT_ROLES) ? <Navigate to="/esr-api" replace /> : <DashboardPage />;
};

// The sidebar's profile button goes to /profile for everyone. ESR API clients get their own profile page; every other role gets the existing one, unchanged.
const ProfileForRole = () => {
  const { hasRole } = useAuth();
  return hasRole([...API_CLIENT_ROLES, ...LENDER_API_ROLES]) ? <EsrApiProfilePage /> : <ProfilePage />;
};

// data-c2t-loading: the installed-app splash (index.html) stays up until no route loader is on screen.
const PageLoader = () => <div data-c2t-loading="" style={{ minHeight: '100dvh', background: 'var(--bg-base, var(--bg))' }} />;

// Mounted at /SUNBY/:token and /c/:token — the DLT-registered SMS link shape
// is domain/senderId/<opaque-token> with no further path segments (see
// consent.service.js's senderId() comment), so an ITR/GST auth link can't
// live under its own /itr/ or /gst/ path without breaking that registered
// pattern. All three link types now share this exact same route, told apart
// by a same-length 3-letter prefix baked into the token itself instead:
// consent tokens start "CON" (generateConsentToken(), consent.service.js),
// ITR auth tokens start "ITR" (generateItrAuthToken(), itrAuthLink.service.js),
// and GST auth tokens start "GST" (generateGstAuthToken(), gstAuthLink.service.js)
// — same total length either way, so the link types read as obviously
// distinct at a glance rather than looking like variants of one opaque
// string. The GST auth link is only ever delivered by email (never SMS), so
// it has no DLT constraint of its own, but it still shares this shape/
// dispatcher for consistency with the other two link types rather than
// getting a bespoke route.
// useParams() inside ConsentPage/ItrAuthPage/GstAuthPage still resolves
// correctly from here, since it reads the matched route's own context, not
// which component instance calls it. Anything NOT starting with "ITR" or
// "GST" (including a pre-prefix legacy token, if one is ever still
// outstanding) falls back to ConsentPage.
const SmsLinkDispatcher = () => {
  const { token } = useParams();
  if (token && token.startsWith('ITR')) return <ItrAuthPage />;
  if (token && token.startsWith('GST')) return <GstAuthPage />;
  return <ConsentPage />;
};

const AppRouter = () => (
  <BrowserRouter>
    <AuthProvider>
      <RouteTitle />
      <InstallPrompt />
      <SessionRevokedModal />
      {/* NotificationProvider is inside AuthProvider so it can read auth.user;
          NotificationPanel is rendered here so it overlays all routes. */}
      <NotificationProvider>
        {/* Fixed overlay — renders outside the route tree so it doesn't
            navigate away when the user clicks a notification. */}
        <NotificationPanel />
        <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Public */}
          <Route path="/login" element={<LoginPage />} />
          {/* Not wrapped in ProtectedRoute — must render for the fresh-login,
              not-yet-authenticated case (setupToken/challengeToken in router
              state only). MfaSetupPage also handles the already-authenticated
              "old session, MFA not set up yet" case internally. */}
          <Route path="/mfa-setup" element={<MfaSetupPage />} />
          <Route path="/mfa-challenge" element={<MfaChallengePage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/handoff" element={<HandoffPage />} />
          {/* /SUNBY/:token is the short form used in the SMS link (every char
              counts alongside the OTP + fixed template text in one 160-char
              segment) — the path segment matches the DLT-registered sender ID
              (ALOTS_SENDER, see consent.service.js's senderId()) so the link
              matches what's on file with the telecom DLT registry. Consent
              AND ITR-auth links both resolve here now (see SmsLinkDispatcher
              above) — the DLT-registered shape has no room for a second link
              type to get its own extra path segment.
              /c/:token and /customer-consent?token= stay mounted too so any
              already-sent link keeps working. */}
          <Route path="/SUNBY/:token" element={<SmsLinkDispatcher />} />
          <Route path="/c/:token" element={<SmsLinkDispatcher />} />
          <Route path="/customer-consent" element={<ConsentPage />} />
          <Route path="/itr-auth" element={<ItrAuthPage />} />
          <Route path="/gst-auth" element={<GstAuthPage />} />
          <Route path="/register-dsa" element={<MainAppOnly><DSARegisterPage /></MainAppOnly>} />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />

          {/* MSME Direct Portal */}
          <Route path="/msme" element={<MainAppOnly><MsmeLayout /></MainAppOnly>}>
            <Route path="login" element={<MsmeLoginPage />} />
            <Route element={<MsmeProtectedRoute />}>
              <Route path="dashboard" element={<MsmeDashboardPage />} />
              <Route path="onboarding" element={
                <MsmePaymentGate>
                  <AddCustomerWizardPage mode="MSME_SELF_SERVICE" />
                </MsmePaymentGate>
              } />
              <Route path="cases" element={<MsmeCasesPage />} />
              <Route path="cases/:caseId" element={<MsmeCaseDetailPage />} />
              <Route path="transactions" element={<MsmeTransactionsPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route index element={<Navigate to="dashboard" replace />} />
            </Route>
          </Route>

          {/* Protected */}
          <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
            <Route path="/" element={
              <ProtectedRoute allowedRoles={[...DASHBOARD_ROLES, ...API_CLIENT_ROLES, ...LENDER_API_ROLES]}>
                <HomeForRole />
              </ProtectedRoute>
            } />
            <Route path="/profile" element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'DSA_ADMIN', 'DSA_MEMBER', 'SUB_DSA', 'DSA', 'ADMIN', 'CRED2TECH_MEMBER', ...API_CLIENT_ROLES, ...LENDER_API_ROLES]}>
                <ProfileForRole />
              </ProtectedRoute>
            } />
            <Route path="/storage/manage" element={
              <ProtectedRoute allowedRoles={['DSA_ADMIN']}>
                <ManageStoragePage />
              </ProtectedRoute>
            } />
            <Route path="/users" element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'DSA_ADMIN', 'DSA', 'ADMIN', 'CRED2TECH_MEMBER']}>
                <UsersListPage />
              </ProtectedRoute>
            } />
            <Route
              path="/users/create"
              element={
                <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'DSA_ADMIN', 'DSA', 'ADMIN', 'CRED2TECH_MEMBER']}>
                  <CreateUserPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/tenants/create"
              element={
                <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                  <CreateTenantPage />
                </ProtectedRoute>
              }
            />
            <Route path="/users/:id" element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'DSA_ADMIN', 'DSA', 'ADMIN', 'CRED2TECH_MEMBER']}>
                <UserDetailPage />
              </ProtectedRoute>
            } />
            <Route path="/users/:id/edit" element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'DSA_ADMIN', 'DSA', 'ADMIN', 'CRED2TECH_MEMBER']}>
                <EditUserPage />
              </ProtectedRoute>
            } />
            <Route path="/users/:id/payout-setup" element={
              <ProtectedRoute allowedRoles={['DSA_ADMIN']}>
                <SubDsaPayoutSetupPage />
              </ProtectedRoute>
            } />
            <Route
              path="/tenants"
              element={
                <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                  <TenantsListPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/tenants/:id"
              element={
                <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                  <AdminTenantManagePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/virtual-workspace"
              element={
                <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                  <AdminSubscriptionPlansPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organization"
              element={
                <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'DSA_ADMIN']}>
                  <OrganizationProfilePage />
                </ProtectedRoute>
              }
            />
            <Route path="/hierarchy" element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'DSA_ADMIN', 'DSA_MEMBER', 'SUB_DSA', 'DSA', 'ADMIN', 'CRED2TECH_MEMBER']}>
                <HierarchyPage />
              </ProtectedRoute>
            } />

            {/* Superadmin Dashboards */}
            <Route path="/admin/vendors" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><VendorManagementPage /></ProtectedRoute>
            } />
            <Route path="/admin/pricing" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><SuperadminPricingPage /></ProtectedRoute>
            } />
            <Route path="/admin/promo-codes" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><AdminPromoCodesPage /></ProtectedRoute>
            } />
            <Route path="/admin/whitelabel" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><AdminWhitelabelListPage /></ProtectedRoute>
            } />
            <Route path="/admin/whitelabel/new" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><AdminWhitelabelCreatePage /></ProtectedRoute>
            } />
            <Route path="/admin/whitelabel/:id" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><AdminWhitelabelDetailPage /></ProtectedRoute>
            } />
            <Route path="/admin/wallets" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><SuperadminWalletManager /></ProtectedRoute>
            } />
            <Route path="/admin/wallets/:dsaId" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><SuperadminWalletDetail /></ProtectedRoute>
            } />
            <Route path="/admin/logs" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><SuperadminApiLogsPage /></ProtectedRoute>
            } />
            <Route path="/admin/esr-api" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><AdminEsrApiPage /></ProtectedRoute>
            } />
            <Route path="/admin/esr-api/:clientId" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><AdminEsrApiClientPage /></ProtectedRoute>
            } />
            <Route path="/admin/lender-integrations" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><AdminLenderIntegrationsPage /></ProtectedRoute>
            } />
            <Route path="/admin/lender-integrations/:id" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><AdminLenderIntegrationPage /></ProtectedRoute>
            } />
            <Route path="/lender-api" element={
               <ProtectedRoute allowedRoles={LENDER_API_ROLES}><LenderApiPortalPage /></ProtectedRoute>
            } />
            <Route path="/lender-api/:tab" element={
               <ProtectedRoute allowedRoles={LENDER_API_ROLES}><LenderApiPortalPage /></ProtectedRoute>
            } />
            <Route path="/esr-api" element={
               <ProtectedRoute allowedRoles={API_CLIENT_ROLES}><EsrApiPortalPage /></ProtectedRoute>
            } />
            <Route path="/esr-api/:tab" element={
               <ProtectedRoute allowedRoles={API_CLIENT_ROLES}><EsrApiPortalPage /></ProtectedRoute>
            } />
            <Route path="/admin/system-status" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><SystemStatusPage /></ProtectedRoute>
            } />
            {/* Old deep link — bureau settings now live as a tab on the merged page. */}
            <Route path="/admin/bureau-providers" element={<Navigate to="/admin/integration-providers" replace />} />
            <Route path="/admin/integration-providers" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><AdminIntegrationProviderSettingsPage /></ProtectedRoute>
            } />
            <Route path="/admin/lenders" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'CRED2TECH_MEMBER']}><LenderConfigPage /></ProtectedRoute>
            } />
            <Route path="/admin/msme-cases" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><AdminMsmeCasesPage /></ProtectedRoute>
            } />
            <Route path="/admin/msme-cases/:caseId/allocate" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><AdminMsmeCaseAllocatePage /></ProtectedRoute>
            } />
            <Route path="/admin/transactions" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><AdminTransactionsPage /></ProtectedRoute>
            } />
            <Route path="/admin/wallet-revenue" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><AdminWalletRevenuePage /></ProtectedRoute>
            } />
            <Route path="/admin/device-analytics" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><AdminDeviceAnalyticsPage /></ProtectedRoute>
            } />
            {/* Manual data purge (CT-004-DPP right-to-erasure requests) —
                Cred2Tech's own admin only, never DSA_ADMIN. */}
            <Route path="/admin/purge" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><AdminDataPurgePage /></ProtectedRoute>
            } />
            <Route path="/admin/tickets" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'CRED2TECH_MEMBER']}><AdminTicketsListPage /></ProtectedRoute>
            } />
            <Route path="/admin/contact-submissions" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'CRED2TECH_MEMBER']}><AdminContactSubmissionsPage /></ProtectedRoute>
            } />
            <Route path="/admin/tickets/:id" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'CRED2TECH_MEMBER']}><AdminTicketDetailPage /></ProtectedRoute>
            } />
            <Route path="/admin/ticket-recipients" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'CRED2TECH_MEMBER']}><AdminTicketRecipientsPage /></ProtectedRoute>
            } />
            <Route path="/admin/notifications/send" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><AdminSendNotificationPage /></ProtectedRoute>
            } />
            <Route path="/admin/notifications/analytics" element={
               <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><AdminNotificationAnalyticsPage /></ProtectedRoute>
            } />

            {/* Feedback/support tickets — shared path for MSME + DSA/staff
                submitters (see navItems.js#msme-tickets for why this isn't
                under /msme/*); ownership is enforced server-side either way. */}
            <Route path="/tickets" element={
               <ProtectedRoute allowedRoles={['MSME_CUSTOMER', 'DSA_ADMIN', 'DSA_MEMBER', 'SUB_DSA']}><MyTicketsPage /></ProtectedRoute>
            } />
            <Route path="/tickets/:id" element={
               <ProtectedRoute allowedRoles={['MSME_CUSTOMER', 'DSA_ADMIN', 'DSA_MEMBER', 'SUB_DSA']}><MyTicketDetailPage /></ProtectedRoute>
            } />

            {/* Customers Pipeline / Wizard */}
            <Route
              path="/customers"
              element={
                <ProtectedRoute allowedRoles={['DSA_ADMIN', 'DSA_MEMBER', 'SUB_DSA']}>
                  <CustomersListPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/customers/add"
              element={
                <ProtectedRoute allowedRoles={['DSA_ADMIN', 'DSA_MEMBER', 'SUB_DSA']}>
                  <AddCustomerWizardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/customers/salaried/add"
              element={
                <ProtectedRoute allowedRoles={['DSA_ADMIN', 'DSA_MEMBER', 'SUB_DSA']}>
                  <AddSalariedCustomerWizardPage />
                </ProtectedRoute>
              }
            />

            {/* Case overview/detail page — NOT one of the 7 case-journey
                steps. Steps 4-7 (Income Summary, Bureau & Obligations, ESR,
                Proposal) render inline inside AddCustomerWizardPage now
                (?step=4..7 on /customers/add or /msme/onboarding) instead of
                separate routes, so effects that only run "while mounted"
                (bureau auto-fetch, etc.) survive across the whole journey. */}
            <Route
              path="/cases/:id"
              element={
                <ProtectedRoute allowedRoles={['DSA_ADMIN', 'DSA_MEMBER', 'SUPER_ADMIN', 'SUB_DSA', 'MSME_CUSTOMER']}>
                  <CaseDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings/lender-contacts"
              element={
                <ProtectedRoute allowedRoles={['DSA_ADMIN']}>
                  <DSALenderContactsPage />
                </ProtectedRoute>
              }
            />

            {/* Disbursement / PDD / Financials operational tools */}
            <Route
              path="/disbursements/partial"
              element={
                <ProtectedRoute allowedRoles={['DSA_ADMIN', 'DSA_MEMBER']}>
                  <PartDisbursementPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/pdd-management"
              element={
                <ProtectedRoute allowedRoles={['DSA_ADMIN', 'DSA_MEMBER']}>
                  <PddManagementPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/financials/sales-incentive"
              element={
                <ProtectedRoute allowedRoles={['DSA_ADMIN', 'DSA_MEMBER']}>
                  <SalesIncentivePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/financials/lender-commission"
              element={
                <ProtectedRoute allowedRoles={['DSA_ADMIN']}>
                  <LenderCommissionPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/financials/sub-dsa-payout"
              element={
                <ProtectedRoute allowedRoles={['DSA_ADMIN', 'SUB_DSA']}>
                  <SubDsaPayoutPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/financials/mis-reports"
              element={
                <ProtectedRoute allowedRoles={['DSA_ADMIN']}>
                  <MisReportsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/wallet"
              element={
                <ProtectedRoute allowedRoles={['DSA_ADMIN', 'DSA_MEMBER', 'SUB_DSA']}>
                  <MyWalletPage />
                </ProtectedRoute>
              }
            />

          </Route>

          {/* Fallbacks */}
          <Route path="/404" element={<NotFoundPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
      </NotificationProvider>
    </AuthProvider>
  </BrowserRouter>
);

export default AppRouter;
