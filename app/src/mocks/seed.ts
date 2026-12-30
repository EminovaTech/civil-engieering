/* Sample records taken from the mockup (SEED). Fictional. Used by the mock API only. */
import type { Project, User } from '../api/client';
import type { StoredChange, StoredDocument, StoredPackage, StoredPerson, StoredRisk } from './model';

/* Shared by all demo accounts. Not a secret: it ships in the browser bundle. */
export const DEMO_PASSWORD = 'demo-2026';

const account = (id: string, role: User['role'], roleLabel: string, name: string, organisationId = 'ORG-EMINOVA'): User =>
  ({ id, role, roleLabel, name, organisationId, email: `${role}@demo.test` });

export const USERS: User[] = [
  account('u2m', 'md', 'Executive approver / MD', 'Kabelo Sithole'),
  account('u9', 'bm', 'Bid manager', 'Megan Naidoo'),
  account('u3', 'pm', 'Project manager', 'Naledi Dlamini'),
  account('u10', 'tl', 'Technical lead', 'Andile Zulu'),
  account('u1', 'dl', 'Design lead', 'Thandi Mokoena'),
  account('u4', 'eng', 'Engineer / technician', 'Sipho Ndlovu'),
  account('u5', 'qs', 'Quantity reviewer', 'Lerato Khumalo'),
  account('u7', 'qm', 'Quality manager', 'Zanele Mthembu'),
  account('u8', 'dc', 'Document controller', 'Ayesha Patel'),
  account('u6', 'site', 'Site inspector', 'Johan Steyn'),
  account('u11', 'com', 'Commercial lead', 'Riaan Botha'),
  account('c1', 'client', 'Client / contractor (external)', 'Nomsa Cele', 'ORG-SANRAL'),
  account('a1', 'admin', 'System administrator', 'Deon Fourie'),
];

const m = (name: string, date: string, status: Project['milestones'][number]['status']) => ({ name, date, status });

export const PROJECTS: Project[] = [
  { id: 'P-2026-014', name: 'N2 Umhlanga Interchange Upgrade', client: 'SANRAL', sector: 'Roads', province: 'KwaZulu-Natal', contract: 'GCC 2015', tier: 'A', gate: 6, fee: 18400000, burn: 11270000, earned: 10850000, forecast: 18900000, health: 'warn', managerName: 'Naledi Dlamini', stage: 'Detailed design', start: '2026-02-10', end: '2027-08-31',
    milestones: [m('Concept approved (G4)', '2026-04-30', 'done'), m('Preliminary design approved (G5)', '2026-07-15', 'done'), m('Detailed design issue (G6)', '2026-10-24', 'at-risk'), m('Tender issue (G7)', '2026-12-05', 'planned'), m('Award (G8)', '2027-02-20', 'planned')] },
  { id: 'P-2026-009', name: 'Mogale City Bulk Water Pipeline', client: 'Mogale City LM', sector: 'Water', province: 'Gauteng', contract: 'NEC4 ECC', tier: 'B', gate: 9, fee: 9600000, burn: 7100000, earned: 7350000, forecast: 9550000, health: 'good', managerName: 'Naledi Dlamini', stage: 'Construction monitoring', start: '2025-09-01', end: '2026-12-18',
    milestones: [m('Detailed design issued (G6)', '2026-01-20', 'done'), m('Award (G8)', '2026-03-30', 'done'), m('Practical completion', '2026-11-30', 'planned'), m('Handover (G10)', '2026-12-18', 'planned')] },
  { id: 'P-2025-031', name: 'Rustenburg R104 Bridge Rehabilitation', client: 'North West DPWR', sector: 'Structures', province: 'North West', contract: 'FIDIC Red', tier: 'A', gate: 9, fee: 6200000, burn: 5900000, earned: 5300000, forecast: 6900000, health: 'crit', managerName: 'Naledi Dlamini', stage: 'Construction monitoring', start: '2025-05-12', end: '2026-11-05',
    milestones: [m('Award (G8)', '2025-10-01', 'done'), m('Deck replacement complete', '2026-09-15', 'late'), m('Load test', '2026-10-20', 'at-risk'), m('Handover (G10)', '2026-11-05', 'at-risk')] },
  { id: 'P-2026-021', name: 'Khayelitsha Stormwater Master Plan', client: 'City of Cape Town', sector: 'Stormwater', province: 'Western Cape', contract: 'PROCSA', tier: 'C', gate: 4, fee: 3100000, burn: 620000, earned: 700000, forecast: 3050000, health: 'good', managerName: 'Naledi Dlamini', stage: 'Concept design', start: '2026-07-01', end: '2027-03-31',
    milestones: [m('Mobilised (G3)', '2026-07-20', 'done'), m('Concept approved (G4)', '2026-11-10', 'planned')] },
];

