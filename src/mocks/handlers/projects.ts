import { http, HttpResponse } from 'msw/http';
import type { User } from '../../api/client';
import { record, save, type Db } from '../db';
import { action, guarded, INTERNAL, need, notFound, paginate, personRef, refusal, stale, type Context } from './common';

export const GATES = ['Pursue opportunity', 'Submit bid', 'Accept appointment', 'Mobilise', 'Approve concept', 'Approve preliminary', 'Issue detailed design', 'Issue tender', 'Award / start works', 'Construction control', 'Commission & hand over', 'Close project'];

const DEFAULT_EVIDENCE = ['Scope, assumptions and exclusions confirmed', 'Fee, programme and resources baselined', 'Registers current (risk, obligations, decisions)', 'Client approvals recorded', 'Gate review minutes attached'];
const EVIDENCE: Record<number, string[]> = {
  4: ['Requirements coverage ≥ 90%', 'Options appraisal signed', 'Whole-life cost considered', 'Estimate class 4', 'Risk register baselined'],
  6: ['All risk-tier A/B packages approved by authorised registered person', 'Independent verification complete (tier A)', 'Model coordination clash report closed', 'Residual-risk register transferred to construction HSE', 'RTM coverage 100% for issued packages'],
  9: ['Approved submittals current', 'ITP hold points released in app', 'Open RFIs within SLA', 'NCRs within closure target', 'Forecast reconciled to ERP'],
};
const evidenceFor = (n: number) => EVIDENCE[n] ?? DEFAULT_EVIDENCE;

type Stored = Db['projects'][number];

function gateBoard(db: Db, project: Stored, _user: User) {
  const current = project.gate;
  const done = (n: number, i: number) => n < current || !!db.evidence[`${project.id}/${n}/${i}`];
  const missing = evidenceFor(current).filter((_, i) => !done(current, i)).length;
  const waiting = current === 6 ? db.packages.filter((k) => k.projectId === project.id && !['Approved', 'Issued'].includes(k.state)) : [];
  const expired = waiting.filter((k) => personRef(db, k.approverId).registrationStatus === 'Expired');
  return {
    version: project.gateVersion ?? 1,
    current,
    gates: GATES.map((label, n) => ({
      n, code: `G${n}`, label,
      status: n < current ? 'passed' as const : n === current ? 'current' as const : 'future' as const,
      evidence: evidenceFor(n).map((text, i) => ({ label: text, done: done(n, i) })),
    })),
    actions: current >= GATES.length - 1 ? [] : [action('pass', `Pass G${current} and move to G${current + 1}`,
      need(missing === 0, 'EVIDENCE_MISSING', `${missing} evidence item(s) not attached.`),
      need(waiting.length === 0, 'PACKAGES_NOT_APPROVED', `${waiting.length} design package(s) not yet approved.`),
      need(expired.length === 0, 'APPROVER_REGISTRATION_EXPIRED', `Approver registration expired on: ${expired.map((k) => k.id).join(', ')}. Assign a substitute in Design control.`),
    )],
  };
}

/** Resolves the project of the route before running the handler. */
const withProject = (handle: (ctx: Context, project: Stored) => Response | Promise<Response>) =>
  guarded(INTERNAL, (ctx) => {
    const project = ctx.db.projects.find((p) => p.id === ctx.params.id);
    return project ? handle(ctx, project) : notFound();
  });

export const projectHandlers = [
  http.get('*/api/v1/projects', guarded(INTERNAL, ({ db, url }) => {
    const sort = url.searchParams.get('sort');
    const items = [...db.projects];
    if (sort === 'fee') items.sort((a, b) => b.fee - a.fee);
    else if (sort === 'name' || sort === 'end' || sort === 'id') items.sort((a, b) => a[sort].localeCompare(b[sort]));
    return HttpResponse.json(paginate(items, url));
  })),

  http.get('*/api/v1/projects/:id', withProject((_, project) => HttpResponse.json(project))),

  http.get('*/api/v1/projects/:id/gates', withProject(({ db, user }, project) => HttpResponse.json(gateBoard(db, project, user)))),

  http.put('*/api/v1/projects/:id/gates/:n/evidence/:i', withProject(async ({ db, user, params, request }, project) => {
    const n = Number(params.n);
    const i = Number(params.i);
    const label = evidenceFor(n)[i];
    if (!label) return notFound();
    const conflict = stale(request, project.gateVersion ?? 1);
    if (conflict) return conflict;
    const refused = refusal(n === project.gate ? [action('evidence', 'Attach evidence')] : [], 'evidence');
    if (refused) return refused;
    const { done } = (await request.json()) as { done: boolean };
    db.evidence[`${project.id}/${n}/${i}`] = done;
    project.gateVersion = (project.gateVersion ?? 1) + 1;
    record(db, user, `${done ? 'Attached' : 'Removed'} G${n} evidence: ${label}`, project.id, '', project.id);
    save(db);
    return HttpResponse.json(gateBoard(db, project, user));
  })),

  http.post('*/api/v1/projects/:id/gates/:n/actions/pass', withProject(({ db, user, params, request }, project) => {
    const n = Number(params.n);
    const conflict = stale(request, project.gateVersion ?? 1);
    if (conflict) return conflict;
    const refused = refusal(n === project.gate ? gateBoard(db, project, user).actions : [], 'pass');
    if (refused) return refused;
    project.gate = n + 1;
    project.stage = GATES[project.gate];
    project.gateVersion = (project.gateVersion ?? 1) + 1;
    project.milestones.forEach((m) => { if (m.name.includes(`(G${n})`)) m.status = 'done'; });
    record(db, user, `Passed gate G${n} – ${GATES[n]}`, project.id, 'Gate evidence locked', project.id);
    save(db);
    return HttpResponse.json(gateBoard(db, project, user));
  })),

  http.get('*/api/v1/projects/:id/burn', withProject((_, p) => {
    const periods = 8;
    const progress = Math.max(p.burn / p.fee, 0.01);
    return HttpResponse.json({
      fee: p.fee, earned: p.earned, actual: p.burn, forecast: p.forecast,
      cpi: p.burn ? Math.round((p.earned / p.burn) * 100) / 100 : 1,
      actualPercent: Math.round((p.burn / p.fee) * 100),
      earnedPercent: Math.round((p.earned / p.fee) * 100),
      series: Array.from({ length: periods + 1 }, (_, i) => {
        const t = i / periods;
        const reached = t <= progress + 0.02;
        return {
          period: `P${i}`,
          planned: Math.round(p.fee * Math.min(1, t * 1.05)),
          ...(reached && { earned: Math.round(p.earned * (t / progress)), actual: Math.round(p.burn * (t / progress)) }),
        };
      }),
    });
  })),

  http.get('*/api/v1/projects/:id/decisions', withProject(({ db }, project) =>
    HttpResponse.json(db.audit.filter((a) => a.projectId === project.id).slice(0, 20)))),
];
