import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { api, type Capa, type Ncr, type NcrList, type Person, type QualityAudit, type QualityKpis } from '../api/client';
import { ActionBar, ChangeError, useChange } from '../components/actions';
import { Bars } from '../components/Bars';
import { DataTable, type Column } from '../components/DataTable';
import { Drawer } from '../components/Drawer';
import { Form } from '../components/Form';
import { useFollowProject, useProject } from '../components/project';
import { ErrorState, Loading } from '../components/states';
import { Tabs, useTab } from '../components/Tabs';
import { Check, Flow, Kpi, Pill } from '../components/ui';
import { WorkspaceHead } from '../components/WorkspaceHead';

const TABS = { ncr: 'NCR & CAPA', audit: 'Audit programme', review: 'Management review' };
const FILTERS: Record<string, (n: Ncr, projectId?: string) => boolean> = {
  Open: (n) => n.state !== 'Closed',
  All: () => true,
  'Critical & major': (n) => n.severity !== 'Minor',
  'This project': (n, projectId) => n.projectId === projectId,
};

const ncrColumns: Column<Ncr>[] = [
  { header: 'NCR', cell: (n) => <><span className="ref">{n.id}</span><br />{n.title}</> },
  { header: 'Project', cell: (n) => <span className="mono">{n.projectId}</span> },
  { header: 'Severity', cell: (n) => <Pill value={n.severity} /> },
  { header: 'State', cell: (n) => <Pill value={n.state} /> },
  { header: 'Owner', cell: (n) => n.ownerName },
  { header: 'Due', cell: (n) => <span style={{ color: n.late ? 'var(--crit)' : undefined }}>{n.due}</span> },
];
const capaColumns: Column<Capa>[] = [
  { header: 'CAPA', cell: (c) => <span className="mono">{c.id}</span> },
  { header: 'Action', cell: (c) => c.action },
  { header: 'Owner', cell: (c) => c.ownerName },
  { header: 'Due', cell: (c) => c.due },
  { header: 'Effectiveness measure', cell: (c) => c.measure },
  { header: 'State', cell: (c) => <Pill value={c.state} /> },
];
const auditColumns: Column<QualityAudit>[] = [
  { header: 'Audit', cell: (a) => <span className="mono">{a.id}</span> },
  { header: 'Scope', cell: (a) => a.scope },
  { header: 'Lead auditor', cell: (a) => a.leadName },
  { header: 'Date', cell: (a) => a.date },
  { header: 'Findings', cell: (a) => a.findings, numeric: true },
  { header: 'State', cell: (a) => <Pill value={a.state} /> },
];

const usePeople = () => useQuery({ queryKey: ['people'], queryFn: () => api<Person[]>('/people') });
const options = (people: Person[] = []) => people.map((p): [string, string] => [p.id, p.name]);

export function QualityPage() {
  const { ncrId } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useTab(TABS);
  const [raising, setRaising] = useState(false);
  const close = useCallback(() => navigate('/quality'), [navigate]);
  const kpis = useQuery({ queryKey: ['quality-kpis'], queryFn: () => api<QualityKpis>('/quality/kpis') });

  return (
    <>
      <WorkspaceHead title="Quality hub" subtitle="Nonconformities, corrective actions, audits and management review."
        actions={<button className="btn pri" onClick={() => setRaising(!raising)}>{raising ? 'Cancel' : '+ Raise NCR'}</button>} />
      <div className="grid g4" style={{ marginBottom: 14 }}>
        {kpis.data?.tiles.map((t) => <Kpi key={t.label} value={t.value} label={t.label} hint={t.hint} />)}
      </div>
      {raising && <RaiseNcr onDone={(id) => { setRaising(false); navigate(`/quality/${id}`); }} />}
      <Tabs tabs={TABS} current={tab} onChange={setTab} />
      {tab === 'ncr' && <Register causes={kpis.data?.causes} />}
      {tab === 'audit' && <Audits />}
      {tab === 'review' && <Review table={kpis.data?.table} />}
      {ncrId && <NcrDrawer key={ncrId} id={encodeURIComponent(ncrId)} title={ncrId} onClose={close} />}
    </>
  );
}

