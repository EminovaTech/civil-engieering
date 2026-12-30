/* Tender, readiness and opportunity sample records taken from the mockup. Fictional. */
import type { Profile } from '../api/client';
import type { StoredOpportunity, StoredPack, StoredSource, StoredTender, StoredVaultItem } from './model';

export const WEIGHTS = { scope: 30, location: 15, eligibility: 20, value: 10, capacity: 10, strategic: 10, deadline: 5 };
export const WEIGHT_LABELS: Record<keyof typeof WEIGHTS, string> = { scope: 'Scope / discipline', location: 'Location', eligibility: 'CIDB / eligibility', value: 'Value / commercial', capacity: 'Capacity', strategic: 'Strategic buyer', deadline: 'Deadline feasibility' };

/* Illustrative tender value limits per CIDB grade: to be verified against current regulations. */
export const CIDB_LIMITS = ['', 'R 200 000', 'R 650 000', 'R 2 000 000', 'R 4 000 000', 'R 6 500 000', 'R 13 000 000', 'R 40 000 000', 'R 130 000 000', 'No limit'];

export const PROFILE: Omit<Profile, 'cidbLimit'> = {
  version: 3, cidbGrade: 7, cidbClass: 'CE', disciplines: ['Roads', 'Water', 'Stormwater', 'Structures'], provinces: ['KwaZulu-Natal', 'Gauteng', 'Western Cape'],
  valueMin: 2000000, valueMax: 150000000, capacityPM: 2, capacityEng: 6, exclusions: ['Mining'], watchlist: ['SANRAL', 'eThekwini', 'City of Cape Town', 'KZN Department of Transport', 'DWS'],
  keywords: ['consulting engineering', 'pavement', 'bulk water', 'stormwater', 'bridge', 'rehabilitation'], alertCadence: 'Hourly',
};

const vault = (id: string, item: string, reference: string, expires: string, ownerId: string): StoredVaultItem => ({ id, item, reference, expires, ownerId });
export const VAULT: StoredVaultItem[] = [
  vault('CV-01', 'CSD supplier registration', 'MAAA0482xxx', '2027-02-28', 'u3'),
  vault('CV-02', 'SARS tax compliance status (PIN)', 'PIN ****7D2', '2026-11-30', 'u8'),
  vault('CV-03', 'B-BBEE certificate – Level 2', 'SANAS-accredited', '2027-05-14', 'u8'),
  vault('CV-04', 'Professional indemnity insurance R 20 m', 'Policy PI-2026-118', '2026-11-15', 'u3'),
  vault('CV-05', 'COIDA letter of good standing', 'LOG-2025-3391', '2026-09-30', 'u8'),
  vault('CV-06', 'CIDB contractor registration 7CE PE', 'CRS 10xxxxx', '2027-04-30', 'u3'),
  vault('CV-07', 'ECSA company registration & key-person CVs', '6 CVs · 4 registered persons', '—', 'u7'),
  vault('CV-08', 'Project experience sheets (roads, water, structures)', '14 reference sheets', '—', 'u3'),
];

const source = (id: string, name: string, kind: string, terms: string, status: string, lastRun: string, count: number, enabled: boolean, cadence: string): StoredSource =>
  ({ id, name, kind, terms, status, lastRun, count, enabled, cadence });
export const SOURCES: StoredSource[] = [
  source('etenders', 'National Treasury eTenders (OCDS API)', 'Official API', 'Public OCDS · v1.1 · reviewed 2026-09-12', 'Healthy', '2026-10-06 06:00', 412, true, 'Hourly'),
  source('sanral', 'SANRAL open tenders', 'Approved website adapter', 'Site terms reviewed 2026-08-30', 'Healthy', '2026-10-06 05:30', 23, true, 'Every 6 h'),
  source('eskom', 'Eskom tender bulletin', 'Approved bulletin adapter', 'Bulletin terms reviewed 2026-08-30', 'Degraded', '2026-10-05 18:00', 38, true, 'Every 6 h'),
  source('transnet', 'Transnet eSupplier portal', 'Manual import', 'No automated access · manual upload', 'Manual', '2026-10-05 (manual)', 4, true, 'On demand'),
  source('easytenders', 'EasyTenders (commercial REST API)', 'Contracted API', 'Licence ET-2026-071 · redistribution restricted', 'Healthy', '2026-10-06 06:10', 187, true, 'Hourly'),
  source('l2b', 'Leads 2 Business', 'Contract pending', 'API terms under legal review', 'Not approved', '—', 0, false, '—'),
  source('csd', 'Central Supplier Database', 'Compliance evidence only', 'Client-owned evidence · no supplier scraping', 'Evidence', '2026-10-01', 1, true, 'Monthly verification'),
];

