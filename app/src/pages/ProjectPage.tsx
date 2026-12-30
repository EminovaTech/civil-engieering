import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, type AuditEntry, type Burn, type Change, type GateBoard, type Person, type Project, type Risk } from '../api/client';
import { ActionBar, ChangeError, useChange } from '../components/actions';
import { DataTable, type Column } from '../components/DataTable';
import { Empty, ErrorState, Loading } from '../components/states';
import { Check, Pill } from '../components/ui';
import { WorkspaceHead } from '../components/WorkspaceHead';
import { dateTime, HEALTH, millions, rand } from '../format';

const MILESTONE = { done: 'good', planned: 'neutral', 'at-risk': 'warn', late: 'crit' };

export function ProjectPage() {
  const { projectId = '' } = useParams();
  const id = encodeURIComponent(projectId);
  const project = useQuery({ queryKey: ['project', id], queryFn: () => api<Project>(`/projects/${id}`) });
  if (project.error) return <ErrorState error={project.error} action={<Link className="btn" to="/pcc">All projects</Link>} />;
  const p = project.data;
  if (!p) return <Loading />;

  return (
    <>
      <WorkspaceHead
        title={p.name}
        subtitle={`${p.id} · ${p.client} · ${p.contract} · risk tier ${p.tier} · ${p.province} · ${p.managerName}`}
        actions={<><Pill value={HEALTH[p.health]} kind={p.health} /><Link className="btn" to="/pcc">All projects</Link></>}
      />
      <Gates key={p.id} id={id} />
      <div className="grid g2" style={{ margin: '14px 0' }}>
        <section className="panel">
          <div className="ph"><h3>Milestones</h3></div>
          <div className="list">
            {p.milestones.map((m) => (
              <div className="li" key={m.name}>
                <div className="b"><div className="t">{m.name}</div><div className="s">{m.date}</div></div>
                <Pill value={m.status} kind={MILESTONE[m.status]} />
              </div>
            ))}
          </div>
        </section>
        <BurnPanel id={id} />
      </div>
      <Registers id={id} />
    </>
  );
}

function Gates({ id }: { id: string }) {
  const board = useQuery({ queryKey: ['gates', id], queryFn: () => api<GateBoard>(`/projects/${id}/gates`) });
  const change = useChange();
  const [picked, setPicked] = useState<number | null>(null);
  if (board.error) return <ErrorState error={board.error} />;
  const data = board.data;
  if (!data) return <Loading />;
  const gate = data.gates[picked ?? data.current] ?? data.gates[data.current];
  const current = gate.n === data.current;

  return (
    <section className="panel">
      <div className="ph"><h3>Lifecycle gates</h3><span className="small muted">current: G{data.current}</span></div>
      <div className="pb">
        <div className="gates">
          {data.gates.map((g) => (
            <button key={g.n} className={`gate ${g.status === 'future' ? '' : g.status} ${g.n === gate.n ? 'sel' : ''}`} aria-pressed={g.n === gate.n} onClick={() => setPicked(g.n)}>
              <div className="g">{g.code}</div><div className="d">{g.label}</div>
            </button>
          ))}
        </div>
        <div style={{ marginTop: 14 }}>
          <h3>{gate.code} · {gate.label} <Pill value={gate.status} kind={gate.status === 'passed' ? 'good' : current ? 'info' : 'neutral'} /></h3>
          {gate.evidence.map((e, i) => (
            <Check key={e.label} on={e.done} label={e.label} disabled={!current || change.isPending}
              onClick={() => change.mutate({ path: `/projects/${id}/gates/${gate.n}/evidence/${i}`, method: 'PUT', body: { done: !e.done }, version: data.version })} />
          ))}
          <ChangeError error={change.error} />
          {current && data.actions.length > 0 && (
            <ActionBar actions={data.actions} busy={change.isPending}
              onRun={(name) => change.mutate({ path: `/projects/${id}/gates/${gate.n}/actions/${name}`, version: data.version }, { onSuccess: () => setPicked(null) })} />
          )}
        </div>
      </div>
    </section>
  );
}

function BurnPanel({ id }: { id: string }) {
  const burn = useQuery({ queryKey: ['burn', id], queryFn: () => api<Burn>(`/projects/${id}/burn`) });
  const b = burn.data;
  return (
    <section className="panel">
      <div className="ph"><h3>Fee burn</h3>{b && <span className="small muted">{b.actualPercent}% cost · {b.earnedPercent}% earned</span>}</div>
      <div className="pb">
        {burn.error && <ErrorState error={burn.error} />}
        {!b && !burn.error && <Loading />}
        {b && (
          <>
            <BurnChart burn={b} />
            <dl className="facts">
              <dt>Baseline</dt><dd>{rand(b.fee)}</dd>
              <dt>Forecast</dt><dd style={{ color: b.forecast > b.fee ? 'var(--crit)' : 'var(--good)' }}>{rand(b.forecast)}</dd>
              <dt>CPI</dt><dd>{b.cpi.toFixed(2)}</dd>
            </dl>
          </>
        )}
      </div>
    </section>
  );
}

