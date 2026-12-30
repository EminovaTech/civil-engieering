import { http, HttpResponse } from 'msw/http';
import { record, save, type Db } from '../db';
import type { StoredHse, StoredPerson, StoredRisk } from '../model';
import { action, DEMO_DATE, error, guarded, INTERNAL, nextId, notFound, personRef, refusal, registrationStatus, stale, type Context } from './common';

export async function storeFile(db: Db, request: Request, url: URL) {
  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength) return null;
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const file = {
    id: crypto.randomUUID(), name: url.searchParams.get('name') || 'file', size: bytes.byteLength,
    sha256: Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join(''),
  };
  db.files.push(file);
  return file;
}

export const isOverdue = (r: StoredRisk) => !r.closed && r.due < DEMO_DATE;
const levelOf = (score: number) => (score >= 15 ? 'Critical' : score >= 10 ? 'High' : score >= 5 ? 'Medium' : 'Low');
const rating = (value: unknown) => Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 5;

const riskActions = (r: StoredRisk) =>
  r.closed ? [] : [action('treatment-verified', 'Treatment verified – close'), action('rebaseline', 'Rebaseline due date')];

export function riskView(db: Db, r: StoredRisk) {
  const score = r.likelihood * r.consequence;
  return {
    id: r.id, projectId: r.projectId, title: r.title, category: r.category, likelihood: r.likelihood, consequence: r.consequence,
    score, level: levelOf(score), ownerId: r.ownerId, ownerName: personRef(db, r.ownerId).name, treatment: r.treatment, due: r.due,
    state: r.closed ? 'Closed' : isOverdue(r) ? 'Overdue' : 'Open', version: r.version, history: r.history, actions: riskActions(r),
  };
}

const hseView = (h: StoredHse) => ({ ...h, actions: h.state === 'Open' ? [action('close', 'Close with evidence')] : [] });

const personView = (p: StoredPerson) => ({
  id: p.id, name: p.name, position: p.position,
  ...(p.expires && { registration: { number: p.number, body: p.body, expires: p.expires, status: registrationStatus(p.expires) } }),
});

function compliance(db: Db) {
  const count = (body: string, status: string) => db.people.filter((p) => p.body === body && p.expires && registrationStatus(p.expires) === status).length;
  const registration = (body: string) => {
    const expired = count(body, 'Expired');
    const expiring = count(body, 'Expiring');
    if (expired) return { status: `Gap – ${expired} expired registration(s)`, level: 'crit' };
    if (expiring) return { status: `Expiring – ${expiring} renewal(s) due`, level: 'warn' };
    return { status: 'Configured', level: 'good' };
  };
  const row = (area: string, control: string, owner: string, state = { status: 'Configured', level: 'good' }) => ({ area, control, owner, ...state });
  return [
    row('Engineering Profession Act / ECSA IDoEW', 'Registered-person record, category, discipline, scope, expiry, supervision and approval rule', 'Engineering director / legal', registration('ECSA')),
    row('SACPCMP (PM / CM professions)', 'Category and status for roles where required; appointment evidence', 'Operations / legal', registration('SACPCMP')),
    row('POPIA and PAIA', 'Information Officer, processing inventory, access and correction workflow, retention, PAIA records', 'Information Officer'),
    row('CIDB / public-sector procurement', 'Tender templates, contractor grading and procurement evidence (limits are illustrative)', 'Bid manager'),
    row('OHS Act and Construction Regulations', 'Design risk register, HSE file, permits and hold points', 'HSE lead'),
    row('NEMA environmental authorisations', 'Conditions register, monitoring reports and due dates', 'Environmental officer'),
  ];
}

const withRisk = (handle: (ctx: Context, risk: StoredRisk) => Response | Promise<Response>) =>
  guarded(INTERNAL, (ctx) => {
    const risk = ctx.db.risks.find((r) => r.id === ctx.params.id);
    return risk ? handle(ctx, risk) : notFound();
  });

