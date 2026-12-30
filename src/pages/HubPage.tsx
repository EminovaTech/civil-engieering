import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, type ActionItem, type CalendarEvent, type Connector, type Email, type Message, type Room } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { ChangeError, useChange } from '../components/actions';
import { DataTable } from '../components/DataTable';
import { Form } from '../components/Form';
import { Empty } from '../components/states';
import { Tabs, useTab } from '../components/Tabs';
import { Pill } from '../components/ui';
import { WorkspaceHead } from '../components/WorkspaceHead';

const TABS = { mail: 'Mail', calendar: 'Calendar', chat: 'Chat', activity: 'Activity', actions: 'Actions', connectors: 'Integrations' };
const TEMPLATES: Record<string, { subject: string; body: string }> = {
  Blank: { subject: '', body: '' },
  'Clarification request': { subject: 'Clarification request', body: 'Dear SCM office,\n\nPlease confirm …\n\nRegards' },
  'Acknowledgement': { subject: 'Receipt confirmed', body: 'Dear Sir or Madam,\n\nWe confirm receipt of your message and will respond by …\n\nRegards' },
};

/** A message, mail or event turned into an action. */
interface Seed { title: string; source: string; context: string }

export function HubPage() {
  const [tab, setTab] = useTab(TABS);
  const change = useChange();
  const [seed, setSeed] = useState<Seed | null>(null);
  const users = useQuery({ queryKey: ['users'], queryFn: () => api<{ id: string; name: string }[]>('/users') });
  const toAction = (s: Seed) => setSeed(s);

  return (
    <>
      <WorkspaceHead title="Communications hub" subtitle="Mail, calendar, chat and actions linked to tenders and projects. Demonstration: nothing is sent outside." />
      <Tabs tabs={TABS} current={tab} onChange={(t) => { setSeed(null); change.reset(); setTab(t); }} />
      <ChangeError error={change.error} />
      {seed && (
        <section className="panel" style={{ marginBottom: 14 }}>
          <div className="ph"><h3>New action</h3><span className="small muted">{seed.source}</span><button className="btn sm" onClick={() => setSeed(null)}>Cancel</button></div>
          <div className="pb">
            <Form key={seed.source + seed.title} busy={change.isPending} submit="Create action"
              fields={[
                { name: 'title', label: 'Action', initial: seed.title, full: true },
                { name: 'ownerId', label: 'Owner', options: users.data?.map((u) => [u.id, u.name] as [string, string]) ?? [] },
                { name: 'due', label: 'Due', type: 'date' },
              ]}
              onSubmit={(v) => change.mutate({ path: '/actions', body: { ...v, source: seed.source, context: seed.context } }, { onSuccess: () => setSeed(null) })} />
          </div>
        </section>
      )}
      {tab === 'mail' && <Mail change={change} toAction={toAction} />}
      {tab === 'calendar' && <Calendar change={change} toAction={toAction} />}
      {tab === 'chat' && <Chat change={change} toAction={toAction} />}
      {tab === 'activity' && <Activity />}
      {tab === 'actions' && <Actions change={change} onNew={() => setSeed({ title: '', source: 'Manual', context: '' })} />}
      {tab === 'connectors' && <Connectors change={change} />}
    </>
  );
}

type Change = ReturnType<typeof useChange>;
interface Shared { change: Change; toAction: (seed: Seed) => void }

const FOLDERS = { inbox: 'Inbox', sent: 'Sent', drafts: 'Drafts', unfiled: 'Not filed' };
const inFolder = { inbox: (e: Email) => e.direction === 'In', sent: (e: Email) => e.direction === 'Out', drafts: (e: Email) => e.direction === 'Draft', unfiled: (e: Email) => !e.filed && e.direction !== 'Draft' };

