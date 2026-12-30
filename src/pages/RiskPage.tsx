import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { api, type HseItem, type Person, type Risk } from '../api/client';
import { ActionBar, ChangeError, useChange } from '../components/actions';
import { DataTable, type Column } from '../components/DataTable';
import { Drawer } from '../components/Drawer';
import { Form, type Field } from '../components/Form';
import { useFollowProject, useProject } from '../components/project';
import { ErrorState, Loading } from '../components/states';
import { Tabs, useTab } from '../components/Tabs';
import { Pill } from '../components/ui';
import { WorkspaceHead } from '../components/WorkspaceHead';

const TABS = { risks: 'Risk register', hse: 'HSE & environment', compliance: 'SA compliance', registrations: 'Registrations' };
const SCALE = [1, 2, 3, 4, 5];
const RATINGS = SCALE.map(String);

const riskColumns: Column<Risk>[] = [
  { header: 'Risk', cell: (r) => <><span className="ref">{r.id}</span><br />{r.title}</> },
  { header: 'Project', cell: (r) => <span className="mono">{r.projectId}</span> },
  { header: 'L×C', cell: (r) => r.score, numeric: true },
  { header: 'Level', cell: (r) => <Pill value={r.level} /> },
  { header: 'Owner', cell: (r) => r.ownerName },
  { header: 'Due', cell: (r) => r.due },
  { header: 'State', cell: (r) => <Pill value={r.state} /> },
];

const usePeople = () => useQuery({ queryKey: ['people'], queryFn: () => api<Person[]>('/people') });
const options = (people: Person[] = []) => people.map((p): [string, string] => [p.id, p.name]);

export function RiskPage() {
  const { riskId } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useTab(TABS);
  const close = useCallback(() => navigate('/risk'), [navigate]);
  return (
    <>
      <WorkspaceHead title="Risk, HSE & compliance" subtitle="Enterprise and project risk, HSE and environmental obligations, South African compliance and registrations." />
      <Tabs tabs={TABS} current={tab} onChange={setTab} />
      {tab === 'risks' && <Risks />}
      {tab === 'hse' && <Hse />}
      {tab === 'compliance' && <Compliance />}
      {tab === 'registrations' && <Registrations />}
      {riskId && <RiskDrawer key={riskId} id={encodeURIComponent(riskId)} title={riskId} onClose={close} />}
    </>
  );
}

