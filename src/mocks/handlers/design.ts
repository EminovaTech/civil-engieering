import { http, HttpResponse } from 'msw/http';
import type { User } from '../../api/client';
import { record, save, type Db } from '../db';
import type { StoredPackage } from '../model';
import { action, DEMO_DATE, error, guarded, INTERNAL, need, nextId, notFound, personRef, refusal, stale, type Context } from './common';

const FLOW = ['Draft', 'Submitted', 'In Review', 'Changes Required', 'Approved', 'Issued'];
const CHECK_LABELS = {
  self: 'Self-check against discipline checklist',
  independent: 'Peer review – independent checker',
  coord: 'Discipline-lead review and interdisciplinary coordination',
  hse: 'HSE / environmental design-risk review',
  comm: 'Project manager review (commercial and programme)',
};
const SUBSTITUTE = 'u1';
const locked = (k: StoredPackage) => ['Approved', 'Issued'].includes(k.state);
const open = (k: StoredPackage) => k.comments.filter((c) => c.state === 'open').length;

function actionsFor(db: Db, k: StoredPackage, user: User) {
  const registration = personRef(db, k.approverId).registrationStatus;
  const valid = registration === 'Valid' || registration === 'Expiring';
  const comments = open(k);
  const noOpen = need(comments === 0, 'OPEN_COMMENTS', `${comments} comment(s) still open.`);
  const substitute = !locked(k) && registration === 'Expired'
    ? [action('assign-substitute', `Assign substitute approver (${personRef(db, SUBSTITUTE).name})`)]
    : [];
  switch (k.state) {
    case 'Draft':
      return [action('submit', 'Submit for review', need(k.checks.self, 'SELF_CHECK_MISSING', 'Self-check required first.')), ...substitute];
    case 'Submitted':
      return [action('start-review', 'Start review'), ...substitute];
    case 'In Review': {
      const missing = Object.values(k.checks).filter((done) => !done).length;
      return [
        action('approve', 'Approve',
          need(user.id === k.approverId, 'ROLE_REQUIRED', `Only the designated approver (${personRef(db, k.approverId).name}) can approve.`),
          need(valid, 'APPROVER_REGISTRATION_EXPIRED', `Approver registration expired ${db.people.find((p) => p.id === k.approverId)?.expires}.`),
          need(missing === 0, 'CHECKS_INCOMPLETE', `${missing} review check(s) incomplete.`),
          need(k.tier === 'C' || k.checkerId !== k.authorId, 'CHECKER_NOT_INDEPENDENT', `Tier ${k.tier} requires a checker other than the author.`),
          noOpen),
        action('request-changes', 'Request changes', need(comments > 0, 'COMMENT_REQUIRED', 'Add at least one comment first.')),
        ...substitute,
      ];
    }
    case 'Changes Required':
      return [action('resubmit', 'Resubmit revision', noOpen), ...substitute];
    case 'Approved':
      return [action('issue', 'Issue via transmittal', need(user.role === 'dc', 'ROLE_REQUIRED', 'Only the document controller can issue.'))];
    default:
      return [action('revise', 'Raise revision')];
  }
}

const view = (db: Db, k: StoredPackage, user: User) => ({
  id: k.id, projectId: k.projectId, name: k.name, discipline: k.discipline, tier: k.tier, state: k.state, version: k.version,
  author: personRef(db, k.authorId), checker: personRef(db, k.checkerId), approver: personRef(db, k.approverId),
  planned: k.planned, rtm: k.rtm, rtmTotal: k.rtmTotal,
  openComments: open(k), closedComments: k.closedBefore + k.comments.length - open(k),
  checks: Object.entries(CHECK_LABELS).map(([name, label]) => ({ name, label, done: k.checks[name as keyof typeof CHECK_LABELS] })),
  checksEditable: !locked(k),
  actions: actionsFor(db, k, user),
});

const withPackage = (handle: (ctx: Context, pkg: StoredPackage) => Response | Promise<Response>) =>
  guarded(INTERNAL, (ctx) => {
    const pkg = ctx.db.packages.find((k) => k.id === ctx.params.id);
    return pkg ? handle(ctx, pkg) : notFound();
  });

