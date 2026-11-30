import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Wallet } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/axiosInstance';
import NotificationBell from '../notifications/NotificationBell';

// Phone top bar, right side: the notification bell and the wallet balance, once, for the whole app. On a phone every page used to
// repeat these two items in its own header and spend a row on them; with this in the top bar the pages start straight at their content
// (AppLayout marks the shell `data-topbar-status` so each page's own copy is hidden, see index.css `.c2t-ph-status`).
const WALLET_ROLES = ['DSA_ADMIN', 'DSA_MEMBER', 'SUB_DSA'];

const TopBarStatus = () => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [balance, setBalance] = useState(null);
  const hasWallet = WALLET_ROLES.includes(user?.role);

  // Re-read softly when the person moves between screens, so a recharge or a charge shows up without a manual refresh.
  useEffect(() => {
    if (!hasWallet) { setBalance(null); return undefined; }
    let cancelled = false;
    api.get('/wallet/balance').then((res) => { if (!cancelled) setBalance(res.data.balance); }).catch(() => {});
    return () => { cancelled = true; };
  }, [hasWallet, pathname]);

  return (
    <div className="c2t-topbar-status">
      <NotificationBell />
      {balance !== null && (
        <button type="button" className="c2t-wallet-chip" onClick={() => navigate('/wallet')} title="View wallet" aria-label={`Wallet balance ${balance.toLocaleString()} credits`}>
          <Wallet size={14} />
          <span>{balance.toLocaleString()}</span>
        </button>
      )}
    </div>
  );
};

export default TopBarStatus;
