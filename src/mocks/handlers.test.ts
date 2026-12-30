import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { reset, save } from './db';
import { handlers } from './handlers';
import { DEMO_PASSWORD, USERS } from './seed';

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterAll(() => server.close());
beforeEach(() => save({ ...reset(), sessions: {}, audit: [] }));

const call = (path: string, token?: string, init: RequestInit = {}) =>
  fetch(`http://localhost/api/v1${path}`, { ...init, headers: token ? { Authorization: `Bearer ${token}` } : {} });

const login = (email: string, password = DEMO_PASSWORD) =>
  call('/auth/login', undefined, { method: 'POST', body: JSON.stringify({ email, password }) });

const tokenFor = async (role: string) => ((await (await login(`${role}@demo.test`)).json()) as { token: string }).token;

describe('authentication', () => {
  it('has one account per role', () => {
    expect(new Set(USERS.map((u) => u.role)).size).toBe(13);
    expect(USERS).toHaveLength(13);
  });

  it('rejects a wrong password or unknown account', async () => {
    expect((await login('pm@demo.test', 'nope')).status).toBe(401);
    expect((await login('nobody@demo.test')).status).toBe(401);
  });

  it('derives the user from the token', async () => {
    const res = await call('/session', await tokenFor('qm'));
    expect(await res.json()).toMatchObject({ user: { role: 'qm' }, today: '2026-10-06' });
  });

  it('refuses missing or signed-out tokens', async () => {
    expect((await call('/session')).status).toBe(401);
    const token = await tokenFor('pm');
    expect((await call('/auth/logout', token, { method: 'POST' })).status).toBe(204);
    expect((await call('/session', token)).status).toBe(401);
  });
});

describe('rights', () => {
  it('keeps the client out of internal data', async () => {
    const token = await tokenFor('client');
    expect((await call('/projects', token)).status).toBe(403);
    expect((await call('/projects/P-2026-014', token)).status).toBe(403);
    expect((await call('/audit', token)).status).toBe(403);
  });

  it('reserves audit and reset to admin', async () => {
    const pm = await tokenFor('pm');
    expect((await call('/audit', pm)).status).toBe(403);
    expect((await call('/demo/reset', pm, { method: 'POST' })).status).toBe(403);
    const admin = await tokenFor('admin');
    expect((await call('/audit', admin)).status).toBe(200);
    expect((await call('/demo/reset', admin, { method: 'POST' })).status).toBe(204);
    expect((await call('/session', pm)).status).toBe(200); // reset keeps sessions
  });
});

describe('data', () => {
  it('pages and sorts projects', async () => {
    const res = await call('/projects?pageSize=2&page=2&sort=id', await tokenFor('pm'));
    const body = (await res.json()) as { items: { id: string }[]; total: number };
    expect(body.total).toBe(4);
    expect(body.items.map((p) => p.id)).toEqual(['P-2026-014', 'P-2026-021']);
    expect((await call('/projects/unknown', await tokenFor('pm'))).status).toBe(404);
  });

  it('writes the audit log, newest first', async () => {
    const pm = await tokenFor('pm');
    await call('/auth/logout', pm, { method: 'POST' });
    const res = await call('/audit', await tokenFor('admin'));
    const { items } = (await res.json()) as { items: { action: string; actorName: string }[] };
    expect(items.map((a) => a.action)).toEqual(['Signed in', 'Signed out', 'Signed in']);
    expect(items[1].actorName).toBe('Naledi Dlamini');
  });
});

