import React, { useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';

// Phone-only "settings" pattern for screens made of several sections: a clean grouped list first, then ONE section per screen under a
// back-arrow header, instead of every section stacked on one long page. Which screen is showing lives in the URL (?section=...), so the
// phone's Back button returns to the list and a link such as /organization?section=legal opens that section directly.
//
//   items:         [{ id, icon, label, subtitle }]
//   renderSection: (id) => node, the section's content (the same JSX the desktop page shows)
//   header:        node shown above the list (an identity block, a summary...)
//   footer:        node shown below the list (e.g. a Log out button)
//   param:         URL parameter name (default "section")
const MobileSectionList = ({ items, renderSection, header = null, footer = null, param = 'section' }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const fromListRef = useRef(false);
  const requested = searchParams.get(param);
  const active = items.find((i) => i.id === requested);

  const open = (id) => { fromListRef.current = true; setSearchParams((p) => { const n = new URLSearchParams(p); n.set(param, id); return n; }); };
  const back = () => {
    if (fromListRef.current) { fromListRef.current = false; navigate(-1); return; }
    setSearchParams((p) => { const n = new URLSearchParams(p); n.delete(param); return n; }, { replace: true });
  };

  if (active) {
    return (
      <div className="c2t-section-detail">
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, margin: '0 0 14px -8px' }}>
          <button type="button" onClick={back} aria-label="Back" style={{ width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'transparent', border: 'none', color: 'var(--on-surface)', cursor: 'pointer' }}>
            <ChevronLeft size={24} strokeWidth={1.9} />
          </button>
          <h1 style={{ fontSize: 18, fontWeight: 700, color: 'var(--on-surface)', margin: 0 }}>{active.label}</h1>
        </div>
        {renderSection(active.id)}
      </div>
    );
  }

  return (
    <div>
      {header}
      <div style={{ background: 'var(--surface)', border: '1px solid var(--outline)' }}>
        {items.map((item, idx) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => open(item.id)}
              style={{
                width: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px', textAlign: 'left',
                background: 'transparent', border: 'none', borderTop: idx === 0 ? 'none' : '1px solid var(--outline)', color: 'var(--on-surface)', cursor: 'pointer',
              }}
            >
              <div style={{ width: 38, height: 38, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgb(var(--indigo-600, 79 70 229) / 0.08)' }}>
                <Icon size={18} strokeWidth={1.75} color="var(--primary)" />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 600 }}>{item.label}</div>
                {item.subtitle && <div style={{ fontSize: 12, color: 'var(--on-muted)', opacity: 0.7, marginTop: 2 }}>{item.subtitle}</div>}
              </div>
              <ChevronRight size={18} strokeWidth={1.75} style={{ flexShrink: 0, opacity: 0.4 }} />
            </button>
          );
        })}
      </div>
      {footer}
    </div>
  );
};

export default MobileSectionList;
