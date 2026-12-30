import { http, HttpResponse } from 'msw/http';
import type { Profile, User } from '../../api/client';
import { record, save, type Db } from '../db';
import type { StoredTender, StoredVaultItem } from '../model';
import { CIDB_LIMITS, FEED, WEIGHT_LABELS, WEIGHTS } from '../seed-bidding';
import { action, DEMO_DATE, error, guarded, INTERNAL, need, nextId, notFound, personRef, refusal, registrationStatus, stale, type Context } from './common';

const DECISIONS = ['Approved for analysis', 'Watch', 'Clarification requested', 'Rejected'];

export const vaultStatus = (v: StoredVaultItem) => (v.expires === '—' ? 'Valid' as const : registrationStatus(v.expires));
const daysLeft = (date: string) => Math.round((Date.parse(date) - Date.parse(DEMO_DATE)) / 86_400_000);
const isOpen = (t: StoredTender) => daysLeft(t.closing) >= 0;

/** Deterministic gates first, then a weighted score. A failed gate is never "Recommended". */
export function match(db: Db, t: StoredTender) {
  const p = db.profile;
  const gate = (name: string, ok: boolean, why: string) => ({ name, ok, why });
  const grade = t.cidbRequirement ? parseInt(t.cidbRequirement, 10) : 0;
  const gradeOk = !grade || (grade <= p.cidbGrade && t.cidbRequirement.endsWith(p.cidbClass));
  const gates = [
    gate('Closing date open', isOpen(t), `${isOpen(t) ? 'closes' : 'closed'} ${t.closing}`),
    gate('Sector permitted', !p.exclusions.includes(t.sector), p.exclusions.includes(t.sector) ? `${t.sector} is excluded by the profile` : t.sector),
    gate('Geography permitted', p.provinces.includes(t.province), p.provinces.includes(t.province) ? t.province : `${t.province} is not in the profile`),
    gate('CIDB grade met', gradeOk, grade ? `requires ${t.cidbRequirement}; profile ${p.cidbGrade}${p.cidbClass}` : 'not applicable'),
    gate('Compulsory briefing not missed', !t.briefingMissed, t.briefingMissed ? `missed: ${t.briefing}` : 'ok'),
  ];
  const left = daysLeft(t.closing);
  const ratio: Record<keyof typeof WEIGHTS, number> = {
    scope: p.disciplines.includes(t.discipline) ? 1 : 0.3,
    location: p.provinces.includes(t.province) ? 1 : 0,
    eligibility: !gradeOk ? 0 : db.vault.some((v) => vaultStatus(v) === 'Expired') ? 0.6 : 1,
    value: t.value >= p.valueMin && t.value <= p.valueMax ? 1 : 0.4,
    capacity: p.capacityPM >= 1 && p.capacityEng >= (t.value > 20_000_000 ? 4 : 2) ? 1 : 0.5,
    strategic: p.watchlist.some((w) => w && t.buyer.includes(w)) ? 1 : 0.4,
    deadline: left >= 14 ? 1 : left >= 7 ? 0.6 : left >= 0 ? 0.2 : 0,
  };
  const keys = Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[];
  const score = Math.round(keys.reduce((sum, k) => sum + WEIGHTS[k] * ratio[k], 0));
  const failed = gates.filter((g) => !g.ok);
  const verdict = failed.length
    ? failed.length === 1 && failed[0].name === 'Geography permitted' ? 'Requires clarification' as const : 'Ineligible' as const
    : score < 60 ? 'Low fit' as const : 'Recommended' as const;
  return { gates, components: keys.map((k) => ({ label: WEIGHT_LABELS[k], points: Math.round(WEIGHTS[k] * ratio[k]), weight: WEIGHTS[k] })), score, verdict, confidence: t.documentCount >= 3 ? 0.9 : 0.7 };
}

function actionsFor(db: Db, t: StoredTender, user: User) {
  if (!isOpen(t)) return [];
  const role = need(user.role === 'bm' || user.role === 'md', 'ROLE_REQUIRED', 'Only the bid manager or the executive approver decides on a tender.');
  const failed = match(db, t).gates.filter((g) => !g.ok).map((g) => g.name).join(', ');
  return DECISIONS.filter((d) => d !== t.decision).map((d) =>
    action(d, d, role, d === 'Approved for analysis' && need(!failed, 'GATE_FAILED', `Mandatory gate(s) failed: ${failed}.`)));
}

function view(db: Db, t: StoredTender, user: User) {
  const { sourceIds, ...rest } = t;
  return {
    ...rest, sources: sourceIds.map((id) => db.sources.find((s) => s.id === id)?.name ?? id),
    status: isOpen(t) ? 'Open' as const : 'Closed' as const, match: match(db, t), actions: actionsFor(db, t, user),
  };
}

