import { http, HttpResponse } from 'msw/http';
import type { ReadinessPack, User } from '../../api/client';
import { record, save, type Db } from '../db';
import type { StoredPack, StoredTender } from '../model';
import { action, DEMO_DATE, error, guarded, INTERNAL, need, nextId, notFound, personRef, refusal, stale, type Context } from './common';
import { createProject } from './factory';
import { vaultStatus } from './tenders';

const APPROVERS = { bm: 'Bid manager', tl: 'Technical lead', com: 'Commercial lead', md: 'Executive approver' };
type Approver = keyof typeof APPROVERS;
const STATUSES = ['Covered', 'Gap', 'Open', 'Needs clarification'];
/** Time the simulated extraction takes. */
const PROCESSING_MS = 1500;

const openCritical = (k: StoredPack) => k.gaps.some((g) => g.state === 'Open' && g.severity === 'Critical');
const approved = (k: StoredPack) => Object.values(k.approvals).every(Boolean);

export function packStatus(k: StoredPack): ReadinessPack['status'] {
  if (Date.now() < k.readyAt) return 'Processing';
  if (k.superseded) return 'Superseded';
  if (approved(k) && !openCritical(k)) return 'Ready for bid';
  return k.requirements.some((r) => r.status === 'Needs clarification') ? 'Needs clarification' : 'Conditionally ready';
}

export function packScore(k: StoredPack) {
  const covered = k.requirements.filter((r) => r.status === 'Covered').length;
  return Math.round((covered / Math.max(1, k.requirements.length)) * 70 + (openCritical(k) ? 0 : 15) + (k.questions.every((q) => q.answer) ? 15 : 5));
}

function actionsFor(k: StoredPack, user: User) {
  const status = packStatus(k);
  if (status === 'Processing' || status === 'Superseded' || k.projectId) return [];
  const mine = user.role in APPROVERS ? (user.role as Approver) : null;
  return [
    action('approve', mine ? `Approve as ${APPROVERS[mine]}` : 'Approve',
      need(!!mine, 'ROLE_REQUIRED', 'Only the four designated reviewers approve a readiness pack.'),
      need(!mine || !k.approvals[mine], 'ALREADY_APPROVED', 'You already approved this snapshot.')),
    action('create-project', 'Create project',
      need(status === 'Ready for bid', 'NOT_READY', 'Needs the four approvals and no open critical gap.')),
  ];
}

const titleOf = (db: Db, id: string) => db.tenders.find((t) => t.id === id)?.title ?? id;

function view(db: Db, k: StoredPack, user: User) {
  const status = packStatus(k);
  const ready = status !== 'Processing';
  return {
    tenderId: k.tenderId, title: titleOf(db, k.tenderId), snapshot: k.snapshot, frozenAt: k.frozenAt, status, score: ready ? packScore(k) : 0,
    version: k.version, projectId: k.projectId, docs: k.docs,
    requirements: ready ? k.requirements.map(({ vaultId: _vaultId, ...r }) => r) : [],
    gaps: ready ? k.gaps.map(({ ownerId, vaultId: _vaultId, ...g }) => ({ ...g, ownerName: personRef(db, ownerId).name })) : [],
    questions: ready ? k.questions : [], wbs: k.wbs, resources: k.resources,
    approvals: (Object.keys(APPROVERS) as Approver[]).map((role) => ({ role, label: APPROVERS[role], approved: k.approvals[role] })),
    recommendation: k.recommendation, actions: actionsFor(k, user),
  };
}

const hex = () => Math.random().toString(16).slice(2, 6);

