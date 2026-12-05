import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Star } from 'lucide-react';
import SectionCard from '../ui/SectionCard';
import { useAuth } from '../../context/AuthContext';
import { NAV_ITEMS } from '../../constants/navItems';
import { getTopNavIds, recordNavUsage, NAV_USAGE_CHANGE_EVENT } from '../../utils/navUsage';

// The five sidebar options this user opens most, ranked by how often, as one-click shortcuts.
// Only options the user's role can open are offered; the home page itself is left out.
const FrequentShortcuts = ({ isMobile }) => {
  const { user, hasRole } = useAuth();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    window.addEventListener(NAV_USAGE_CHANGE_EVENT, bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener(NAV_USAGE_CHANGE_EVENT, bump);
      window.removeEventListener('storage', bump);
    };
  }, []);

  const items = useMemo(() => {
    const allowed = NAV_ITEMS.filter((i) => i.path !== '/' && !i.disabled && (!i.roles || i.roles.some((r) => hasRole(r))));
    const byId = new Map(allowed.map((i) => [i.id, i]));
    return getTopNavIds(user?.id, allowed.map((i) => i.id), 5).map((t) => ({ ...byId.get(t.id), count: t.count }));
    // tick re-reads the counts when they change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, hasRole, tick]);

  return (
    <SectionCard
      title="Your shortcuts"
      subtitle="The options you open most, ranked by use"
      delay={0.05}
      actions={<Star size={14} color="var(--warning)" />}
    >
      {items.length === 0 ? (
        <p style={{ margin: 0, padding: 20, fontSize: 13, color: 'var(--on-muted)' }}>
          Open options from the sidebar and your five most-used ones will appear here.
        </p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(190px, 1fr))', gap: 1, background: 'var(--outline)' }}>
          {items.map((item, i) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.id}
                to={item.path}
                // Opening from here counts as use too, so the ranking stays true.
                onClick={() => recordNavUsage(user?.id, item.id)}
                style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px', background: 'var(--surface)', color: 'var(--on-surface)', textDecoration: 'none' }}
              >
                <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--on-muted)', width: 14 }}>{i + 1}</span>
                {Icon && <Icon size={16} color="var(--primary)" style={{ flexShrink: 0 }} />}
                <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
                <span title={`Opened ${item.count} time${item.count === 1 ? '' : 's'}`} style={{ fontSize: 10, color: 'var(--on-muted)' }}>{item.count}×</span>
                <ArrowUpRight size={13} color="var(--on-muted)" />
              </Link>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
};

export default FrequentShortcuts;
