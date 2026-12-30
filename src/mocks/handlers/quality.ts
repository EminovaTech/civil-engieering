import { http, HttpResponse } from 'msw/http';
import type { User } from '../../api/client';
import { record, save, type Db } from '../db';
import type { StoredNcr } from '../model';
import { MANAGEMENT_REVIEW, STATIC_KPIS } from '../seed-assurance';
import { action, DEMO_DATE, error, guarded, INTERNAL, need, nextId, notFound, personRef, refusal, stale, type Context } from './common';

export const NCR_FLOW = ['Identified', 'Contained', 'Classified', 'Assigned', 'Root cause', 'Action proposed', 'Action approved', 'Implemented', 'Verification', 'Closed'];
const DISPOSITIONS = ['Rework', 'Repair', 'Accept-as-is', 'Reject', 'Replace'];
const SEVERITIES = ['Minor', 'Major', 'Critical'];
const FIELDS = ['disposition', 'cause', 'rootCause', 'correctiveAction', 'effectivenessMeasure'] as const;
const DAY = 86_400_000;

const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);

function actionsFor(n: StoredNcr, user: User) {
  const next = NCR_FLOW[NCR_FLOW.indexOf(n.state) + 1];
  const reopen = ['Verification', 'Closed'].includes(n.state) ? [action('reopen', 'Reopen at root cause')] : [];
  if (!next) return reopen;
  const closing = n.state === 'Verification';
  return [
    action('advance', closing ? 'Verify effectiveness and close' : `Move to ${next}`,
      need(n.state !== 'Contained' || !!n.disposition, 'DISPOSITION_REQUIRED', 'Record the disposition first.'),
      need(n.state !== 'Root cause' || !!n.rootCause, 'ROOT_CAUSE_REQUIRED', 'Record the root-cause analysis first.'),
      // A CAPA already exists after a reopen or on migrated records.
      need(n.state !== 'Root cause' || !!n.capaId || (!!n.correctiveAction && !!n.effectivenessMeasure), 'ACTION_REQUIRED', 'Describe the corrective action and how its effectiveness will be measured.'),
      need(!closing || user.role === 'qm', 'ROLE_REQUIRED', 'Only the quality manager can verify effectiveness.'),
      need(!closing || user.id !== n.ownerId, 'VERIFIER_NOT_INDEPENDENT', 'The owner of the NCR cannot verify it.')),
    ...reopen,
  ];
}

const view = (db: Db, n: StoredNcr, user: User) => ({
  id: n.id, projectId: n.projectId, title: n.title, source: n.source, severity: n.severity, state: n.state,
  ownerId: n.ownerId, ownerName: personRef(db, n.ownerId).name, raised: n.raised, due: n.due,
  late: n.state !== 'Closed' && n.due < DEMO_DATE,
  requirement: n.requirement, cause: n.cause, rootCause: n.rootCause, disposition: n.disposition,
  correctiveAction: n.correctiveAction, effectivenessMeasure: n.effectivenessMeasure, capaId: n.capaId,
  reopenCount: n.reopenCount, version: n.version, history: n.history, actions: actionsFor(n, user),
});

const setCapa = (db: Db, id: string | undefined, state: string) => {
  const capa = db.capas.find((c) => c.id === id);
  if (capa) capa.state = state;
};

function advance(db: Db, n: StoredNcr) {
  n.state = NCR_FLOW[NCR_FLOW.indexOf(n.state) + 1];
  if (n.state === 'Action proposed' && !n.capaId) {
    n.capaId = nextId(`CAPA-${n.projectId.slice(-3)}-`, db.capas, 3);
    db.capas.unshift({ id: n.capaId, projectId: n.projectId, action: n.correctiveAction, ownerId: n.ownerId, due: n.due, state: 'Open', measure: n.effectivenessMeasure });
  }
  if (n.state === 'Implemented') setCapa(db, n.capaId, 'Implemented');
  if (n.state === 'Closed') {
    n.closedOn = DEMO_DATE;
    setCapa(db, n.capaId, 'Verified');
  }
}