export const PEOPLE: StoredPerson[] = [
  { id: 'u1', name: 'Thandi Mokoena', position: 'Pr Eng · Design lead (Roads)', number: 'ECSA Pr Eng 2016xxxx', body: 'ECSA', expires: '2027-03-31' },
  { id: 'u2', name: 'Pieter van der Berg', position: 'Pr Eng · Structures approver', number: 'ECSA Pr Eng 2009xxxx', body: 'ECSA', expires: '2026-09-30' },
  { id: 'u3', name: 'Naledi Dlamini', position: 'Pr CPM · Project manager', number: 'SACPCMP Pr CPM 1200xx', body: 'SACPCMP', expires: '2026-11-15' },
  { id: 'u4', name: 'Sipho Ndlovu', position: 'Cand Eng · Design engineer', number: 'ECSA Cand Eng 2022xxxx', body: 'ECSA', expires: '2028-01-31' },
  { id: 'u5', name: 'Lerato Khumalo', position: 'Pr Tech Eng · Independent checker', number: 'ECSA Pr Tech Eng 2014xxxx', body: 'ECSA', expires: '2027-08-31' },
  { id: 'u6', name: 'Johan Steyn', position: 'Site representative / inspector', number: 'SACPCMP Pr CM 3300xx', body: 'SACPCMP', expires: '2027-05-31' },
  { id: 'u7', name: 'Zanele Mthembu', position: 'Quality manager / lead auditor', number: '', body: '', expires: '' },
  { id: 'u8', name: 'Ayesha Patel', position: 'Document controller', number: '', body: '', expires: '' },
];

const checks = (self: boolean, independent: boolean, coord: boolean, hse: boolean, comm: boolean) => ({ self, independent, coord, hse, comm });
const pkg = (id: string, projectId: string, name: string, discipline: string, tier: 'A' | 'B' | 'C', checkerId: string, approverId: string, state: string, planned: string, rtm: number, rtmTotal: number, open: number, closed: number, c: ReturnType<typeof checks>): StoredPackage => ({
  id, projectId, name, discipline, tier, authorId: 'u4', checkerId, approverId, state, planned, rtm, rtmTotal, closedBefore: closed, checks: c, version: 1,
  comments: Array.from({ length: open }, (_, i) => ({ id: `${id}-C${i + 1}`, authorName: 'Lerato Khumalo', text: `Review comment ${i + 1} on ${name} (sample).`, createdAt: '2026-10-02', state: 'open' as const })),
});

export const PACKAGES: StoredPackage[] = [
  pkg('DP-014-S03', 'P-2026-014', 'Bridge B3 superstructure – detailed design', 'Structures', 'A', 'u5', 'u2', 'In Review', '2026-10-24', 38, 41, 6, 22, checks(true, false, true, true, false)),
  pkg('DP-014-R02', 'P-2026-014', 'Ramp C geometric design & pavement', 'Roads', 'B', 'u5', 'u1', 'Approved', '2026-10-10', 27, 27, 0, 31, checks(true, true, true, true, true)),
  pkg('DP-014-D01', 'P-2026-014', 'Stormwater drainage & culvert sizing', 'Drainage', 'C', 'u1', 'u1', 'Changes Required', '2026-10-17', 14, 19, 9, 12, checks(true, true, false, true, false)),
  pkg('DP-014-G01', 'P-2026-014', 'Geotechnical interpretive report', 'Geotechnical', 'B', 'u5', 'u1', 'Issued', '2026-08-29', 11, 11, 0, 17, checks(true, true, true, true, true)),
  pkg('DP-014-T01', 'P-2026-014', 'Traffic accommodation & staging', 'Traffic', 'B', 'u5', 'u1', 'Draft', '2026-11-07', 5, 16, 0, 0, checks(false, false, false, false, false)),
  pkg('DP-009-P04', 'P-2026-009', 'Pump station PS-2 mechanical layout', 'Mechanical', 'B', 'u5', 'u1', 'Issued', '2026-05-15', 22, 22, 0, 9, checks(true, true, true, true, true)),
  pkg('DP-031-B02', 'P-2025-031', 'Deck replacement – precast beam design', 'Structures', 'A', 'u5', 'u2', 'Submitted', '2026-10-09', 30, 33, 3, 14, checks(true, true, true, true, true)),
];

const doc = (id: string, projectId: string, title: string, type: string, discipline: string, revision: string, suitability: string, state: string, ownerId: string, date: string, classification: 'Internal' | 'Client'): StoredDocument => ({
  id, projectId, title, type, discipline, revision, suitability, state, ownerId, date, classification, version: 1,
  history: [{ date, text: `${revision} · ${state}` }],
});

