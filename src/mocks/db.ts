/* State of the mock API. Persisted so that changes survive a reload and are shared between tabs. */
import type { AuditEntry, DelegationLimits, Profile, Project, Transmittal, User } from '../api/client';
import type { StoredAudit, StoredCapa, StoredChange, StoredAction, StoredBoq, StoredDiary, StoredDocument, StoredDrawing, StoredEmail, StoredEvent, StoredMessage, StoredQuantity, StoredRoom, StoredFile, StoredInspection, StoredSubmission, StoredHse, StoredNcr, StoredOpportunity, StoredPack, StoredPackage, StoredPerson, StoredRisk, StoredSource, StoredTender, StoredVaultItem } from './model';
import { AUDITS, CAPAS, HSE, NCRS } from './seed-assurance';
import { DIARY, INSPECTIONS, SUBMISSIONS } from './seed-field';
import { ACTION_ITEMS, DRAWINGS, EMAILS, EVENTS, MESSAGES, QUANTITIES, ROOMS } from './seed-platform';
import { OPPORTUNITIES, PACKS, PROFILE, SOURCES, TENDERS, VAULT } from './seed-bidding';
import { CHANGES, DOCUMENTS, PACKAGES, PEOPLE, PROJECTS, RISKS, TRANSMITTALS } from './seed';

export interface Db {
  sessions: Record<string, string>; // token -> user id
  projects: (Project & { gateVersion?: number })[];
  audit: (AuditEntry & { projectId?: string })[];
  packages: StoredPackage[];
  documents: StoredDocument[];
  transmittals: Transmittal[];
  changes: StoredChange[];
  risks: StoredRisk[];
  people: StoredPerson[];
  ncrs: StoredNcr[];
  capas: StoredCapa[];
  qualityAudits: StoredAudit[];
  hse: StoredHse[];
  files: StoredFile[];
  limits: DelegationLimits;
  drawings: StoredDrawing[];
  quantities: StoredQuantity[];
  boqs: StoredBoq[];
  emails: StoredEmail[];
  events: StoredEvent[];
  rooms: StoredRoom[];
  messages: StoredMessage[];
  actionItems: StoredAction[];
  connected: string[]; // ids of connected hub connectors
  inspections: StoredInspection[];
  diary: StoredDiary[];
  submissions: StoredSubmission[];
  processed: string[]; // "userId/idempotency key"
  tenders: StoredTender[];
  packs: StoredPack[];
  opportunities: StoredOpportunity[];
  vault: StoredVaultItem[];
  sources: StoredSource[];
  profile: Omit<Profile, 'cidbLimit'>;
  alerts: { id: string; tenderId: string; text: string }[];
  evidence: Record<string, boolean>; // "projectId/gate/index"
  tasksDone: Record<string, boolean>; // "userId/taskId"
}

const KEY = 'civiqms.mockdb.v6';
let memory: string | null = null; // used where localStorage does not exist (tests)
const storage = typeof localStorage === 'undefined' ? null : localStorage;

const fresh = (): Db => structuredClone({
  sessions: {}, projects: PROJECTS, audit: [], packages: PACKAGES, documents: DOCUMENTS,
  transmittals: TRANSMITTALS, changes: CHANGES, risks: RISKS, people: PEOPLE,
  ncrs: NCRS, capas: CAPAS, qualityAudits: AUDITS, hse: HSE, files: [], inspections: INSPECTIONS, diary: DIARY, submissions: SUBMISSIONS, processed: [], drawings: DRAWINGS, quantities: QUANTITIES, boqs: [], emails: EMAILS, events: EVENTS, rooms: ROOMS, messages: MESSAGES, actionItems: ACTION_ITEMS, connected: ['smtp', 'caldav'], tenders: TENDERS, packs: PACKS, opportunities: OPPORTUNITIES, vault: VAULT, sources: SOURCES, profile: PROFILE, alerts: [], limits: { pm: 250000, md: 2000000 }, evidence: {}, tasksDone: {},
});

export function load(): Db {
  const raw = storage ? storage.getItem(KEY) : memory;
  return raw ? (JSON.parse(raw) as Db) : fresh();
}

export function save(db: Db) {
  const raw = JSON.stringify(db);
  if (storage) storage.setItem(KEY, raw);
  else memory = raw;
}

export function record(db: Db, actor: User, action: string, reference: string, detail = '', projectId?: string) {
  db.audit.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actorName: actor.name, action, reference, detail, projectId });
  db.audit.length = Math.min(db.audit.length, 500);
}

/** Restores the sample data. Sessions are kept so that nobody is signed out. */
export function reset(): Db {
  const { sessions } = load();
  const db = { ...fresh(), sessions };
  save(db);
  return db;
}