/** Simulated extraction: a generic checklist, with gaps taken from the compliance vault. */
function generate(db: Db, t: StoredTender): StoredPack {
  const bad = db.vault.filter((v) => vaultStatus(v) !== 'Valid');
  const vaultStatusOf = (id: string) => (db.vault.some((v) => v.id === id && vaultStatus(v) === 'Expired') ? 'Gap' as const : 'Covered' as const);
  const req = (id: string, text: string, category: string, ownerRole: string, status: StoredPack['requirements'][number]['status'], vaultId?: string) =>
    ({ id, text, category, mandatory: true, ownerRole, status, evidence: 'Awaiting reviewer check', confidence: t.documentCount >= 3 ? 0.9 : 0.7, vaultId });
  return {
    tenderId: t.id, snapshot: `SNAP-${t.id.slice(-4)}-01`, frozenAt: `${DEMO_DATE} ${new Date().toTimeString().slice(0, 5)}`,
    readyAt: Date.now() + PROCESSING_MS, superseded: false, version: 1,
    docs: Array.from({ length: t.documentCount }, (_, i) => ({ name: `${t.reference} – document ${i + 1}`, pages: 8 + i * 6, hash: `${hex()}…${hex()}`, version: 1 })),
    requirements: [
      req('R01', 'Tax compliance status', 'Compliance', 'dc', vaultStatusOf('CV-02'), 'CV-02'),
      req('R02', 'COIDA letter of good standing', 'Compliance', 'dc', vaultStatusOf('CV-05'), 'CV-05'),
      req('R03', `Key staff with ${t.discipline.toLowerCase()} experience`, 'Technical', 'tl', 'Open'),
      req('R04', 'Scope of professional services and deliverables', 'Technical', 'tl', 'Open'),
      req('R05', 'Pricing schedule and fee basis', 'Commercial', 'com', 'Open'),
      req('R06', 'Submission format and signed forms', 'Submission', 'dc', 'Open'),
    ],
    gaps: bad.map((v, i) => ({ id: `G${i + 1}`, text: `${v.item}: ${vaultStatus(v).toLowerCase()} (${v.expires})`, severity: vaultStatus(v) === 'Expired' ? 'Critical' : 'High', ownerId: v.ownerId, due: t.closing, state: 'Open' as const, vaultId: v.id })),
    questions: [{ id: 'Q1', text: 'Please confirm the functionality criteria and their weightings.', to: `${t.buyer} SCM`, due: t.closing }],
    wbs: ['Inception & data collection', 'Investigations', 'Preliminary design', 'Detailed design & documentation', 'Close-out'],
    resources: [{ role: 'Team leader Pr Eng', who: '—', availability: 'To be assigned' }],
    approvals: { bm: false, tl: false, com: false, md: false },
    recommendation: 'Draft pending reviewer validation.',
  };
}

const withPack = (handle: (ctx: Context, pack: StoredPack) => Response | Promise<Response>) =>
  guarded(INTERNAL, (ctx) => {
    const pack = ctx.db.packs.find((k) => k.tenderId === ctx.params.id);
    return pack ? handle(ctx, pack) : notFound();
  });

/** Checks the version and that the pack can still change. */
function frozen(request: Request, k: StoredPack) {
  const conflict = stale(request, k.version);
  if (conflict) return conflict;
  if (k.projectId) return error(422, 'PACK_CLOSED', 'A project was already created from this pack.');
  const status = packStatus(k);
  return status === 'Processing' || status === 'Superseded' ? error(422, 'PACK_NOT_READY', `This pack is ${status.toLowerCase()}.`) : null;
}

function changed(db: Db, k: StoredPack, user: User, what: string, detail = '') {
  k.version += 1;
  record(db, user, what, k.tenderId, detail);
  save(db);
  return HttpResponse.json(view(db, k, user));
}