function Risks() {
  const { project } = useProject();
  const navigate = useNavigate();
  const [cell, setCell] = useState<[number, number]>();
  const [adding, setAdding] = useState(false);
  const risks = useQuery({ queryKey: ['risks'], queryFn: () => api<Risk[]>('/risks') });
  const open = risks.data?.filter((r) => r.state !== 'Closed') ?? [];
  const rows = cell ? risks.data?.filter((r) => r.state !== 'Closed' && r.likelihood === cell[0] && r.consequence === cell[1]) : risks.data;
  const people = usePeople();
  const change = useChange();

  return (
    <div className="grid g3">
      <section className="panel">
        <div className="ph"><h3>5 × 5 matrix</h3>{cell && <button className="btn sm ghost" onClick={() => setCell(undefined)}>Clear</button>}</div>
        <div className="pb">
          <div className="heat">
            <div />
            {SCALE.map((c) => <div className="h" key={c}>C{c}</div>)}
            {[...SCALE].reverse().map((l) => (
              <div key={l} style={{ display: 'contents' }}>
                <div className="rl">L{l}</div>
                {SCALE.map((c) => {
                  const score = l * c;
                  const level = score >= 15 ? 4 : score >= 10 ? 3 : score >= 5 ? 2 : 1;
                  const count = open.filter((r) => r.likelihood === l && r.consequence === c).length;
                  return (
                    <button key={c} className={`c l${level} ${cell?.[0] === l && cell[1] === c ? 'sel' : ''}`} aria-label={`Likelihood ${l}, consequence ${c}: ${count} open risk(s)`} onClick={() => setCell([l, c])}>
                      {count || ''}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <p className="small muted">Open risks. Click a cell to filter.</p>
        </div>
      </section>
      <section className="panel span2">
        <div className="ph"><h3>Register{cell && ` · L${cell[0]} × C${cell[1]}`}</h3><button className="btn sm" onClick={() => setAdding(!adding)}>{adding ? 'Cancel' : '+ Add risk'}</button></div>
        {adding && (
          <div className="pb">
            <ChangeError error={change.error} />
            <Form busy={change.isPending} submit="Add risk"
              fields={[
                { name: 'title', label: 'Risk', full: true },
                { name: 'projectId', label: 'Scope', options: [...(project ? [[project.id, `${project.id} · project`] as [string, string]] : []), ['ENT', 'Enterprise']] },
                { name: 'category', label: 'Category' },
                { name: 'likelihood', label: 'Likelihood', options: RATINGS, initial: '3' },
                { name: 'consequence', label: 'Consequence', options: RATINGS, initial: '3' },
                { name: 'ownerId', label: 'Owner', options: options(people.data) },
                { name: 'due', label: 'Treatment due', type: 'date' },
                { name: 'treatment', label: 'Treatment', type: 'textarea', full: true },
              ]}
              onSubmit={(v) => change.mutate({ path: '/risks', body: { ...v, likelihood: Number(v.likelihood), consequence: Number(v.consequence) } }, { onSuccess: () => setAdding(false) })} />
          </div>
        )}
        <div className="pb tight">
          <DataTable columns={riskColumns} rows={rows} error={risks.error} rowKey={(r) => r.id} onOpen={(r) => navigate(`/risk/${r.id}`)} empty="No risk here." />
        </div>
      </section>
    </div>
  );
}

function RiskDrawer({ id, title, onClose }: { id: string; title: string; onClose: () => void }) {
  const risk = useQuery({ queryKey: ['risk', id], queryFn: () => api<Risk>(`/risks/${id}`) });
  const people = usePeople();
  const change = useChange();
  const [rebaselining, setRebaselining] = useState(false);
  const r = risk.data;
  useFollowProject(r?.projectId === 'ENT' ? undefined : r?.projectId);

  return (
    <Drawer reference={title} title={r?.title ?? 'Risk'} onClose={onClose}
      footer={r && (
        <ActionBar actions={r.actions} busy={change.isPending}
          onRun={(name) => (name === 'rebaseline' ? setRebaselining(true) : change.mutate({ path: `/risks/${id}/actions/${name}`, version: r.version }))} />
      )}>
      {risk.error && <ErrorState error={risk.error} />}
      {!r && !risk.error && <Loading />}
      {r && (
        <>
          <ChangeError error={change.error} />
          {rebaselining && (
            <>
              <h3>Rebaseline</h3>
              <Form busy={change.isPending} submit="Confirm new date"
                fields={[{ name: 'due', label: 'New due date', type: 'date' }, { name: 'reason', label: 'Reason' }]}
                onSubmit={(v) => change.mutate({ path: `/risks/${id}/actions/rebaseline`, body: v, version: r.version }, { onSuccess: () => setRebaselining(false) })} />
            </>
          )}
          <dl className="facts">
            <dt>Score</dt><dd>{r.likelihood} × {r.consequence} = {r.score} <Pill value={r.level} /></dd>
            <dt>State</dt><dd><Pill value={r.state} /></dd>
            <dt>Category</dt><dd>{r.category}</dd>
            <dt>Owner</dt><dd>{r.ownerName}</dd>
            <dt>Treatment due</dt><dd>{r.due}</dd>
            <dt>Treatment</dt><dd>{r.treatment}</dd>
          </dl>
          {r.state !== 'Closed' && people.data && (
            <>
              <h3>Reassess</h3>
              <Form key={r.version} busy={change.isPending} submit="Save"
                fields={[
                  { name: 'likelihood', label: 'Likelihood', options: RATINGS, initial: r.likelihood },
                  { name: 'consequence', label: 'Consequence', options: RATINGS, initial: r.consequence },
                  { name: 'ownerId', label: 'Owner', options: options(people.data), initial: r.ownerId },
                  { name: 'treatment', label: 'Treatment', type: 'textarea', initial: r.treatment, full: true },
                ]}
                onSubmit={(v) => change.mutate({ path: `/risks/${id}`, method: 'PATCH', body: { ...v, likelihood: Number(v.likelihood), consequence: Number(v.consequence) }, version: r.version })} />
            </>
          )}
          {r.history.length > 0 && <h3>History</h3>}
          <div className="list">{r.history.map((h, i) => <div className="li" key={i}><div className="b"><div className="t">{h.text}</div><div className="s">{h.date}</div></div></div>)}</div>
        </>
      )}
    </Drawer>
  );
}

const evidenceField: Field = { name: 'file', label: 'Evidence file', type: 'file', full: true };

function Hse() {
  const [closing, setClosing] = useState<HseItem>();
  const items = useQuery({ queryKey: ['hse'], queryFn: () => api<HseItem[]>('/hse') });
  const change = useChange();
  const columns: Column<HseItem>[] = [
    { header: 'Item', cell: (h) => <><span className="ref">{h.id}</span><br />{h.title}</> },
    { header: 'Project', cell: (h) => <span className="mono">{h.projectId}</span> },
    { header: 'Type', cell: (h) => h.type },
    { header: 'Severity', cell: (h) => <Pill value={h.severity} /> },
    { header: 'Due', cell: (h) => h.due },
    { header: 'State', cell: (h) => <><Pill value={h.state} />{h.evidence && <div className="small muted">{h.evidence}</div>}</> },
    { header: 'Action', cell: (h) => h.actions.map((a) => <button key={a.name} className="btn sm" disabled={!a.allowed} onClick={() => setClosing(h)}>{a.label}</button>) },
  ];
  return (
    <section className="panel">
      <div className="ph"><h3>HSE, environmental authorisations and design risk</h3></div>
      {closing && (
        <div className="pb">
          <h3>Close {closing.id}</h3>
          <ChangeError error={change.error} />
          <Form busy={change.isPending} submit="Close item" fields={[evidenceField]}
            onSubmit={(_, file) => change.mutate({ path: `/hse/${closing.id}/actions/close`, body: {}, version: closing.version, file }, { onSuccess: () => setClosing(undefined) })} />
        </div>
      )}
      <div className="pb tight"><DataTable columns={columns} rows={items.data} error={items.error} rowKey={(h) => h.id} empty="No item." /></div>
    </section>
  );
}

interface ComplianceRow { area: string; control: string; owner: string; status: string; level: 'good' | 'warn' | 'crit' }

function Compliance() {
  const rows = useQuery({ queryKey: ['compliance'], queryFn: () => api<ComplianceRow[]>('/compliance') });
  return (
    <section className="panel">
      <div className="ph"><h3>South African compliance configuration</h3><span className="small muted">to be validated by competent professionals</span></div>
      <div className="pb tight">
        <DataTable rows={rows.data} error={rows.error} rowKey={(r) => r.area} empty="Nothing configured."
          columns={[
            { header: 'Area', cell: (r) => r.area }, { header: 'Product control', cell: (r) => r.control }, { header: 'Validation owner', cell: (r) => r.owner },
            { header: 'Status', cell: (r) => <Pill value={r.status} kind={r.level} /> },
          ]} />
      </div>
    </section>
  );
}

function Registrations() {
  const [renewing, setRenewing] = useState<Person>();
  const people = usePeople();
  const change = useChange();
  const columns: Column<Person>[] = [
    { header: 'Person', cell: (p) => p.name },
    { header: 'Position', cell: (p) => p.position },
    { header: 'Registration', cell: (p) => <span className="mono">{p.registration?.number}</span> },
    { header: 'Expires', cell: (p) => p.registration?.expires },
    { header: 'Status', cell: (p) => <Pill value={p.registration!.status} /> },
    { header: 'Action', cell: (p) => p.registration?.status !== 'Valid' && <button className="btn sm" onClick={() => setRenewing(p)}>Record renewal</button> },
  ];
  return (
    <section className="panel">
      <div className="ph"><h3>Professional registrations</h3><span className="small muted">an expired registration blocks approval</span></div>
      {renewing && (
        <div className="pb">
          <h3>Renewal for {renewing.name}</h3>
          <ChangeError error={change.error} />
          <Form busy={change.isPending} submit="Record renewal" fields={[{ name: 'expires', label: 'New expiry date', type: 'date' }, evidenceField]}
            onSubmit={(v, file) => change.mutate({ path: `/people/${renewing.id}/renewal`, body: v, file }, { onSuccess: () => setRenewing(undefined) })} />
        </div>
      )}
      <div className="pb tight"><DataTable columns={columns} rows={people.data?.filter((p) => p.registration)} error={people.error} rowKey={(p) => p.id} empty="No registration." /></div>
    </section>
  );
}
