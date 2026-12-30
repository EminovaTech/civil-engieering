/* Drawings, communications and administration data taken from the mockup. Fictional. */
import type { StoredAction, StoredDrawing, StoredEmail, StoredEvent, StoredMessage, StoredQuantity, StoredRoom } from './model';

const fields = (...rows: [string, string, number][]) => rows.map(([name, value, confidence]) => ({ name, value, confidence }));

export const DRAWINGS: StoredDrawing[] = [
  { id: 'DWG-001', name: 'Culvert C7 general arrangement', format: 'PDF (born-digital)', pages: 1, revision: 'P03', calibration: '1:100 from title block', status: 'Extracted', confidence: 0.97,
    fields: fields(['Drawing no.', 'N2U-ABC-ZZ-XX-DR-D-3007', 0.98], ['Revision', 'P03 · 2026-09-26', 0.97], ['Scale', '1:100 (A1)', 0.95], ['Discipline', 'Drainage', 0.99], ['Author / checker', 'S. Ndlovu / L. Khumalo', 0.93]) },
  { id: 'DWG-002', name: 'P577 typical cross-section km 4.2', format: 'PDF (scanned, 300 dpi)', pages: 1, revision: 'B', calibration: 'Uncalibrated, scale bar needed', status: 'Needs calibration', confidence: 0.62,
    fields: fields(['Drawing no.', 'P577-TCS-004', 0.81], ['Revision', 'B', 0.74], ['Scale', 'Not to scale (stated)', 0.9], ['Discipline', 'Roads', 0.88], ['Author / checker', 'illegible', 0.31]) },
  { id: 'DWG-003', name: 'Bridge B3 superstructure model', format: 'IFC 4', pages: 142, revision: 'C01', calibration: 'Model units mm, verified', status: 'Extracted', confidence: 0.99,
    fields: fields(['IfcProject', 'N2U-B3-SUPER', 0.99], ['Objects', '142 (IfcBeam 12, IfcSlab 3, IfcColumn 8…)', 0.99], ['Units', 'mm / m³ / kg', 0.99], ['Revision', 'C01 · 2026-10-02', 0.98], ['Classification', 'Uniclass 2015 · Ss_20', 0.9]) },
  { id: 'DWG-004', name: 'Ramp C layout', format: 'DWG (AutoCAD 2024)', pages: 1, revision: 'P04', calibration: '—', status: 'Unsupported', confidence: 0,
    fields: fields(['Note', 'DWG/DXF requires a licensed SDK or a client-provided PDF/IFC conversion', 1]) },
];

const CONCRETE = '1200 G Concrete (structural)';
const quantity = (id: string, item: string, basis: string, value: number, unit: string, drawingId: string, source: string, confidence: number, section: string): StoredQuantity =>
  ({ id, item, basis, value, rawValue: value, unit, drawingId, source, confidence, section, disposition: 'Pending' });

export const QUANTITIES: StoredQuantity[] = [
  quantity('Q01', 'Concrete class 30/19 in culvert walls and deck', 'Volume (IFC solid)', 42.6, 'm³', 'DWG-003', 'GUID 2x$F…', 0.96, CONCRETE),
  quantity('Q02', 'Precast prestressed beams, span 18 m', 'Count (IfcBeam)', 12, 'No', 'DWG-003', '12 GUIDs', 0.99, CONCRETE),
  quantity('Q03', 'Reinforcement Y16 high-yield', 'Bar schedule total', 3.2, 't', 'DWG-001', 'schedule S1 rows 1–14', 0.9, CONCRETE),
  quantity('Q04', 'Concrete pipe 600 mm dia class 100D', 'Length (schedule)', 184, 'm', 'DWG-001', 'schedule P2', 0.91, '1200 LE Stormwater drainage'),
  quantity('Q05', 'Precast manholes 1 000 mm dia, depth ≤ 2 m', 'Count (symbol)', 9, 'No', 'DWG-001', 'p.1 region (412,118)–(1760,980)', 0.93, '1200 LE Stormwater drainage'),
  quantity('Q06', 'Excavation in all materials for culvert', 'Area × depth (vector)', 1240, 'm³', 'DWG-002', 'raster', 0.58, '1200 D Earthworks'),
  quantity('Q07', 'Subbase G5, 150 mm compacted', 'Area (cross-section × chainage)', 8400, 'm²', 'DWG-002', 'raster + chainage table', 0.61, '1200 ME Subbase'),
  quantity('Q08', 'Kerbing Fig 8 precast', 'Length (vector polyline)', 1120, 'm', 'DWG-001', 'layer KERB', 0.84, '1200 MK Kerbing'),
];