const withNcr = (handle: (ctx: Context, ncr: StoredNcr) => Response | Promise<Response>) =>
  guarded(INTERNAL, (ctx) => {
    const ncr = ctx.db.ncrs.find((n) => n.id === ctx.params.id);
    return ncr ? handle(ctx, ncr) : notFound();
  });

function median(values: number[]) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return Math.round(s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2);
}

/** Approved or issued packages over packages that left Draft. */
export function firstPass(db: Db) {
  const started = db.packages.filter((k) => k.state !== 'Draft');
  return Math.round((started.filter((k) => ['Approved', 'Issued'].includes(k.state)).length / Math.max(1, started.length)) * 100);
}

function kpis(db: Db) {
  const open = db.ncrs.filter((n) => n.state !== 'Closed');
  const late = open.filter((n) => n.due < DEMO_DATE).length;
  const counts = new Map<string, number>();
  db.ncrs.forEach((n) => counts.set(n.cause || 'Not classified', (counts.get(n.cause || 'Not classified') ?? 0) + 1));
  const repeat = Math.round((db.ncrs.filter((n) => n.cause && counts.get(n.cause)! > 1).length / Math.max(1, db.ncrs.length)) * 100);
  const closure = median(db.ncrs.flatMap((n) => (n.closedOn ? [(Date.parse(n.closedOn) - Date.parse(n.raised)) / DAY] : [])));
  const closureText = closure === null ? '—' : `${closure} days`;
  return {
    tiles: [
      { value: String(open.length), label: 'Open NCRs', hint: `${late} past due`, level: late ? 'crit' : 'good' },
      { value: closureText, label: 'NCR closure, median', hint: 'Target < 14 days', level: closure !== null && closure < 14 ? 'good' : 'warn' },
      { value: `${repeat}%`, label: 'Repeat root-cause rate', hint: 'Trend down', level: repeat > 30 ? 'warn' : 'good' },
      { value: String(db.capas.filter((c) => c.state === 'Open').length), label: 'Open CAPAs', hint: 'Effectiveness checked at closure', level: 'info' },
    ],
    table: [
      { kpi: 'First-pass approval', actual: `${firstPass(db)}%`, target: '≥ 85%' },
      { kpi: 'NCR closure (median)', actual: closureText, target: '< 14 days' },
      { kpi: 'Repeat NCR rate', actual: `${repeat}%`, target: 'Trend down' },
      ...STATIC_KPIS,
    ],
    causes: [...counts].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count),
  };
}

