/* Quality, HSE, finance and dashboard sample records taken from the mockup. Fictional. */
import type { StoredAudit, StoredCapa, StoredHse, StoredNcr } from './model';

const ncr = (n: Pick<StoredNcr, 'id' | 'projectId' | 'title' | 'source' | 'severity' | 'state' | 'ownerId' | 'raised' | 'due' | 'cause' | 'disposition' | 'requirement'> & Partial<StoredNcr>): StoredNcr =>
  ({ rootCause: '', correctiveAction: '', effectivenessMeasure: '', reopenCount: 0, history: [{ date: n.raised, text: 'Identified' }], version: 1, ...n });

export const NCRS: StoredNcr[] = [
  ncr({ id: 'NCR-031-007', projectId: 'P-2025-031', title: 'Precast beam B7 cover 22 mm vs 40 mm specified', source: 'Field inspection', severity: 'Major', state: 'Root cause', ownerId: 'u6', raised: '2026-09-22', due: '2026-10-13', cause: 'Spacer supply', disposition: 'Repair', capaId: 'CAPA-031-004', requirement: 'COTO Ch.13 cl.13.4.2 cover tolerance' }),
  ncr({ id: 'NCR-014-003', projectId: 'P-2026-014', title: 'Culvert C7 design flow used 1:20 instead of 1:50 RI', source: 'Design review', severity: 'Major', state: 'Action proposed', ownerId: 'u1', raised: '2026-09-30', due: '2026-10-14', cause: 'Design basis not updated', rootCause: 'Design basis change was not propagated to dependent calculations', disposition: 'Rework', capaId: 'CAPA-014-002', requirement: 'SANRAL Drainage Manual 7th ed.' }),
  ncr({ id: 'NCR-009-011', projectId: 'P-2026-009', title: 'Pipe bedding class B used where class C specified', source: 'ITP hold point', severity: 'Minor', state: 'Verification', ownerId: 'u6', raised: '2026-09-12', due: '2026-10-03', cause: 'Method statement not read', rootCause: 'Crew briefed on a superseded method statement', disposition: 'Accept-as-is', requirement: 'SANS 1200 LB cl.5.3' }),
  ncr({ id: 'NCR-009-010', projectId: 'P-2026-009', title: 'Pressure test record missing calibration reference', source: 'Internal audit', severity: 'Minor', state: 'Closed', ownerId: 'u7', raised: '2026-08-20', due: '2026-09-10', closedOn: '2026-09-08', cause: 'Form omission', rootCause: 'Test form had no calibration field', disposition: 'Rework', requirement: 'QMP §7.1.5 calibration' }),
  ncr({ id: 'NCR-031-006', projectId: 'P-2025-031', title: 'Deck pour proceeded before hold point release', source: 'Site diary', severity: 'Critical', state: 'Verification', ownerId: 'u7', raised: '2026-08-28', due: '2026-10-30', cause: 'Communication breakdown', rootCause: 'No single record of hold point release on site', disposition: 'Reject', capaId: 'CAPA-031-003', requirement: 'ITP-031-DK item 4 hold point' }),
];

export const CAPAS: StoredCapa[] = [
  { id: 'CAPA-031-004', projectId: 'P-2025-031', action: 'Add spacer type/cover check to pre-pour checklist and supplier inspection', ownerId: 'u6', due: '2026-10-20', state: 'Open', measure: 'Zero cover NCRs over next 10 pours' },
  { id: 'CAPA-014-002', projectId: 'P-2026-014', action: 'Design-basis change triggers automatic re-check of dependent calculations', ownerId: 'u1', due: '2026-10-25', state: 'Open', measure: '100% calculations reference current design basis revision' },
  { id: 'CAPA-031-003', projectId: 'P-2025-031', action: 'Hold-point release recorded in field app before pour authorised; toolbox talk', ownerId: 'u6', due: '2026-09-30', state: 'Implemented', measure: 'No pours without released hold point (3 months)' },
];

export const AUDITS: StoredAudit[] = [
  { id: 'AUD-26-07', scope: 'P-2026-014 design control & CDE', leadId: 'u7', date: '2026-10-21', state: 'Planned', findings: 0 },
  { id: 'AUD-26-06', scope: 'P-2025-031 site quality & ITP compliance', leadId: 'u7', date: '2026-09-18', state: 'Report issued', findings: 4 },
  { id: 'AUD-26-05', scope: 'Supplier: Precast SA (Pty) Ltd', leadId: 'u7', date: '2026-08-27', state: 'Closed', findings: 2 },
];

export const HSE: StoredHse[] = [
  { id: 'HSE-031-04', projectId: 'P-2025-031', type: 'Observation', title: 'Edge protection missing on east abutment', severity: 'High', state: 'Open', due: '2026-10-07', version: 1 },
  { id: 'HSE-009-02', projectId: 'P-2026-009', type: 'Permit condition', title: 'Trench > 1.5 m requires shoring inspection record (CR 13)', severity: 'Medium', state: 'Monitored', due: '—', version: 1 },
  { id: 'ENV-009-01', projectId: 'P-2026-009', type: 'EA condition', title: 'Wetland buffer 32 m – monthly ECO report (NEMA EA ref 12/12/20/2389)', severity: 'Medium', state: 'Compliant', due: '2026-10-31', version: 1 },
  { id: 'HSE-014-01', projectId: 'P-2026-014', type: 'Design HAZID', title: 'Night-work lane closures – HAZID actions 3 of 9 outstanding', severity: 'High', state: 'Open', due: '2026-10-18', version: 1 },
];

export const INVOICES = [
  { id: 'INV-0471', projectId: 'P-2026-014', period: 'Sep 2026', amount: 1140000, status: 'Certified' },
  { id: 'INV-0462', projectId: 'P-2026-014', period: 'Aug 2026', amount: 1310000, status: 'Paid' },
  { id: 'INV-0455', projectId: 'P-2026-014', period: 'Jul 2026', amount: 1225000, status: 'Paid' },
];

/* Values the demo cannot compute from its records. */
export const STATIC_KPIS = [
  { kpi: 'Review compliance before issue', actual: '100%', target: '100%' },
  { kpi: 'Design-error rework', actual: '2.6%', target: '< 2%' },
  { kpi: 'Superseded-use events', actual: '0', target: '0' },
  { kpi: 'Action effectiveness', actual: '83%', target: '≥ 90%' },
];

export const MANAGEMENT_REVIEW = ['Quality objectives and KPI performance', 'Customer feedback and complaints', 'Process performance and conformity', 'Audit results', 'Nonconformities and corrective actions', 'Resources and competence (registrations)', 'Risks and opportunities', 'Supplier performance', 'Improvement decisions']
  .map((label, i) => ({ label, done: i < 6 }));

export const UTILISATION = [
  { discipline: 'Roads', percent: 88 }, { discipline: 'Structures', percent: 104 }, { discipline: 'Water & drainage', percent: 79 },
  { discipline: 'Geotechnical', percent: 62 }, { discipline: 'Site supervision', percent: 95 }, { discipline: 'Project management', percent: 91 },
];