export const DOCUMENTS: StoredDocument[] = [
  doc('N2U-ABC-ZZ-XX-DR-S-2101', 'P-2026-014', 'Bridge B3 general arrangement', 'Drawing', 'S', 'P03', 'S3 – Review & comment', 'Internal review', 'u4', '2026-10-02', 'Internal'),
  doc('N2U-ABC-ZZ-XX-DR-S-2102', 'P-2026-014', 'Bridge B3 pier reinforcement', 'Drawing', 'S', 'P02', 'S0 – WIP', 'Working draft', 'u4', '2026-10-05', 'Internal'),
  doc('N2U-ABC-ZZ-XX-RP-G-0001', 'P-2026-014', 'Geotechnical interpretive report', 'Report', 'G', 'C01', 'A1 – Authorised', 'Approved', 'u1', '2026-08-29', 'Client'),
  doc('N2U-ABC-ZZ-XX-DR-R-1001', 'P-2026-014', 'Ramp C horizontal alignment', 'Drawing', 'R', 'C01', 'A2 – Authorised for tender', 'Issued for Tender', 'u1', '2026-10-05', 'Client'),
  doc('N2U-ABC-ZZ-XX-DR-R-1001.P04', 'P-2026-014', 'Ramp C horizontal alignment (superseded)', 'Drawing', 'R', 'P04', 'S3 – Review & comment', 'Superseded', 'u1', '2026-09-18', 'Client'),
  doc('N2U-ABC-ZZ-XX-CA-D-3001', 'P-2026-014', 'Culvert C7 hydraulic calculation', 'Calculation', 'D', 'P02', 'S3 – Review & comment', 'Internal review', 'u4', '2026-10-01', 'Internal'),
  doc('N2U-ABC-ZZ-XX-SP-Z-0002', 'P-2026-014', 'Project Quality Management Plan', 'Plan', 'Z', 'C02', 'A1 – Authorised', 'Approved', 'u7', '2026-03-12', 'Internal'),
  doc('N2U-ABC-ZZ-XX-TQ-Z-0014', 'P-2026-014', 'TQ-014 Ramp C pavement layer thickness', 'Technical query', 'Z', '01', '—', 'Client review', 'u3', '2026-10-03', 'Client'),
  doc('MCB-ABC-PS2-XX-DR-M-4001', 'P-2026-009', 'PS-2 mechanical layout', 'Drawing', 'M', 'C01', 'A3 – Authorised for construction', 'Issued for Construction', 'u1', '2026-05-15', 'Client'),
];

export const TRANSMITTALS = [
  { id: 'TX-014-0031', projectId: 'P-2026-014', recipient: 'SANRAL Eastern Region', documentCount: 2, date: '2026-10-05', purpose: 'For tender preparation', acknowledged: true },
];

const impacts = (tech: boolean | null, sched = tech, fee = tech, risk = tech, contract = tech) => ({ tech, sched, fee, risk, contract });

export const CHANGES: StoredChange[] = [
  { id: 'CE-014-006', projectId: 'P-2026-014', title: 'Additional pier for Eskom servitude avoidance', trigger: 'Site condition', fee: 385000, days: 18, state: 'Impact assessed', impacts: impacts(true), notice: 'GCC cl.5.12 early warning issued 2026-09-29', version: 1 },
  { id: 'CE-014-005', projectId: 'P-2026-014', title: 'Client instruction: add pedestrian bridge option study', trigger: 'Client instruction', fee: 142000, days: 10, state: 'Approved', impacts: impacts(true, true, true, false, true), notice: 'Client letter SANRAL/ER/2026/118', version: 1 },
  { id: 'CE-031-004', projectId: 'P-2025-031', title: 'Extended site supervision – deck programme slip', trigger: 'Contractor delay', fee: 610000, days: 35, state: 'Submitted', impacts: impacts(false, true, true, true, true), notice: 'FIDIC cl.20.1 notice issued 2026-09-20', version: 1 },
  { id: 'CE-009-003', projectId: 'P-2026-009', title: 'Route deviation around farm portion 42', trigger: 'Statutory', fee: 96000, days: 0, state: 'Logged', impacts: impacts(null), notice: 'NEC4 cl.15 early warning pending', version: 1 },
];

const risk = (id: string, projectId: string, title: string, category: string, likelihood: number, consequence: number, ownerId: string, treatment: string, due: string): StoredRisk =>
  ({ id, projectId, title, category, likelihood, consequence, ownerId, treatment, due, closed: false, history: [], version: 1 });

export const RISKS: StoredRisk[] = [
  risk('RSK-014-02', 'P-2026-014', 'Eskom 132 kV servitude relocation delays detailed design', 'Interface', 4, 4, 'u3', 'Fortnightly interface meetings; alternative pier layout', '2026-10-20'),
  risk('RSK-014-05', 'P-2026-014', 'Structures approver registration lapsed – G6 issue blocked', 'Professional authority', 5, 4, 'u1', 'Substitute approver workflow; renewal evidence', '2026-10-05'),
  risk('RSK-031-01', 'P-2025-031', 'Load test fails on replaced deck', 'Technical', 2, 5, 'u2', 'Independent verification of precast design', '2026-10-15'),
  risk('RSK-009-03', 'P-2026-009', 'Wayleave on farm portion 42 not granted', 'Statutory', 3, 3, 'u3', 'Legal engagement; route deviation option', '2026-11-01'),
  risk('RSK-ENT-01', 'ENT', 'Key-person dependency on single structures Pr Eng', 'Capacity', 4, 3, 'u7', 'Second approver appointed; mentorship plan', '2026-12-01'),
  risk('RSK-021-01', 'P-2026-021', 'Catchment survey data incomplete for concept', 'Data', 3, 2, 'u3', 'LiDAR procurement', '2026-10-30'),
];
