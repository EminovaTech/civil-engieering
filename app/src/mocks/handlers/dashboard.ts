import { http, HttpResponse } from 'msw/http';
import type { Db } from '../db';
import { UTILISATION } from '../seed-assurance';
import { guarded, INTERNAL, notFound, registrationStatus } from './common';
import { weightedPipeline } from './opportunities';
import { firstPass } from './quality';
import { isOverdue, riskView } from './risk';
import { match } from './tenders';

type Project = Db['projects'][number];
interface Item { id: string; title: string; detail: string; url?: string }

const openNcrs = (db: Db, p: Project) => db.ncrs.filter((n) => n.projectId === p.id && n.state !== 'Closed');
const openRisks = (db: Db, p: Project) => db.risks.filter((r) => r.projectId === p.id && !r.closed);
const openHse = (db: Db, p: Project) => db.hse.filter((h) => h.projectId === p.id && h.state === 'Open');

/* Heatmap axes: level (1 OK, 2 Watch, 3 Act, 4 Crit) and the records behind it. */
const AXES: { key: string; label: string; level: (db: Db, p: Project) => number; items: (db: Db, p: Project) => Item[] }[] = [
  {
    key: 'schedule', label: 'Schedule',
    level: (_, p) => (p.milestones.some((m) => m.status === 'late') ? 4 : p.milestones.some((m) => m.status === 'at-risk') ? 3 : 1),
    items: (_, p) => p.milestones.map((m) => ({ id: m.name, title: m.name, detail: `${m.date} · ${m.status}`, url: `/pcc/${p.id}` })),
  },
  {
    key: 'fee', label: 'Fee',
    level: (_, p) => (p.forecast > p.fee * 1.05 ? 4 : p.forecast > p.fee ? 3 : 1),
    items: (_, p) => [{ id: 'fee', title: `Forecast ${Math.round((p.forecast / p.fee) * 100)}% of fee`, detail: `Fee R ${p.fee.toLocaleString('en-ZA')} · forecast R ${p.forecast.toLocaleString('en-ZA')}`, url: `/pcc/${p.id}` }],
  },
  {
    key: 'quality', label: 'Quality',
    level: (db, p) => { const open = openNcrs(db, p); return open.some((n) => n.severity === 'Critical') ? 4 : open.length > 1 ? 3 : open.length ? 2 : 1; },
    items: (db, p) => openNcrs(db, p).map((n) => ({ id: n.id, title: n.title, detail: `${n.id} · ${n.severity} · ${n.state}`, url: `/quality/${n.id}` })),
  },
  {
    key: 'risk', label: 'Risk',
    level: (db, p) => { const risks = openRisks(db, p); return risks.some(isOverdue) ? 4 : risks.some((r) => r.likelihood * r.consequence >= 12) ? 3 : risks.length ? 2 : 1; },
    items: (db, p) => openRisks(db, p).map((r) => ({ id: r.id, title: r.title, detail: `${r.id} · score ${r.likelihood * r.consequence}`, url: `/risk/${r.id}` })),
  },
  {
    key: 'hse', label: 'HSE',
    level: (db, p) => { const open = openHse(db, p); return open.some((h) => h.severity === 'High') ? 4 : open.length ? 2 : 1; },
    items: (db, p) => openHse(db, p).map((h) => ({ id: h.id, title: h.title, detail: `${h.id} · ${h.severity}`, url: '/risk?tab=hse' })),
  },
];

const millions = (value: number) => `R ${(value / 1e6).toFixed(2)} m`;

function summary(db: Db) {
  const { projects } = db;
  const atRisk = projects.filter((p) => p.health !== 'good');
  const over = projects.filter((p) => p.forecast > p.fee);
  const quality = projects.filter((p) => openNcrs(db, p).length);
  const ncrs = db.ncrs.filter((n) => n.state !== 'Closed').length;
  const overdue = db.risks.filter((r) => isOverdue(r) && r.likelihood * r.consequence >= 10).length;
  const expired = db.people.filter((p) => p.expires && registrationStatus(p.expires) === 'Expired').length;
  const approval = firstPass(db);
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const tile = (key: string, value: string | number, label: string, hint: string, level: string, url?: string) =>
    ({ key, value: String(value), label, hint, level, ...(url && { url }) });
  return {
    tiles: [
      tile('all', projects.length, 'Active projects', `Portfolio ${millions(sum(projects.map((p) => p.fee)))} fees`, 'info'),
      tile('risk', atRisk.length, 'Projects at risk or off track', 'Target: none off track', atRisk.length ? 'warn' : 'good'),
      tile('over', over.length, 'Forecast over baseline fee', `Margin exposure ${millions(sum(over.map((p) => p.forecast - p.fee)))}`, over.length ? 'crit' : 'good'),
      tile('quality', ncrs, 'Open NCRs', 'Median closure target < 14 days', ncrs > 3 ? 'warn' : 'good'),
      tile('approval', `${approval}%`, 'First-pass approval', 'Target ≥ 85%', approval >= 85 ? 'good' : 'warn', '/design'),
      tile('overdue', overdue, 'Overdue high risks', 'Target: none', overdue ? 'crit' : 'good', '/risk'),
      tile('tenders', db.tenders.filter((t) => match(db, t).verdict === 'Recommended').length, 'Recommended tenders', `${millions(weightedPipeline(db))} weighted pipeline`, 'info', '/tender'),
      tile('registrations', expired, 'Expired registrations', 'Approval blocked while expired', expired ? 'crit' : 'good', '/risk?tab=registrations'),
    ],
    filters: { all: projects.map((p) => p.id), risk: atRisk.map((p) => p.id), over: over.map((p) => p.id), quality: quality.map((p) => p.id) },
    openNcrs: Object.fromEntries(projects.map((p) => [p.id, openNcrs(db, p).length])),
    topRisks: db.risks.filter((r) => !r.closed && r.likelihood * r.consequence >= 12)
      .map((r) => riskView(db, r)).sort((a, b) => b.score - a.score).slice(0, 4),
  };
}

export const dashboardHandlers = [
  http.get('*/api/v1/dashboard/summary', guarded(INTERNAL, ({ db }) => HttpResponse.json(summary(db)))),

  http.get('*/api/v1/dashboard/heatmap', guarded(INTERNAL, ({ db }) => HttpResponse.json({
    axes: AXES.map(({ key, label }) => ({ key, label })),
    rows: db.projects.map((p) => ({ projectId: p.id, name: p.name, cells: AXES.map((a) => ({ axis: a.key, level: a.level(db, p) })) })),
  }))),

  http.get('*/api/v1/dashboard/heatmap/:projectId/:axis', guarded(INTERNAL, ({ db, params }) => {
    const project = db.projects.find((p) => p.id === params.projectId);
    const axis = AXES.find((a) => a.key === params.axis);
    return project && axis ? HttpResponse.json(axis.items(db, project)) : notFound();
  })),

  http.get('*/api/v1/dashboard/utilisation', guarded(INTERNAL, () => HttpResponse.json(UTILISATION))),
];
