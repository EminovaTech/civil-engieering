import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { api, type Change, type DelegationLimits, type Finance } from '../api/client';
import { ActionBar, ChangeError, useChange } from '../components/actions';
import { DataTable, type Column } from '../components/DataTable';
import { Drawer } from '../components/Drawer';
import { Form } from '../components/Form';
import { useFollowProject, useProject } from '../components/project';
import { ErrorState, Loading } from '../components/states';
import { Tabs, useTab } from '../components/Tabs';
import { Flow, Kpi, Pill } from '../components/ui';
import { WorkspaceHead } from '../components/WorkspaceHead';
import { millions, rand } from '../format';

const TABS = { changes: 'Change & variation', budget: 'Budget & invoices', obligations: 'Obligations & notices' };
const FLOW = ['Logged', 'Screened', 'Impact assessed', 'Submitted', 'Approved', 'Implemented', 'Verified'];
const TRIGGERS = ['Client instruction', 'Site condition', 'Contractor delay', 'Statutory', 'Design development'];
const IMPACTS = { tech: 'Technical', sched: 'Schedule', fee: 'Fee', risk: 'Risk', contract: 'Contract' } as const;
type Impact = keyof typeof IMPACTS;

interface Invoice { id: string; period: string; amount: number; status: string }
interface Obligation { id: string; obligation: string; source: string; timeBar: string; owner: string; status: string; level: 'good' | 'warn' | 'crit' }

const changeColumns: Column<Change>[] = [
  { header: 'Change event', cell: (c) => <><span className="ref">{c.id}</span><br />{c.title}</> },
  { header: 'Trigger', cell: (c) => c.trigger },
  { header: 'Fee impact', cell: (c) => rand(c.fee), numeric: true },
  { header: 'Days', cell: (c) => c.days, numeric: true },
  { header: 'Notice', cell: (c) => c.notice || '—' },
  { header: 'State', cell: (c) => <Pill value={c.state} /> },
];

export function CommercialPage() {
  const { project } = useProject();
  const { changeId } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useTab(TABS);
  const close = useCallback(() => navigate('/comm'), [navigate]);
  const finance = useQuery({ queryKey: ['finance', project?.id], queryFn: () => api<Finance>(`/projects/${project!.id}/finance`), enabled: !!project });
  const f = finance.data;
  const over = f && f.variance < 0;

  return (
    <>
      <WorkspaceHead title="Commercial control" subtitle={`${project?.name ?? ''}. Changes, budget, forecast, invoices and obligations.`} />
      {finance.error && <ErrorState error={finance.error} />}
      {f && (
        <div className="grid g4" style={{ marginBottom: 14 }}>
          <Kpi value={millions(f.baseline)} label="Current baseline" hint="Original fee and approved variations" />
          <Kpi value={millions(f.pendingValue)} label="Pending change value" hint={`${f.pendingCount} event(s) awaiting decision`} />
          <Kpi value={f.cpi.toFixed(2)} label="Cost performance (CPI)" hint="Earned ÷ actual" />
          <Kpi value={millions(f.forecast)} label="Estimate at completion" hint={over ? `Over baseline by ${millions(-f.variance)}` : 'Within baseline'} />
        </div>
      )}
      <Tabs tabs={TABS} current={tab} onChange={setTab} />
      {project && tab === 'changes' && <Changes key={project.id} projectId={project.id} />}
      {project && tab === 'budget' && <Budget projectId={project.id} finance={f} />}
      {project && tab === 'obligations' && <Obligations projectId={project.id} />}
      {changeId && <ChangeDrawer key={changeId} id={encodeURIComponent(changeId)} title={changeId} onClose={close} />}
    </>
  );
}

function Changes({ projectId }: { projectId: string }) {
  const navigate = useNavigate();
  const [logging, setLogging] = useState(false);
  const changes = useQuery({ queryKey: ['changes', projectId], queryFn: () => api<Change[]>(`/changes?projectId=${projectId}`) });
  const limits = useQuery({ queryKey: ['limits'], queryFn: () => api<DelegationLimits>('/delegation-limits') });
  const change = useChange();
  return (
    <section className="panel">
      <div className="ph"><h3>Change events · {projectId}</h3><button className="btn sm" onClick={() => setLogging(!logging)}>{logging ? 'Cancel' : '+ Log change'}</button></div>
      {logging && (
        <div className="pb">
          <ChangeError error={change.error} />
          <Form busy={change.isPending} submit="Log change"
            fields={[
              { name: 'title', label: 'Change', full: true },
              { name: 'trigger', label: 'Trigger', options: TRIGGERS },
              { name: 'notice', label: 'Notice or authority', optional: true },
              { name: 'fee', label: 'Fee impact (ZAR)', type: 'number' },
              { name: 'days', label: 'Days', type: 'number' },
            ]}
            onSubmit={(v) => change.mutate({ path: '/changes', body: { ...v, projectId, fee: Number(v.fee), days: Number(v.days) } }, { onSuccess: () => setLogging(false) })} />
        </div>
      )}
      <div className="pb tight"><DataTable columns={changeColumns} rows={changes.data} error={changes.error} rowKey={(c) => c.id} onOpen={(c) => navigate(`/comm/${c.id}`)} empty="No change event." /></div>
      {limits.data && (
        <div className="pb"><div className="note"><b>Delegation of authority.</b> Project manager up to {rand(limits.data.pm)} · Executive approver up to {rand(limits.data.md)} · Board above.</div></div>
      )}
    </section>
  );
}

