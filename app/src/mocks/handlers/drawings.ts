import { http, HttpResponse } from 'msw/http';
import { record, save, type Db } from '../db';
import type { StoredBoq, StoredQuantity } from '../model';
import { ASSUMPTIONS, SPECIFICATIONS } from '../seed-platform';
import { DEMO_DATE, error, guarded, INTERNAL, nextId, notFound } from './common';

const THRESHOLD = 0.7;
const HIGH = 0.9;

const decide = (q: StoredQuantity, name: string, value?: number) => {
  if (name === 'reject') q.disposition = 'Rejected';
  else if (name === 'accept') q.disposition = 'Accepted';
  else { q.value = value!; q.disposition = 'Edited'; q.confidence = Math.max(q.confidence, 0.95); }
};

const csv = (boq: StoredBoq) => [
  ['Section', 'Item', 'Description', 'Specification', 'Unit', 'Quantity', 'Source'],
  ...boq.items.map((i) => [i.section, i.number, i.description, i.specification, i.unit, i.quantity, i.source]),
].map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\n');

function buildBoq(db: Db): StoredBoq {
  const items = db.quantities.filter((q) => q.disposition === 'Accepted' || q.disposition === 'Edited')
    .sort((a, b) => a.section.localeCompare(b.section))
    .map((q, i) => ({
      section: q.section, number: String(i + 1).padStart(2, '0'), description: q.item, specification: SPECIFICATIONS[q.section] ?? '—',
      unit: q.unit, quantity: q.value, source: `${q.drawingId} ${db.drawings.find((d) => d.id === q.drawingId)?.revision ?? ''}`.trim(), confidence: q.confidence,
    }));
  return { revision: `P${String(db.boqs.length + 1).padStart(2, '0')}`, state: 'Draft', createdAt: DEMO_DATE, items, assumptions: ASSUMPTIONS };
}