function Mail({ change, toAction }: Shared) {
  const emails = useQuery({ queryKey: ['emails'], queryFn: () => api<Email[]>('/emails') });
  const [folder, setFolder] = useState<keyof typeof FOLDERS>('inbox');
  const [open, setOpen] = useState<string | null>(null);
  const [compose, setCompose] = useState<{ id?: string; to: string; subject: string; body: string; context: string; n: number } | null>(null);
  const [template, setTemplate] = useState('Blank');
  const rows = emails.data?.filter(inFolder[folder]) ?? [];
  const mail = rows.find((e) => e.id === open);

  const write = (v: { id?: string; to?: string; subject?: string; body?: string; context?: string }) => {
    setTemplate('Blank');
    setCompose({ to: '', subject: '', body: '', context: '', ...v, n: Date.now() });
  };
  const show = (e: Email) => {
    if (e.direction === 'Draft') return write(e);
    setCompose(null);
    setOpen(e.id);
    if (e.unread) change.mutate({ path: `/emails/${e.id}/actions/read` });
  };

  return (
    <div className="grid g3">
      <section className="panel">
        <div className="ph">
          <div className="filters">{(Object.keys(FOLDERS) as (keyof typeof FOLDERS)[]).map((f) => <button key={f} className="fbtn" aria-pressed={folder === f} onClick={() => { setFolder(f); setOpen(null); }}>{FOLDERS[f]}</button>)}</div>
          <button className="btn sm pri" onClick={() => write({})}>New message</button>
        </div>
        {emails.data && !rows.length && <Empty>Empty folder.</Empty>}
        <div className="list">
          {rows.map((e) => (
            <button key={e.id} className="li clk" onClick={() => show(e)}>
              <span className="b"><div className="t" style={e.unread ? { fontWeight: 700 } : undefined}>{e.subject || '(no subject)'}</div><div className="s">{e.direction === 'In' ? e.from : `To ${e.to || '—'}`} · {e.date}</div></span>
              {e.unread && <Pill value="New" kind="info" />}
            </button>
          ))}
        </div>
      </section>
      <section className="panel span2">
        {compose ? (
          <>
            <div className="ph"><h3>{compose.id ? 'Draft' : 'New message'}</h3><button className="btn sm" onClick={() => setCompose(null)}>Close</button></div>
            <div className="pb">
              <label className="field"><span className="small">Template</span>
                <select value={template} onChange={(e) => { setTemplate(e.target.value); setCompose({ ...compose, ...TEMPLATES[e.target.value], n: compose.n + 1 }); }}>
                  {Object.keys(TEMPLATES).map((t) => <option key={t}>{t}</option>)}
                </select>
              </label>
              <form className="form" key={compose.n} onSubmit={(event) => {
                event.preventDefault();
                const draft = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'draft';
                const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
                change.mutate({ path: '/emails', body: { ...values, id: compose.id, draft } }, { onSuccess: () => { setCompose(null); setFolder(draft ? 'drafts' : 'sent'); } });
              }}>
                <label className="field"><span className="small">To</span><input name="to" type="email" defaultValue={compose.to} /></label>
                <label className="field"><span className="small">Tender or project</span><input name="context" defaultValue={compose.context} /></label>
                <label className="field full"><span className="small">Subject</span><input name="subject" defaultValue={compose.subject} /></label>
                <label className="field full"><span className="small">Message</span><textarea name="body" rows={8} defaultValue={compose.body} /></label>
                <div className="full btn-row"><button className="btn pri" value="send" disabled={change.isPending}>Record as sent</button><button className="btn" value="draft" disabled={change.isPending}>Save draft</button></div>
              </form>
            </div>
          </>
        ) : mail ? (
          <>
            <div className="ph"><h3>{mail.subject}</h3>
              <button className="btn sm" onClick={() => write({ to: mail.direction === 'In' ? mail.from : mail.to, subject: `RE: ${mail.subject}`, context: mail.context })}>Reply</button>
              <button className="btn sm" onClick={() => toAction({ title: mail.subject, source: `Email ${mail.id}`, context: mail.context })}>Make action</button>
            </div>
            <div className="pb">
              <p className="small muted">From {mail.from} to {mail.to} · {mail.date} · {mail.filed ? <>filed under <span className="mono">{mail.context}</span></> : 'not filed'}</p>
              <p style={{ whiteSpace: 'pre-wrap' }}>{mail.body}</p>
              {!mail.filed && (
                <Form key={mail.id} busy={change.isPending} submit="File" fields={[{ name: 'context', label: 'Tender or project', initial: mail.context }]}
                  onSubmit={(v) => change.mutate({ path: `/emails/${mail.id}/actions/file`, body: v })} />
              )}
            </div>
          </>
        ) : <Empty>Select a message.</Empty>}
      </section>
    </div>
  );
}

