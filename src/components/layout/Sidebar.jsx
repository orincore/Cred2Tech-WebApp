import React, { useState, useEffect } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeftRight, LogOut, Search, ChevronUp, MessageSquarePlus, Sun, Moon, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { NAV_ITEMS } from '../../constants/navItems';
import { FEEDBACK_SUBMITTER_ROLES, API_CLIENT_ROLES } from '../../constants/roles';
import useEsrApiFeatures from '../../hooks/useEsrApiFeatures';
import Badge from '../ui/Badge';
import ConfirmModal from '../ui/ConfirmModal';
import SavedAccountsModal from '../auth/SavedAccountsModal';
import { getInitials } from '../../utils/helpers';
import Logo from '../Logo';
import PoweredBy from '../PoweredBy';
import FeedbackModal from '../feedback/FeedbackModal';
import { ticketService } from '../../api/ticketService';
import { contactSubmissionService } from '../../api/contactSubmissionService';
import { demoRequestService } from '../../api/demoRequestService';
import { getUnallocatedDirectMsmeCount } from '../../api/adminMsmeService';
import InstallAppButton from '../InstallAppButton';

const TICKET_ADMIN_ROLES = ['SUPER_ADMIN', 'CRED2TECH_MEMBER'];
const UNREAD_POLL_MS = 30000;

