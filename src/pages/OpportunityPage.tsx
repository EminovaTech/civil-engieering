import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, type Opportunity, type OpportunityList } from '../api/client';
import { ActionBar, ChangeError, useChange } from '../components/actions';
import { Bars } from '../components/Bars';
import { DataTable, type Column } from '../components/DataTable';
import { Drawer } from '../components/Drawer';
import { Form } from '../components/Form';
import { useProject } from '../components/project';
import { ErrorState, Loading } from '../components/states';
import { Flow, Pill } from '../components/ui';
import { WorkspaceHead } from '../components/WorkspaceHead';
import { millions, rand } from '../format';
import { DISCIPLINES, PROVINCES } from './TenderPage';

const CRITERIA = { fit: 'Strategic fit', prob: 'Win probability', margin: 'Margin', risk: 'Risk profile', partner: 'Partnering', cost: 'Cost to bid' } as const;
const CHECKS = { conflict: 'Conflict of interest cleared', integrity: 'Integrity check cleared', eligibility: 'Eligibility confirmed', capacity: 'Capacity confirmed' } as const;
const FILTERS: Record<string, (o: Opportunity) => boolean> = {
  Active: (o) => !['Awarded', 'Lost'].includes(o.stage),
  All: () => true,
  Awarded: (o) => o.stage === 'Awarded',
  Lost: (o) => o.stage === 'Lost',
};

const columns: Column<Opportunity>[] = [
  { header: 'Opportunity', cell: (o) => <><span className="ref">{o.id}</span><br />{o.name}</> },
  { header: 'Client', cell: (o) => <>{o.client}<br /><span className="small muted">{o.route}</span></> },
  { header: 'Value', cell: (o) => millions(o.value), numeric: true },
  { header: 'Deadline', cell: (o) => o.deadline },
  { header: 'Stage', cell: (o) => <Pill value={o.stage} /> },
  { header: 'Score', cell: (o) => `${o.total}/30`, numeric: true },
  { header: 'Probability', cell: (o) => `${o.probability}%`, numeric: true },
];

export function OpportunityPage() {
  const { opportunityId } = useParams();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('Active');
  const [capturing, setCapturing] = useState(false);
  const close = useCallback(() => navigate('/opp'), [navigate]);
  const list = useQuery({ queryKey: ['opportunities'], queryFn: () => api<OpportunityList>('/opportunities') });
  const change = useChange();

  return (
    <>
      <WorkspaceHead title="Opportunity & proposal" subtitle="Lead capture, eligibility checks, bid or no-bid scoring, proposal and award."
        actions={<button className="btn pri" onClick={() => setCapturing(!capturing)}>{capturing ? 'Cancel' : '+ Capture lead'}</button>} />
      {capturing && (
        <section className="panel" style={{ marginBottom: 14 }}>
          <div className="ph"><h3>Capture lead</h3></div>
          <div className="pb">
            <ChangeError error={change.error} />
            <Form busy={change.isPending} submit="Capture"
              fields={[
                { name: 'name', label: 'Opportunity', full: true },
                { name: 'client', label: 'Client' },
                { name: 'route', label: 'Procurement route' },
                { name: 'value', label: 'Estimated value (ZAR)', type: 'number' },
                { name: 'deadline', label: 'Deadline', type: 'date' },
                { name: 'sector', label: 'Sector', options: DISCIPLINES },
                { name: 'province', label: 'Province', options: PROVINCES },
              ]}
              onSubmit={(v) => change.mutate({ path: '/opportunities', body: { ...v, value: Number(v.value) } }, { onSuccess: (o) => { setCapturing(false); navigate(`/opp/${(o as Opportunity).id}`); } })} />
          </div>
        </section>
      )}
      <div className="grid g3">
        <section className="panel span2">
          <div className="ph">
            <h3>Pipeline</h3>
            <div className="filters">{Object.keys(FILTERS).map((f) => <button key={f} className="fbtn" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>)}</div>
          </div>
          <div className="pb tight">
            <DataTable columns={columns} rows={list.data?.items.filter(FILTERS[filter])} error={list.error} rowKey={(o) => o.id} onOpen={(o) => navigate(`/opp/${o.id}`)} empty="No opportunity here." />
          </div>
        </section>
        <section className="panel">
          <div className="ph"><h3>Funnel by value</h3></div>
          <div className="pb">{list.data ? <Bars rows={list.data.funnel.map((f) => ({ label: `${f.stage} (${f.count})`, value: f.value, text: `${(f.value / 1e6).toFixed(1)}m` }))} /> : <Loading />}</div>
        </section>
      </div>
      {opportunityId && <OpportunityDrawer key={opportunityId} id={encodeURIComponent(opportunityId)} title={opportunityId} onClose={close} />}
    </>
  );
}