const iso = (date: Date) => date.toISOString().slice(0, 10);

function Calendar({ change, toAction }: Shared) {
  const today = useAuth().session!.today;
  const events = useQuery({ queryKey: ['events'], queryFn: () => api<CalendarEvent[]>('/events') });
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState(today);
  const [year, number] = month.split('-').map(Number);
  const offset = (new Date(Date.UTC(year, number - 1, 1)).getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((offset + length) / 7) * 7 }, (_, i) => iso(new Date(Date.UTC(year, number - 1, i - offset + 1))));
  const on = (date: string) => events.data?.filter((e) => e.date === date) ?? [];
  const shift = (by: number) => setMonth(iso(new Date(Date.UTC(year, number - 1 + by, 1))).slice(0, 7));

  return (
    <div className="grid g3">
      <section className="panel span2">
        <div className="ph"><button className="btn sm" aria-label="Previous month" onClick={() => shift(-1)}>‹</button><h3>{new Date(`${month}-01`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h3><button className="btn sm" aria-label="Next month" onClick={() => shift(1)}>›</button></div>
        <div className="cal-grid">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div className="cal-dow" key={d}>{d}</div>)}
          {cells.map((date) => (
            <button key={date} aria-label={date} className={`cal-cell ${date.startsWith(month) ? '' : 'out'} ${date === today ? 'today' : ''} ${date === day ? 'sel' : ''}`} onClick={() => setDay(date)}>
              <span className="dn">{Number(date.slice(8))}</span>
              {on(date).map((e) => <span key={e.id} className="ev" style={{ background: e.kind === 'close' ? 'var(--crit)' : 'var(--accent)' }}>{e.title}</span>)}
            </button>
          ))}
        </div>
      </section>
      <section className="panel">
        <div className="ph"><h3>{day}</h3></div>
        {!on(day).length && <Empty>No event.</Empty>}
        <div className="list">
          {on(day).map((e) => (
            <div className="li" key={e.id}><span className="b"><div className="t">{e.title}</div><div className="s">{e.kind} · {e.context || '—'}</div></span>
              <button className="btn sm" onClick={() => toAction({ title: e.title, source: `Event ${e.id}`, context: e.context })}>Make action</button></div>
          ))}
        </div>
        <div className="pb">
          <Form key={day + (events.data?.length ?? 0)} busy={change.isPending} submit="Add event"
            fields={[
              { name: 'title', label: 'Title', full: true }, { name: 'date', label: 'Date', type: 'date', initial: day },
              { name: 'kind', label: 'Type', options: ['meeting', 'internal', 'tender', 'close', 'gate', 'qms'] }, { name: 'context', label: 'Tender or project', optional: true },
            ]}
            onSubmit={(v) => change.mutate({ path: '/events', body: v })} />
        </div>
      </section>
    </div>
  );
}

