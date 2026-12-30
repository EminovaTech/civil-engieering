/* Inspections, site diary and portal submissions taken from the mockup. Fictional. */
import type { StoredDiary, StoredInspection, StoredSubmission } from './model';

/** Which projects each external organisation works on. */
export const ORGANISATIONS: Record<string, { name: string; projectIds: string[] }> = {
  'ORG-SANRAL': { name: 'SANRAL', projectIds: ['P-2026-014'] },
  'ORG-RAUBEX': { name: 'Raubex Infra (contractor)', projectIds: ['P-2025-031'] },
  'ORG-MOGALE': { name: 'Mogale City LM', projectIds: ['P-2026-009'] },
};

const item = (criterion: string, method: string, result: '' | 'P' | 'F' = '') => ({ criterion, method, result });

export const INSPECTIONS: StoredInspection[] = [
  { id: 'ITP-031-DK-09', projectId: 'P-2025-031', title: 'Deck beam B9 pre-pour inspection', location: 'Span 3, beam B9', type: 'Hold point', assigneeId: 'u6', due: '2026-10-07', state: 'Assigned', photos: [], items: [
    item('Reinforcement cover 40 mm ± 5 mm', 'Cover meter, 5 readings'), item('Spacers at ≤ 1.0 m centres, correct grade', 'Visual'), item('Formwork clean, release agent applied', 'Visual'),
    item('Concrete delivery note: 40 MPa, slump 75 mm', 'Document check'), item('Hold point released by Engineer', 'Signature'),
  ] },
  { id: 'ITP-009-TR-22', projectId: 'P-2026-009', title: 'Pipe trench bedding CH 4+120 – 4+260', location: 'Chainage 4+120', type: 'Witness point', assigneeId: 'u6', due: '2026-10-08', state: 'Assigned', photos: [], items: [
    item('Bedding class C, 100 mm selected granular', 'Tape and visual'), item('Trench width 600 mm + OD', 'Tape'), item('Compaction 93% Mod AASHTO', 'DCP / nuclear gauge'),
  ] },
  { id: 'ITP-009-PT-07', projectId: 'P-2026-009', title: 'Pressure test section 3 (1.5 × working)', location: 'CH 2+900 – 3+400', type: 'Review point', assigneeId: 'u6', due: '2026-10-03', state: 'Completed', signedBy: 'Johan Steyn', photos: [], items: [
    item('Test pressure 1.5 × WP held 1 h', 'Gauge (cal. ref G-0231)', 'P'), item('Pressure drop ≤ 0.1 bar', 'Gauge', 'P'),
  ] },
];

export const DIARY: StoredDiary[] = [
  { id: 'DIA-0001', projectId: 'P-2025-031', authorId: 'u6', date: '2026-10-06', weather: 'Clear, 27 °C', labour: 24, plant: '2 × mobile crane, 1 × TLB', note: 'Beam B8 placed. B9 reinforcement fixing in progress. Edge protection observation raised.' },
];

const submission = (id: string, organisationId: string, projectId: string, item: string, type: string, state: string, due: string): StoredSubmission =>
  ({ id, organisationId, projectId, item, type, state, due, version: 1 });

export const SUBMISSIONS: StoredSubmission[] = [
  submission('SUB-014-0040', 'ORG-SANRAL', 'P-2026-014', 'Ramp C alignment drawings for tender', 'Review', 'Awaiting client review', '2026-10-17'),
  submission('SUB-014-0041', 'ORG-SANRAL', 'P-2026-014', 'Servitude relocation: client interface response', 'RFI', 'Open – response due', '2026-10-13'),
  submission('SUB-031-0112', 'ORG-RAUBEX', 'P-2025-031', 'Method statement: load test procedure', 'Submittal', 'Returned – revise & resubmit', '2026-10-12'),
  submission('SUB-031-0115', 'ORG-RAUBEX', 'P-2025-031', 'RFI-031-044 bearing shim thickness', 'RFI', 'Open – response due', '2026-10-09'),
  submission('SUB-009-0088', 'ORG-MOGALE', 'P-2026-009', 'Monthly progress report No. 7', 'Report', 'Accepted', '2026-10-05'),
];