export const SPECIFICATIONS: Record<string, string> = {
  [CONCRETE]: 'SANS 1200 G / COTO Ch.13', '1200 LE Stormwater drainage': 'SANS 1200 LE', '1200 D Earthworks': 'SANS 1200 D / COTO Ch.4',
  '1200 ME Subbase': 'SANS 1200 ME / COTO Ch.8', '1200 MK Kerbing': 'SANS 1200 MK',
};

export const ASSUMPTIONS = ['Rates are placeholders until priced.', 'Quantities are net, without waste or bulking.', 'Preliminary: not contractual without quantity reviewer approval.'];

const mail = (id: string, direction: 'In' | 'Out', from: string, to: string, subject: string, context: string, date: string, body: string, filed = true, unread = false): StoredEmail =>
  ({ id, direction, from, to, subject, context, date, body, filed, unread });
const BIDS = 'bids@abc-civil.co.za';

export const EMAILS: StoredEmail[] = [
  mail('em-4', 'In', 'procurement@drakenstein.gov.za', BIDS, 'DM/ENG/2026/22: Clarification notice No. 1', 'T-2026-1150', '2026-10-07', 'The closing date remains 17 October 2026 at 12:00. Question 4 on catchment data is answered in the attached notice.', false, true),
  mail('em-5', 'In', 'n.dlamini@abc-civil.co.za', BIDS, 'RE: P577 resident engineer availability', 'T-2026-1183', '2026-10-07', 'A subconsultant can provide a resident engineer from February 2027. A letter of intent is needed before submission. Can we discuss at 10:00?', true, true),
  mail('em-1', 'In', 'scm@kzntransport.gov.za', BIDS, 'ZNT 2456/26 T: Clarification Q2 response', 'T-2026-1183', '2026-10-06', 'The compulsory briefing may be attended by a nominated associate with a letter of authority on company letterhead.'),
  mail('em-2', 'Out', BIDS, 'scm@kzntransport.gov.za', 'ZNT 2456/26 T: Clarification Q3, SMME subcontracting', 'T-2026-1183', '2026-10-06', 'Please confirm whether the 30% SMME subcontracting requirement in §3.4 applies to professional services.'),
  mail('em-3', 'In', 'er.procurement@sanral.co.za', BIDS, 'N.003-050-2026/1: Tender documents available', 'T-2026-0412', '2026-10-01', 'Documents may be collected from the Eastern Region office or downloaded from the SANRAL website.', false),
];

const event = (id: string, date: string, title: string, context: string, kind: string): StoredEvent => ({ id, date, title, context, kind });

export const EVENTS: StoredEvent[] = [
  event('EV-01', '2026-10-09', 'SANRAL N3 S5 briefing (non-compulsory)', 'T-2026-0412', 'tender'),
  event('EV-02', '2026-10-14', 'P577 compulsory briefing, Richmond', 'T-2026-1183', 'tender'),
  event('EV-03', '2026-10-16', 'Clarification deadline, P577', 'T-2026-1183', 'tender'),
  event('EV-04', '2026-10-17', 'Drakenstein stormwater closes 12:00', 'T-2026-1150', 'close'),
  event('EV-05', '2026-10-21', 'Internal freeze, P577 submission', 'T-2026-1183', 'internal'),
  event('EV-06', '2026-10-21', 'AUD-26-07 design control audit', 'P-2026-014', 'qms'),
  event('EV-07', '2026-10-24', 'G6 detailed design issue, N2 Umhlanga', 'P-2026-014', 'gate'),
  event('EV-08', '2026-10-29', 'P577 tender closes 11:00', 'T-2026-1183', 'close'),
];