export const drawingHandlers = [
  http.get('*/api/v1/drawings', guarded(INTERNAL, ({ db }) => HttpResponse.json(db.drawings))),

  http.get('*/api/v1/drawings/:id', guarded(INTERNAL, ({ db, params }) => {
    const drawing = db.drawings.find((d) => d.id === params.id);
    return drawing ? HttpResponse.json(drawing) : notFound();
  })),

  http.post('*/api/v1/drawings', guarded(INTERNAL, async ({ db, user, request }) => {
    const { name = '', fileId = '' } = (await request.json()) as { name?: string; fileId?: string };
    const file = db.files.find((f) => f.id === fileId);
    if (!name.trim() || !file) return error(422, 'FIELDS_REQUIRED', 'Give the drawing a name and a file.');
    const extension = file.name.split('.').pop()!.toUpperCase();
    const unsupported = ['DWG', 'DXF', 'DGN'].includes(extension);
    const drawing = {
      id: nextId('DWG-', db.drawings, 3), name: name.trim(), format: extension, pages: 1, revision: 'P01', calibration: '—',
      status: unsupported ? ('Unsupported' as const) : ('Awaiting extraction' as const), confidence: 0, fields: [], fileName: file.name,
    };
    db.drawings.push(drawing);
    record(db, user, 'Registered drawing', drawing.id, file.name);
    save(db);
    return HttpResponse.json(drawing, { status: 201 });
  })),

  http.post('*/api/v1/drawings/:id/actions/calibrate', guarded(INTERNAL, async ({ db, user, params, request }) => {
    const drawing = db.drawings.find((d) => d.id === params.id);
    if (!drawing) return notFound();
    if (drawing.status !== 'Needs calibration') return error(422, 'NOT_APPLICABLE', 'This drawing does not need calibration.');
    const { scale = '', cue = '' } = (await request.json()) as { scale?: string; cue?: string };
    if (!/^1\s*:\s*\d+$/.test(scale) || !cue.trim()) return error(422, 'FIELDS_REQUIRED', 'Give the scale as 1:n and the cue it was read from.');
    drawing.calibration = `Calibrated ${scale} from ${cue.trim()}`;
    drawing.status = 'Extracted';
    drawing.confidence = 0.86;
    db.quantities.filter((q) => q.drawingId === drawing.id).forEach((q) => { q.confidence = Math.max(q.confidence, 0.82); });
    record(db, user, 'Calibrated drawing', drawing.id, drawing.calibration);
    save(db);
    return HttpResponse.json(drawing);
  })),

  http.get('*/api/v1/quantities', guarded(INTERNAL, ({ db }) => HttpResponse.json(db.quantities))),

  http.post('*/api/v1/quantities/actions/accept-high', guarded(INTERNAL, ({ db, user }) => {
    const accepted = db.quantities.filter((q) => q.disposition === 'Pending' && q.confidence >= HIGH);
    accepted.forEach((q) => decide(q, 'accept'));
    record(db, user, 'Accepted high-confidence quantities', 'BOQ', accepted.map((q) => q.id).join(', '));
    save(db);
    return HttpResponse.json(db.quantities);
  })),

  http.post('*/api/v1/quantities/:id/actions/:name', guarded(INTERNAL, async ({ db, user, params, request }) => {
    const q = db.quantities.find((x) => x.id === params.id);
    if (!q || !['accept', 'edit', 'reject'].includes(params.name)) return notFound();
    if (params.name === 'accept' && q.confidence < THRESHOLD) return error(422, 'BELOW_THRESHOLD', 'Below 70% confidence: capture the quantity manually.');
    const { value } = (await request.json().catch(() => ({}))) as { value?: number };
    if (params.name === 'edit' && !(typeof value === 'number' && value > 0)) return error(422, 'VALUE_REQUIRED', 'Enter the measured quantity.');
    decide(q, params.name, value);
    record(db, user, `Quantity ${q.disposition.toLowerCase()}`, q.id, `${q.value} ${q.unit}`);
    save(db);
    return HttpResponse.json(q);
  })),

  http.get('*/api/v1/boq', guarded(INTERNAL, ({ db }) => HttpResponse.json([...db.boqs].reverse()))),

  http.post('*/api/v1/boq', guarded(INTERNAL, ({ db, user }) => {
    const pending = db.quantities.filter((q) => q.disposition === 'Pending').length;
    if (pending) return error(422, 'CANDIDATES_PENDING', `${pending} candidate(s) still to decide.`);
    const boq = buildBoq(db);
    if (!boq.items.length) return error(422, 'NO_ITEM', 'No quantity was retained.');
    db.boqs.push(boq);
    record(db, user, 'Generated BOQ draft', `BOQ ${boq.revision}`, `${boq.items.length} items`);
    save(db);
    return HttpResponse.json(boq, { status: 201 });
  })),

  http.post('*/api/v1/boq/:rev/actions/approve', guarded(['qs'], ({ db, user, params }) => {
    const boq = db.boqs.find((b) => b.revision === params.rev);
    if (!boq) return notFound();
    if (boq !== db.boqs.at(-1) || boq.state !== 'Draft') return error(422, 'NOT_APPLICABLE', 'Only the latest draft can be approved.');
    boq.state = 'Approved';
    boq.approvedBy = user.name;
    record(db, user, 'Approved preliminary BOQ', `BOQ ${boq.revision}`);
    save(db);
    return HttpResponse.json(boq);
  })),

  http.get('*/api/v1/boq/:rev/export', guarded(INTERNAL, ({ db, params }) => {
    const boq = db.boqs.find((b) => b.revision === params.rev);
    if (!boq) return notFound();
    if (boq.state !== 'Approved') return error(422, 'NOT_APPROVED', 'Export is available once the BOQ is approved.');
    return HttpResponse.json({ name: `BOQ-${boq.revision}.csv`, csv: csv(boq) });
  })),
];
