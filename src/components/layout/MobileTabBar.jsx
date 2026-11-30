import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { tabBarVisible } from '../../constants/mobileTabs';

// Native-app style bottom navigation for phones: the few places people go all day, plus "More" which opens the full menu
// (the existing slide-in drawer). Rendered only on phones by the layouts; the CSS also hides it above 768px as a second guard.
//
// tabs: [{ id, label, icon, path, match?(pathname) }]  (first match wins for the active highlight)
// hideOn: path prefixes where the bar is not shown (long full-screen flows such as the customer wizards)
export const TAB_BAR_HEIGHT = 56;

const TEXT_FIELD = /^(text|search|email|tel|url|password|number|date|datetime-local|month|time|week)$/i;
const isTyping = (el) => !!el && ((el.tagName === 'INPUT' && TEXT_FIELD.test(el.type || 'text')) || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

/** True while someone is typing: the on-screen keyboard is up, so a bottom bar would only get in the way. */
export function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onIn = (e) => { if (isTyping(e.target)) setOpen(true); };
    const onOut = () => setOpen(false);
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    return () => { document.removeEventListener('focusin', onIn); document.removeEventListener('focusout', onOut); };
  }, []);
  return open;
}

export { tabBarVisible };

const MobileTabBar = ({ tabs, onMore, moreActive = false, hideOn = [] }) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const keyboard = useKeyboardOpen();
  if (keyboard || !tabBarVisible(pathname, hideOn)) return null;

  return (
    <nav className="c2t-tabbar" aria-label="Main navigation">
      {tabs.map((t) => {
        const on = t.match ? t.match(pathname) : pathname === t.path;
        const Icon = t.icon;
        return (
          <button key={t.id} type="button" className={on ? 'c2t-tab c2t-tab--on' : 'c2t-tab'} aria-current={on ? 'page' : undefined} onClick={() => { if (!on) navigate(t.path); }}>
            <Icon size={20} strokeWidth={on ? 2.4 : 1.9} aria-hidden="true" />
            <span>{t.label}</span>
          </button>
        );
      })}
      <button type="button" className={moreActive ? 'c2t-tab c2t-tab--on' : 'c2t-tab'} onClick={onMore} data-tour="mobile-more-button">
        <Menu size={20} strokeWidth={1.9} aria-hidden="true" />
        <span>More</span>
      </button>
    </nav>
  );
};

export default MobileTabBar;
