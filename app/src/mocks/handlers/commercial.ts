import { http, HttpResponse } from 'msw/http';
import type { DelegationLimits, User } from '../../api/client';
import { record, save, type Db } from '../db';
import type { StoredChange } from '../model';
import { INVOICES } from '../seed-assurance';
import { action, error, guarded, INTERNAL, need, nextId, notFound, refusal, stale, type Context } from './common';

const IMPACTS = ['tech', 'sched', 'fee', 'risk', 'contract'] as const;
const DECIDED = ['Approved', 'Implemented', 'Verified'];
const EDITABLE = ['Logged', 'Screened', 'Impact assessed'];

function actionsFor(db: Db, c: StoredChange, user: User) {
  switch (c.state) {
    case 'Logged': return [action('screen', 'Screen')];
    case 'Screened': {
      const missing = IMPACTS.filter((i) => c.impacts[i] === null).length;
      return [action('assess', 'Confirm impact assessment', need(missing === 0, 'IMPACTS_INCOMPLETE', `${missing} impact(s) not assessed.`))];
    }
    case 'Impact assessed': return [action('submit', 'Submit for approval')];
    case 'Submitted': {
      const approver = user.role === 'pm' || user.role === 'md';
      const limit = user.role === 'md' ? db.limits.md : db.limits.pm;
      const role = need(approver, 'ROLE_REQUIRED', 'Only the project manager or the executive approver can decide a change.');
      return [
        action('approve', 'Approve', role, approver && need(Math.abs(c.fee) <= limit, 'DELEGATION_EXCEEDED',
          Math.abs(c.fee) > db.limits.md ? 'Above every delegated limit: board approval required.' : `Above your delegation of R ${limit.toLocaleString('en-ZA')}: the executive approver must decide.`)),
        action('reject', 'Reject back to log', role),
      ];
    }
    case 'Approved': return [action('implement', 'Mark implemented')];
    case 'Implemented': return [action('verify', 'Verify')];
    default: return [];
  }
}

const NEXT: Record<string, string> = { screen: 'Screened', assess: 'Impact assessed', submit: 'Submitted', approve: 'Approved', reject: 'Logged', implement: 'Implemented', verify: 'Verified' };

const view = (db: Db, c: StoredChange, user: User) => ({ ...c, editable: EDITABLE.includes(c.state), actions: actionsFor(db, c, user) });

const amount = (value: unknown) => Number.isInteger(value);

const withChange = (handle: (ctx: Context, change: StoredChange) => Response | Promise<Response>) =>
  guarded(INTERNAL, (ctx) => {
    const change = ctx.db.changes.find((c) => c.id === ctx.params.id);
    return change ? handle(ctx, change) : notFound();
  });

const withProject = (handle: (ctx: Context, project: Db['projects'][number]) => Response) =>
  guarded(INTERNAL, (ctx) => {
    const project = ctx.db.projects.find((p) => p.id === ctx.params.id);
    return project ? handle(ctx, project) : notFound();
  });

