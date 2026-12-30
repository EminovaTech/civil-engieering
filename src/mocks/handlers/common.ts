import { HttpResponse } from 'msw/http';
import type { Action, Role, User } from '../../api/client';
import { load, type Db } from '../db';
import { USERS } from '../seed';

export const DEMO_DATE: string = import.meta.env?.VITE_DEMO_DATE ?? '2026-10-06';
export const INTERNAL: Role[] = ['md', 'bm', 'pm', 'tl', 'dl', 'eng', 'qs', 'qm', 'dc', 'site', 'com', 'admin'];

type Blocker = Action['blockers'][number];

export const error = (status: number, code: string, message: string, blockers: Blocker[] = []) =>
  HttpResponse.json({ code, message, blockers }, { status });
export const notFound = () => error(404, 'NOT_FOUND', 'Record not found.');

export interface Context { db: Db; user: User; token: string; url: URL; params: Record<string, string>; request: Request }

/** Authenticates the caller, then checks the role. */
export const guarded = (roles: Role[] | 'any', handle: (ctx: Context) => Response | Promise<Response>) =>
  ({ request, params }: { request: Request; params: Record<string, unknown> }) => {
    const db = load();
    const token = request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '';
    const user = USERS.find((u) => u.id === db.sessions[token]);
    if (!user) return error(401, 'UNAUTHENTICATED', 'Sign in to continue.');
    if (roles !== 'any' && !roles.includes(user.role)) return error(403, 'FORBIDDEN', 'Your role does not allow this.');
    return handle({ db, user, token, request, url: new URL(request.url), params: params as Record<string, string> });
  };

export function paginate<T>(items: T[], url: URL) {
  const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('pageSize')) || 20));
  return { items: items.slice((page - 1) * pageSize, page * pageSize), total: items.length, page, pageSize };
}

/** Refuses a change based on a stale copy of the record. */
export function stale(request: Request, version: number) {
  return Number(request.headers.get('If-Match')) === version
    ? null
    : error(409, 'VERSION_CONFLICT', 'This record changed since you opened it. It has been reloaded: try again.');
}

/** Builds an action from its failed conditions. */
export const action = (name: string, label: string, ...checks: (Blocker | false)[]): Action => {
  const blockers = checks.filter((c): c is Blocker => !!c);
  return { name, label, allowed: blockers.length === 0, blockers };
};
export const need = (ok: boolean, code: string, message: string): Blocker | false => !ok && { code, message };

/** The refusal to send when an action cannot run, or null when it can. */
export function refusal(actions: Action[], name: string) {
  const found = actions.find((a) => a.name === name);
  if (!found) return error(422, 'ACTION_NOT_AVAILABLE', 'This action is not available in the current state.');
  if (found.allowed) return null;
  const role = found.blockers.find((b) => b.code === 'ROLE_REQUIRED');
  return error(role ? 403 : 422, found.blockers[0].code, found.blockers[0].message, found.blockers);
}

/** Registration status computed from the expiry date. */
export function registrationStatus(expires: string): 'Valid' | 'Expiring' | 'Expired' {
  const days = (Date.parse(expires) - Date.parse(DEMO_DATE)) / 86_400_000;
  return days < 0 ? 'Expired' : days <= 60 ? 'Expiring' : 'Valid';
}

export function personRef(db: Db, id: string) {
  const person = db.people.find((p) => p.id === id);
  return { id, name: person?.name ?? '—', registrationStatus: person?.expires ? registrationStatus(person.expires) : ('None' as const) };
}

/** Next sequential identifier, e.g. TX-014-0032. */
export function nextId(prefix: string, existing: { id: string }[], width: number) {
  const max = existing.reduce((m, { id }) => (id.startsWith(prefix) ? Math.max(m, Number(id.slice(prefix.length)) || 0) : m), 0);
  return prefix + String(max + 1).padStart(width, '0');
}
