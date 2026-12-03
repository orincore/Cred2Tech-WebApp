import React, { useState, useEffect } from 'react';
import { Outlet, useLocation, matchPath } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { MsmeAuthProvider, useMsmeAuth } from '../context/MsmeAuthContext';
import MsmeSidebar from '../components/layout/MsmeSidebar';
import ConfirmModal from '../components/ui/ConfirmModal';
import { getInitials } from '../utils/helpers';
import { TOAST_OPTIONS } from '../constants/toastOptions';
import UsageTracker from '../components/UsageTracker';
import MobileTabBar, { TAB_BAR_HEIGHT, tabBarVisible, useKeyboardOpen } from '../components/layout/MobileTabBar';
import { tabsForRole, TAB_BAR_HIDDEN_ON } from '../constants/mobileTabs';
import { ROUTE_TITLES } from '../routes/routeTitles';

// Shell for the MSME direct portal. Mirrors AppLayout's responsive sidebar
// behavior; the /msme/login route renders bare (no chrome).
const LayoutContent = () => {
  const { user, logout } = useMsmeAuth();
  const location = useLocation();
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const [showMobileSidebar, setShowMobileSidebar] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      const mobile = window.innerWidth <= 768;
      setIsMobile(mobile);
      if (mobile) {
        setIsSidebarOpen(false);
      } else {
        setIsSidebarOpen(true);
        setShowMobileSidebar(false);
      }
    };

    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Phones: native-style bottom tab bar + the page's name in the top bar (hooks stay above the login early-return below).
  const typing = useKeyboardOpen();
  const tabs = isMobile ? tabsForRole('MSME_CUSTOMER') : null;
  const tabBarShown = !!tabs && tabBarVisible(location.pathname, TAB_BAR_HIDDEN_ON);
  const tabBarOn = tabBarShown && !typing;
  const tabPaths = tabBarShown ? tabs.map((t) => t.path) : []; // already on the bar: not repeated in the menu
  const pageTitle = (ROUTE_TITLES.find((e) => matchPath({ path: e.path, end: true }, location.pathname)) || {}).title;

  const isLoginPage = location.pathname.includes('/login');
  if (isLoginPage) {
    return <Outlet />;
  }

  const toggleSidebar = () => {
    if (isMobile) {
      setShowMobileSidebar(!showMobileSidebar);
    } else {
      setIsSidebarOpen(!isSidebarOpen);
    }
  };

  return (
    <div className="app-shell" style={{ position: 'relative' }}>
      {/* Mobile Overlay */}
      {isMobile && showMobileSidebar && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.5)',
            zIndex: 400, // dims the top bar and tab bar too; the drawer (410) sits above it
          }}
          onClick={() => setShowMobileSidebar(false)}
        />
      )}

      <MsmeSidebar
        isOpen={isSidebarOpen}
        isMobile={isMobile}
        showMobile={showMobileSidebar}
        onClose={() => setShowMobileSidebar(false)}
        user={user}
        onLogout={() => setShowLogoutConfirm(true)}
        hiddenPaths={tabPaths}
      />

      <div
        className="app-main"
        style={{
          marginLeft: !isMobile && isSidebarOpen ? 'var(--sidebar-width)' : '0',
          transition: 'margin-left 0.3s ease',
          width: '100%',
        }}
      >
        {/* Sidebar Toggle Button - Desktop */}
        {!isMobile && (
          <button
            onClick={toggleSidebar}
            style={{
              position: 'fixed',
              top: '80px',
              left: isSidebarOpen ? 'var(--sidebar-width)' : '0',
              zIndex: 200,
              width: '24px',
              height: '48px',
              background: 'var(--surface)',
              border: '1px solid var(--outline)',
              borderLeft: isSidebarOpen ? 'none' : '1px solid var(--outline)',
              borderRadius: '0 8px 8px 0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              transition: 'all 0.3s ease',
              boxShadow: isSidebarOpen ? '2px 2px 8px rgba(0,0,0,0.1)' : '-2px 2px 8px rgba(0,0,0,0.1)',
              fontSize: '16px',
              fontWeight: 'bold',
              color: 'var(--on-surface)',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--surface-low)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--surface)'; }}
            title={isSidebarOpen ? 'Hide Sidebar' : 'Show Sidebar'}
          >
            {isSidebarOpen ? '<' : '>'}
          </button>
        )}

        {/* Mobile Header */}
        {isMobile && (
          <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            height: '50px',
            background: 'var(--surface)',
            borderBottom: '1px solid var(--outline)',
            zIndex: 300,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 16px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
          }}>
            <button
              onClick={toggleSidebar}
              style={{
                width: '40px',
                height: '40px',
                background: 'transparent',
                border: 'none',
                borderRadius: '8px',
                display: tabBarShown ? 'none' : 'flex', // the bar's "More" tab opens the same menu
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <span style={{ fontSize: '20px', color: 'var(--on-surface)' }}>
                {showMobileSidebar ? '✕' : '☰'}
              </span>
            </button>

            <div className="c2t-topbar-title">{pageTitle && pageTitle !== 'Not Found' ? pageTitle : ''}</div>

            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              background: 'var(--on-surface)',
              display: tabBarShown ? 'none' : 'flex', // the menu (More) already shows the account
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '14px',
              fontWeight: 700,
              color: 'var(--surface)',
              border: '2px solid var(--outline)',
            }}>
              {getInitials(user?.name || 'U')}
            </div>
          </div>
        )}

        <main className="page-content" style={{ paddingTop: isMobile ? 50 : 0, paddingBottom: tabBarOn ? `calc(${TAB_BAR_HEIGHT}px + env(safe-area-inset-bottom))` : 0 }}>
          <Outlet />
        </main>
      </div>

      {tabs && <MobileTabBar tabs={tabs} hideOn={TAB_BAR_HIDDEN_ON} moreActive={showMobileSidebar} onMore={() => setShowMobileSidebar(true)} />}

      <ConfirmModal
        isOpen={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={() => { setShowLogoutConfirm(false); logout(); }}
        title="Confirm Logout"
        message="Are you sure you want to logout? You will need to sign in again to access your account."
        confirmLabel="Logout"
        cancelLabel="Cancel"
        danger
      />
    </div>
  );
};

const MsmeLayout = () => (
  <MsmeAuthProvider>
    <LayoutContent />
    <Toaster position="top-right" toastOptions={TOAST_OPTIONS} />
    <UsageTracker />
  </MsmeAuthProvider>
);

export default MsmeLayout;
