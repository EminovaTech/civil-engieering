import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type AuditPage, type DelegationLimits, type Source } from '../api/client';
import { ChangeError, useChange } from '../components/actions';
import { Form } from '../components/Form';
import { Tabs, useTab } from '../components/Tabs';
import { Pill } from '../components/ui';
import { DataTable, type Column } from '../components/DataTable';
import { WorkspaceHead } from '../components/WorkspaceHead';
import { dateTime } from '../format';

const columns: Column<AuditPage['items'][number]>[] = [
  { header: 'When', cell: (a) => <span className="mono">{dateTime(a.timestamp)}</span> },
  { header: 'Who', cell: (a) => a.actorName },
  { header: 'Action', cell: (a) => a.action },
  { header: 'Reference', cell: (a) => <span className="mono">{a.reference}</span> },
];

function AuditLog() {
  const [page, setPage] = useState(1);
  const audit = useQuery({ queryKey: ['audit', page], queryFn: () => api<AuditPage>(`/audit?page=${page}&pageSize=20`), placeholderData: keepPreviousData });
  const pages = audit.data ? Math.max(1, Math.ceil(audit.data.total / audit.data.pageSize)) : 1;
  return (
      <section className="panel">
        <div className="ph">
          <h3>Audit log</h3>
          <button className="btn sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span className="small muted">{page} / {pages}</span>
          <button className="btn sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
        <div className="pb tight">
          <DataTable columns={columns} rows={audit.data?.items} error={audit.error} rowKey={(a) => a.id} empty="No entries yet." />
        </div>
      </section>
  );
}

const TABS = { audit: 'Audit log', workflows: 'BPMN / DMN', connectors: 'Connector registry', ai: 'AI runs', templates: 'Templates', roles: 'Roles & DoA', integrations: 'Integrations', environments: 'Platform & targets' };

type Row = Record<string, string | number>;

/** A read-only register of the administration API. */
function Register({ path, headers }: { path: string; headers: [key: string, header: string][] }) {
  const list = useQuery({ queryKey: ['admin', path], queryFn: () => api<Row[]>(`/admin/${path}`) });
  return (
    <section className="panel"><div className="pb tight">
      <DataTable rows={list.data} error={list.error} rowKey={(r) => String(r[headers[0][0]]) + r[headers[1][0]]} empty="Nothing."
        columns={headers.map(([key, header]) => ({ header, cell: (r: Row) => key === 'confidence' ? `${Math.round(Number(r[key]) * 100)}%` : r[key] }))} />
    </div></section>
  );
}

function Connectors() {
  const sources = useQuery({ queryKey: ['sources'], queryFn: () => api<Source[]>('/sources') });
  const change = useChange();
  return (
    <section className="panel">
      <div className="ph"><h3>Tender sources</h3><span className="small muted">Disabling stops the next refresh from reading the source.</span></div>
      <ChangeError error={change.error} />
      <div className="pb tight">
        <DataTable rows={sources.data} error={sources.error} rowKey={(x) => x.id} empty="No source." columns={[
          { header: 'Source', cell: (x) => x.name },
          { header: 'Method', cell: (x) => <span className="small">{x.kind}</span> },
          { header: 'Terms', cell: (x) => <span className="small">{x.terms}</span> },
          { header: 'Status', cell: (x) => <Pill value={x.enabled ? x.status : 'Disabled'} /> },
          { header: 'Kill switch', cell: (x) => <button className="btn sm" disabled={change.isPending} onClick={() => change.mutate({ path: `/sources/${x.id}/actions/${x.enabled ? 'disable' : 'enable'}` })}>{x.enabled ? 'Disable' : 'Enable'}</button> },
        ]} />
      </div>
    </section>
  );
}