const send = async (method: string, path: string, role: string, body?: unknown, version?: number) => {
  const token = await tokenFor(role);
  const res = await fetch(`http://localhost/api/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(version !== undefined && { 'If-Match': String(version) }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: res.status === 204 ? null : await res.json() };
};
const read = async (path: string, role = 'pm') => (await send('GET', path, role)).body;

/** Runs a package action with the current version. */
const act = async (kind: 'packages' | 'documents', id: string, name: string, role: string) =>
  send('POST', `/${kind}/${id}/actions/${name}`, role, undefined, (await read(`/${kind}/${id}`)).version);

const blockers = (record: { actions: { name: string; blockers: { code: string }[] }[] }, name: string) =>
  record.actions.find((a) => a.name === name)!.blockers.map((b) => b.code);

/** Resolves comments and completes the checks of a package. */
async function prepare(id: string) {
  for (const c of await read(`/packages/${id}/comments`)) await send('POST', `/packages/${id}/comments/${c.id}/resolve`, 'pm');
  for (const name of ['self', 'independent', 'coord', 'hse', 'comm']) {
    await send('PUT', `/packages/${id}/checks/${name}`, 'pm', { done: true }, (await read(`/packages/${id}`)).version);
  }
}

describe('design control', () => {
  const id = 'DP-014-S03';

  it('blocks approval until registration, checks and comments are in order', async () => {
    expect(blockers(await read(`/packages/${id}`, 'dl'), 'approve')).toEqual(
      ['ROLE_REQUIRED', 'APPROVER_REGISTRATION_EXPIRED', 'CHECKS_INCOMPLETE', 'OPEN_COMMENTS']);
  });

  it('lets only the designated, registered approver approve', async () => {
    await prepare(id);
    expect((await act('packages', id, 'approve', 'dl')).status).toBe(403);
    expect((await act('packages', id, 'assign-substitute', 'pm')).status).toBe(200);
    expect((await act('packages', id, 'approve', 'pm')).status).toBe(403);
    const approved = await act('packages', id, 'approve', 'dl');
    expect(approved.body.state).toBe('Approved');
    expect((await send('PUT', `/packages/${id}/checks/self`, 'pm', { done: false }, approved.body.version)).status).toBe(422);
  });

  it('requires a comment before requesting changes, and none open to resubmit', async () => {
    const b = 'DP-031-B02';
    await act('packages', b, 'start-review', 'dl');
    for (const c of await read(`/packages/${b}/comments`)) await send('POST', `/packages/${b}/comments/${c.id}/resolve`, 'pm');
    expect((await act('packages', b, 'request-changes', 'dl')).status).toBe(422);
    await send('POST', `/packages/${b}/comments`, 'dl', { text: 'Check the bearing shim.' });
    expect((await act('packages', b, 'request-changes', 'dl')).body.state).toBe('Changes Required');
    expect((await act('packages', b, 'resubmit', 'eng')).status).toBe(422);
  });

  it('reserves issue to the document controller and creates a transmittal', async () => {
    expect((await act('packages', 'DP-014-R02', 'issue', 'pm')).status).toBe(403);
    expect((await act('packages', 'DP-014-R02', 'issue', 'dc')).body.state).toBe('Issued');
    expect((await read('/transmittals?projectId=P-2026-014'))[0].id).toBe('TX-014-0032');
  });

  it('creates a change event when an issued package is revised', async () => {
    expect((await act('packages', 'DP-014-G01', 'revise', 'eng')).body.state).toBe('Draft');
    expect((await read('/changes?projectId=P-2026-014')).map((c: { id: string }) => c.id)).toContain('CE-014-007');
  });

  it('refuses a stale version', async () => {
    expect((await send('POST', '/packages/DP-031-B02/actions/start-review', 'dl', undefined, 99)).status).toBe(409);
  });
});

describe('gates', () => {
  const board = () => read('/projects/P-2026-009/gates');

  it('passes the current gate only with every evidence item', async () => {
    const before = await board();
    expect((await send('POST', '/projects/P-2026-009/gates/9/actions/pass', 'pm', undefined, before.version)).status).toBe(422);
    for (let i = 0; i < 5; i++) await send('PUT', `/projects/P-2026-009/gates/9/evidence/${i}`, 'pm', { done: true }, (await board()).version);
    const passed = await send('POST', '/projects/P-2026-009/gates/9/actions/pass', 'pm', undefined, (await board()).version);
    expect(passed.body.current).toBe(10);
    expect((await read('/projects/P-2026-009/decisions'))[0].action).toContain('Passed gate G9');
  });

  it('blocks G6 on unapproved packages and expired approvers', async () => {
    expect(blockers(await read('/projects/P-2026-014/gates'), 'pass')).toEqual(
      ['EVIDENCE_MISSING', 'PACKAGES_NOT_APPROVED', 'APPROVER_REGISTRATION_EXPIRED']);
  });
});

describe('documents', () => {
  const id = 'N2U-ABC-ZZ-XX-DR-S-2101';

  it('approves, then issues through the document controller only', async () => {
    const approved = await act('documents', id, 'approve', 'pm');
    expect(approved.body).toMatchObject({ state: 'Approved', revision: 'C01', suitability: 'A1 – Authorised' });
    expect((await act('documents', id, 'issue-tender', 'pm')).status).toBe(403);
    expect((await act('documents', id, 'issue-tender', 'dc')).body.state).toBe('Issued for Tender');
  });

  it('keeps the previous revision as superseded and read-only', async () => {
    const revised = await act('documents', 'N2U-ABC-ZZ-XX-RP-G-0001', 'new-revision', 'dc');
    expect(revised.body).toMatchObject({ state: 'Working draft', revision: 'P02' });
    expect((await read('/documents/N2U-ABC-ZZ-XX-RP-G-0001.C01')).actions).toEqual([]);
  });

  it('refuses a transition that is not allowed', async () => {
    expect((await act('documents', id, 'issue-construction', 'dc')).status).toBe(422);
  });
});

describe('tasks', () => {
  it('derives the queue from the role and remembers done items', async () => {
    const [first] = await read('/me/tasks?projectId=P-2026-014', 'dc');
    expect(first.done).toBe(false);
    await send('PUT', `/me/tasks/${first.id}/done`, 'dc', { done: true });
    expect((await read('/me/tasks?projectId=P-2026-014', 'dc'))[0].done).toBe(true);
  });
});

const upload = async () => (await (await call('/files?name=proof.pdf', await tokenFor('pm'), { method: 'POST', body: 'proof' })).json() as { id: string }).id;

type Ncr = { actions: { name: string; blockers: { code: string }[] }[]; capaId?: string };

describe('quality', () => {
  it('needs root cause and corrective action before proposing, then creates the CAPA', async () => {
    const path = '/ncrs/NCR-031-007';
    const refused = await send('POST', `${path}/actions/advance`, 'qm', undefined, 1);
    expect(refused.status).toBe(422);
    expect(refused.body).toMatchObject({ code: 'ROOT_CAUSE_REQUIRED' });
    await send('PATCH', path, 'qm', { rootCause: 'No incoming check of spacers' }, 1);
    const moved = ((await send('POST', `${path}/actions/advance`, 'qm', undefined, 2)).body) as Ncr;
    expect(moved).toMatchObject({ state: 'Action proposed', capaId: 'CAPA-031-004' });
  });

  it('numbers a new NCR, dates it 14 days out and creates its CAPA', async () => {
    const created = (await send('POST', '/ncrs', 'qm', { projectId: 'P-2026-014', title: 'Test', severity: 'Minor', source: 'Audit', requirement: 'QMP', ownerId: 'u4' })).body as { id: string; due: string };
    expect(created).toMatchObject({ id: 'NCR-014-004', due: '2026-10-20' });
    const step = async (version: number) => ((await send('POST', `/ncrs/${created.id}/actions/advance`, 'qm', undefined, version)).body) as Ncr;
    await step(1); // Contained
    await send('PATCH', `/ncrs/${created.id}`, 'qm', { disposition: 'Rework', rootCause: 'x', correctiveAction: 'y', effectivenessMeasure: 'z' }, 2);
    await step(3); await step(4); await step(5);
    expect((await step(6)).capaId).toBe('CAPA-014-003');
  });

  it('lets only an independent quality manager close, and reopens to root cause', async () => {
    const path = '/ncrs/NCR-009-011';
    expect((await send('POST', `${path}/actions/advance`, 'pm', undefined, 1)).status).toBe(403);
    expect((await send('POST', '/ncrs/NCR-031-006/actions/advance', 'qm', undefined, 1)).status).toBe(422); // qm owns it
    expect((await send('POST', `${path}/actions/advance`, 'qm', undefined, 1)).body).toMatchObject({ state: 'Closed' });
    expect((await send('POST', `${path}/actions/reopen`, 'qm', undefined, 2)).body).toMatchObject({ state: 'Root cause', reopenCount: 1 });
  });
});

describe('risk, HSE and registrations', () => {
  it('computes score and overdue state, and rebaselines only with date and reason', async () => {
    expect(await read('/risks/RSK-014-05')).toMatchObject({ score: 20, level: 'Critical', state: 'Overdue' });
    const path = '/risks/RSK-014-05/actions/rebaseline';
    expect((await send('POST', path, 'pm', { due: '2026-11-01' }, 1)).status).toBe(422);
    expect((await send('POST', path, 'pm', { due: '2026-11-01', reason: 'Renewal filed' }, 1)).body).toMatchObject({ state: 'Open', due: '2026-11-01' });
    expect((await send('POST', '/risks/RSK-014-05/actions/treatment-verified', 'pm', undefined, 2)).body).toMatchObject({ state: 'Closed', actions: [] });
  });

  it('closes an HSE item only with attached evidence', async () => {
    const path = '/hse/HSE-031-04/actions/close';
    expect((await send('POST', path, 'pm', {}, 1)).status).toBe(422);
    expect((await send('POST', path, 'pm', { fileId: await upload() }, 1)).body).toMatchObject({ state: 'Closed', evidence: 'proof.pdf' });
  });

  it('unblocks approval after a registration renewal', async () => {
    const blockers = async () => (await read('/packages/DP-014-S03') as Ncr).actions.find((a) => a.name === 'approve')!.blockers.map((b) => b.code);
    expect(await blockers()).toContain('APPROVER_REGISTRATION_EXPIRED');
    expect((await send('POST', '/people/u2/renewal', 'pm', { expires: '2027-09-30' })).status).toBe(422);
    expect((await send('POST', '/people/u2/renewal', 'pm', { expires: '2027-09-30', fileId: await upload() })).status).toBe(200);
    expect(await blockers()).not.toContain('APPROVER_REGISTRATION_EXPIRED');
  });
});

describe('commercial', () => {
  it('applies the delegation limits', async () => {
    const path = '/changes/CE-031-004/actions/approve'; // R 610 000
    const refused = await send('POST', path, 'pm', undefined, 1);
    expect(refused.status).toBe(422);
    expect(refused.body).toMatchObject({ code: 'DELEGATION_EXCEEDED' });
    expect((await send('POST', path, 'qs', undefined, 1)).status).toBe(403);
    expect((await send('POST', path, 'md', undefined, 1)).status).toBe(200);
    expect(await read('/projects/P-2025-031/finance')).toMatchObject({ approvedVariations: 610000, baseline: 6810000 });
  });

  it('requires all five impacts and locks a submitted change', async () => {
    const path = '/changes/CE-009-003';
    await send('POST', `${path}/actions/screen`, 'pm', undefined, 1);
    expect((await send('POST', `${path}/actions/assess`, 'pm', undefined, 2)).status).toBe(422);
    await send('PATCH', path, 'pm', { impacts: { tech: true, sched: false, fee: true, risk: true, contract: false } }, 2);
    await send('POST', `${path}/actions/assess`, 'pm', undefined, 3);
    await send('POST', `${path}/actions/submit`, 'pm', undefined, 4);
    expect((await send('PATCH', path, 'pm', { fee: 1 }, 5)).status).toBe(422);
  });

  it('reserves delegation limits to admin', async () => {
    const body = { pm: 1, md: 2 };
    expect((await send('PUT', '/delegation-limits', 'md', body)).status).toBe(403);
    expect((await send('PUT', '/delegation-limits', 'admin', body)).status).toBe(200);
  });
});

describe('dashboard', () => {
  it('computes the heatmap and keeps the client out', async () => {
    const map = (await read('/dashboard/heatmap', 'md')) as { rows: { projectId: string; cells: { level: number }[] }[] };
    // schedule, fee, quality, risk, HSE
    expect(map.rows.find((r) => r.projectId === 'P-2025-031')!.cells.map((c) => c.level)).toEqual([4, 4, 4, 2, 4]);
    expect((await send('GET', '/dashboard/summary', 'client')).status).toBe(403);
  });
});

type Tender = { version: number; decision: string; match: { verdict: string; score: number } };
type Pack = { version: number; status: string; score: number; projectId?: string; gaps: { id: string; state: string }[] };
const pack = async (id = 'T-2026-1183') => (await read(`/readiness/${id}`)) as Pack;
const attach = async () => ((await (await call('/files?name=proof.pdf', await tokenFor('pm'), { method: 'POST', body: 'proof' })).json()) as { id: string }).id;
const approveAll = async () => {
  for (const role of ['bm', 'tl', 'com', 'md']) {
    if (role === 'tl') continue; // already approved in the sample pack
    await send('POST', '/readiness/T-2026-1183/actions/approve', role, undefined, (await pack()).version);
  }
};

describe('tenders', () => {
  it('applies the mandatory gates before the score', async () => {
    const verdict = async (id: string) => ((await read(`/tenders/${id}`)) as Tender).match.verdict;
    expect(await verdict('T-2026-0412')).toBe('Recommended');
    expect(await verdict('T-2026-1207')).toBe('Requires clarification'); // geography only
    expect(await verdict('T-2026-7731')).toBe('Ineligible');
    expect(await verdict('T-2026-0289')).toBe('Ineligible'); // briefing missed
  });

  it('reserves decisions to bm and md, and refuses analysis when a gate fails', async () => {
    const decide = (id: string, role: string) => send('POST', `/tenders/${id}/actions/decide`, role, { decision: 'Approved for analysis' }, 1);
    expect((await decide('T-2026-0412', 'pm')).status).toBe(403);
    expect((await decide('T-2026-7731', 'bm')).body).toMatchObject({ code: 'GATE_FAILED' });
    expect((await decide('T-2026-0412', 'bm')).body).toMatchObject({ decision: 'Approved for analysis' });
  });

  it('re-runs the match when the profile changes', async () => {
    const profile = (await read('/profile')) as { provinces: string[] };
    await send('PUT', '/profile', 'bm', { ...profile, provinces: [...profile.provinces, 'North West'] });
    expect(((await read('/tenders/T-2026-1207')) as Tender).match.verdict).toBe('Recommended');
  });
});

describe('readiness', () => {
  it('needs four approvals and no critical gap before creating the project', async () => {
    const create = async () => send('POST', '/readiness/T-2026-1183/actions/create-project', 'bm', undefined, (await pack()).version);
    await approveAll();
    expect((await create()).body).toMatchObject({ code: 'NOT_READY' });
    // an expired document cannot be waved through
    expect((await send('POST', '/readiness/T-2026-1183/gaps/G1/actions/resolve', 'bm', undefined, (await pack()).version)).status).toBe(422);
    await send('POST', '/vault/CV-05/renewal', 'dc', { expires: '2027-09-30', fileId: await attach() });
    expect(await pack()).toMatchObject({ status: 'Ready for bid' });
    expect((await create()).body).toMatchObject({ projectId: 'P-2026-022' });
    expect(await read('/projects/P-2026-022')).toMatchObject({ gate: 3, fee: 3360000 });
    expect((await read('/risks?projectId=P-2026-022')) as unknown[]).toHaveLength(2);
  });

  it('is superseded by an addendum and loses its approvals once re-run', async () => {
    await send('POST', '/sources/refresh', 'bm');
    expect(await pack()).toMatchObject({ status: 'Superseded' });
    await send('POST', '/alerts/acknowledge', 'bm');
    const after = (await read('/readiness/T-2026-1183')) as { snapshot: string; approvals: { approved: boolean }[] };
    expect(after.snapshot).toBe('SNAP-1183-03');
    expect(after.approvals.some((a) => a.approved)).toBe(false);
  });

  it('generates a pack only for a tender approved for analysis', async () => {
    expect((await send('POST', '/tenders/T-2026-0412/readiness', 'bm')).status).toBe(422);
    await send('POST', '/tenders/T-2026-0412/actions/decide', 'bm', { decision: 'Approved for analysis' }, 1);
    const created = await send('POST', '/tenders/T-2026-0412/readiness', 'bm');
    expect(created.status).toBe(202);
    expect(created.body).toMatchObject({ status: 'Processing' });
  });
});

describe('opportunities', () => {
  it('blocks the bid until checks pass, then creates a G2 project on award', async () => {
    const run = (id: string, name: string, version: number) => send('POST', `/opportunities/${id}/actions/${name}`, 'bm', undefined, version);
    expect((await run('OPP-0142', 'approve-bid', 1)).body).toMatchObject({ code: 'CHECKS_FAILED' });
    await send('PATCH', '/opportunities/OPP-0142', 'bm', { checks: { capacity: true } }, 1);
    expect((await run('OPP-0142', 'approve-bid', 2)).body).toMatchObject({ stage: 'Proposal' });
    expect((await send('PATCH', '/opportunities/OPP-0142', 'bm', { probability: 1 }, 3)).status).toBe(422);
    expect((await run('OPP-0135', 'record-award', 1)).body).toMatchObject({ stage: 'Awarded', projectId: 'P-2026-022' });
    expect(await read('/projects/P-2026-022')).toMatchObject({ gate: 2 });
    expect(await read('/projects/P-2026-022/burn')).toMatchObject({ cpi: 1 });
  });
});

const keyed = async (method: string, path: string, role: string, key: string, body?: unknown) => {
  const res = await fetch(`http://localhost/api/v1${path}`, {
    method, headers: { Authorization: `Bearer ${await tokenFor(role)}`, 'Idempotency-Key': key },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};
type Inspection = { state: string; ncrId?: string; photos: unknown[] };

describe('field', () => {
  const path = '/inspections/ITP-009-TR-22';
  const result = (i: number, value: 'P' | 'F') => keyed('PATCH', `${path}/items/${i}`, 'site', `item-${i}-${value}`, { result: value });

  it('signs only when complete, and a failure raises an NCR', async () => {
    await result(0, 'P');
    await result(1, 'F');
    expect((await keyed('POST', `${path}/actions/submit`, 'site', 's1')).body).toMatchObject({ code: 'CRITERIA_INCOMPLETE' });
    await result(2, 'P');
    const done = (await keyed('POST', `${path}/actions/submit`, 'site', 's2')).body as Inspection;
    expect(done).toMatchObject({ state: 'Failed', ncrId: 'NCR-009-012' });
    expect(await read(`/ncrs/${done.ncrId}`)).toMatchObject({ severity: 'Minor', state: 'Identified' });
  });

  it('applies a replayed change once', async () => {
    for (let i = 0; i < 2; i++) await keyed('POST', `${path}/photos?name=a.jpg`, 'site', 'photo-1', 'image');
    expect(((await read(`/inspections`, 'site')) as (Inspection & { id: string })[]).find((x) => x.id === 'ITP-009-TR-22')!.photos).toHaveLength(1);
    const entry = { projectId: 'P-2026-009', date: '2026-10-06', weather: 'Clear', labour: 3, plant: '', note: 'Trench' };
    for (let i = 0; i < 2; i++) expect((await keyed('POST', '/diary', 'site', 'diary-1', entry)).status).toBe(201);
    expect((await read('/diary?projectId=P-2026-009')) as unknown[]).toHaveLength(1);
  });
});

describe('portal', () => {
  it('shows a client only its organisation and published client documents', async () => {
    const submissions = (await read('/portal/submissions', 'client')) as { organisation: string }[];
    expect(new Set(submissions.map((s) => s.organisation))).toEqual(new Set(['SANRAL']));
    const documents = (await read('/portal/documents', 'client')) as { projectId: string; state: string }[];
    expect(documents.length).toBeGreaterThan(0);
    expect(documents.every((d) => d.projectId === 'P-2026-014' && d.state !== 'Superseded')).toBe(true);
    expect((await send('POST', '/portal/submissions/SUB-031-0112/actions/resubmit', 'client', undefined, 1)).status).toBe(404);
  });

  it('is read-only for internal roles, and a resubmission goes back to review', async () => {
    expect((await send('POST', '/portal/submissions/SUB-014-0040/actions/accept', 'pm', undefined, 1)).status).toBe(403);
    const run = (name: string, version: number) => send('POST', `/portal/submissions/SUB-014-0040/actions/${name}`, 'client', undefined, version);
    expect((await run('return', 1)).body).toMatchObject({ state: 'Returned – revise & resubmit' });
    expect((await run('resubmit', 2)).body).toMatchObject({ state: 'Awaiting client review' });
  });
});

describe('drawings and BOQ', () => {
  const act = (id: string, name: string, body?: unknown, role = 'eng') => send('POST', `/quantities/${id}/actions/${name}`, role, body);

  it('blocks low confidence until calibrated or typed in, and reserves approval to the quantity reviewer', async () => {
    expect((await act('Q06', 'accept')).body).toMatchObject({ code: 'BELOW_THRESHOLD' });
    expect((await send('POST', '/boq', 'qs')).body).toMatchObject({ code: 'CANDIDATES_PENDING' });
    await send('POST', '/drawings/DWG-002/actions/calibrate', 'eng', { scale: '1:200', cue: 'scale bar' });
    expect((await act('Q06', 'accept')).status).toBe(200);
    expect((await act('Q07', 'edit', { value: 8000 })).body).toMatchObject({ value: 8000, rawValue: 8400, disposition: 'Edited' });
    await send('POST', '/quantities/actions/accept-high', 'qs');
    await act('Q08', 'reject');
    expect((await send('POST', '/boq', 'qs')).body).toMatchObject({ revision: 'P01', state: 'Draft' });
    expect((await send('POST', '/boq', 'qs')).body).toMatchObject({ revision: 'P02' });
    expect((await send('POST', '/boq/P02/actions/approve', 'eng')).status).toBe(403);
    expect((await send('POST', '/boq/P01/actions/approve', 'qs')).status).toBe(422);
    expect((await send('POST', '/boq/P02/actions/approve', 'qs')).body).toMatchObject({ state: 'Approved' });
    expect(((await read('/boq/P02/export', 'qs')) as { csv: string }).csv.split('\n')).toHaveLength(8);
  });
});

describe('hub and administration', () => {
  it('files mail, turns work into tasks and stays closed to clients', async () => {
    expect((await send('POST', '/emails', 'pm', { to: 'nobody', subject: 'x', body: 'y', context: '', draft: false })).status).toBe(422);
    expect((await send('POST', '/emails/em-3/actions/file', 'pm', { context: 'T-2026-0412' })).body).toMatchObject({ filed: true });
    await send('POST', '/actions', 'pm', { title: 'Call SANRAL', ownerId: 'u3', due: '2026-10-09', source: 'Email em-3', context: 'T-2026-0412' });
    const tasks = (await read('/me/tasks?projectId=P-2026-014', 'pm')) as { title: string }[];
    expect(tasks.some((t) => t.title === 'Call SANRAL')).toBe(true);
    expect((await send('GET', '/emails', 'client')).status).toBe(403);
  });

  it('lets only the administrator cut a source or an adapter', async () => {
    expect((await send('PUT', '/hub/connectors', 'pm', { id: 'm365', connected: true })).status).toBe(403);
    expect((await send('PUT', '/hub/connectors', 'admin', { id: 'smtp', connected: false })).status).toBe(422);
    const [source] = (await read('/sources', 'admin')) as { id: string }[];
    expect((await send('POST', `/sources/${source.id}/actions/disable`, 'admin')).body).toMatchObject({ enabled: false });
    expect((await send('GET', '/admin/roles', 'md')).status).toBe(403);
  });
});
