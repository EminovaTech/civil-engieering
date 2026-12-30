/* Records as the mock API stores them. Responses are built from these. */
import type { BidChecks, BidScore, Change, Comment, HistoryEntry, ReadinessPack, Source, ActionItem, Boq, CalendarEvent, Drawing, Email, Message, Quantity, Room } from '../api/client';

export interface StoredPackage {
  id: string; projectId: string; name: string; discipline: string; tier: 'A' | 'B' | 'C';
  authorId: string; checkerId: string; approverId: string; state: string; planned: string;
  rtm: number; rtmTotal: number; closedBefore: number; comments: Comment[];
  checks: Record<'self' | 'independent' | 'coord' | 'hse' | 'comm', boolean>;
  version: number;
}

export interface StoredDocument {
  id: string; projectId: string; title: string; type: string; discipline: string; revision: string;
  suitability: string; state: string; ownerId: string; date: string; classification: 'Internal' | 'Client';
  history: HistoryEntry[]; version: number;
}

export interface StoredPerson { id: string; name: string; position: string; number: string; body: string; expires: string }

export type StoredChange = Omit<Change, 'editable' | 'actions'>;

export interface StoredRisk {
  id: string; projectId: string; title: string; category: string; likelihood: number; consequence: number;
  ownerId: string; treatment: string; due: string; closed: boolean; history: HistoryEntry[]; version: number;
}

export interface StoredNcr {
  id: string; projectId: string; title: string; source: string; severity: 'Minor' | 'Major' | 'Critical'; state: string; ownerId: string;
  raised: string; due: string; closedOn?: string; requirement: string; cause: string; rootCause: string; disposition: string;
  correctiveAction: string; effectivenessMeasure: string; capaId?: string; reopenCount: number; history: HistoryEntry[]; version: number;
}

export interface StoredCapa { id: string; projectId: string; action: string; ownerId: string; due: string; state: string; measure: string }
export interface StoredAudit { id: string; scope: string; leadId: string; date: string; state: string; findings: number }
export interface StoredHse { id: string; projectId: string; type: string; title: string; severity: string; state: string; due: string; evidence?: string; version: number }
export interface StoredFile { id: string; name: string; sha256: string; size: number }

export type StoredSource = Source;
export interface StoredVaultItem { id: string; item: string; reference: string; expires: string; ownerId: string }

export interface StoredTender {
  id: string; ocid: string; sourceIds: string[]; reference: string; title: string; buyer: string; type: string; sector: string; discipline: string;
  province: string; value: number; closing: string; briefing: string; briefingMissed: boolean; cidbRequirement: string; documentCount: number;
  addenda: number; decision: string; version: number;
}

export interface StoredPack {
  tenderId: string; snapshot: string; frozenAt: string; readyAt: number; superseded: boolean; version: number; projectId?: string;
  docs: ReadinessPack['docs'];
  requirements: (ReadinessPack['requirements'][number] & { vaultId?: string })[];
  gaps: { id: string; text: string; severity: string; ownerId: string; due: string; state: 'Open' | 'Resolved'; vaultId?: string }[];
  questions: ReadinessPack['questions'];
  wbs: string[];
  resources: ReadinessPack['resources'];
  approvals: Record<'bm' | 'tl' | 'com' | 'md', boolean>;
  recommendation: string;
}

export interface StoredOpportunity {
  id: string; name: string; client: string; value: number; route: string; deadline: string; sector: string; province: string;
  stage: string; probability: number; score: BidScore; checks: BidChecks; projectId?: string; version: number;
}

export interface StoredInspection {
  id: string; projectId: string; title: string; location: string; type: string; assigneeId: string; due: string;
  state: 'Assigned' | 'Completed' | 'Failed'; items: { criterion: string; method: string; result: '' | 'P' | 'F' }[];
  photos: { id: string; name: string }[]; signedBy?: string; ncrId?: string;
}
export interface StoredDiary { id: string; projectId: string; authorId: string; date: string; weather: string; labour: number; plant: string; note: string }
export interface StoredSubmission { id: string; organisationId: string; projectId: string; item: string; type: string; state: string; due: string; version: number }
export type StoredDrawing = Drawing;
export type StoredQuantity = Quantity;
export type StoredBoq = Boq;
export type StoredEmail = Email;
export type StoredEvent = CalendarEvent;
export type StoredRoom = Omit<Room, 'last'>;
export type StoredMessage = Omit<Message, 'authorName'> & { authorId: string };
export type StoredAction = Omit<ActionItem, 'ownerName'>;
