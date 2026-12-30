import { http, HttpResponse } from 'msw/http';
import type { User } from '../../api/client';
import { save, type Db } from '../db';
import { isOverdue } from './risk';
import { guarded, INTERNAL, personRef } from './common';
import { GATES } from './projects';
import { packStatus } from './readiness';
import { match } from './tenders';

/* Work queue derived from record states. Later lots add their own records. */
function tasksFor(db: Db, user: User, projectId: string) {
  const tasks: { id: string; title: string; detail: string; url: string }[] = [];
  const add = (id: string, title: string, detail: string, url: string) => tasks.push({ id, title, detail, url });
  const is = (...roles: User['role'][]) => roles.includes(user.role);
  const project = db.projects.find((p) => p.id === projectId);
  if (!project) return [];

  if (is('pm', 'md')) {
    add(`gate-${project.id}-${project.gate}`, `Prepare G${project.gate} gate evidence – ${GATES[project.gate]}`, project.name, `/pcc/${project.id}`);
    db.changes.filter((c) => c.projectId === projectId && ['Submitted', 'Impact assessed'].includes(c.state))
      .forEach((c) => add(`ce-${c.id}-${c.state}`, `${c.state === 'Submitted' ? 'Decide' : 'Submit'} change ${c.id}: ${c.title}`, `${c.days} days`, `/comm/${c.id}`));
    db.risks.filter((r) => r.projectId === projectId && isOverdue(r))
      .forEach((r) => add(`risk-${r.id}`, `Overdue treatment: ${r.title}`, r.id, `/risk/${r.id}`));
  }
  for (const n of db.ncrs.filter((n) => n.projectId === projectId && n.state !== 'Closed')) {
    if (n.state === 'Verification' ? is('qm') && user.id !== n.ownerId : is('qm') || user.id === n.ownerId)
      add(`ncr-${n.id}-${n.state}`, `${n.state === 'Verification' ? 'Verify effectiveness of' : 'Progress'} ${n.id} (${n.state})`, n.title, `/quality/${n.id}`);
  }
  for (const k of db.packages.filter((k) => k.projectId === projectId)) {
    const url = `/design/${k.id}`;
    const comments = `${k.comments.filter((c) => c.state === 'open').length} open comment(s) · planned ${k.planned}`;
    const review = ['Submitted', 'In Review'].includes(k.state);
    if (review && (is('dl', 'pm') || user.id === k.approverId || user.id === k.checkerId))
      add(`review-${k.id}-${k.state}`, `Review design package ${k.id}`, k.name, url);
    if (['Draft', 'Changes Required'].includes(k.state) && (is('dl') || user.id === k.authorId))
      add(`author-${k.id}-${k.state}`, `${k.state === 'Draft' ? 'Complete and submit' : 'Resolve comments on'} ${k.id}`, comments, url);
    if (k.state === 'Approved' && is('dc')) add(`issue-${k.id}`, `Issue design package ${k.id}`, k.name, url);
  }
  for (const d of db.documents.filter((d) => d.projectId === projectId)) {
    if (d.state === 'Internal review' && is('dc', 'pm')) add(`doc-${d.id}-${d.revision}`, `Review ${d.revision} (internal review)`, d.title, `/cde/${d.id}`);
    if (d.state === 'Approved' && is('dc')) add(`issue-${d.id}-${d.revision}`, `Issue approved document (${personRef(db, d.ownerId).name})`, d.title, `/cde/${d.id}`);
  }
  if (is('bm')) {
    db.tenders.filter((t) => t.decision === 'New' && match(db, t).verdict === 'Recommended')
      .forEach((t) => add(`tender-${t.id}`, `Decide on tender ${t.id}`, `closes ${t.closing}`, `/tender/${t.id}`));
    db.opportunities.filter((o) => o.stage === 'Proposal')
      .forEach((o) => add(`opp-${o.id}`, `Submit proposal ${o.id}`, `${o.name} · ${o.deadline}`, `/opp/${o.id}`));
  }
  if (is('bm', 'tl', 'com', 'md')) {
    const role = user.role as 'bm' | 'tl' | 'com' | 'md';
    db.packs.filter((k) => !k.projectId && !k.approvals[role] && !['Processing', 'Superseded'].includes(packStatus(k)))
      .forEach((k) => add(`ready-${k.tenderId}-${k.snapshot}`, `Review readiness pack ${k.tenderId}`, k.snapshot, `/ready/${k.tenderId}`));
  }
  db.inspections.filter((i) => i.projectId === projectId && i.assigneeId === user.id && i.state === 'Assigned')
    .forEach((i) => add(`itp-${i.id}`, `Inspect: ${i.title}`, `${i.type} · due ${i.due}`, `/field/${i.id}`));
  db.actionItems.filter((a) => a.ownerId === user.id && !a.done)
    .forEach((a) => add(`action-${a.id}`, a.title, `Action · due ${a.due}`, '/hub?tab=actions'));
  return tasks.map((t) => ({ ...t, done: !!db.tasksDone[`${user.id}/${t.id}`] }));
}

export const taskHandlers = [
  http.get('*/api/v1/me/tasks', guarded(INTERNAL, ({ db, user, url }) =>
    HttpResponse.json(tasksFor(db, user, url.searchParams.get('projectId') ?? '')))),

  http.put('*/api/v1/me/tasks/:id/done', guarded(INTERNAL, async ({ db, user, params, request }) => {
    const { done } = (await request.json()) as { done: boolean };
    db.tasksDone[`${user.id}/${params.id}`] = done;
    save(db);
    return new HttpResponse(null, { status: 204 });
  })),
];
