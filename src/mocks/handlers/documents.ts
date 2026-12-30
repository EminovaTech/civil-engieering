import { http, HttpResponse } from 'msw/http';
import type { User } from '../../api/client';
import { record, save, type Db } from '../db';
import type { StoredDocument } from '../model';
import { action, DEMO_DATE, guarded, INTERNAL, need, nextId, notFound, personRef, refusal, stale, type Context } from './common';

const STATES = ['Working draft', 'Internal review', 'Client review', 'Approved', 'Issued for Tender', 'Issued for Construction', 'As-built / record', 'Superseded'];

/* action name -> [button label, target state] */
const MOVES = {
  'submit-internal': ['Submit for internal review', 'Internal review'],
  'send-client': ['Send for client comment', 'Client review'],
  'return': ['Return to working draft', 'Working draft'],
  'approve': ['Approve for stated purpose', 'Approved'],
  'issue-tender': ['Issue for tender', 'Issued for Tender'],
  'issue-construction': ['Issue for construction', 'Issued for Construction'],
  'record-as-built': ['Record as-built', 'As-built / record'],
} as const;
type Move = keyof typeof MOVES;

const ALLOWED: Record<string, (Move | 'new-revision')[]> = {
  'Working draft': ['submit-internal'],
  'Internal review': ['approve', 'send-client', 'return'],
  'Client review': ['approve', 'return'],
  'Approved': ['issue-tender', 'issue-construction', 'new-revision'],
  'Issued for Tender': ['new-revision'],
  'Issued for Construction': ['record-as-built', 'new-revision'],
};
const RESERVED = ['issue-tender', 'issue-construction', 'new-revision'];

function actionsFor(d: StoredDocument, user: User) {
  return (ALLOWED[d.state] ?? []).map((name) => action(
    name,
    name === 'new-revision' ? 'Open new revision' : MOVES[name][0],
    need(!RESERVED.includes(name) || user.role === 'dc', 'ROLE_REQUIRED', 'Only the document controller can issue or supersede.'),
  ));
}

const view = (db: Db, d: StoredDocument, user: User) => ({
  id: d.id, projectId: d.projectId, title: d.title, type: d.type, discipline: d.discipline, revision: d.revision,
  suitability: d.suitability, state: d.state, classification: d.classification, ownerName: personRef(db, d.ownerId).name,
  date: d.date, version: d.version, actions: actionsFor(d, user),
});

const withDocument = (handle: (ctx: Context, doc: StoredDocument) => Response | Promise<Response>) =>
  guarded(INTERNAL, (ctx) => {
    const doc = ctx.db.documents.find((d) => d.id === ctx.params.id);
    return doc ? handle(ctx, doc) : notFound();
  });

function run(db: Db, d: StoredDocument, name: Move | 'new-revision') {
  if (name === 'new-revision') {
    db.documents.push({ ...structuredClone(d), id: `${d.id}.${d.revision}`, title: `${d.title} (superseded)`, state: 'Superseded',
      history: [...d.history, { date: DEMO_DATE, text: `${d.revision} · Superseded` }] });
    const numbers = d.history.map((h) => Number(/^P(\d+)/.exec(h.text)?.[1] ?? 0));
    d.revision = `P${String(Math.max(1, ...numbers) + 1).padStart(2, '0')}`;
    d.state = 'Working draft';
    d.suitability = 'S0 – WIP';
    d.date = DEMO_DATE;
    d.history.push({ date: DEMO_DATE, text: `${d.revision} · Working draft (new revision)` });
    return;
  }
  d.state = MOVES[name][1];
  let note = '';
  if (name === 'approve') {
    if (d.revision.startsWith('P')) d.revision = 'C01';
    if (d.suitability.startsWith('S')) d.suitability = 'A1 – Authorised';
  }
  if (name === 'issue-tender' || name === 'issue-construction') {
    d.suitability = name === 'issue-tender' ? 'A2 – Authorised for tender' : 'A3 – Authorised for construction';
    const id = nextId(`TX-${d.projectId.slice(-3)}-`, db.transmittals, 4);
    const recipient = db.projects.find((p) => p.id === d.projectId)!.client;
    db.transmittals.unshift({ id, projectId: d.projectId, recipient, documentCount: 1, date: DEMO_DATE, purpose: d.state, acknowledged: false });
    note = ` via ${id}`;
  }
  d.history.push({ date: DEMO_DATE, text: `${d.revision} · ${d.state}${note}` });
}

export const documentHandlers = [
  http.get('*/api/v1/documents', guarded(INTERNAL, ({ db, user, url }) => {
    const all = db.documents.filter((d) => d.projectId === url.searchParams.get('projectId'));
    const state = url.searchParams.get('state');
    return HttpResponse.json({
      items: all.filter((d) => !state || d.state === state).map((d) => view(db, d, user)),
      states: STATES.map((name) => ({ name, count: all.filter((d) => d.state === name).length })),
    });
  })),

  http.get('*/api/v1/documents/:id', withDocument(({ db, user }, d) => HttpResponse.json(view(db, d, user)))),

  http.get('*/api/v1/documents/:id/history', withDocument((_, d) => HttpResponse.json(d.history))),

  http.post('*/api/v1/documents/:id/actions/:name', withDocument(({ db, user, params, request }, d) => {
    const conflict = stale(request, d.version);
    if (conflict) return conflict;
    const refused = refusal(actionsFor(d, user), params.name);
    if (refused) return refused;
    run(db, d, params.name as Move | 'new-revision');
    d.version += 1;
    record(db, user, `Document: ${params.name}`, d.id, d.revision, d.projectId);
    save(db);
    return HttpResponse.json(view(db, d, user));
  })),

  http.get('*/api/v1/transmittals', guarded(INTERNAL, ({ db, url }) =>
    HttpResponse.json(db.transmittals.filter((t) => t.projectId === url.searchParams.get('projectId'))))),

  http.post('*/api/v1/transmittals/:id/acknowledge', guarded(INTERNAL, ({ db, user, params }) => {
    const transmittal = db.transmittals.find((t) => t.id === params.id);
    if (!transmittal) return notFound();
    const refused = refusal(transmittal.acknowledged ? [] : [action('acknowledge', 'Acknowledge')], 'acknowledge');
    if (refused) return refused;
    transmittal.acknowledged = true;
    record(db, user, 'Recorded transmittal acknowledgement', transmittal.id, '', transmittal.projectId);
    save(db);
    return HttpResponse.json(transmittal);
  })),
];