export const commercialHandlers = [
  http.get('*/api/v1/changes', guarded(INTERNAL, ({ db, user, url }) => {
    const projectId = url.searchParams.get('projectId');
    return HttpResponse.json(db.changes.filter((c) => !projectId || c.projectId === projectId).map((c) => view(db, c, user)));
  })),

  http.post('*/api/v1/changes', guarded(INTERNAL, async ({ db, user, request }) => {
    const { projectId = '', title = '', trigger = '', fee, days, notice = '' } = (await request.json()) as Partial<StoredChange>;
    if (!db.projects.some((p) => p.id === projectId) || !title.trim() || !trigger.trim() || !amount(fee) || !amount(days))
      return error(422, 'FIELDS_REQUIRED', 'Fill in the description, trigger, fee impact and days.');
    const change: StoredChange = {
      id: nextId(`CE-${projectId.slice(-3)}-`, db.changes, 3), projectId, title: title.trim(), trigger, fee: fee!, days: days!, notice,
      impacts: { tech: null, sched: null, fee: null, risk: null, contract: null }, state: 'Logged', version: 1,
    };
    db.changes.unshift(change);
    record(db, user, 'Logged change event', change.id, change.title, projectId);
    save(db);
    return HttpResponse.json(view(db, change, user), { status: 201 });
  })),

  http.get('*/api/v1/changes/:id', withChange(({ db, user }, c) => HttpResponse.json(view(db, c, user)))),

  http.patch('*/api/v1/changes/:id', withChange(async ({ db, user, request }, c) => {
    const conflict = stale(request, c.version);
    if (conflict) return conflict;
    if (!EDITABLE.includes(c.state)) return error(422, 'CHANGE_LOCKED', 'A submitted change cannot be edited.');
    const body = (await request.json()) as Partial<StoredChange>;
    if (amount(body.fee)) c.fee = body.fee!;
    if (amount(body.days)) c.days = body.days!;
    if (typeof body.notice === 'string') c.notice = body.notice;
    IMPACTS.forEach((i) => { if (body.impacts && typeof body.impacts[i] === 'boolean') c.impacts[i] = body.impacts[i]; });
    c.version += 1;
    record(db, user, 'Updated change event', c.id, '', c.projectId);
    save(db);
    return HttpResponse.json(view(db, c, user));
  })),

  http.post('*/api/v1/changes/:id/actions/:name', withChange(({ db, user, params, request }, c) => {
    const conflict = stale(request, c.version);
    if (conflict) return conflict;
    const refused = refusal(actionsFor(db, c, user), params.name);
    if (refused) return refused;
    c.state = NEXT[params.name];
    c.version += 1;
    record(db, user, `Change event: ${c.state}`, c.id, params.name === 'approve' ? `R ${c.fee} within delegation` : '', c.projectId);
    save(db);
    return HttpResponse.json(view(db, c, user));
  })),

  http.get('*/api/v1/projects/:id/finance', withProject(({ db }, p) => {
    const changes = db.changes.filter((c) => c.projectId === p.id);
    const sum = (items: StoredChange[]) => items.reduce((total, c) => total + c.fee, 0);
    const approved = sum(changes.filter((c) => DECIDED.includes(c.state)));
    const pending = changes.filter((c) => !DECIDED.includes(c.state));
    return HttpResponse.json({
      original: p.fee, approvedVariations: approved, baseline: p.fee + approved, pendingValue: sum(pending), pendingCount: pending.length,
      actual: p.burn, earned: p.earned, forecast: p.forecast, variance: p.fee + approved - p.forecast,
      cpi: p.burn ? Math.round((p.earned / p.burn) * 100) / 100 : 1,
    });
  })),

  http.get('*/api/v1/projects/:id/invoices', withProject((_, p) =>
    HttpResponse.json(INVOICES.filter((i) => i.projectId === p.id).map(({ projectId: _projectId, ...i }) => i)))),

  http.get('*/api/v1/projects/:id/obligations', withProject((_, p) => {
    const row = (n: number, obligation: string, source: string, timeBar: string, owner: string) =>
      ({ id: `OBL-${n}`, obligation, source, timeBar, owner, status: 'Compliant', level: 'good' });
    return HttpResponse.json([
      row(1, 'Early warning of events affecting cost or time', `${p.contract} – notices clause`, 'Within 7 days of awareness', 'Project manager'),
      row(2, 'Monthly progress report to Employer', 'Appointment letter §6.2', '5th of each month', 'Project manager'),
      { ...row(3, 'Professional indemnity cover R 20 m', 'Appointment §9', 'Annual renewal evidence', 'Commercial lead'), status: 'Expiring 2026-11', level: 'warn' },
      row(4, 'Design certification by registered person', 'ECSA IDoEW / EPA s.26', 'Before issue of each package', 'Design lead'),
    ]);
  })),

  http.get('*/api/v1/delegation-limits', guarded(INTERNAL, ({ db }) => HttpResponse.json(db.limits))),

  http.put('*/api/v1/delegation-limits', guarded(['admin'], async ({ db, user, request }) => {
    const { pm, md } = (await request.json()) as Partial<DelegationLimits>;
    if (!amount(pm) || !amount(md) || pm! < 0 || md! < pm!) return error(422, 'INVALID_LIMITS', 'Limits must be positive, the executive one at least equal to the project manager one.');
    db.limits = { pm: pm!, md: md! };
    record(db, user, 'Changed delegation limits', 'DOA', `PM ${pm} · MD ${md}`);
    save(db);
    return HttpResponse.json(db.limits);
  })),
];