function Budget({ projectId, finance }: { projectId: string; finance?: Finance }) {
  const invoices = useQuery({ queryKey: ['invoices', projectId], queryFn: () => api<Invoice[]>(`/projects/${projectId}/invoices`) });
  return (
    <div className="grid g2">
      <section className="panel">
        <div className="ph"><h3>Fee position</h3></div>
        <div className="pb">
          {!finance && <Loading />}
          {finance && (
            <dl className="facts">
              <dt>Original fee</dt><dd>{rand(finance.original)}</dd>
              <dt>Approved variations</dt><dd>{rand(finance.approvedVariations)}</dd>
              <dt>Current baseline</dt><dd><b>{rand(finance.baseline)}</b></dd>
              <dt>Pending changes</dt><dd>{rand(finance.pendingValue)}</dd>
              <dt>Actual cost</dt><dd>{rand(finance.actual)}</dd>
              <dt>Earned value</dt><dd>{rand(finance.earned)}</dd>
              <dt>Estimate at completion</dt><dd><b>{rand(finance.forecast)}</b></dd>
              <dt>Variance at completion</dt><dd style={{ color: finance.variance < 0 ? 'var(--crit)' : 'var(--good)' }}>{rand(finance.variance)}</dd>
            </dl>
          )}
        </div>
      </section>
      <section className="panel">
        <div className="ph"><h3>Invoices</h3><span className="small muted">the ERP remains the ledger of record</span></div>
        <div className="pb tight">
          <DataTable rows={invoices.data} error={invoices.error} rowKey={(i) => i.id} empty="No invoice."
            columns={[
              { header: 'Invoice', cell: (i) => <span className="mono">{i.id}</span> }, { header: 'Period', cell: (i) => i.period },
              { header: 'Amount', cell: (i) => rand(i.amount), numeric: true }, { header: 'Status', cell: (i) => <Pill value={i.status} /> },
            ]} />
        </div>
      </section>
    </div>
  );
}

function Obligations({ projectId }: { projectId: string }) {
  const rows = useQuery({ queryKey: ['obligations', projectId], queryFn: () => api<Obligation[]>(`/projects/${projectId}/obligations`) });
  return (
    <section className="panel">
      <div className="ph"><h3>Obligation register</h3></div>
      <div className="pb tight">
        <DataTable rows={rows.data} error={rows.error} rowKey={(o) => o.id} empty="No obligation."
          columns={[
            { header: 'Obligation', cell: (o) => o.obligation }, { header: 'Source', cell: (o) => o.source }, { header: 'Time bar', cell: (o) => o.timeBar },
            { header: 'Owner', cell: (o) => o.owner }, { header: 'Status', cell: (o) => <Pill value={o.status} kind={o.level} /> },
          ]} />
      </div>
    </section>
  );
}

const answer = (value: boolean | null) => (value === null ? '' : value ? 'yes' : 'no');

function ChangeDrawer({ id, title, onClose }: { id: string; title: string; onClose: () => void }) {
  const record = useQuery({ queryKey: ['change', id], queryFn: () => api<Change>(`/changes/${id}`) });
  const change = useChange();
  const c = record.data;
  useFollowProject(c?.projectId);

  return (
    <Drawer reference={title} title={c?.title ?? 'Change event'} onClose={onClose}
      footer={c && <ActionBar actions={c.actions} busy={change.isPending} onRun={(name) => change.mutate({ path: `/changes/${id}/actions/${name}`, version: c.version })} />}>
      {record.error && <ErrorState error={record.error} />}
      {!c && !record.error && <Loading />}
      {c && (
        <>
          <Flow steps={FLOW} current={c.state} />
          <ChangeError error={change.error} />
          <dl className="facts">
            <dt>Trigger</dt><dd>{c.trigger}</dd>
            <dt>Fee impact</dt><dd>{rand(c.fee)}</dd>
            <dt>Days</dt><dd>{c.days}</dd>
            <dt>Notice</dt><dd>{c.notice || '—'}</dd>
            {!c.editable && Object.entries(IMPACTS).map(([key, label]) => (
              <div key={key} style={{ display: 'contents' }}><dt>{label} impact</dt><dd>{answer(c.impacts[key as Impact]) || 'not assessed'}</dd></div>
            ))}
          </dl>
          {c.editable && (
            <>
              <h3>Impact assessment</h3>
              <Form key={c.version} busy={change.isPending} submit="Save"
                fields={[
                  ...Object.entries(IMPACTS).map(([key, label]) => ({ name: key, label: `${label} impact`, options: [['yes', 'Yes'], ['no', 'No']] as [string, string][], initial: answer(c.impacts[key as Impact]), optional: true })),
                  { name: 'amount', label: 'Fee impact (ZAR)', type: 'number', initial: c.fee },
                  { name: 'days', label: 'Days', type: 'number', initial: c.days },
                  { name: 'notice', label: 'Notice or authority', initial: c.notice, optional: true },
                ]}
                onSubmit={(v) => change.mutate({
                  path: `/changes/${id}`, method: 'PATCH', version: c.version,
                  body: {
                    fee: Number(v.amount), days: Number(v.days), notice: v.notice,
                    impacts: Object.fromEntries(Object.keys(IMPACTS).map((k) => [k, v[k] ? v[k] === 'yes' : null])),
                  },
                })} />
            </>
          )}
        </>
      )}
    </Drawer>
  );
}