type TenderSeed = Omit<StoredTender, 'version' | 'ocid' | 'cidbRequirement' | 'briefingMissed' | 'addenda' | 'decision'> & Partial<StoredTender>;
const tender = (t: TenderSeed): StoredTender => ({ ocid: '', cidbRequirement: '', briefingMissed: false, addenda: 0, decision: 'New', version: 1, ...t });
const services = 'Professional services';

export const TENDERS: StoredTender[] = [
  tender({ id: 'T-2026-1183', ocid: 'ocds-9t57fa-158953', sourceIds: ['etenders', 'easytenders'], reference: 'ZNT 2456/26 T', title: 'Consulting engineering services: upgrade of Main Road P577 (km 0–18), Richmond', buyer: 'KZN Department of Transport', type: services, sector: 'Roads', discipline: 'Roads', province: 'KwaZulu-Natal', value: 28000000, briefing: '2026-10-14 10:00 (compulsory)', closing: '2026-10-29', documentCount: 5, addenda: 1, decision: 'Approved for analysis' }),
  tender({ id: 'T-2026-0412', sourceIds: ['sanral'], reference: 'SANRAL N.003-050-2026/1', title: 'N3 Section 5: pavement rehabilitation – design review and construction monitoring', buyer: 'SANRAL (Eastern Region)', type: services, sector: 'Roads', discipline: 'Roads', province: 'KwaZulu-Natal', value: 18500000, briefing: '2026-10-09 10:00 (non-compulsory)', closing: '2026-11-06', documentCount: 4 }),
  tender({ id: 'T-2026-7731', sourceIds: ['eskom'], reference: 'MWP2200XXCX', title: 'Civil works: substation terrace platforms and stormwater, Mpumalanga', buyer: 'Eskom Holdings SOC', type: 'Construction works', sector: 'Power', discipline: 'Stormwater', province: 'Mpumalanga', value: 95000000, briefing: '2026-10-10 09:00 (compulsory)', closing: '2026-10-31', documentCount: 6, cidbRequirement: '8CE' }),
  tender({ id: 'T-2026-0289', sourceIds: ['transnet'], reference: 'TNPA/2026/09/0112/DBN', title: 'Durban port access road rehabilitation – professional services', buyer: 'Transnet National Ports Authority', type: services, sector: 'Ports', discipline: 'Roads', province: 'KwaZulu-Natal', value: 12000000, briefing: '2026-10-02 10:00 (compulsory)', briefingMissed: true, closing: '2026-10-23', documentCount: 3 }),
  tender({ id: 'T-2026-1207', ocid: 'ocds-9t57fa-159210', sourceIds: ['etenders'], reference: 'RLM/2026/BW/14', title: 'Bulk water pipeline design: Rustenburg Local Municipality', buyer: 'Rustenburg Local Municipality', type: services, sector: 'Water', discipline: 'Water', province: 'North West', value: 9200000, briefing: 'None', closing: '2026-10-22', documentCount: 3 }),
  tender({ id: 'T-2026-1150', ocid: 'ocds-9t57fa-158877', sourceIds: ['etenders'], reference: 'DM/ENG/2026/22', title: 'Stormwater master plan Phase 2 – Drakenstein Municipality', buyer: 'Drakenstein Municipality', type: services, sector: 'Stormwater', discipline: 'Stormwater', province: 'Western Cape', value: 3400000, briefing: 'None', closing: '2026-10-17', documentCount: 2 }),
  tender({ id: 'T-2026-8821', sourceIds: ['easytenders'], reference: 'ET-8821', title: 'Mining haul road geometric design – Limpopo', buyer: 'Private mining house', type: services, sector: 'Mining', discipline: 'Roads', province: 'Limpopo', value: 6000000, briefing: 'None', closing: '2026-10-30', documentCount: 1 }),
  tender({ id: 'T-2026-1099', ocid: 'ocds-9t57fa-158410', sourceIds: ['etenders'], reference: 'UMDM/WS/2026/07', title: 'Wastewater treatment works upgrade – uMgungundlovu District Municipality', buyer: 'uMgungundlovu DM', type: services, sector: 'Water', discipline: 'Water', province: 'KwaZulu-Natal', value: 14000000, briefing: '2026-09-16 (compulsory)', closing: '2026-10-03', documentCount: 4, addenda: 1, decision: 'Rejected' }),
];