export const qualityHandlers = [
  http.get('*/api/v1/ncrs', guarded(INTERNAL, ({ db, user, url }) => {
    const projectId = url.searchParams.get('projectId');
    return HttpResponse.json({
      items: db.ncrs.filter((n) => !projectId || n.projectId === projectId).map((n) => view(db, n, user)),
      flow: NCR_FLOW,
      dispositions: DISPOSITIONS,
    });
  })),

  http.post('*/api/v1/ncrs', guarded(INTERNAL, async ({ db, user, request }) => {
    const body = (await request.json()) as Partial<StoredNcr>;
    const { projectId = '', title = '', severity, source = '', requirement = '', cause = '', ownerId = '' } = body;
    if (!db.projects.some((p) => p.id === projectId) || !title.trim() || !source.trim() || !requirement.trim() || !db.people.some((p) => p.id === ownerId) || !SEVERITIES.includes(severity ?? ''))
      return error(422, 'FIELDS_REQUIRED', 'Fill in project, description, severity, source, requirement and owner.');
    const ncr: StoredNcr = {
      id: nextId(`NCR-${projectId.slice(-3)}-`, db.ncrs, 3), projectId, title: title.trim(), source, severity: severity!, state: 'Identified', ownerId,
      raised: DEMO_DATE, due: addDays(DEMO_DATE, 14), requirement, cause, rootCause: '', disposition: '', correctiveAction: '', effectivenessMeasure: '',
      reopenCount: 0, history: [{ date: DEMO_DATE, text: `Identified by ${user.name}` }], version: 1,
    };
    db.ncrs.unshift(ncr);
    record(db, user, 'Raised nonconformity', ncr.id, ncr.title, projectId);
    save(db);
    return HttpResponse.json(view(db, ncr, user), { status: 201 });
  })),

  http.get('*/api/v1/ncrs/:id', withNcr(({ db, user }, n) => HttpResponse.json(view(db, n, user)))),

  http.patch('*/api/v1/ncrs/:id', withNcr(async ({ db, user, request }, n) => {
    const conflict = stale(request, n.version);
    if (conflict) return conflict;
    if (n.state === 'Closed') return error(422, 'RECORD_CLOSED', 'Reopen the NCR to change it.');
    const body = (await request.json()) as Partial<Record<(typeof FIELDS)[number], string>>;
    if (body.disposition && !DISPOSITIONS.includes(body.disposition)) return error(422, 'UNKNOWN_DISPOSITION', 'Unknown disposition.');
    FIELDS.forEach((f) => { if (typeof body[f] === 'string') n[f] = body[f]!.trim(); });
    n.version += 1;
    record(db, user, 'Updated nonconformity', n.id, '', n.projectId);
    save(db);
    return HttpResponse.json(view(db, n, user));
  })),

  http.post('*/api/v1/ncrs/:id/actions/:name', withNcr(({ db, user, params, request }, n) => {
    const conflict = stale(request, n.version);
    if (conflict) return conflict;
    const refused = refusal(actionsFor(n, user), params.name);
    if (refused) return refused;
    if (params.name === 'reopen') {
      n.state = 'Root cause';
      n.reopenCount += 1;
      delete n.closedOn;
      setCapa(db, n.capaId, 'Open');
    } else advance(db, n);
    n.version += 1;
    n.history.push({ date: DEMO_DATE, text: `${params.name === 'reopen' ? 'Reopened at ' : ''}${n.state} · ${user.name}` });
    record(db, user, `NCR: ${n.state}`, n.id, '', n.projectId);
    save(db);
    return HttpResponse.json(view(db, n, user));
  })),

  http.get('*/api/v1/capas', guarded(INTERNAL, ({ db }) =>
    HttpResponse.json(db.capas.map(({ ownerId, ...c }) => ({ ...c, ownerName: personRef(db, ownerId).name }))))),

  http.get('*/api/v1/quality/audits', guarded(INTERNAL, ({ db }) =>
    HttpResponse.json(db.qualityAudits.map(({ leadId, ...a }) => ({ ...a, leadName: personRef(db, leadId).name }))))),

  http.post('*/api/v1/quality/audits', guarded(INTERNAL, async ({ db, user, request }) => {
    const { scope = '', date = '', leadId = '' } = (await request.json()) as { scope?: string; date?: string; leadId?: string };
    if (!scope.trim() || !date || !db.people.some((p) => p.id === leadId)) return error(422, 'FIELDS_REQUIRED', 'Fill in scope, date and lead auditor.');
    const audit = { id: nextId('AUD-26-', db.qualityAudits, 2), scope: scope.trim(), leadId, date, state: 'Planned', findings: 0 };
    db.qualityAudits.unshift(audit);
    record(db, user, 'Scheduled audit', audit.id, audit.scope);
    save(db);
    const { leadId: lead, ...rest } = audit;
    return HttpResponse.json({ ...rest, leadName: personRef(db, lead).name }, { status: 201 });
  })),

  http.get('*/api/v1/quality/kpis', guarded(INTERNAL, ({ db }) => HttpResponse.json(kpis(db)))),

  http.get('*/api/v1/quality/management-review', guarded(INTERNAL, () => HttpResponse.json(MANAGEMENT_REVIEW))),
];
