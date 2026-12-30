import { http, HttpResponse } from 'msw/http';
import { record, save } from '../db';
import { USERS } from '../seed';
import { AI_RUNS, INTEGRATIONS, STACK, TARGETS, TEMPLATES, WORKFLOWS } from '../seed-platform';
import { guarded, notFound } from './common';

const read = (path: string, data: () => object) => http.get(`*/api/v1/admin/${path}`, guarded(['admin'], () => HttpResponse.json(data())));

export const adminHandlers = [
  read('workflows', () => WORKFLOWS),
  read('ai-runs', () => AI_RUNS),
  read('templates', () => TEMPLATES),
  read('integrations', () => INTEGRATIONS),
  read('environments', () => ({ stack: STACK, targets: TARGETS })),
  read('roles', () => USERS.map((u) => ({ role: u.role, label: u.roleLabel, account: u.name, email: u.email }))),

  http.post('*/api/v1/sources/:id/actions/:name', guarded(['admin'], ({ db, user, params }) => {
    const source = db.sources.find((s) => s.id === params.id);
    if (!source || !['enable', 'disable'].includes(params.name)) return notFound();
    source.enabled = params.name === 'enable';
    record(db, user, source.enabled ? 'Enabled source' : 'Disabled source', source.id, source.name);
    save(db);
    return HttpResponse.json(source);
  })),
];