/* What the next source refresh brings in: one addendum and one new notice. */
export const FEED = {
  addendum: { tenderId: 'T-2026-1183', closing: '2026-11-05', document: { name: 'Addendum 2 – revised closing date and pricing schedule', pages: 3, hash: '0d9a…77f3', version: 1 } },
  notice: tender({ id: 'T-2026-1241', ocid: 'ocds-9t57fa-159402', sourceIds: ['etenders'], reference: 'ETH/WS/2026/118', title: 'Professional services: Northern Aqueduct Section 5 pipeline design and supervision', buyer: 'eThekwini Water & Sanitation', type: services, sector: 'Water', discipline: 'Water', province: 'KwaZulu-Natal', value: 22000000, briefing: '2026-10-21 10:00 (compulsory)', closing: '2026-11-12', documentCount: 4 }),
};

const req = (id: string, text: string, category: string, mandatory: boolean, ownerRole: string, status: StoredPack['requirements'][number]['status'], evidence: string, confidence: number, vaultId?: string) =>
  ({ id, text, category, mandatory, ownerRole, status, evidence, confidence, vaultId });
const docRow = (name: string, pages: number, hash: string, version = 1) => ({ name, pages, hash, version });

export const PACKS: StoredPack[] = [{
  tenderId: 'T-2026-1183', snapshot: 'SNAP-1183-02', frozenAt: '2026-10-05 14:20', readyAt: 0, superseded: false, version: 1,
  docs: [docRow('Tender notice & SBD forms', 18, 'a91f…c3e2', 2), docRow('Scope of professional services', 46, '77b0…91aa'), docRow('Returnables & evaluation criteria', 12, 'c4d8…0f17'), docRow('Pricing schedule (ECSA guideline fee basis)', 6, 'e12a…4b60'), docRow('Preliminary design drawings pack', 34, '5f6c…d9e8')],
  requirements: [
    req('R01', 'Functionality threshold 70/100 before price evaluation', 'Evaluation', true, 'bm', 'Covered', 'Returnables p.3 §4.2', 0.96),
    req('R02', 'Key staff: Pr Eng team leader with ≥ 10 years roads experience', 'Technical', true, 'tl', 'Covered', 'Scope p.21 §7.1', 0.94),
    req('R03', 'Valid CSD registration and tax compliance status', 'Compliance', true, 'dc', 'Gap', 'Notice p.4 SBD 1', 0.98, 'CV-02'),
    req('R04', 'COIDA letter of good standing', 'Compliance', true, 'dc', 'Gap', 'Returnables p.5 item 9', 0.97, 'CV-05'),
    req('R05', 'B-BBEE: 80/20 preference points; certificate or sworn affidavit', 'Commercial', true, 'com', 'Covered', 'Notice p.2 §3', 0.95),
    req('R06', 'Compulsory briefing attendance certificate (14 Oct 2026)', 'Administrative', true, 'bm', 'Open', 'Notice p.1', 0.99),
    req('R07', 'Pavement design to SANRAL/TRH4 and COTO Ch.1–13 specifications', 'Technical', true, 'tl', 'Covered', 'Scope p.28 §9.3', 0.91),
    req('R08', 'Geotechnical investigation including 6 test pits per km', 'Technical', false, 'tl', 'Covered', 'Scope p.30 §9.6', 0.88),
    req('R09', 'Local participation: 30% subcontracting to Richmond-based SMMEs', 'Commercial', true, 'com', 'Needs clarification', 'Scope p.9 §3.4 – conflicts with Notice p.2', 0.71),
    req('R10', 'Professional fee on ECSA guideline basis with 12% discount cap', 'Commercial', false, 'com', 'Covered', 'Pricing p.2', 0.83),
    req('R11', 'Construction monitoring: full-time resident engineer 18 months', 'Resources', true, 'tl', 'Gap', 'Scope p.38 §12.1', 0.9),
    req('R12', 'Submission: 1 original + 2 copies + USB; sealed envelope marked with tender number', 'Submission', true, 'dc', 'Covered', 'Notice p.6 §8', 0.97),
  ],
  gaps: [
    { id: 'G1', text: 'COIDA letter of good standing expired 2026-09-30', severity: 'Critical', ownerId: 'u8', due: '2026-10-20', state: 'Open', vaultId: 'CV-05' },
    { id: 'G2', text: 'Tax compliance PIN expires before the validity period ends', severity: 'High', ownerId: 'u8', due: '2026-10-24', state: 'Open', vaultId: 'CV-02' },
    { id: 'G3', text: 'No resident engineer available from Feb 2027 (capacity conflict with P-2025-031)', severity: 'High', ownerId: 'u3', due: '2026-10-21', state: 'Open' },
  ],
  questions: [
    { id: 'Q1', text: 'Does the 30% SMME subcontracting requirement apply to professional services or to construction only?', to: 'KZN DoT SCM', due: '2026-10-16' },
    { id: 'Q2', text: 'Can the compulsory briefing be attended by a nominated associate?', to: 'KZN DoT SCM', due: '2026-10-10', answer: 'Yes, with a letter of authority.' },
  ],
  wbs: ['Inception & data collection', 'Geotechnical & materials investigation', 'Preliminary design (geometric, pavement, drainage)', 'Detailed design & tender documentation', 'Procurement support', 'Construction monitoring (18 months)', 'Close-out & as-builts'],
  resources: [{ role: 'Team leader Pr Eng (roads)', who: 'Thandi Mokoena', availability: 'Available' }, { role: 'Pavement engineer', who: 'Sipho Ndlovu', availability: 'Available' }, { role: 'Resident engineer', who: '—', availability: 'Conflict Feb 2027' }, { role: 'Drainage engineer', who: 'Sipho Ndlovu', availability: '60% loaded' }],
  approvals: { bm: false, tl: true, com: false, md: false },
  recommendation: 'Conditional bid: proceed if COIDA and tax status are renewed by 2026-10-24 and a resident engineer is secured (subconsultant option).',
}];