function run(db: Db, k: StoredPackage, name: string) {
  const client = db.projects.find((p) => p.id === k.projectId)!.client;
  switch (name) {
    case 'submit':
    case 'resubmit': k.state = 'Submitted'; return '';
    case 'start-review': k.state = 'In Review'; return '';
    case 'request-changes': k.state = 'Changes Required'; return '';
    case 'approve': k.state = 'Approved'; k.rtm = k.rtmTotal; return 'Approval evidence recorded';
    case 'assign-substitute': k.approverId = SUBSTITUTE; return personRef(db, SUBSTITUTE).name;
    case 'issue': {
      k.state = 'Issued';
      const id = nextId(`TX-${k.projectId.slice(-3)}-`, db.transmittals, 4);
      db.transmittals.unshift({ id, projectId: k.projectId, recipient: client, documentCount: 1, date: DEMO_DATE, purpose: `Approved design package ${k.id}`, acknowledged: false });
      return id;
    }
    default: { // revise
      k.state = 'Draft';
      k.checks = { self: false, independent: false, coord: false, hse: false, comm: false };
      const id = nextId(`CE-${k.projectId.slice(-3)}-`, db.changes, 3);
      db.changes.unshift({ id, projectId: k.projectId, title: `Post-issue revision of ${k.id}`, trigger: 'Design development', fee: 0, days: 0, state: 'Logged', notice: '', impacts: { tech: null, sched: null, fee: null, risk: null, contract: null }, version: 1 });
      return `Change event ${id}`;
    }
  }
}

export const designHandlers = [
  http.get('*/api/v1/packages', guarded(INTERNAL, ({ db, user, url }) => {
    const all = db.packages.filter((k) => k.projectId === url.searchParams.get('projectId'));
    const state = url.searchParams.get('state');
    const total = (pick: (k: StoredPackage) => number) => all.reduce((sum, k) => sum + pick(k), 0);
    const rtmTotal = total((k) => k.rtmTotal);
    return HttpResponse.json({
      items: all.filter((k) => !state || k.state === state).map((k) => view(db, k, user)),
      states: FLOW.map((name) => ({ name, count: all.filter((k) => k.state === name).length })),
      total: all.length,
      awaitingReview: all.filter((k) => ['Submitted', 'In Review'].includes(k.state)).length,
      openComments: total(open),
      coveragePercent: rtmTotal ? Math.round((total((k) => k.rtm) / rtmTotal) * 100) : 0,
    });
  })),

  http.get('*/api/v1/packages/:id', withPackage(({ db, user }, k) => HttpResponse.json(view(db, k, user)))),

  http.put('*/api/v1/packages/:id/checks/:name', withPackage(async ({ db, user, params, request }, k) => {
    const name = params.name as keyof typeof CHECK_LABELS;
    if (!(name in CHECK_LABELS)) return notFound();
    const conflict = stale(request, k.version);
    if (conflict) return conflict;
    if (locked(k)) return error(422, 'PACKAGE_LOCKED', 'Checks cannot change after approval.');
    const { done } = (await request.json()) as { done: boolean };
    k.checks[name] = done;
    k.version += 1;
    record(db, user, `${done ? 'Completed' : 'Reopened'} check: ${CHECK_LABELS[name]}`, k.id, '', k.projectId);
    save(db);
    return HttpResponse.json(view(db, k, user));
  })),

  http.get('*/api/v1/packages/:id/comments', withPackage((_, k) => HttpResponse.json(k.comments))),

  http.post('*/api/v1/packages/:id/comments', withPackage(async ({ db, user, request }, k) => {
    if (locked(k)) return error(422, 'PACKAGE_LOCKED', 'Raise a revision to comment on an approved package.');
    const { text } = (await request.json()) as { text?: string };
    if (!text?.trim()) return error(422, 'TEXT_REQUIRED', 'Write the comment first.');
    const comment = { id: nextId(`${k.id}-C`, k.comments, 1), authorName: user.name, text: text.trim(), createdAt: DEMO_DATE, state: 'open' as const };
    k.comments.push(comment);
    k.version += 1;
    record(db, user, 'Added review comment', k.id, comment.text, k.projectId);
    save(db);
    return HttpResponse.json(comment, { status: 201 });
  })),

  http.post('*/api/v1/packages/:id/comments/:commentId/resolve', withPackage(({ db, user, params }, k) => {
    const comment = k.comments.find((c) => c.id === params.commentId);
    if (!comment) return notFound();
    comment.state = 'resolved';
    k.version += 1;
    record(db, user, 'Resolved review comment', k.id, comment.id, k.projectId);
    save(db);
    return HttpResponse.json(comment);
  })),

  http.post('*/api/v1/packages/:id/actions/:name', withPackage(({ db, user, params, request }, k) => {
    const conflict = stale(request, k.version);
    if (conflict) return conflict;
    const refused = refusal(actionsFor(db, k, user), params.name);
    if (refused) return refused;
    const detail = run(db, k, params.name);
    k.version += 1;
    record(db, user, `Design package: ${params.name}`, k.id, detail, k.projectId);
    save(db);
    return HttpResponse.json(view(db, k, user));
  })),
];