function Chat({ change, toAction }: Shared) {
  const rooms = useQuery({ queryKey: ['rooms'], queryFn: () => api<Room[]>('/rooms') });
  const [chosen, setChosen] = useState<string | null>(null);
  const room = rooms.data?.find((r) => r.id === chosen) ?? rooms.data?.[0];
  const messages = useQuery({ queryKey: ['messages', room?.id], queryFn: () => api<Message[]>(`/rooms/${room!.id}/messages`), enabled: !!room });

  return (
    <div className="grid g3">
      <section className="panel">
        <div className="ph"><h3>Rooms</h3></div>
        <div className="list">{rooms.data?.map((r) => (
          <button key={r.id} className="li clk" aria-pressed={r.id === room?.id} style={r.id === room?.id ? { background: 'var(--accent-soft)' } : undefined} onClick={() => setChosen(r.id)}>
            <span className="b"><div className="t">{r.name}</div><div className="s">{r.last}</div></span>
          </button>
        ))}</div>
      </section>
      {room && (
        <section className="panel span2">
          <div className="ph"><h3>{room.name}</h3></div>
          <div className="list">{messages.data?.map((m) => (
            <div className="li" key={m.id}>
              <span className="b"><div className="s">{m.authorName} · {m.time}</div><div>{m.text}</div></span>
              {m.decision ? <Pill value="Decision" kind="good" /> : <button className="btn sm" disabled={change.isPending} onClick={() => change.mutate({ path: `/rooms/${room.id}/decisions`, body: { messageId: m.id } })}>Pin as decision</button>}
              <button className="btn sm" onClick={() => toAction({ title: m.text, source: `Chat · ${room.name}`, context: room.context })}>Make action</button>
            </div>
          ))}</div>
          <form className="pb btn-row" onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            change.mutate({ path: `/rooms/${room.id}/messages`, body: { text: new FormData(form).get('text') } }, { onSuccess: () => form.reset() });
          }}>
            <input name="text" required aria-label="Message" placeholder="Write a message" style={{ flex: 1 }} />
            <button className="btn pri" disabled={change.isPending}>Send</button>
          </form>
        </section>
      )}
    </div>
  );
}

function Activity() {
  const activity = useQuery({ queryKey: ['activity'], queryFn: () => api<{ when: string; kind: string; text: string; context: string }[]>('/activity') });
  return (
    <section className="panel"><div className="list">
      {activity.data?.map((a, i) => <div className="li" key={i}><span className="b"><div className="t">{a.text}</div><div className="s">{a.when} · {a.context || '—'}</div></span><Pill value={a.kind} kind="neutral" /></div>)}
    </div></section>
  );
}

function Actions({ change, onNew }: { change: Change; onNew: () => void }) {
  const today = useAuth().session!.today;
  const actions = useQuery({ queryKey: ['actions'], queryFn: () => api<ActionItem[]>('/actions') });
  return (
    <section className="panel">
      <div className="ph"><h3>Actions</h3><button className="btn sm pri" onClick={onNew}>New action</button></div>
      <div className="pb tight">
        <DataTable rows={actions.data} error={actions.error} rowKey={(a) => a.id} empty="No action." columns={[
          { header: 'Action', cell: (a) => <><span className="ref">{a.id}</span> {a.title}</> },
          { header: 'Owner', cell: (a) => a.ownerName },
          { header: 'Due', cell: (a) => <span style={!a.done && a.due < today ? { color: 'var(--crit)' } : undefined}>{a.due}</span> },
          { header: 'Source', cell: (a) => <span className="small">{a.source}</span> },
          { header: 'State', cell: (a) => a.done ? <Pill value="Done" kind="good" /> : <button className="btn sm" disabled={change.isPending} onClick={() => change.mutate({ path: `/actions/${a.id}/actions/complete` })}>Complete</button> },
        ]} />
      </div>
    </section>
  );
}

function Connectors({ change }: { change: Change }) {
  const admin = useAuth().session!.user.role === 'admin';
  const connectors = useQuery({ queryKey: ['connectors'], queryFn: () => api<Connector[]>('/hub/connectors') });
  return (
    <section className="panel">
      <div className="ph"><h3>Connectors</h3><span className="small muted">{admin ? 'Optional adapters can be disconnected at any time.' : 'Only the administrator changes connectors.'}</span></div>
      <div className="list">{connectors.data?.map((c) => (
        <div className="li" key={c.id}>
          <span className="b"><div className="t">{c.name}</div><div className="s">{c.detail}</div></span>
          <Pill value={c.connected ? 'Connected' : 'Off'} kind={c.connected ? 'good' : 'neutral'} />
          {!c.native && admin && <button className="btn sm" disabled={change.isPending} onClick={() => change.mutate({ path: '/hub/connectors', method: 'PUT', body: { id: c.id, connected: !c.connected } })}>{c.connected ? 'Disconnect' : 'Connect'}</button>}
        </div>
      ))}</div>
    </section>
  );
}