const opp = (id: string, name: string, client: string, value: number, route: string, deadline: string, stage: string, probability: number, sector: string, province: string, s: number[], c: boolean[]): StoredOpportunity => ({
  id, name, client, value, route, deadline, stage, probability, sector, province, version: 1,
  score: { fit: s[0], prob: s[1], margin: s[2], risk: s[3], partner: s[4], cost: s[5] },
  checks: { conflict: c[0], integrity: c[1], eligibility: c[2], capacity: c[3] },
});

export const OPPORTUNITIES: StoredOpportunity[] = [
  opp('OPP-0142', 'Polokwane Eastern Ring Road Phase 2', 'RAL (Roads Agency Limpopo)', 14200000, 'Open tender (CIDB 9CE)', '2026-10-28', 'Bid/No-bid', 55, 'Roads', 'Limpopo', [4, 3, 3, 3, 4, 3], [true, true, true, false]),
  opp('OPP-0139', 'eThekwini Northern Aqueduct Section 4', 'eThekwini Water & Sanitation', 8700000, 'Panel appointment', '2026-10-15', 'Proposal', 70, 'Water', 'KwaZulu-Natal', [5, 4, 3, 2, 5, 4], [true, true, true, true]),
  opp('OPP-0135', 'Sol Plaatje Township Services Upgrade', 'Sol Plaatje LM', 4100000, 'RFP (MFMA SCM)', '2026-09-30', 'Submitted', 40, 'Water', 'Northern Cape', [3, 2, 4, 3, 3, 4], [true, true, true, true]),
  opp('OPP-0128', 'Mbombela Airport Access Road', 'Mpumalanga DPWRT', 5600000, 'Open tender', '2026-09-05', 'Awarded', 100, 'Roads', 'Mpumalanga', [4, 5, 4, 2, 4, 4], [true, true, true, true]),
  opp('OPP-0121', 'Saldanha Bay Port Access Study', 'TNPA', 2300000, 'Quotation', '2026-08-20', 'Lost', 0, 'Ports', 'Western Cape', [2, 2, 2, 4, 2, 3], [true, true, false, true]),
];