function OpportunityDrawer({ id, title, onClose }: { id: string; title: string; onClose: () => void }) {
  const record = useQuery({ queryKey: ['opportunity', id], queryFn: () => api<Opportunity>(`/opportunities/${id}`) });
  const change = useChange();
  const { select } = useProject();
  const o = record.data;

  return (
    <Drawer reference={title} title={o?.name ?? 'Opportunity'} onClose={onClose}
      footer={o && <ActionBar actions={o.actions} busy={change.isPending} onRun={(name) => change.mutate({ path: `/opportunities/${id}/actions/${name}`, version: o.version })} />}>
      {record.error && <ErrorState error={record.error} />}
      {!o && !record.error && <Loading />}
      {o && (
        <>
          <Flow steps={['Bid/No-bid', 'Proposal', 'Submitted', o.stage === 'Lost' ? 'Lost' : 'Awarded']} current={o.stage} />
          <ChangeError error={change.error} />
          {o.projectId && <div className="note good">Project <Link to={`/pcc/${o.projectId}`} onClick={() => select(o.projectId!)}>{o.projectId}</Link> was created at gate G2.</div>}
          <dl className="facts">
            <dt>Client</dt><dd>{o.client}</dd>
            <dt>Route</dt><dd>{o.route}</dd>
            <dt>Value</dt><dd>{rand(o.value)}</dd>
            <dt>Deadline</dt><dd>{o.deadline}</dd>
            <dt>Probability</dt><dd>{o.probability}%</dd>
            <dt>Score</dt><dd>{o.total}/30 (18 needed to bid)</dd>
          </dl>
          {o.editable ? (
            <>
              <h3>Assessment</h3>
              <Form key={o.version} busy={change.isPending} submit="Save assessment"
                fields={[
                  ...Object.entries(CRITERIA).map(([key, label]) => ({ name: key, label: `${label} (1 to 5)`, options: ['1', '2', '3', '4', '5'], initial: o.score[key as keyof typeof CRITERIA] })),
                  { name: 'checks', label: 'Checks', type: 'checks' as const, options: Object.entries(CHECKS) as [string, string][], initial: Object.entries(o.checks).filter(([, ok]) => ok).map(([k]) => k).join(), optional: true },
                  { name: 'probability', label: 'Probability (%)', type: 'number' as const, initial: o.probability },
                ]}
                onSubmit={(v) => change.mutate({
                  path: `/opportunities/${id}`, method: 'PATCH', version: o.version,
                  body: {
                    probability: Number(v.probability),
                    score: Object.fromEntries(Object.keys(CRITERIA).map((k) => [k, Number(v[k])])),
                    checks: Object.fromEntries(Object.keys(CHECKS).map((k) => [k, (v.checks ?? '').split(',').includes(k)])),
                  },
                })} />
            </>
          ) : (
            <dl className="facts">{Object.entries(CRITERIA).map(([key, label]) => <div key={key} style={{ display: 'contents' }}><dt>{label}</dt><dd>{o.score[key as keyof typeof CRITERIA]}/5</dd></div>)}</dl>
          )}
        </>
      )}
    </Drawer>
  );
}