const profileView = (db: Db): Profile => ({ ...db.profile, cidbLimit: CIDB_LIMITS[db.profile.cidbGrade] });

const withTender = (handle: (ctx: Context, tender: StoredTender) => Response | Promise<Response>) =>
  guarded(INTERNAL, (ctx) => {
    const tender = ctx.db.tenders.find((t) => t.id === ctx.params.id);
    return tender ? handle(ctx, tender) : notFound();
  });

export const tenderHandlers = [
  http.get('*/api/v1/tenders', guarded(INTERNAL, ({ db, user }) => {
    const items = db.tenders.map((t) => view(db, t, user)).sort((a, b) => b.match.score - a.match.score);
    const recommended = items.filter((t) => t.match.verdict === 'Recommended').length;
    return HttpResponse.json({
      items, recommended, other: items.length - recommended, open: items.filter((t) => t.status === 'Open').length,
      decided: items.filter((t) => t.decision !== 'New').length, profileVersion: db.profile.version,
    });
  })),

  http.post('*/api/v1/tenders', guarded(INTERNAL, async ({ db, user, request }) => {
    const b = (await request.json()) as Partial<StoredTender>;
    const text = [b.title, b.buyer, b.type, b.sector, b.discipline, b.province, b.closing];
    if (text.some((v) => !v?.trim()) || !Number.isInteger(b.value) || b.value! <= 0) return error(422, 'FIELDS_REQUIRED', 'Fill in title, buyer, type, sector, discipline, province, value and closing date.');
    const tender: StoredTender = {
      id: nextId('T-2026-M', db.tenders, 3), ocid: '', sourceIds: ['transnet'], reference: 'Manual import', title: b.title!.trim(), buyer: b.buyer!.trim(),
      type: b.type!, sector: b.sector!.trim(), discipline: b.discipline!, province: b.province!, value: b.value!, closing: b.closing!, briefing: 'None',
      briefingMissed: false, cidbRequirement: b.cidbRequirement?.trim() ?? '', documentCount: 0, addenda: 0, decision: 'New', version: 1,
    };
    db.tenders.push(tender);
    record(db, user, 'Imported tender manually', tender.id, tender.title);
    save(db);
    return HttpResponse.json(view(db, tender, user), { status: 201 });
  })),

  http.get('*/api/v1/tenders/:id', withTender(({ db, user }, t) => HttpResponse.json(view(db, t, user)))),

  http.post('*/api/v1/tenders/:id/actions/decide', withTender(async ({ db, user, request }, t) => {
    const conflict = stale(request, t.version);
    if (conflict) return conflict;
    const { decision = '' } = (await request.json()) as { decision?: string };
    const refused = refusal(actionsFor(db, t, user), decision);
    if (refused) return refused;
    t.decision = decision;
    t.version += 1;
    record(db, user, `Tender decision: ${decision}`, t.id, `profile v${db.profile.version}`);
    save(db);
    return HttpResponse.json(view(db, t, user));
  })),

  http.get('*/api/v1/profile', guarded(INTERNAL, ({ db }) => HttpResponse.json(profileView(db)))),

  http.put('*/api/v1/profile', guarded(INTERNAL, async ({ db, user, request }) => {
    const b = (await request.json()) as Profile;
    const numbers = [b.cidbGrade, b.valueMin, b.valueMax, b.capacityPM, b.capacityEng];
    if (numbers.some((n) => !Number.isInteger(n) || n < 0) || b.cidbGrade < 1 || b.cidbGrade > 9 || b.valueMin > b.valueMax)
      return error(422, 'INVALID_PROFILE', 'Check the grade (1 to 9), the value range and the capacity.');
    const list = (values: unknown) => (Array.isArray(values) ? values.filter((v): v is string => typeof v === 'string' && !!v) : []);
    db.profile = {
      version: db.profile.version + 1, cidbGrade: b.cidbGrade, cidbClass: b.cidbClass, valueMin: b.valueMin, valueMax: b.valueMax,
      capacityPM: b.capacityPM, capacityEng: b.capacityEng, disciplines: list(b.disciplines), provinces: list(b.provinces),
      exclusions: list(b.exclusions), watchlist: list(b.watchlist), keywords: list(b.keywords), alertCadence: b.alertCadence,
    };
    record(db, user, 'Saved opportunity profile', `v${db.profile.version}`);
    save(db);
    return HttpResponse.json(profileView(db));
  })),

  http.get('*/api/v1/sources', guarded(INTERNAL, ({ db }) => HttpResponse.json(db.sources))),

  http.post('*/api/v1/sources/refresh', guarded(INTERNAL, ({ db, user }) => {
    let newNotices = 0;
    let addenda = 0;
    const enabled = (ids: string[]) => ids.some((id) => db.sources.find((s) => s.id === id)?.enabled);
    const amended = db.tenders.find((t) => t.id === FEED.addendum.tenderId);
    if (amended && amended.closing !== FEED.addendum.closing && enabled(amended.sourceIds)) {
      amended.addenda += 1;
      amended.closing = FEED.addendum.closing;
      amended.documentCount += 1;
      amended.version += 1;
      addenda = 1;
      db.alerts.push({ id: crypto.randomUUID(), tenderId: amended.id, text: `${amended.id} addendum ${amended.addenda}: closing date moved to ${amended.closing}` });
      const pack = db.packs.find((k) => k.tenderId === amended.id && !k.projectId);
      if (pack) {
        pack.superseded = true;
        pack.version += 1;
      }
    }
    if (!db.tenders.some((t) => t.id === FEED.notice.id) && enabled(FEED.notice.sourceIds)) {
      db.tenders.push(structuredClone(FEED.notice));
      newNotices = 1;
    }
    for (const s of db.sources) {
      if (!s.enabled || s.status === 'Manual' || s.status === 'Evidence') continue;
      s.lastRun = `${DEMO_DATE} ${new Date().toTimeString().slice(0, 5)}`;
      s.status = 'Healthy';
    }
    record(db, user, 'Refreshed tender sources', 'sources', `${newNotices} new notice(s), ${addenda} addendum(s)`);
    save(db);
    return HttpResponse.json({ newNotices, addenda });
  })),

  http.get('*/api/v1/alerts', guarded(INTERNAL, ({ db }) => HttpResponse.json(db.alerts))),

  /* Acknowledging re-runs the analysis on a new snapshot; earlier approvals no longer hold. */
  http.post('*/api/v1/alerts/acknowledge', guarded(INTERNAL, ({ db, user }) => {
    for (const { tenderId } of db.alerts) {
      const pack = db.packs.find((k) => k.tenderId === tenderId && k.superseded);
      if (!pack) continue;
      pack.superseded = false;
      pack.snapshot = pack.snapshot.replace(/\d+$/, (n) => String(Number(n) + 1).padStart(2, '0'));
      pack.frozenAt = `${DEMO_DATE} ${new Date().toTimeString().slice(0, 5)}`;
      if (tenderId === FEED.addendum.tenderId) pack.docs.push(FEED.addendum.document);
      pack.approvals = { bm: false, tl: false, com: false, md: false };
      pack.version += 1;
      record(db, user, 'Re-ran readiness analysis after addendum; approvals reset', tenderId, pack.snapshot);
    }
    db.alerts = [];
    save(db);
    return new HttpResponse(null, { status: 204 });
  })),

  http.get('*/api/v1/vault', guarded(INTERNAL, ({ db }) =>
    HttpResponse.json(db.vault.map((v) => vaultView(db, v))))),

  http.post('*/api/v1/vault/:id/renewal', guarded(INTERNAL, async ({ db, user, params, request }) => {
    const item = db.vault.find((v) => v.id === params.id);
    if (!item || item.expires === '—') return notFound();
    const { expires = '', fileId } = (await request.json()) as { expires?: string; fileId?: string };
    const file = db.files.find((f) => f.id === fileId);
    if (!file) return error(422, 'EVIDENCE_REQUIRED', 'Attach the renewed document.');
    if (!(expires > DEMO_DATE)) return error(422, 'INVALID_EXPIRY', 'The new expiry date must be in the future.');
    item.expires = expires;
    // Requirements and gaps tied to this document are now satisfied.
    for (const pack of db.packs.filter((k) => !k.projectId)) {
      const linked = [...pack.gaps, ...pack.requirements].filter((x) => x.vaultId === item.id);
      if (!linked.length) continue;
      pack.gaps.forEach((g) => { if (g.vaultId === item.id) g.state = 'Resolved'; });
      pack.requirements.forEach((r) => { if (r.vaultId === item.id) r.status = 'Covered'; });
      pack.version += 1;
    }
    record(db, user, 'Renewed compliance document', item.id, `${item.item} until ${expires} · ${file.name}`);
    save(db);
    return HttpResponse.json(vaultView(db, item));
  })),
];

function vaultView(db: Db, v: StoredVaultItem) {
  const { ownerId, ...rest } = v;
  return { ...rest, status: vaultStatus(v), ownerName: personRef(db, ownerId).name };
}