function Roles() {
  const limits = useQuery({ queryKey: ['limits'], queryFn: () => api<DelegationLimits>('/delegation-limits') });
  const change = useChange();
  return (
    <>
      <section className="panel" style={{ marginBottom: 14 }}>
        <div className="ph"><h3>Delegation of authority (change approval, ZAR)</h3></div>
        <div className="pb">
          <ChangeError error={change.error} />
          {limits.data && (
            <Form key={`${limits.data.pm}-${limits.data.md}`} busy={change.isPending} submit="Save limits"
              fields={[{ name: 'pm', label: 'Project manager limit', type: 'number', initial: limits.data.pm }, { name: 'md', label: 'Director limit', type: 'number', initial: limits.data.md }]}
              onSubmit={(v) => change.mutate({ path: '/delegation-limits', method: 'PUT', body: { pm: Number(v.pm), md: Number(v.md) } })} />
          )}
        </div>
      </section>
      <Register path="roles" headers={[['label', 'Role'], ['account', 'Account'], ['email', 'E-mail']]} />
    </>
  );
}

function Templates() {
  const list = useQuery({ queryKey: ['admin', 'templates'], queryFn: () => api<string[]>('/admin/templates') });
  return <section className="panel"><div className="pb"><div className="filters">{list.data?.map((t) => <span className="chip" key={t}>{t}</span>)}</div></div></section>;
}

function Environments() {
  const env = useQuery({ queryKey: ['admin', 'environments'], queryFn: () => api<{ stack: Row[]; targets: Row[] }>('/admin/environments') });
  return (
    <>
      <section className="panel" style={{ marginBottom: 14 }}><div className="ph"><h3>Target platform stack</h3></div><div className="pb tight">
        <DataTable rows={env.data?.stack} error={env.error} rowKey={(r) => String(r.layer)} empty="Nothing." columns={[{ header: 'Layer', cell: (r) => r.layer }, { header: 'Component', cell: (r) => r.component }, { header: 'Responsibility', cell: (r) => r.duty }]} />
      </div></section>
      <section className="panel"><div className="ph"><h3>Non-functional targets</h3></div><div className="pb tight">
        <DataTable rows={env.data?.targets} error={env.error} rowKey={(r) => String(r.attribute)} empty="Nothing." columns={[{ header: 'Attribute', cell: (r) => r.attribute }, { header: 'Target', cell: (r) => r.target }]} />
      </div></section>
    </>
  );
}

export function AdminPage() {
  const [tab, setTab] = useTab(TABS);
  const queryClient = useQueryClient();
  const reset = useMutation({ mutationFn: () => api('/demo/reset', { method: 'POST' }), onSuccess: () => queryClient.invalidateQueries() });
  // The reset route exists in the mock API only.
  const mock = !import.meta.env.VITE_API_URL;

  return (
    <>
      <WorkspaceHead title="Administration" subtitle="Audit log, connectors, delegations and platform registers."
        actions={mock && (
          <button className="btn danger" disabled={reset.isPending} onClick={() => window.confirm('Restore the sample data? All changes and the audit log will be lost.') && reset.mutate()}>
            Reset demo data
          </button>
        )} />
      {reset.error && <div className="note crit" role="alert">{reset.error.message}</div>}
      <Tabs tabs={TABS} current={tab} onChange={setTab} />
      {tab === 'audit' && <AuditLog />}
      {tab === 'workflows' && <Register path="workflows" headers={[['name', 'Definition'], ['type', 'Type'], ['version', 'Version'], ['steps', 'Tasks / rules'], ['active', 'Active']]} />}
      {tab === 'connectors' && <Connectors />}
      {tab === 'ai' && <Register path="ai-runs" headers={[['id', 'Run'], ['useCase', 'Use case'], ['context', 'Context'], ['model', 'Model'], ['promptVersion', 'Prompt'], ['evidence', 'Evidence'], ['confidence', 'Conf.'], ['review', 'Reviewer'], ['timestamp', 'Time']]} />}
      {tab === 'templates' && <Templates />}
      {tab === 'roles' && <Roles />}
      {tab === 'integrations' && <Register path="integrations" headers={[['name', 'System'], ['status', 'Status'], ['detail', 'Detail']]} />}
      {tab === 'environments' && <Environments />}
    </>
  );
}