export const ROOMS: StoredRoom[] = [
  { id: 'rm-t1183', name: 'Tender T-2026-1183 · P577 upgrade', context: 'T-2026-1183' },
  { id: 'rm-p014', name: 'Project P-2026-014 · N2 Umhlanga', context: 'P-2026-014' },
  { id: 'rm-bid', name: 'Bid team', context: '' },
];

const message = (id: string, roomId: string, authorId: string, time: string, text: string): StoredMessage => ({ id, roomId, authorId, time, text, decision: false });

export const MESSAGES: StoredMessage[] = [
  message('MSG-001', 'rm-t1183', 'u3', '2026-10-06 08:42', 'Briefing confirmed for 14 Oct. Who attends?'),
  message('MSG-002', 'rm-t1183', 'u1', '2026-10-06 08:51', 'I will attend with Sipho. Letter of authority drafted.'),
  message('MSG-003', 'rm-t1183', 'u8', '2026-10-06 09:10', 'COIDA renewal lodged at the Compensation Fund today; reference CF-2026-77812.'),
  message('MSG-004', 'rm-p014', 'u5', '2026-10-05 15:20', 'Independent check on DP-014-S03 complete except shear at pier 3; comments in register.'),
  message('MSG-005', 'rm-p014', 'u4', '2026-10-05 16:02', 'Revised calc uploaded as P03. Please re-check item 7.'),
  message('MSG-006', 'rm-bid', 'u3', '2026-10-05 11:00', 'Readiness pack for 1183 is at 74%: two compliance gaps outstanding.'),
];

export const ACTION_ITEMS: StoredAction[] = [
  { id: 'AC-01', title: 'Renew COIDA letter of good standing', ownerId: 'u8', due: '2026-10-20', source: 'Chat · Tender T-2026-1183', context: 'T-2026-1183', done: false },
  { id: 'AC-02', title: 'Draft letter of authority for briefing', ownerId: 'u1', due: '2026-10-10', source: 'Email em-1', context: 'T-2026-1183', done: true },
  { id: 'AC-03', title: 'Confirm resident engineer availability or subconsultant', ownerId: 'u3', due: '2026-10-21', source: 'Readiness gap', context: 'T-2026-1183', done: false },
];

export const CONNECTORS = [
  { id: 'smtp', name: 'SMTP / IMAP (generic mail)', detail: 'Native path, required', native: true },
  { id: 'caldav', name: 'CalDAV / iCalendar', detail: 'Native path, required', native: true },
  { id: 'm365', name: 'Microsoft 365 (mail and calendar via Graph)', detail: 'Optional adapter', native: false },
  { id: 'google', name: 'Google Workspace (Gmail and Calendar)', detail: 'Optional adapter', native: false },
];

export const TEMPLATES = ['Opportunity brief', 'Bid/no-bid scorecard', 'Project charter', 'Obligation register', 'PEP', 'QMP', 'Design basis', 'RTM', 'Self-check (Structures)', 'Independent review', 'Transmittal', 'Risk register', 'Change event', 'ITP', 'NCR', 'RCA/CAPA', 'Site diary', 'Handover plan'];

const integration = (name: string, status: string, detail: string) => ({ name, status, detail });
export const INTEGRATIONS = [
  integration('Keycloak identity', 'Connected', 'OIDC/OAuth 2.0/SAML; federation optional, not configured'),
  integration('S3-compatible object store', 'Connected', 'Immutable versions, retention, legal hold'),
  integration('ERP adapter (Sage Intacct)', 'Connected', 'Nightly cost and invoice reconciliation'),
  integration('Scheduling adapter (MS Project / Primavera)', 'Warning', 'Baseline v3 mismatch on P-2025-031'),
  integration('IFC / CAD intake', 'Connected', 'DWG/DXF SDK not licensed yet'),
  integration('ECSA / SACPCMP / CIDB register lookup', 'Manual', 'Dated verification record; no authorised API'),
  integration('E-signature provider', 'Connected', 'Approval certificates via webhook'),
  integration('GIS feature service', 'Planned', 'Field inspection map layer'),
];

