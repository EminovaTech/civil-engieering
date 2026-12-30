import { http, HttpResponse } from 'msw/http';
import type { User } from '../../api/client';
import { record, save, type Db } from '../db';
import type { StoredOpportunity } from '../model';
import { action, error, guarded, INTERNAL, need, nextId, notFound, refusal, stale, type Context } from './common';
import { createProject } from './factory';

const STAGES = ['Bid/No-bid', 'Proposal', 'Submitted', 'Awarded', 'Lost'];
const NEXT: Record<string, string> = { 'approve-bid': 'Proposal', 'no-bid': 'Lost', 'submit': 'Submitted', 'record-award': 'Awarded', 'record-loss': 'Lost' };
const MINIMUM = 18;

const total = (o: StoredOpportunity) => Object.values(o.score).reduce((a, b) => a + b, 0);

function actionsFor(o: StoredOpportunity) {
  switch (o.stage) {
    case 'Bid/No-bid': {
      const failed = Object.values(o.checks).filter((ok) => !ok).length;
      return [
        action('approve-bid', 'Approve bid',
          need(failed === 0, 'CHECKS_FAILED', `${failed} check(s) not cleared.`),
          need(total(o) >= MINIMUM, 'SCORE_TOO_LOW', `Score ${total(o)}/30 is below ${MINIMUM}.`)),
        action('no-bid', 'No bid'),
      ];
    }
    case 'Proposal': return [action('submit', 'Submit proposal')];
    case 'Submitted': return [action('record-award', 'Record award'), action('record-loss', 'Record loss')];
    default: return [];
  }
}

const view = (o: StoredOpportunity) => ({ ...o, total: total(o), editable: o.stage === 'Bid/No-bid', actions: actionsFor(o) });

const withOpportunity = (handle: (ctx: Context, o: StoredOpportunity) => Response | Promise<Response>) =>
  guarded(INTERNAL, (ctx) => {
    const found = ctx.db.opportunities.find((o) => o.id === ctx.params.id);
    return found ? handle(ctx, found) : notFound();
  });

export const weightedPipeline = (db: Db) =>
  db.opportunities.filter((o) => ['Bid/No-bid', 'Proposal', 'Submitted'].includes(o.stage)).reduce((sum, o) => sum + (o.value * o.probability) / 100, 0);

function saved(db: Db, o: StoredOpportunity, user: User, what: string, detail = '') {
  o.version += 1;
  record(db, user, what, o.id, detail);
  save(db);
  return HttpResponse.json(view(o));
}

export const opportunityHandlers = [
  http.get('*/api/v1/opportunities', guarded(INTERNAL, ({ db }) => HttpResponse.json({
    items: db.opportunities.map(view),
    funnel: STAGES.map((stage) => {
      const items = db.opportunities.filter((o) => o.stage === stage);
      return { stage, count: items.length, value: items.reduce((sum, o) => sum + o.value, 0) };
    }),
  }))),

  http.post('*/api/v1/opportunities', guarded(INTERNAL, async ({ db, user, request }) => {
    const b = (await request.json()) as Partial<StoredOpportunity>;
    const text = [b.name, b.client, b.route, b.deadline, b.sector, b.province];
    if (text.some((v) => !v?.trim()) || !Number.isInteger(b.value) || b.value! <= 0) return error(422, 'FIELDS_REQUIRED', 'Fill in every field.');
    const o: StoredOpportunity = {
      id: nextId('OPP-', db.opportunities, 4), name: b.name!.trim(), client: b.client!.trim(), value: b.value!, route: b.route!.trim(), deadline: b.deadline!,
      sector: b.sector!.trim(), province: b.province!, stage: 'Bid/No-bid', probability: 50, version: 1,
      score: { fit: 1, prob: 1, margin: 1, risk: 1, partner: 1, cost: 1 }, checks: { conflict: false, integrity: false, eligibility: false, capacity: false },
    };
    db.opportunities.unshift(o);
    record(db, user, 'Captured lead', o.id, o.name);
    save(db);
    return HttpResponse.json(view(o), { status: 201 });
  })),

  http.get('*/api/v1/opportunities/:id', withOpportunity((_, o) => HttpResponse.json(view(o)))),

  http.patch('*/api/v1/opportunities/:id', withOpportunity(async ({ db, user, request }, o) => {
    const conflict = stale(request, o.version);
    if (conflict) return conflict;
    if (o.stage !== 'Bid/No-bid') return error(422, 'PROPOSAL_FROZEN', 'The assessment is frozen once the bid is approved.');
    const b = (await request.json()) as Partial<StoredOpportunity>;
    if (b.score) {
      const values = Object.values(b.score);
      if (values.some((v) => !Number.isInteger(v) || v < 1 || v > 5)) return error(422, 'INVALID_SCORE', 'Each criterion goes from 1 to 5.');
      Object.assign(o.score, b.score);
    }
    if (b.checks) Object.assign(o.checks, b.checks);
    if (b.probability !== undefined) {
      if (!Number.isInteger(b.probability) || b.probability < 0 || b.probability > 100) return error(422, 'INVALID_PROBABILITY', 'Probability goes from 0 to 100.');
      o.probability = b.probability;
    }
    return saved(db, o, user, 'Updated opportunity assessment', `${total(o)}/30`);
  })),

  http.post('*/api/v1/opportunities/:id/actions/:name', withOpportunity(({ db, user, params, request }, o) => {
    const conflict = stale(request, o.version);
    if (conflict) return conflict;
    const refused = refusal(actionsFor(o), params.name);
    if (refused) return refused;
    o.stage = NEXT[params.name];
    let detail = '';
    if (o.stage === 'Lost') o.probability = 0;
    if (o.stage === 'Awarded') {
      o.probability = 100;
      const project = createProject(db, {
        name: o.name, client: o.client, sector: o.sector, province: o.province, value: o.value, gate: 2, stage: 'Accept appointment',
        milestones: ['Mobilised (G3)', 'Concept approved (G4)'], contract: 'To be confirmed',
      });
      o.projectId = project.id;
      detail = `Project ${project.id} created`;
    }
    return saved(db, o, user, `Opportunity: ${o.stage}`, detail);
  })),
];
