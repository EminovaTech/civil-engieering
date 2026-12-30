import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { api, type Dashboard, type Heatmap, type ProjectPage } from '../api/client';
import { Bars } from '../components/Bars';
import { DataTable, type Column } from '../components/DataTable';
import { Empty, ErrorState, Loading } from '../components/states';
import { Kpi, Pill } from '../components/ui';
import { WorkspaceHead } from '../components/WorkspaceHead';
import { HEALTH, millions } from '../format';

const LEVEL = ['', 'OK', 'Watch', 'Act', 'Crit'];

export function ExecPage() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState('all');
  const summary = useQuery({ queryKey: ['dashboard'], queryFn: () => api<Dashboard>('/dashboard/summary') });
  const projects = useQuery({ queryKey: ['projects', 'exec'], queryFn: () => api<ProjectPage>('/projects?pageSize=100') });
  const utilisation = useQuery({ queryKey: ['utilisation'], queryFn: () => api<{ discipline: string; percent: number }[]>('/dashboard/utilisation') });
  const data = summary.data;
  const rows = data && projects.data?.items.filter((p) => data.filters[filter]?.includes(p.id));

  const columns: Column<ProjectPage['items'][number]>[] = [
    { header: 'Project', cell: (p) => <><span className="ref">{p.id}</span><br />{p.name}</> },
    { header: 'Health', cell: (p) => <Pill value={HEALTH[p.health]} kind={p.health} /> },
    { header: 'Gate', cell: (p) => `G${p.gate}` },
    { header: 'Fee', cell: (p) => millions(p.fee), numeric: true },
    { header: 'Forecast', cell: (p) => <span style={{ color: p.forecast > p.fee ? 'var(--crit)' : undefined }}>{millions(p.forecast)}</span>, numeric: true },
    { header: 'NCRs', cell: (p) => data?.openNcrs[p.id] ?? 0, numeric: true },
  ];
  const fees = projects.data?.items.flatMap((p) => [
    { label: `${p.id} fee`, value: p.fee, text: millions(p.fee) },
    { label: `${p.id} forecast`, value: p.forecast, text: millions(p.forecast), color: p.forecast > p.fee ? 'var(--crit)' : 'var(--good)' },
  ]);

  return (
    <>
      <WorkspaceHead title="Executive cockpit" subtitle="Portfolio risk, profitability, capacity and quality across all projects." />
      {summary.error && <ErrorState error={summary.error} />}
      {!data && !summary.error && <Loading />}
      {data && (
        <>
          <div className="grid g4" style={{ marginBottom: 14 }}>
            {data.tiles.map((t) => (
              <Kpi key={t.key} value={t.value} label={t.label} hint={t.hint}
                selected={t.key in data.filters && filter === t.key}
                onClick={t.key in data.filters ? () => setFilter(t.key) : t.url ? () => navigate(t.url!) : undefined} />
            ))}
          </div>
          <div className="grid g3">
            <section className="panel span2">
              <div className="ph"><h3>Portfolio{filter !== 'all' && ' · filtered'}</h3></div>
              <div className="pb tight">
                <DataTable columns={columns} rows={rows} error={projects.error} rowKey={(p) => p.id} onOpen={(p) => navigate(`/pcc/${p.id}`)} empty="No project matches this filter." />
              </div>
            </section>
            <HeatPanel />
            <section className="panel span2">
              <div className="ph"><h3>Baseline fee and forecast</h3></div>
              <div className="pb">{fees ? <Bars rows={fees} /> : <Loading />}</div>
            </section>
            <section className="panel">
              <div className="ph"><h3>Top risks</h3><Link className="btn sm" to="/risk">Register</Link></div>
              <div className="list">
                {data.topRisks.map((r) => (
                  <button className="li clk" key={r.id} onClick={() => navigate(`/risk/${r.id}`)}>
                    <span className={`stripe ${r.state === 'Overdue' ? 'crit' : 'warn'}`} />
                    <span className="b"><div className="t">{r.title}</div><div className="s">{r.id} · score {r.score} · {r.ownerName}</div></span>
                    <Pill value={r.state} />
                  </button>
                ))}
              </div>
            </section>
            <section className="panel span3">
              <div className="ph"><h3>Planned utilisation by discipline</h3><span className="small muted">chargeable ÷ available hours</span></div>
              <div className="pb">
                {utilisation.data ? <Bars max={120} rows={utilisation.data.map((u) => ({ label: u.discipline, value: u.percent, text: `${u.percent}%`, color: u.percent > 100 ? 'var(--s2)' : undefined }))} /> : <Loading />}
              </div>
            </section>
          </div>
        </>
      )}
    </>
  );
}

function HeatPanel() {
  const [cell, setCell] = useState<{ projectId: string; axis: string; label: string }>();
  const map = useQuery({ queryKey: ['heatmap'], queryFn: () => api<Heatmap>('/dashboard/heatmap') });
  const detail = useQuery({
    queryKey: ['heatmap', cell?.projectId, cell?.axis],
    queryFn: () => api<{ id: string; title: string; detail: string; url?: string }[]>(`/dashboard/heatmap/${cell!.projectId}/${cell!.axis}`),
    enabled: !!cell,
  });
  const data = map.data;

  return (
    <section className="panel">
      <div className="ph"><h3>Heatmap</h3></div>
      <div className="pb">
        {map.error && <ErrorState error={map.error} />}
        {!data && !map.error && <Loading />}
        {data && (
          <div className="heat" style={{ gridTemplateColumns: `auto repeat(${data.axes.length}, 1fr)` }}>
            <div />
            {data.axes.map((a) => <div className="h" key={a.key}>{a.label}</div>)}
            {data.rows.map((row) => (
              <div key={row.projectId} style={{ display: 'contents' }}>
                <div className="rl" title={row.name}>{row.projectId.slice(2)}</div>
                {row.cells.map((c) => {
                  const label = `${row.name} · ${data.axes.find((a) => a.key === c.axis)?.label}`;
                  return (
                    <button key={c.axis} className={`c l${c.level} ${cell?.projectId === row.projectId && cell.axis === c.axis ? 'sel' : ''}`}
                      title={label} aria-label={`${label}: ${LEVEL[c.level]}`} onClick={() => setCell({ projectId: row.projectId, axis: c.axis, label })}>
                      {LEVEL[c.level]}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}
        {!cell && <p className="small muted">Click a cell to see the records behind it.</p>}
        {cell && (
          <div style={{ marginTop: 10 }}>
            <div className="eyebrow">{cell.label}</div>
            {detail.error && <ErrorState error={detail.error} />}
            {detail.data?.length === 0 && <Empty>No open record.</Empty>}
            <div className="list">
              {detail.data?.map((i) => (
                <div className="li" key={i.id}>
                  <div className="b"><div className="t">{i.url ? <Link to={i.url}>{i.title}</Link> : i.title}</div><div className="s">{i.detail}</div></div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
