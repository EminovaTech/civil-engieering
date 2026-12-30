import { http, HttpResponse } from 'msw/http';
import type { User } from '../../api/client';
import { record, save, type Db } from '../db';
import type { StoredDiary, StoredInspection, StoredNcr } from '../model';
import { action, DEMO_DATE, error, guarded, INTERNAL, need, nextId, notFound, personRef, refusal, type Context } from './common';
import { storeFile } from './risk';

function actionsFor(i: StoredInspection) {
  if (i.state !== 'Assigned') return [];
  const missing = i.items.filter((x) => !x.result).length;
  return [action('submit', 'Sign and submit', need(missing === 0, 'CRITERIA_INCOMPLETE', `${missing} criterion(s) without Pass or Fail.`))];
}

const view = (db: Db, i: StoredInspection, user: User) => {
  const { assigneeId, ...rest } = i;
  return { ...rest, assigneeName: personRef(db, assigneeId).name, mine: assigneeId === user.id, actions: actionsFor(i) };
};

/** A failed criterion raises a nonconformity and the point stays held. */
function raiseNcr(db: Db, i: StoredInspection, user: User) {
  const failed = i.items.filter((x) => x.result === 'F').map((x) => x.criterion);
  const ncr: StoredNcr = {
    id: nextId(`NCR-${i.projectId.slice(-3)}-`, db.ncrs, 3), projectId: i.projectId, title: `${i.title}: ${failed.length} criterion(s) failed`,
    source: i.type === 'Hold point' ? 'ITP hold point' : 'Field inspection', severity: i.type === 'Hold point' ? 'Major' : 'Minor', state: 'Identified',
    ownerId: i.assigneeId, raised: DEMO_DATE, due: new Date(Date.parse(DEMO_DATE) + 14 * 86_400_000).toISOString().slice(0, 10),
    requirement: failed.join('; '), cause: '', rootCause: '', disposition: '', correctiveAction: '', effectivenessMeasure: '', reopenCount: 0,
    history: [{ date: DEMO_DATE, text: `Identified by ${user.name} on ${i.id}` }], version: 1,
  };
  db.ncrs.unshift(ncr);
  return ncr.id;
}

/** A change replayed with the same key is applied once. */
function once(ctx: Context) {
  const key = ctx.request.headers.get('Idempotency-Key');
  if (!key) return { done: false, mark: null, refused: error(422, 'IDEMPOTENCY_KEY_REQUIRED', 'Send an Idempotency-Key header.') };
  const id = `${ctx.user.id}/${key}`;
  return { done: ctx.db.processed.includes(id), mark: () => { ctx.db.processed.push(id); }, refused: null };
}

const withInspection = (handle: (ctx: Context, i: StoredInspection, mark: () => void) => Response | Promise<Response>) =>
  guarded(INTERNAL, (ctx) => {
    const inspection = ctx.db.inspections.find((i) => i.id === ctx.params.id);
    if (!inspection) return notFound();
    const { done, mark, refused } = once(ctx);
    if (refused) return refused;
    return done ? HttpResponse.json(view(ctx.db, inspection, ctx.user)) : handle(ctx, inspection, mark!);
  });

const signed = () => error(422, 'ALREADY_SIGNED', 'This inspection is already signed.');

const diaryView = (db: Db, { authorId, ...d }: StoredDiary) => ({ ...d, authorName: personRef(db, authorId).name });

export const fieldHandlers = [
  http.get('*/api/v1/inspections', guarded(INTERNAL, ({ db, user, url }) => {
    const projectId = url.searchParams.get('projectId');
    const mine = url.searchParams.get('assignedTo') === 'me';
    return HttpResponse.json(db.inspections
      .filter((i) => (!projectId || i.projectId === projectId) && (!mine || i.assigneeId === user.id))
      .map((i) => view(db, i, user)));
  })),

  http.patch('*/api/v1/inspections/:id/items/:i', withInspection(async ({ db, user, params, request }, inspection, mark) => {
    if (inspection.state !== 'Assigned') return signed();
    const item = inspection.items[Number(params.i)];
    if (!item) return notFound();
    const { result } = (await request.json()) as { result?: string };
    if (result !== 'P' && result !== 'F') return error(422, 'INVALID_RESULT', 'The result is Pass or Fail.');
    item.result = result;
    mark();
    save(db);
    return HttpResponse.json(view(db, inspection, user));
  })),

  http.post('*/api/v1/inspections/:id/photos', withInspection(async ({ db, user, request, url }, inspection, mark) => {
    if (inspection.state !== 'Assigned') return signed();
    const file = await storeFile(db, request, url);
    if (!file) return error(422, 'EMPTY_FILE', 'The file is empty.');
    inspection.photos.push({ id: file.id, name: file.name });
    mark();
    record(db, user, 'Added inspection photo', inspection.id, file.name, inspection.projectId);
    save(db);
    return HttpResponse.json(view(db, inspection, user), { status: 201 });
  })),

  http.post('*/api/v1/inspections/:id/actions/submit', withInspection(({ db, user }, inspection, mark) => {
    const refused = refusal(actionsFor(inspection), 'submit');
    if (refused) return refused;
    const failed = inspection.items.some((x) => x.result === 'F');
    inspection.state = failed ? 'Failed' : 'Completed';
    inspection.signedBy = user.name;
    if (failed) inspection.ncrId = raiseNcr(db, inspection, user);
    mark();
    record(db, user, `Inspection ${inspection.state.toLowerCase()}`, inspection.id, inspection.ncrId ?? '', inspection.projectId);
    save(db);
    return HttpResponse.json(view(db, inspection, user));
  })),

  http.get('*/api/v1/diary', guarded(INTERNAL, ({ db, url }) => {
    const projectId = url.searchParams.get('projectId');
    return HttpResponse.json(db.diary.filter((d) => !projectId || d.projectId === projectId).map((d) => diaryView(db, d)));
  })),

  http.post('*/api/v1/diary', guarded(INTERNAL, async (ctx) => {
    const { db, user, request } = ctx;
    const { done, mark, refused } = once(ctx);
    if (refused) return refused;
    const b = (await request.json()) as Partial<StoredDiary>;
    const { projectId = '', date = '', weather = '', labour, plant = '', note = '' } = b;
    if (done) return HttpResponse.json(diaryView(db, db.diary.find((d) => d.projectId === projectId && d.date === date && d.note === note)!), { status: 201 });
    if (!db.projects.some((p) => p.id === projectId) || !date || !weather.trim() || !Number.isInteger(labour) || labour! < 0 || !note.trim())
      return error(422, 'FIELDS_REQUIRED', 'Fill in date, weather, labour and the note.');
    const entry: StoredDiary = { id: nextId('DIA-', db.diary, 4), projectId, authorId: user.id, date, weather, labour: labour!, plant, note: note.trim() };
    db.diary.unshift(entry);
    mark!();
    record(db, user, 'Added site diary entry', entry.id, date, projectId);
    save(db);
    return HttpResponse.json(diaryView(db, entry), { status: 201 });
  })),
];
