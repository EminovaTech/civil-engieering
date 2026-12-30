import { http, HttpResponse } from 'msw/http';
import type { User } from '../../api/client';
import { record, save, type Db } from '../db';
import type { StoredSubmission } from '../model';
import { ORGANISATIONS } from '../seed-field';
import { action, DEMO_DATE, error, guarded, INTERNAL, nextId, notFound, refusal, stale } from './common';

const VISIBLE_STATES = ['Client review', 'Approved', 'Issued for Tender', 'Issued for Construction', 'As-built / record'];
const NEXT: Record<string, string> = { accept: 'Accepted', return: 'Returned – revise & resubmit', resubmit: 'Awaiting client review' };
const EVERYONE: User['role'][] = [...INTERNAL, 'client'];

/** Projects the caller may see through the portal; internal roles see them all. */
function scope(user: User) {
  return user.role === 'client' ? (ORGANISATIONS[user.organisationId]?.projectIds ?? []) : Object.values(ORGANISATIONS).flatMap((o) => o.projectIds);
}

function actionsFor(s: StoredSubmission, user: User) {
  if (user.role !== 'client') return [];
  if (s.state === 'Awaiting client review') return [action('accept', 'Accept'), action('return', 'Return')];
  return s.state === 'Accepted' ? [] : [action('resubmit', 'Resubmit')];
}

const view = (s: StoredSubmission, user: User) => {
  const { organisationId, ...rest } = s;
  return { ...rest, organisation: ORGANISATIONS[organisationId]?.name ?? organisationId, actions: actionsFor(s, user) };
};

/** Another organisation's record does not exist for a client. */
const own = (user: User) => (s: StoredSubmission) => user.role !== 'client' || s.organisationId === user.organisationId;
const find = (db: Db, user: User, id: string) => db.submissions.filter(own(user)).find((s) => s.id === id);

export const portalHandlers = [
  http.get('*/api/v1/portal/submissions', guarded(EVERYONE, ({ db, user }) =>
    HttpResponse.json(db.submissions.filter(own(user)).map((s) => view(s, user))))),

  http.post('*/api/v1/portal/submissions', guarded(['client'], async ({ db, user, request }) => {
    const { projectId = '', item = '', type = '', due = '' } = (await request.json()) as Partial<StoredSubmission>;
    if (!scope(user).includes(projectId)) return error(403, 'FORBIDDEN', 'This project is not yours.');
    if (!item.trim() || !type.trim() || !due) return error(422, 'FIELDS_REQUIRED', 'Fill in the item, type and due date.');
    const submission: StoredSubmission = {
      id: nextId(`SUB-${projectId.slice(-3)}-`, db.submissions, 4), organisationId: user.organisationId, projectId,
      item: item.trim(), type, state: 'Awaiting client review', due, version: 1,
    };
    db.submissions.unshift(submission);
    record(db, user, 'Portal submission', submission.id, submission.item, projectId);
    save(db);
    return HttpResponse.json(view(submission, user), { status: 201 });
  })),

  http.post('*/api/v1/portal/submissions/:id/actions/:name', guarded(['client'], ({ db, user, params, request }) => {
    const s = find(db, user, params.id);
    if (!s) return notFound();
    const conflict = stale(request, s.version);
    if (conflict) return conflict;
    const refused = refusal(actionsFor(s, user), params.name);
    if (refused) return refused;
    s.state = NEXT[params.name];
    s.version += 1;
    record(db, user, `Portal: ${s.state}`, s.id, DEMO_DATE, s.projectId);
    save(db);
    return HttpResponse.json(view(s, user));
  })),

  http.get('*/api/v1/portal/documents', guarded(EVERYONE, ({ db, user }) => {
    const projects = scope(user);
    return HttpResponse.json(db.documents
      .filter((d) => projects.includes(d.projectId) && d.classification === 'Client' && VISIBLE_STATES.includes(d.state))
      .map(({ id, projectId, title, revision, suitability, state, date }) => ({ id, projectId, title, revision, suitability, state, date })));
  })),
];