function RaiseNcr({ onDone }: { onDone: (id: string) => void }) {
  const { project } = useProject();
  const people = usePeople();
  const change = useChange();
  return (
    <section className="panel" style={{ marginBottom: 14 }}>
      <div className="ph"><h3>Raise nonconformity · {project?.id}</h3></div>
      <div className="pb">
        <ChangeError error={change.error} />
        <Form busy={change.isPending || !project} submit="Raise NCR"
          fields={[
            { name: 'title', label: 'What was found', full: true },
            { name: 'severity', label: 'Severity', options: ['Minor', 'Major', 'Critical'], initial: 'Major' },
            { name: 'source', label: 'Source', options: ['Field inspection', 'Design review', 'ITP hold point', 'Internal audit', 'Site diary', 'Client'] },
            { name: 'requirement', label: 'Requirement not met' },
            { name: 'cause', label: 'Apparent cause', optional: true },
            { name: 'ownerId', label: 'Owner', options: options(people.data) },
          ]}
          onSubmit={(v) => change.mutate({ path: '/ncrs', body: { ...v, projectId: project!.id } }, { onSuccess: (n) => onDone((n as Ncr).id) })} />
      </div>
    </section>
  );
}

function Register({ causes }: { causes?: QualityKpis['causes'] }) {
  const { project } = useProject();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('Open');
  const ncrs = useQuery({ queryKey: ['ncrs'], queryFn: () => api<NcrList>('/ncrs') });
  const capas = useQuery({ queryKey: ['capas'], queryFn: () => api<Capa[]>('/capas') });
  return (
    <div className="grid g3">
      <section className="panel span2">
        <div className="ph">
          <h3>NCR register</h3>
          <div className="filters">{Object.keys(FILTERS).map((f) => <button key={f} className="fbtn" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>)}</div>
        </div>
        <div className="pb tight">
          <DataTable columns={ncrColumns} rows={ncrs.data?.items.filter((n) => FILTERS[filter](n, project?.id))} error={ncrs.error} rowKey={(n) => n.id} onOpen={(n) => navigate(`/quality/${n.id}`)} empty="No NCR here." />
        </div>
      </section>
      <section className="panel">
        <div className="ph"><h3>Root causes</h3></div>
        <div className="pb">{causes ? <Bars rows={causes.map((c) => ({ label: c.label, value: c.count }))} /> : <Loading />}</div>
      </section>
      <section className="panel span3">
        <div className="ph"><h3>Corrective and preventive actions</h3></div>
        <div className="pb tight"><DataTable columns={capaColumns} rows={capas.data} error={capas.error} rowKey={(c) => c.id} empty="No CAPA." /></div>
      </section>
    </div>
  );
}

function Audits() {
  const audits = useQuery({ queryKey: ['audits-quality'], queryFn: () => api<QualityAudit[]>('/quality/audits') });
  const people = usePeople();
  const change = useChange();
  return (
    <section className="panel">
      <div className="ph"><h3>Audit programme</h3></div>
      <div className="pb tight"><DataTable columns={auditColumns} rows={audits.data} error={audits.error} rowKey={(a) => a.id} empty="No audit planned." /></div>
      <div className="pb">
        <h3>Schedule an audit</h3>
        <ChangeError error={change.error} />
        <Form key={audits.data?.length} busy={change.isPending} submit="Schedule"
          fields={[{ name: 'scope', label: 'Scope', full: true }, { name: 'date', label: 'Date', type: 'date' }, { name: 'leadId', label: 'Lead auditor', options: options(people.data) }]}
          onSubmit={(v) => change.mutate({ path: '/quality/audits', body: v })} />
      </div>
    </section>
  );
}

