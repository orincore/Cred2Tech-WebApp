import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BookOpen, FileSearch, FlaskConical, KeyRound, LayoutDashboard, Link2, ListChecks, Webhook } from 'lucide-react';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import NotificationBell from '../../components/notifications/NotificationBell';
import { lenderApiPortal, apiError, isFeatureOff } from '../../api/lenderApiService';
import { Card, PageFrame } from '../whitelabel/atoms';
import { Notice, Sharp, useAsync } from '../esrapi/common';
import {
  LenderApiProvider, LenderOverviewTab, LenderAccessTab, LenderWordsTab, LenderSandboxTab, LenderWebhooksTab, LenderCallsTab,
} from './AdminLenderIntegrationPage';
import { useAuth } from '../../context/AuthContext';

// The lender's own dashboard (role LENDER_API_ADMIN / LENDER_API_MEMBER). Cred2Tech only creates the access; the lender's people generate
// their own keys, allow their own addresses, set their own webhook and read the docs here. It reuses the Super Admin screens through
// LenderApiProvider, on routes that are locked to the signed-in lender's own integration. Going live, pausing, money mode and the sourcing-partner
// list stay with Cred2Tech and are not drawn.
const portalApi = { api: lenderApiPortal, mode: 'portal' };

function DocsTab({ d }) {
  const q = useAsync(() => lenderApiPortal.docs(), []);
  const download = async () => {
    const blob = await lenderApiPortal.postman();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'cred2tech-lender-api.postman.json'; a.click(); URL.revokeObjectURL(url);
  };
  const openapi = q.data?.openapi;
  const save = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(openapi, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = 'cred2tech-lender-api.openapi.json'; a.click(); URL.revokeObjectURL(url);
  };
  if (q.loading && !q.data) return <LoadingSpinner />;
  if (q.error) return <Notice tone="error">{apiError(q.error)}</Notice>;
  const paths = Object.entries(openapi?.paths || {});
  return (
    <>
      <Card title="Everything you need to integrate" subtitle={`Address: ${q.data.api_base}/lender/v1`}
        actions={(
          <>
            <button type="button" className="btn btn-secondary btn-sm" onClick={save}>Download OpenAPI</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={download}>Download Postman collection</button>
          </>
        )}>
        <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.7 }}>
          <li>Create a <b>test key</b> and add the <b>IP address</b> your calls come from (Keys &amp; IP addresses). Without an address nothing is accepted.</li>
          <li>Create <b>test cases</b>, then call the API against them from your CRM or Postman. They are fake data and affect no real case.</li>
          <li>Set your <b>webhook</b> if you want updates pushed to you, and your own <b>status words</b> if you use different names.</li>
          <li>When the checklist on Overview is complete, tell Cred2Tech and we take you live.</li>
        </ol>
        <p style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 0 }}>Send your key in the <code>Authorization: Bearer</code> header. Every change needs an <code>Idempotency-Key</code> header (8 to 128 characters).</p>
      </Card>
      <div style={{ height: 16 }} />
      <Card title="Endpoints" subtitle="Generated from the live API, so it is always current">
        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
          <tbody>
            {paths.flatMap(([path, ops]) => Object.entries(ops).filter(([m]) => ['get', 'post', 'put', 'patch', 'delete'].includes(m)).map(([m, op]) => (
              <tr key={`${m} ${path}`} style={{ borderTop: '1px solid var(--border)' }}>
                <td style={{ padding: '6px 8px', whiteSpace: 'nowrap', fontWeight: 700 }}>{m.toUpperCase()}</td>
                <td style={{ padding: '6px 8px', fontFamily: 'ui-monospace, monospace' }}>{path}</td>
                <td style={{ padding: '6px 8px', color: 'var(--text-secondary)' }}>{op.summary || ''}</td>
              </tr>
            )))}
          </tbody>
        </table>
      </Card>
    </>
  );
}

const TABS = [
  { id: 'overview', label: 'Overview', subtitle: 'Your integration at a glance', icon: LayoutDashboard, Component: LenderOverviewTab },
  { id: 'access', label: 'Keys & IP addresses', subtitle: 'Your API keys and the addresses allowed to call', icon: KeyRound, Component: LenderAccessTab },
  { id: 'words', label: 'Status words', subtitle: 'Your own names for case statuses', icon: ListChecks, Component: LenderWordsTab },
  { id: 'sandbox', label: 'Test cases', subtitle: 'Fake cases to try the API on', icon: FlaskConical, Component: LenderSandboxTab },
  { id: 'webhooks', label: 'Webhooks', subtitle: 'Where we push updates to you', icon: Webhook, Component: LenderWebhooksTab },
  { id: 'calls', label: 'Call log', subtitle: 'Every call made with your keys', icon: FileSearch, Component: LenderCallsTab },
  { id: 'docs', label: 'API docs', subtitle: 'How to call the API', icon: BookOpen, Component: DocsTab },
];

export default function LenderApiPortalPage() {
  const { tab } = useParams();
  const { hasRole } = useAuth();
  const q = useAsync(() => lenderApiPortal.get(), []);
  const bell = <NotificationBell />;
  const current = TABS.find((t) => t.id === tab) || TABS[0];
  const Current = current.Component;
  const d = q.data;

  if (q.error && isFeatureOff(q.error) && !d) {
    return <PageFrame icon={Link2} title="Lender API" actions={bell}><Sharp><Notice tone="warning" title="Not switched on">The lender API is not enabled on this server.</Notice></Sharp></PageFrame>;
  }
  return (
    <LenderApiProvider value={portalApi}>
      <PageFrame icon={current.icon} title={current.label} subtitle={d ? `${d.lender.name} · ${current.subtitle}` : current.subtitle} actions={bell}>
        <Sharp>
          {q.loading && !d ? <LoadingSpinner /> : q.error && !d ? <Notice tone="error">{apiError(q.error)}</Notice> : (
            <>
              {hasRole('LENDER_API_MEMBER') && <Notice tone="info" title="Read-only access">You can look but not change anything. Ask an administrator on your team.</Notice>}
              <Current d={d} reload={q.reload} />
            </>
          )}
        </Sharp>
      </PageFrame>
    </LenderApiProvider>
  );
}
