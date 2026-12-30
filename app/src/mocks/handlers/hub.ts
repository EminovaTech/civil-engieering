import { http, HttpResponse } from 'msw/http';
import { record, save, type Db } from '../db';
import type { StoredAction, StoredEmail, StoredMessage } from '../model';
import { USERS } from '../seed';
import { CONNECTORS } from '../seed-platform';
import { DEMO_DATE, error, guarded, INTERNAL, nextId, notFound, personRef } from './common';

const OUTBOX = 'bids@abc-civil.co.za';
const missing = () => error(422, 'FIELDS_REQUIRED', 'Fill in every required field.');

const messageView = (db: Db, { authorId, ...m }: StoredMessage) => ({ ...m, authorName: personRef(db, authorId).name });
const actionView = (db: Db, a: StoredAction) => ({ ...a, ownerName: personRef(db, a.ownerId).name });
const connectors = (db: Db) => CONNECTORS.map((c) => ({ ...c, connected: db.connected.includes(c.id) }));
const now = () => `${DEMO_DATE} ${new Date().toTimeString().slice(0, 5)}`;

export const hubHandlers = [
  http.get('*/api/v1/users', guarded(INTERNAL, () =>
    HttpResponse.json(USERS.filter((u) => u.role !== 'client').map(({ id, name, roleLabel }) => ({ id, name, roleLabel }))))),

  http.get('*/api/v1/emails', guarded(INTERNAL, ({ db }) => HttpResponse.json([...db.emails].sort((a, b) => b.date.localeCompare(a.date))))),

  http.post('*/api/v1/emails', guarded(INTERNAL, async ({ db, user, request }) => {
    const b = (await request.json()) as { id?: string; to?: string; subject?: string; body?: string; context?: string; draft?: boolean };
    const { to = '', subject = '', body = '', context = '', draft = false } = b;
    if (!draft && (!/^[^@\s]+@[^@\s]+$/.test(to) || !subject.trim() || !body.trim())) return missing();
    const existing = db.emails.find((e) => e.id === b.id && e.direction === 'Draft');
    const email: StoredEmail = {
      id: existing?.id ?? nextId('em-', db.emails, 1), direction: draft ? 'Draft' : 'Out', from: OUTBOX, to, subject, body, context,
      date: DEMO_DATE, filed: !!context, unread: false,
    };
    if (existing) Object.assign(existing, email);
    else db.emails.unshift(email);
    if (!draft) record(db, user, 'Recorded outgoing e-mail', email.id, subject);
    save(db);
    return HttpResponse.json(email, { status: 201 });
  })),

  http.post('*/api/v1/emails/:id/actions/:name', guarded(INTERNAL, async ({ db, user, params, request }) => {
    const email = db.emails.find((e) => e.id === params.id);
    if (!email) return notFound();
    if (params.name === 'read') email.unread = false;
    else if (params.name === 'file') {
      const { context = '' } = (await request.json().catch(() => ({}))) as { context?: string };
      if (!context.trim()) return missing();
      email.context = context.trim();
      email.filed = true;
      record(db, user, 'Filed e-mail', email.id, email.context);
    } else return notFound();
    save(db);
    return HttpResponse.json(email);
  })),

  http.get('*/api/v1/events', guarded(INTERNAL, ({ db }) => HttpResponse.json([...db.events].sort((a, b) => a.date.localeCompare(b.date))))),

  http.post('*/api/v1/events', guarded(INTERNAL, async ({ db, user, request }) => {
    const { date = '', title = '', context = '', kind = 'meeting' } = (await request.json()) as Record<string, string>;
    if (!date || !title.trim()) return missing();
    const event = { id: nextId('EV-', db.events, 2), date, title: title.trim(), context, kind };
    db.events.push(event);
    record(db, user, 'Added calendar event', event.id, event.title);
    save(db);
    return HttpResponse.json(event, { status: 201 });
  })),

  http.get('*/api/v1/rooms', guarded(INTERNAL, ({ db }) =>
    HttpResponse.json(db.rooms.map((r) => ({ ...r, last: db.messages.filter((m) => m.roomId === r.id).at(-1)?.text ?? '' }))))),

  http.get('*/api/v1/rooms/:id/messages', guarded(INTERNAL, ({ db, params }) =>
    HttpResponse.json(db.messages.filter((m) => m.roomId === params.id).map((m) => messageView(db, m))))),

  http.post('*/api/v1/rooms/:id/messages', guarded(INTERNAL, async ({ db, user, params, request }) => {
    if (!db.rooms.some((r) => r.id === params.id)) return notFound();
    const { text = '' } = (await request.json()) as { text?: string };
    if (!text.trim()) return missing();
    const message = { id: nextId('MSG-', db.messages, 3), roomId: params.id, authorId: user.id, time: now(), text: text.trim(), decision: false };
    db.messages.push(message);
    save(db);
    return HttpResponse.json(messageView(db, message), { status: 201 });
  })),

  http.post('*/api/v1/rooms/:id/decisions', guarded(INTERNAL, async ({ db, user, params, request }) => {
    const { messageId } = (await request.json()) as { messageId?: string };
    const message = db.messages.find((m) => m.id === messageId && m.roomId === params.id);
    if (!message) return notFound();
    message.decision = true;
    record(db, user, 'Pinned a decision', message.id, message.text);
    save(db);
    return HttpResponse.json(messageView(db, message));
  })),

  http.get('*/api/v1/actions', guarded(INTERNAL, ({ db }) => HttpResponse.json(db.actionItems.map((a) => actionView(db, a))))),

  http.post('*/api/v1/actions', guarded(INTERNAL, async ({ db, user, request }) => {
    const { title = '', ownerId = '', due = '', source = '', context = '' } = (await request.json()) as Record<string, string>;
    if (!title.trim() || !due || !USERS.some((u) => u.id === ownerId && u.role !== 'client')) return missing();
    const item = { id: nextId('AC-', db.actionItems, 2), title: title.trim(), ownerId, due, source, context, done: false };
    db.actionItems.push(item);
    record(db, user, 'Created action', item.id, item.title);
    save(db);
    return HttpResponse.json(actionView(db, item), { status: 201 });
  })),

  http.post('*/api/v1/actions/:id/actions/complete', guarded(INTERNAL, ({ db, user, params }) => {
    const item = db.actionItems.find((a) => a.id === params.id);
    if (!item) return notFound();
    item.done = true;
    record(db, user, 'Completed action', item.id, item.title);
    save(db);
    return HttpResponse.json(actionView(db, item));
  })),

  http.get('*/api/v1/activity', guarded(INTERNAL, ({ db }) => HttpResponse.json([
    ...db.audit.slice(0, 15).map((a) => ({ when: a.timestamp.slice(0, 16).replace('T', ' '), kind: 'system', text: `${a.actorName}: ${a.action}`, context: a.reference })),
    ...db.emails.filter((e) => e.direction !== 'Draft').slice(0, 5).map((e) => ({ when: e.date, kind: 'email', text: `${e.direction === 'In' ? 'Received' : 'Sent'}: ${e.subject}`, context: e.context })),
    ...db.messages.slice(-5).map((m) => ({ when: m.time, kind: 'chat', text: `${personRef(db, m.authorId).name}: ${m.text}`, context: db.rooms.find((r) => r.id === m.roomId)?.name ?? '' })),
  ].sort((a, b) => b.when.localeCompare(a.when))))),

  http.get('*/api/v1/hub/connectors', guarded(INTERNAL, ({ db }) => HttpResponse.json(connectors(db)))),

  http.put('*/api/v1/hub/connectors', guarded(['admin'], async ({ db, user, request }) => {
    const { id = '', connected } = (await request.json()) as { id?: string; connected?: boolean };
    const connector = CONNECTORS.find((c) => c.id === id);
    if (!connector) return notFound();
    if (connector.native) return error(422, 'REQUIRED_PATH', 'The native path cannot be disconnected.');
    db.connected = db.connected.filter((c) => c !== id).concat(connected ? [id] : []);
    record(db, user, connected ? 'Connected adapter' : 'Disconnected adapter', id);
    save(db);
    return HttpResponse.json(connectors(db));
  })),
];