function BurnChart({ burn }: { burn: Burn }) {
  const W = 560, H = 190, left = 46, right = 12, top = 12, bottom = 26;
  const max = Math.max(burn.fee, ...burn.series.map((s) => Math.max(s.actual ?? 0, s.earned ?? 0))) * 1.1;
  const x = (i: number) => left + ((W - left - right) * i) / (burn.series.length - 1);
  const y = (v: number) => top + (H - top - bottom) * (1 - v / max);
  const line = (key: 'planned' | 'earned' | 'actual', color: string, dashed = false) => (
    <path fill="none" stroke={color} strokeWidth="2" strokeDasharray={dashed ? '4 4' : undefined}
      d={burn.series.flatMap((s, i) => (s[key] === undefined ? [] : [`${i ? 'L' : 'M'}${x(i)} ${y(s[key])}`])).join(' ')} />
  );
  return (
    <>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Fee burn. Earned ${millions(burn.earned)}, actual cost ${millions(burn.actual)}, baseline ${millions(burn.fee)}.`}>
        <g className="grid">
          {[0, 1, 2, 3].map((i) => {
            const v = (max * i) / 3;
            return <g key={i}><line x1={left} x2={W - right} y1={y(v)} y2={y(v)} /><text x={left - 5} y={y(v) + 4} textAnchor="end">{(v / 1e6).toFixed(0)}m</text></g>;
          })}
        </g>
        {line('planned', 'var(--axis)', true)}{line('earned', 'var(--s3)')}{line('actual', 'var(--s2)')}
        {burn.series.map((s, i) => <text key={s.period} x={x(i)} y={H - 8} textAnchor="middle">{s.period}</text>)}
      </svg>
      <div className="legend">
        <span><i style={{ background: 'var(--axis)' }} />Planned</span>
        <span><i style={{ background: 'var(--s3)' }} />Earned {millions(burn.earned)}</span>
        <span><i style={{ background: 'var(--s2)' }} />Actual cost {millions(burn.actual)}</span>
      </div>
    </>
  );
}

const TABS = { risks: 'Risks', changes: 'Changes', decisions: 'Decisions', team: 'Team & authority' };
type Tab = keyof typeof TABS;

const riskColumns: Column<Risk>[] = [
  { header: 'Risk', cell: (r) => <><span className="ref">{r.id}</span> {r.title}</> },
  { header: 'Score', cell: (r) => r.score, numeric: true },
  { header: 'Owner', cell: (r) => r.ownerName },
  { header: 'Treatment due', cell: (r) => r.due },
  { header: 'State', cell: (r) => <Pill value={r.state} /> },
];
const changeColumns: Column<Change>[] = [
  { header: 'Change event', cell: (c) => <><span className="ref">{c.id}</span> {c.title}</> },
  { header: 'Trigger', cell: (c) => c.trigger },
  { header: 'Fee', cell: (c) => rand(c.fee), numeric: true },
  { header: 'Days', cell: (c) => c.days, numeric: true },
  { header: 'State', cell: (c) => <Pill value={c.state} /> },
];
const decisionColumns: Column<AuditEntry>[] = [
  { header: 'When', cell: (a) => <span className="mono">{dateTime(a.timestamp)}</span> },
  { header: 'Who', cell: (a) => a.actorName },
  { header: 'Decision or action', cell: (a) => a.action },
  { header: 'Reference', cell: (a) => <span className="mono">{a.reference}</span> },
];
const personColumns: Column<Person>[] = [
  { header: 'Person', cell: (p) => p.name },
  { header: 'Position', cell: (p) => p.position },
  { header: 'Registration', cell: (p) => <span className="mono">{p.registration?.number ?? '—'}</span> },
  { header: 'Expires', cell: (p) => p.registration?.expires ?? '—' },
  { header: 'Status', cell: (p) => (p.registration ? <Pill value={p.registration.status} /> : '—') },
];

function Register<T extends { id: string }>({ path, columns, empty, to }: { path: string; columns: Column<T>[]; empty: string; to?: string }) {
  const navigate = useNavigate();
  const list = useQuery({ queryKey: ['register', path], queryFn: () => api<T[]>(path) });
  return <DataTable columns={columns} rows={list.data} error={list.error} rowKey={(r) => r.id} empty={empty} onOpen={to ? (r) => navigate(`${to}/${r.id}`) : undefined} />;
}

function Registers({ id }: { id: string }) {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') ?? 'risks') as Tab;
  return (
    <section className="panel">
      <div className="ph">
        <div className="tabs2" role="tablist" style={{ margin: 0, border: 0 }}>
          {(Object.keys(TABS) as Tab[]).map((key) => (
            <button key={key} role="tab" aria-selected={tab === key} onClick={() => setParams({ tab: key }, { replace: true })}>{TABS[key]}</button>
          ))}
        </div>
      </div>
      <div className="pb tight">
        {tab === 'risks' && <Register path={`/risks?projectId=${id}`} columns={riskColumns} empty="No risks on this project." to="/risk" />}
        {tab === 'changes' && <Register path={`/changes?projectId=${id}`} columns={changeColumns} empty="No change events." to="/comm" />}
        {tab === 'decisions' && <Register path={`/projects/${id}/decisions`} columns={decisionColumns} empty="No decision recorded yet." />}
        {tab === 'team' && <Register path="/people" columns={personColumns} empty="No one." />}
        {!(tab in TABS) && <Empty>Unknown tab.</Empty>}
      </div>
    </section>
  );
}