export const riskHandlers = [
  http.get('*/api/v1/risks', guarded(INTERNAL, ({ db, url }) => {
    const projectId = url.searchParams.get('projectId');
    return HttpResponse.json(db.risks.filter((r) => !projectId || r.projectId === projectId)
      .map((r) => riskView(db, r)).sort((a, b) => b.score - a.score));
  })),

  http.post('*/api/v1/risks', guarded(INTERNAL, async ({ db, user, request }) => {
    const { projectId = '', title = '', category = '', likelihood, consequence, ownerId = '', treatment = '', due = '' } = (await request.json()) as Partial<StoredRisk>;
    const known = projectId === 'ENT' || db.projects.some((p) => p.id === projectId);
    if (!known || !title.trim() || !category.trim() || !rating(likelihood) || !rating(consequence) || !treatment.trim() || !due || !db.people.some((p) => p.id === ownerId))
      return error(422, 'FIELDS_REQUIRED', 'Fill in every field; likelihood and consequence go from 1 to 5.');
    const risk: StoredRisk = {
      id: nextId(`RSK-${projectId.slice(-3)}-`, db.risks, 2), projectId, title: title.trim(), category, likelihood: likelihood!, consequence: consequence!,
      ownerId, treatment, due, closed: false, history: [{ date: DEMO_DATE, text: `Identified by ${user.name}` }], version: 1,
    };
    db.risks.push(risk);
    record(db, user, 'Added risk', risk.id, risk.title, projectId);
    save(db);
    return HttpResponse.json(riskView(db, risk), { status: 201 });
  })),

  http.get('*/api/v1/risks/:id', withRisk(({ db }, r) => HttpResponse.json(riskView(db, r)))),

  http.patch('*/api/v1/risks/:id', withRisk(async ({ db, user, request }, r) => {
    const conflict = stale(request, r.version);
    if (conflict) return conflict;
    if (r.closed) return error(422, 'RECORD_CLOSED', 'A closed risk cannot change.');
    const body = (await request.json()) as Partial<StoredRisk>;
    for (const key of ['likelihood', 'consequence'] as const) {
      if (body[key] === undefined) continue;
      if (!rating(body[key])) return error(422, 'INVALID_RATING', 'Likelihood and consequence go from 1 to 5.');
      r[key] = body[key];
    }
    if (body.treatment?.trim()) r.treatment = body.treatment.trim();
    if (body.ownerId && db.people.some((p) => p.id === body.ownerId)) r.ownerId = body.ownerId;
    r.version += 1;
    record(db, user, 'Reassessed risk', r.id, `L${r.likelihood} × C${r.consequence}`, r.projectId);
    save(db);
    return HttpResponse.json(riskView(db, r));
  })),

  http.post('*/api/v1/risks/:id/actions/:name', withRisk(async ({ db, user, params, request }, r) => {
    const conflict = stale(request, r.version);
    if (conflict) return conflict;
    const refused = refusal(riskActions(r), params.name);
    if (refused) return refused;
    let detail = '';
    if (params.name === 'rebaseline') {
      const { due = '', reason = '' } = (await request.json().catch(() => ({}))) as { due?: string; reason?: string };
      if (!due || due < DEMO_DATE || !reason.trim()) return error(422, 'DATE_AND_REASON_REQUIRED', 'Give a new date, not in the past, and the reason.');
      detail = `${r.due} → ${due}: ${reason.trim()}`;
      r.due = due;
    } else r.closed = true;
    r.version += 1;
    r.history.push({ date: DEMO_DATE, text: `${params.name === 'rebaseline' ? `Rebaselined ${detail}` : 'Treatment verified, closed'} · ${user.name}` });
    record(db, user, `Risk: ${params.name}`, r.id, detail, r.projectId);
    save(db);
    return HttpResponse.json(riskView(db, r));
  })),

  http.get('*/api/v1/hse', guarded(INTERNAL, ({ db }) => HttpResponse.json(db.hse.map(hseView)))),

  http.post('*/api/v1/hse/:id/actions/close', guarded(INTERNAL, async ({ db, user, params, request }) => {
    const item = db.hse.find((h) => h.id === params.id);
    if (!item) return notFound();
    const conflict = stale(request, item.version);
    if (conflict) return conflict;
    const refused = refusal(hseView(item).actions, 'close');
    if (refused) return refused;
    const { fileId } = (await request.json()) as { fileId?: string };
    const file = db.files.find((f) => f.id === fileId);
    if (!file) return error(422, 'EVIDENCE_REQUIRED', 'Attach the closure evidence.');
    item.state = 'Closed';
    item.evidence = file.name;
    item.version += 1;
    record(db, user, 'Closed HSE item', item.id, `Evidence ${file.name}`, item.projectId);
    save(db);
    return HttpResponse.json(hseView(item));
  })),

  /* Only the fingerprint of a file is kept: the demo stores no content. */
  http.post('*/api/v1/files', guarded(INTERNAL, async ({ db, request, url }) => {
    const file = await storeFile(db, request, url);
    if (!file) return error(422, 'EMPTY_FILE', 'The file is empty.');
    save(db);
    return HttpResponse.json(file, { status: 201 });
  })),

  http.get('*/api/v1/compliance', guarded(INTERNAL, ({ db }) => HttpResponse.json(compliance(db)))),

  http.get('*/api/v1/people', guarded(INTERNAL, ({ db }) => HttpResponse.json(db.people.map(personView)))),

  http.post('*/api/v1/people/:id/renewal', guarded(INTERNAL, async ({ db, user, params, request }) => {
    const person = db.people.find((p) => p.id === params.id);
    if (!person?.expires) return notFound();
    const { expires = '', fileId } = (await request.json()) as { expires?: string; fileId?: string };
    const file = db.files.find((f) => f.id === fileId);
    if (!file) return error(422, 'EVIDENCE_REQUIRED', 'Attach the proof of renewal.');
    if (!(expires > DEMO_DATE)) return error(422, 'INVALID_EXPIRY', 'The new expiry date must be in the future.');
    person.expires = expires;
    record(db, user, 'Recorded registration renewal', person.id, `${person.name} until ${expires} · ${file.name}`);
    save(db);
    return HttpResponse.json(personView(person));
  })),
];