function Review({ table }: { table?: QualityKpis['table'] }) {
  const items = useQuery({ queryKey: ['management-review'], queryFn: () => api<{ label: string; done: boolean }[]>('/quality/management-review') });
  return (
    <div className="grid g2">
      <section className="panel">
        <div className="ph"><h3>Management review pack</h3></div>
        <div className="pb">
          {items.error && <ErrorState error={items.error} />}
          {items.data?.map((i) => <Check key={i.label} on={i.done} label={i.label} disabled onClick={() => {}} />)}
        </div>
      </section>
      <section className="panel">
        <div className="ph"><h3>Quality KPIs</h3></div>
        <div className="pb tight">
          <DataTable columns={[{ header: 'KPI', cell: (r) => r.kpi }, { header: 'Actual', cell: (r) => r.actual, numeric: true }, { header: 'Target', cell: (r) => r.target, numeric: true }]}
            rows={table} error={null} rowKey={(r) => r.kpi} empty="No KPI." />
        </div>
      </section>
    </div>
  );
}

function NcrDrawer({ id, title, onClose }: { id: string; title: string; onClose: () => void }) {
  const ncr = useQuery({ queryKey: ['ncr', id], queryFn: () => api<Ncr>(`/ncrs/${id}`) });
  const list = useQuery({ queryKey: ['ncrs'], queryFn: () => api<NcrList>('/ncrs') });
  const change = useChange();
  const n = ncr.data;
  useFollowProject(n?.projectId);

  return (
    <Drawer reference={title} title={n?.title ?? 'Nonconformity'} onClose={onClose}
      footer={n && <ActionBar actions={n.actions} busy={change.isPending} onRun={(name) => change.mutate({ path: `/ncrs/${id}/actions/${name}`, version: n.version })} />}>
      {ncr.error && <ErrorState error={ncr.error} />}
      {!n && !ncr.error && <Loading />}
      {n && list.data && (
        <>
          <Flow steps={list.data.flow} current={n.state} />
          <ChangeError error={change.error} />
          <dl className="facts">
            <dt>Severity</dt><dd><Pill value={n.severity} /></dd>
            <dt>Requirement</dt><dd>{n.requirement}</dd>
            <dt>Source</dt><dd>{n.source}</dd>
            <dt>Owner</dt><dd>{n.ownerName}</dd>
            <dt>Raised / due</dt><dd>{n.raised} / {n.due}{n.late && <> <Pill value="Overdue" /></>}</dd>
            <dt>CAPA</dt><dd>{n.capaId ?? '—'}</dd>
            {n.reopenCount > 0 && <><dt>Reopened</dt><dd>{n.reopenCount} time(s)</dd></>}
          </dl>
          {n.state !== 'Closed' && (
            <>
              <h3>Analysis and action</h3>
              <Form key={n.version} busy={change.isPending} submit="Save"
                fields={[
                  { name: 'disposition', label: 'Disposition', options: list.data.dispositions, initial: n.disposition, optional: true },
                  { name: 'cause', label: 'Cause category', initial: n.cause, optional: true },
                  { name: 'rootCause', label: 'Root-cause analysis', type: 'textarea', initial: n.rootCause, optional: true, full: true },
                  { name: 'correctiveAction', label: 'Corrective action', type: 'textarea', initial: n.correctiveAction, optional: true, full: true },
                  { name: 'effectivenessMeasure', label: 'Effectiveness measure', initial: n.effectivenessMeasure, optional: true, full: true },
                ]}
                onSubmit={(v) => change.mutate({ path: `/ncrs/${id}`, method: 'PATCH', body: v, version: n.version })} />
            </>
          )}
          <h3>History</h3>
          <div className="list">{n.history.map((h, i) => <div className="li" key={i}><div className="b"><div className="t">{h.text}</div><div className="s">{h.date}</div></div></div>)}</div>
        </>
      )}
    </Drawer>
  );
}
