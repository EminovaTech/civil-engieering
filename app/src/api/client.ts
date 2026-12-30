import type { components } from './types.gen';

type S = components['schemas'];
export type Role = S['Role'];
export type User = S['User'];
export type Session = S['Session'];
export type Project = S['Project'];
export type ProjectPage = S['ProjectPage'];
export type AuditPage = S['AuditPage'];
export type LoginResult = S['LoginResult'];
export type Action = S['Action'];
export type GateBoard = S['GateBoard'];
export type Burn = S['Burn'];
export type Risk = S['Risk'];
export type Change = S['Change'];
export type Person = S['Person'];
export type Package = S['Package'];
export type PackageList = S['PackageList'];
export type Comment = S['Comment'];
export type Doc = S['Document'];
export type DocumentList = S['DocumentList'];
export type HistoryEntry = S['HistoryEntry'];
export type Transmittal = S['Transmittal'];
export type Task = S['Task'];
export type AuditEntry = S['AuditEntry'];
export type Ncr = S['Ncr'];
export type NcrList = S['NcrList'];
export type Capa = S['Capa'];
export type QualityAudit = S['QualityAudit'];
export type QualityKpis = S['QualityKpis'];
export type HseItem = S['HseItem'];
export type StoredFile = S['StoredFile'];
export type Finance = S['Finance'];
export type DelegationLimits = S['DelegationLimits'];
export type Dashboard = S['Dashboard'];
export type Heatmap = S['Heatmap'];
export type Impacts = S['Impacts'];
export type Inspection = S['Inspection'];
export type Drawing = S['Drawing'];
export type Quantity = S['Quantity'];
export type Boq = S['Boq'];
export type Email = S['Email'];
export type CalendarEvent = S['CalendarEvent'];
export type Room = S['Room'];
export type Message = S['Message'];
export type ActionItem = S['ActionItem'];
export type Connector = S['Connector'];
export type DiaryEntry = S['DiaryEntry'];
export type Submission = S['Submission'];
export type PortalDocument = S['PortalDocument'];
export type Tender = S['Tender'];
export type TenderList = S['TenderList'];
export type Profile = S['Profile'];
export type Source = S['Source'];
export type VaultItem = S['VaultItem'];
export type ReadinessList = S['ReadinessList'];
export type ReadinessPack = S['ReadinessPack'];
export type BidScore = S['BidScore'];
export type BidChecks = S['BidChecks'];
export type Opportunity = S['Opportunity'];
export type OpportunityList = S['OpportunityList'];

const TOKEN_KEY = 'civiqms.token';
/* sessionStorage: one session per browser tab. */
export const token = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (value: string) => sessionStorage.setItem(TOKEN_KEY, value),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly blockers: { code: string; message: string }[] = []) {
    super(message);
  }
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (handler: () => void) => { onUnauthorized = handler; };

const BASE = `${import.meta.env.VITE_API_URL ?? ''}/api/v1`;

export async function api<T>(path: string, init: { method?: string; body?: unknown; version?: number; idempotencyKey?: string } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const current = token.get();
  if (current) headers.Authorization = `Bearer ${current}`;
  const raw = init.body instanceof Blob;
  if (init.body !== undefined) headers['Content-Type'] = raw ? 'application/octet-stream' : 'application/json';

  if (init.version !== undefined) headers['If-Match'] = String(init.version);
  if (init.idempotencyKey) headers['Idempotency-Key'] = init.idempotencyKey;

  const res = await fetch(BASE + path, {
    method: init.method ?? 'GET',
    headers,
    body: init.body === undefined ? undefined : raw ? (init.body as Blob) : JSON.stringify(init.body),
  });

  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && current) onUnauthorized();
    throw new ApiError(res.status, data?.code ?? 'HTTP_ERROR', data?.message ?? `Request failed (${res.status})`, data?.blockers ?? []);
  }
  return data as T;
}