export const readinessHandlers = [
  http.get('*/api/v1/readiness', guarded(INTERNAL, ({ db }) => HttpResponse.json({
    packs: db.packs.map((k) => ({ tenderId: k.tenderId, title: titleOf(db, k.tenderId), status: packStatus(k) })),
    candidates: db.tenders.filter((t) => t.decision === 'Approved for analysis' && !db.packs.some((k) => k.tenderId === t.id))
      .map((t) => ({ tenderId: t.id, title: t.title })),
  }))),

  http.post('*/api/v1/tenders/:id/readiness', guarded(INTERNAL, ({ db, user, params }) => {
    const tender = db.tenders.find((t) => t.id === params.id);
    if (!tender) return notFound();
    if (tender.decision !== 'Approved for analysis') return error(422, 'NOT_APPROVED_FOR_ANALYSIS', 'Approve the tender for analysis first.');
    if (db.packs.some((k) => k.tenderId === tender.id)) return error(422, 'PACK_EXISTS', 'A readiness pack already exists.');
    if (!tender.documentCount) return error(422, 'NO_DOCUMENTS', 'This tender has no document to analyse.');
    const pack = generate(db, tender);
    db.packs.push(pack);
    record(db, user, 'Generated readiness pack', tender.id, pack.snapshot);
    save(db);
    return HttpResponse.json(view(db, pack, user), { status: 202 });
  })),

  http.get('*/api/v1/readiness/:id', withPack(({ db, user }, k) => HttpResponse.json(view(db, k, user)))),

  http.patch('*/api/v1/readiness/:id/requirements/:reqId', withPack(async ({ db, user, params, request }, k) => {
    const blocked = frozen(request, k);
    if (blocked) return blocked;
    const requirement = k.requirements.find((r) => r.id === params.reqId);
    if (!requirement) return notFound();
    const { status = '' } = (await request.json()) as { status?: string };
    if (!STATUSES.includes(status)) return error(422, 'UNKNOWN_STATUS', 'Unknown requirement status.');
    requirement.status = status as typeof requirement.status;
    return changed(db, k, user, `Requirement ${requirement.id}: ${status}`);
  })),

  http.post('*/api/v1/readiness/:id/gaps/:gapId/actions/resolve', withPack(({ db, user, params, request }, k) => {
    const blocked = frozen(request, k);
    if (blocked) return blocked;
    const gap = k.gaps.find((g) => g.id === params.gapId);
    if (!gap) return notFound();
    const vault = db.vault.find((v) => v.id === gap.vaultId);
    if (vault && vaultStatus(vault) === 'Expired') return error(422, 'EVIDENCE_REQUIRED', `Renew "${vault.item}" in the compliance vault: that resolves this gap.`);
    gap.state = 'Resolved';
    return changed(db, k, user, 'Resolved readiness gap', gap.text);
  })),

  http.post('*/api/v1/readiness/:id/questions/:qId/answer', withPack(async ({ db, user, params, request }, k) => {
    const blocked = frozen(request, k);
    if (blocked) return blocked;
    const question = k.questions.find((q) => q.id === params.qId);
    if (!question) return notFound();
    const { answer = '' } = (await request.json()) as { answer?: string };
    if (!answer.trim()) return error(422, 'TEXT_REQUIRED', 'Write the answer first.');
    question.answer = answer.trim();
    return changed(db, k, user, 'Recorded client clarification', question.answer);
  })),

  http.post('*/api/v1/readiness/:id/actions/:name', withPack(({ db, user, params, request }, k) => {
    const conflict = stale(request, k.version);
    if (conflict) return conflict;
    const refused = refusal(actionsFor(k, user), params.name);
    if (refused) return refused;
    if (params.name === 'approve') {
      k.approvals[user.role as Approver] = true;
      return changed(db, k, user, `Approved readiness pack (${APPROVERS[user.role as Approver]})`, k.snapshot);
    }
    const t = db.tenders.find((x) => x.id === k.tenderId)!;
    const project = createProject(db, {
      name: t.title.replace(/^(Consulting engineering services|Professional services): /i, ''), client: t.buyer, sector: t.sector, province: t.province,
      value: t.value, gate: 3, stage: 'Mobilise', milestones: k.wbs.slice(0, 5), contract: 'PROCSA / client form',
    });
    for (const gap of k.gaps.filter((g) => g.state === 'Open')) {
      db.risks.push({ id: nextId(`RSK-${project.id.slice(-3)}-`, db.risks, 2), projectId: project.id, title: gap.text, category: 'Tender gap', likelihood: 3, consequence: 3, ownerId: gap.ownerId, treatment: 'Carried from the readiness pack', due: gap.due, closed: false, history: [], version: 1 });
    }
    db.documents.push({ id: `${project.id}-CHARTER`, projectId: project.id, title: `Project charter (from tender ${t.id})`, type: 'Plan', discipline: 'Z', revision: 'P01', suitability: 'S0 – WIP', state: 'Working draft', ownerId: 'u3', date: DEMO_DATE, classification: 'Internal', history: [{ date: DEMO_DATE, text: 'P01 · Working draft' }], version: 1 });
    k.projectId = project.id;
    return changed(db, k, user, `Created project ${project.id}`, k.snapshot);
  })),
];