// hiddenPaths (phones only): destinations already on the bottom tab bar, left out of this menu so nothing appears twice.
const Sidebar = ({ isOpen, isMobile, showMobile, onClose, hiddenPaths = [] }) => {
  const { user, logout, hasRole, accessCount, openAccessSwitcher, savedAccounts, canSaveCurrentAccount, logoutCurrentAccount } = useAuth();
  // ESR API clients: which of their sidebar sections to show comes from the server's feature flags (no request at all for any other role).
  const isApiClient = hasRole(API_CLIENT_ROLES);
  const esrFeatures = useEsrApiFeatures({ enabled: isApiClient });
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const canSubmitFeedback = FEEDBACK_SUBMITTER_ROLES.includes(user?.role);

  const [showAccounts, setShowAccounts] = useState(false);
  // The account that would take over when this one signs out (the first other saved account), named in the confirmation.
  const nextAccount = (savedAccounts || []).find((a) => !user || String(a.id) !== String(user.id)) || null;

  // Signs out of this account only. With another account saved the app carries on in that one; otherwise it is a normal sign-out.
  const handleLogout = async () => {
    const outcome = await logoutCurrentAccount();
    if (outcome === 'signed_out') navigate('/login');
  };
  const handleLogoutAll = () => { setShowAccounts(false); logout(); navigate('/login'); };

  const [searchQuery, setSearchQuery] = useState('');

  // Sidebar lives outside <Outlet> in AppLayout, so it never remounts
  // across a route change — a query typed here to jump to e.g. "Add
  // Customer" otherwise stayed in this state for the rest of the session,
  // silently filtering the whole nav list down to whatever it still
  // matched (often nothing) on every later page, which read as "the
  // sidebar went blank." Clearing it on every navigation is what a
  // remount would have done for free.
  useEffect(() => {
    setSearchQuery('');
  }, [location.pathname]);

  // Ticket unread badge — only ever updates when the admin explicitly marks
  // a ticket as read (see AdminTicketsListPage/AdminTicketDetailPage), never
  // just by opening a list/detail page. Polled rather than pushed, since
  // this app has no generic notification stream to piggyback on.
  const [unreadTicketCount, setUnreadTicketCount] = useState(0);
  useEffect(() => {
    if (!TICKET_ADMIN_ROLES.some((r) => hasRole(r))) return;
    let cancelled = false;
    const poll = () => ticketService.unreadCount().then((c) => { if (!cancelled) setUnreadTicketCount(c); }).catch(() => {});
    poll();
    const interval = setInterval(poll, UNREAD_POLL_MS);
    return () => { cancelled = true; clearInterval(interval); };
  }, [hasRole]);

  // Same polling pattern as the ticket badge above, for the Website Leads
  // nav item — combines both tabs on AdminContactSubmissionsPage (Contact
  // Requests + Demo Requests) into one badge count.
  const [unreadContactCount, setUnreadContactCount] = useState(0);
  const [unreadDemoCount, setUnreadDemoCount] = useState(0);
  useEffect(() => {
    if (!TICKET_ADMIN_ROLES.some((r) => hasRole(r))) return;
    let cancelled = false;
    const poll = () => {
      contactSubmissionService.unreadCount().then((c) => { if (!cancelled) setUnreadContactCount(c); }).catch(() => {});
      demoRequestService.unreadCount().then((c) => { if (!cancelled) setUnreadDemoCount(c); }).catch(() => {});
    };
    poll();
    const interval = setInterval(poll, UNREAD_POLL_MS);
    return () => { cancelled = true; clearInterval(interval); };
  }, [hasRole]);

  // Direct MSME Leads badge: how many leads are still waiting to be allocated
  // to a DSA. Same polling pattern as above (SUPER_ADMIN only - that is who
  // sees the nav item), plus an immediate refresh when the allocate page
  // dispatches 'admin-msme-leads-changed', so allocating a lead doesn't leave
  // the old count showing for up to 30 seconds.
  const [unallocatedMsmeCount, setUnallocatedMsmeCount] = useState(0);
  useEffect(() => {
    if (!hasRole('SUPER_ADMIN')) return;
    let cancelled = false;
    const poll = () => getUnallocatedDirectMsmeCount().then((c) => { if (!cancelled) setUnallocatedMsmeCount(c); }).catch(() => {});
    poll();
    const interval = setInterval(poll, UNREAD_POLL_MS);
    window.addEventListener('admin-msme-leads-changed', poll);
    return () => { cancelled = true; clearInterval(interval); window.removeEventListener('admin-msme-leads-changed', poll); };
  }, [hasRole]);

  // Virtual Workspace gate — a DSA-role user only sees the nav items in
  // virtual_workspace_restricted_nav_item_ids when it's a real array;
  // null means unrestricted (sees everything their role allows). auth.
  // controller.js#getMe computes which list this actually is: the
  // platform-wide Free-tier list when the workspace isn't active at all,
  // or the tenant's subscribed PLAN's own feature_nav_item_ids when it's
  // active and that plan restricts something (a lower paid tier can limit
  // features too, not just Free) — Sidebar.jsx itself doesn't need to know
  // which case it is, just apply whatever list (or lack of one) it got.
  // Scoped explicitly to DSA roles so SUPER_ADMIN/CRED2TECH_MEMBER nav is
  // never affected by a tenant's VW flag, regardless of what it says.
  const isDsaRole = hasRole(['DSA_ADMIN', 'DSA_MEMBER', 'SUB_DSA']);
  const restrictedNavItemIds = isDsaRole ? user?.virtual_workspace_restricted_nav_item_ids : null;
  const isVirtualWorkspaceGated = Array.isArray(restrictedNavItemIds);

  const visibleItems = NAV_ITEMS
    .filter((item) => {
      if (item.roles && !item.roles.some((r) => hasRole(r))) return false;
      if (isVirtualWorkspaceGated && !restrictedNavItemIds.includes(item.id)) return false;
      if (item.esrFlags && !item.esrFlags.some((f) => esrFeatures.flag(f))) return false;
      if (searchQuery && !item.label.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      if (isMobile && !searchQuery && hiddenPaths.includes(item.path)) return false; // already a tab on the bottom bar
      return true;
    })
    .map((item) => {
      if (item.id === 'admin-tickets' && unreadTicketCount > 0) return { ...item, badge: String(unreadTicketCount) };
      if (item.id === 'admin-msme-cases' && unallocatedMsmeCount > 0) return { ...item, badge: String(unallocatedMsmeCount) };
      if (item.id === 'admin-contact-submissions' && (unreadContactCount + unreadDemoCount) > 0) {
        return { ...item, badge: String(unreadContactCount + unreadDemoCount) };
      }
      return item;
    });

  // Determine sidebar visibility
  const sidebarVisible = isMobile ? showMobile : isOpen;
  
  // Handle link click for mobile - close sidebar
  const handleLinkClick = () => {
    if (isMobile && onClose) {
      onClose();
    }
  };
  
  return (
    <aside style={{
      width: isMobile ? 'min(84vw, 320px)' : 'var(--sidebar-width)',
      background: 'var(--sidebar-bg)',
      minHeight: '100dvh',
      height: '100dvh',
      position: 'fixed',
      top: 0,
      // Phones: slides in from the RIGHT, the same side as the "More" tab that opens it. Larger screens: from the left, as before.
      ...(isMobile
        ? { right: sidebarVisible ? 0 : 'calc(-1 * min(84vw, 320px) - 8px)' }
        : { left: sidebarVisible ? 0 : 'calc(-1 * var(--sidebar-width))' }),
      bottom: 0,
      display: 'flex',
      flexDirection: 'column',
      zIndex: isMobile ? 410 : 100, // phones: above the top bar (300) and tab bar (140)
      ...(isMobile ? { borderLeft: '1px solid var(--sidebar-border)' } : { borderRight: '1px solid var(--sidebar-border)' }),
      transition: isMobile ? 'right 0.3s ease' : 'left 0.3s ease',
      boxShadow: isMobile && sidebarVisible ? '-4px 0 16px rgba(0,0,0,0.3)' : 'none',
    }}>
      {/* Header / Logo */}
      <div style={{
        padding: '24px 20px 16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
      }}>
        <Logo size="medium" surface="sidebar" />
        {canSubmitFeedback && (
          <button
            data-tour="sidebar-feedback"
            onClick={() => setIsFeedbackOpen(true)}
            title="Submit feedback or report an issue"
            aria-label="Submit feedback or report an issue"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 30,
              height: 30,
              borderRadius: 8,
              background: 'transparent',
              border: '1px solid var(--outline)',
              color: '#94a3b8',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <MessageSquarePlus size={16} />
          </button>
        )}
      </div>

      {/* Search Bar & Theme Toggle */}
      <div data-tour="sidebar-search" style={{ padding: '0 12px 20px', display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          background: 'var(--surface)',
          border: '1px solid var(--outline)',
          borderRadius: 8,
          padding: '6px 10px',
          flex: 1,
          minWidth: 0,
        }}>
          <Search size={14} color="var(--on-muted)" />
          <input
            // type="search" (not "text") is what actually stops Chrome's
            // saved-profile autofill (name/email/address) here — Chrome
            // routinely ignores autocomplete="off" on plain text inputs for
            // its profile-data heuristic, but doesn't apply that heuristic
            // to type="search" fields. WebkitAppearance neutralizes the
            // native search-field styling (rounded corners, built-in clear
            // button) so it still matches this custom look.
            type="search"
            name="nav-search-query"
            id="nav-search"
            placeholder="Search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoComplete="off"
            data-lpignore="true"
            data-form-type="other"
            style={{
              border: 'none',
              outline: 'none',
              background: 'transparent',
              fontSize: 12,
              color: 'var(--on-surface)',
              flex: 1,
              width: '100%',
              WebkitAppearance: 'none',
              appearance: 'none',
            }}
          />
        </div>

        {/* Theme Toggle */}
        <button
          data-tour="sidebar-theme-toggle"
          onClick={toggleTheme}
          style={{
            width: 34,
            height: 34,
            borderRadius: 8,
            background: 'var(--surface)',
            border: '1px solid var(--outline)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: 'var(--on-surface)',
            transition: 'all 0.2s ease',
            flexShrink: 0,
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'var(--surface-low)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'var(--surface)';
          }}
          title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
        >
          {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
        </button>
      </div>

      {/* Nav section label */}
      <div style={{ padding: '10px 20px 6px', display: 'flex', alignItems: 'center', gap: 8 }}>
        <ChevronUp size={12} color="#94a3b8" />
        <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--on-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Navigation
        </p>
      </div>

      {/* Nav items */}
      <nav data-tour="sidebar-nav-list" style={{ flex: 1, padding: '0 12px', display: 'flex', flexDirection: 'column', gap: 2, overflowY: 'auto' }} className="custom-scrollbar">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          // NavLink's default matching is prefix-based, so a parent path like
          // "/users" stays highlighted on any nested route ("/users/create")
          // unless told otherwise. That's fine when no other nav item owns
          // that nested route (e.g. "/customers" should stay active on
          // "/customers/add"), but when a sibling item exists for the nested
          // path itself, prefix matching makes both items light up together —
          // force an exact match here so only the sibling that actually owns
          // the current route is highlighted.
          const hasSiblingSubRoute = NAV_ITEMS.some((other) => other.path !== item.path && other.path.startsWith(`${item.path}/`));
          return (
            <NavLink
              key={item.id}
              to={item.path}
              end={item.path === '/' || hasSiblingSubRoute}
              onClick={item.disabled ? (e) => e.preventDefault() : handleLinkClick}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              style={{
                opacity: item.disabled ? 0.45 : 1,
                cursor: item.disabled ? 'not-allowed' : 'pointer',
              }}
            >
              {({ isActive }) => (
                <>
                  <Icon size={16} color={isActive ? 'var(--on-surface)' : 'var(--on-muted)'} style={{ flexShrink: 0 }} />
                  <span style={{ flex: 1 }}>{item.label}</span>
                  {item.badge && (
                    <span style={{
                      fontSize: 10,
                      fontWeight: 700,
                      background: 'var(--bg)',
                      color: 'var(--on-muted)',
                      padding: '2px 6px',
                      borderRadius: 4,
                    }}>
                      {item.badge}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Phones only (the button renders nothing on wide screens, inside the installed app, or on an organisation's site) */}
      <InstallAppButton variant="nav" onAction={handleLinkClick} />

      {/* Footer: profile, plus the "Powered by" strip on a white-label organisation's site */}
      <div style={{ borderTop: '1px solid var(--sidebar-border)', flexShrink: 0 }}>
      <div
        data-tour="sidebar-profile"
        style={{
        padding: '16px 20px',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        cursor: 'pointer',
      }}
      onClick={() => navigate('/profile')}
      title="View profile"
      >
        {/* Avatar */}
        <div style={{
          width: 32,
          height: 32,
          borderRadius: 0,
          background: 'var(--on-surface)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 12,
          fontWeight: 700,
          color: 'var(--surface)',
          flexShrink: 0,
        }}>
          {getInitials(user?.name || 'U')}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{
            color: 'var(--on-surface)',
            fontSize: 13,
            fontWeight: 700,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            lineHeight: 1.2,
          }}>
            {user?.name || 'User'}
          </p>
          <p style={{
            color: 'var(--on-muted)',
            fontSize: 11,
            fontWeight: 500,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            marginTop: 2,
          }}>
            {user?.email || 'user@cred2tech.com'}
          </p>
        </div>
        {/* Logout: one confirmation, then sign out. Stops the click so it does not also open the profile. */}
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setShowLogoutConfirm(true); }}
          title="Logout"
          aria-label="Logout"
          style={{
            width: 30,
            height: 30,
            background: 'transparent',
            border: '1px solid transparent',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: 'var(--on-muted)',
            transition: 'all 0.15s ease',
            flexShrink: 0,
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--surface)'; e.currentTarget.style.color = 'var(--error)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--on-muted)'; }}
        >
          <LogOut size={15} />
        </button>
      </div>
      {accessCount > 1 && (
        <button type="button" onClick={openAccessSwitcher} className="btn btn-secondary btn-sm"
          style={{ margin: '0 20px 12px', width: 'calc(100% - 40px)', display: 'inline-flex', gap: 6, alignItems: 'center', justifyContent: 'center' }}>
          <ArrowLeftRight size={14} aria-hidden="true" /> Switch account
        </button>
      )}
      {canSaveCurrentAccount && (
        <button type="button" onClick={() => setShowAccounts(true)} className="btn btn-secondary btn-sm" data-tour="sidebar-accounts"
          style={{ margin: '0 20px 12px', width: 'calc(100% - 40px)', display: 'inline-flex', gap: 6, alignItems: 'center', justifyContent: 'center' }}>
          <Users size={14} aria-hidden="true" /> {savedAccounts && savedAccounts.length > 1 ? `Accounts (${savedAccounts.length})` : 'Accounts'}
        </button>
      )}
      <PoweredBy inline align="left" style={{ padding: '10px 20px 14px', borderTop: '1px solid var(--sidebar-border)', color: 'var(--on-muted)' }} />
      </div>
      <SavedAccountsModal isOpen={showAccounts} onClose={() => setShowAccounts(false)} onLogoutAll={handleLogoutAll} />
      <ConfirmModal
        isOpen={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={() => { setShowLogoutConfirm(false); handleLogout(); }}
        title="Confirm Logout"
        message={nextAccount
          ? `Log out of ${user?.name || 'this account'}? You will be switched to ${nextAccount.name || nextAccount.email}, who stays signed in.`
          : 'Are you sure you want to logout? You will need to sign in again to access your account.'}
        confirmLabel="Logout"
        cancelLabel="Cancel"
        danger
      />
      {canSubmitFeedback && (
        <FeedbackModal isOpen={isFeedbackOpen} onClose={() => setIsFeedbackOpen(false)} />
      )}
    </aside>
  );
};

export default Sidebar;