const flow = (id: string, name: string, type: string, version: string, steps: string, active: number) => ({ id, name, type, version, steps, active });
export const WORKFLOWS = [
  flow('tender-review', 'Tender review & decision', 'BPMN', 'v3', 'Gate check → Score → Human decision → Alert', 9),
  flow('readiness-approval', 'Readiness multi-role approval', 'BPMN', 'v2', 'Bid manager → Tech lead → Commercial → Executive', 1),
  flow('design-control', 'Design package control', 'BPMN', 'v4', 'Self-check → Peer → Lead → Coordination → PM → Approve → Issue', 5),
  flow('ncr-capa', 'NCR / CAPA', 'BPMN', 'v2', 'Identify → … → Verify → Close / Reopen', 5),
  flow('project-factory', 'Project setup from readiness pack', 'BPMN', 'v1', 'Charter → WBS → Registers → Gates', 0),
  flow('cidb-eligibility', 'CIDB eligibility & value band', 'DMN', 'v2', 'Decision table (hit policy FIRST)', 0),
  flow('change-doa', 'Change delegation of authority', 'DMN', 'v1', 'Decision table (hit policy UNIQUE)', 0),
  flow('risk-tier', 'Design risk tier', 'DMN', 'v1', 'Decision table (hit policy PRIORITY)', 0),
];

const run = (id: string, useCase: string, context: string, model: string, promptVersion: string, evidence: string, confidence: number, review: string, timestamp: string) =>
  ({ id, useCase, context, model, promptVersion, evidence, confidence, review, timestamp });
export const AI_RUNS = [
  run('AIR-0921', 'Tender matching', 'T-2026-1183', 'local-llm-8b (private inference)', 'match-explain v4', '12 pages cited', 0.88, 'Accepted', '2026-10-06 06:12'),
  run('AIR-0918', 'Tender analysis', 'T-2026-1183', 'local-llm-8b', 'req-extract v7', '12 requirements, 12 anchors', 0.91, '2 edits', '2026-10-05 14:31'),
  run('AIR-0904', 'Drawing interpretation', 'DWG-002', 'ocr-layout v3 + vision-7b', 'titleblock v2', '5 fields, 2 below threshold', 0.62, 'Blocked: calibration', '2026-10-04 11:02'),
  run('AIR-0899', 'Quantity extraction', 'DWG-003', 'ifc-rules v1 (no LLM)', '—', '142 objects, 3 candidates', 0.97, 'Pending', '2026-10-04 10:40'),
];

const layer = (name: string, component: string, duty: string) => ({ layer: name, component, duty });
export const STACK = [
  layer('Experience', 'Web app / PWA', 'Dashboards, workspaces, viewer, offline field forms'),
  layer('Workflow', 'Flowable BPMN/DMN', 'Human tasks, timers, gates, decision tables'),
  layer('Identity', 'Keycloak', 'Local users and MFA; optional federation'),
  layer('Data', 'PostgreSQL + pgvector', 'System of record, permissions, embeddings'),
  layer('Content', 'S3-compatible object storage', 'Immutable versions, retention'),
  layer('Search', 'OpenSearch', 'Full-text search filtered by authorisation'),
  layer('Messaging', 'RabbitMQ + Redis', 'Async jobs, retries, cache'),
  layer('AI gateway', 'Provider-neutral router', 'Local or hosted models, run records, kill switch'),
  layer('Operations', 'Docker Compose, then Kubernetes', 'CI/CD, logs, metrics, backup and restore'),
];
export const TARGETS = [
  ['Independence', 'No Microsoft or Google tenant required'], ['Performance (p95)', 'Under 3 s interactive'], ['Reliability', 'Idempotent ingestion, no duplicates'],
  ['Explainability', 'Source and confidence on every AI field'], ['Interoperability', 'OpenAPI, OIDC, SMTP/IMAP, CalDAV, IFC'], ['Recoverability', 'Backup and restore of database, objects, identity, workflow'],
].map(([attribute, target]) => ({ attribute, target }));
