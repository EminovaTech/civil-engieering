import { http, HttpResponse } from 'msw/http';
import { load, record, reset, save } from '../db';
import { DEMO_PASSWORD, USERS } from '../seed';
import { DEMO_DATE, error, guarded, paginate } from './common';

export const sessionHandlers = [
  http.post('*/api/v1/auth/login', async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as { email?: string; password?: string };
    const user = USERS.find((u) => u.email === body.email?.trim().toLowerCase());
    if (!user || body.password !== DEMO_PASSWORD) return error(401, 'INVALID_CREDENTIALS', 'Wrong e-mail or password.');
    const db = load();
    const token = crypto.randomUUID();
    db.sessions[token] = user.id;
    record(db, user, 'Signed in', user.id);
    save(db);
    return HttpResponse.json({ token, user });
  }),

  http.post('*/api/v1/auth/logout', guarded('any', ({ db, user, token }) => {
    delete db.sessions[token];
    record(db, user, 'Signed out', user.id);
    save(db);
    return new HttpResponse(null, { status: 204 });
  })),

  http.get('*/api/v1/session', guarded('any', ({ user }) => HttpResponse.json({ user, today: DEMO_DATE }))),

  http.get('*/api/v1/audit', guarded(['admin'], ({ db, url }) => HttpResponse.json(paginate(db.audit, url)))),

  http.post('*/api/v1/demo/reset', guarded(['admin'], ({ user }) => {
    const db = reset();
    record(db, user, 'Reset demo data', 'demo');
    save(db);
    return new HttpResponse(null, { status: 204 });
  })),
];
