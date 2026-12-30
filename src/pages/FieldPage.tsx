import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError, type DiaryEntry, type Inspection } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { Form } from '../components/Form';
import { useFollowProject, useProject } from '../components/project';
import { Empty, ErrorState, Loading } from '../components/states';
import { Tabs, useTab } from '../components/Tabs';
import { Pill } from '../components/ui';
import { WorkspaceHead } from '../components/WorkspaceHead';
import { useOnline } from '../offline/network';
import { discard, enqueue, flush, pending, type Op, type Send } from '../offline/queue';
import { read, write } from '../offline/store';

const TABS = { inspections: 'Inspections', diary: 'Site diary' };

const send: Send = (op) => api(op.path, { method: op.method, body: op.body, idempotencyKey: op.key });

/** The queue of the signed-in person: every field change goes through it, online or not. */
function useQueue() {
  const userId = useAuth().session!.user.id;
  const online = useOnline();
  const client = useQueryClient();
  const queue = useQuery({ queryKey: ['queue', userId], queryFn: () => pending(userId), networkMode: 'always' });

  const sync = useCallback(async () => {
    await client.invalidateQueries({ queryKey: ['queue', userId] });
    await flush(userId, send);
    await client.invalidateQueries();
  }, [client, userId]);
  useEffect(() => { if (online) void sync(); }, [online, sync]);

  const add = async (op: Omit<Op, 'key'>) => {
    await enqueue(userId, op);
    await client.invalidateQueries({ queryKey: ['queue', userId] });
    if (online) await sync();
  };
  const drop = async (key: string) => { await discard(userId, key); await client.invalidateQueries({ queryKey: ['queue', userId] }); };
  return { online, ops: queue.data ?? [], add, drop, sync };
}

/** Reads from the server and keeps the last answer on the device for offline use. */
function useDeviceData<T>(path: string) {
  const userId = useAuth().session!.user.id;
  const online = useOnline();
  return useQuery({
    queryKey: ['device', userId, path, online],
    networkMode: 'always',
    queryFn: async () => {
      const key = `snapshot/${userId}/${path}`;
      if (online) {
        try {
          const data = await api<T>(path);
          await write(key, data);
          return data;
        } catch (e) {
          if (e instanceof ApiError) throw e;
        }
      }
      const kept = await read<T>(key);
      if (kept === undefined) throw new Error('Nothing saved on this device yet. Open this screen once while online.');
      return kept;
    },
  });
}

export function FieldPage() {
  const { inspectionId } = useParams();
  const [tab, setTab] = useTab(TABS);
  const { online, ops, drop, sync } = useQueue();
  const failed = ops.filter((o) => o.error);

  return (
    <>
      <WorkspaceHead title="Field app" subtitle="Inspections and site diary. Entries made offline wait on the device and are sent when the connection returns." />
      <div className="phone">
        <div className={`note ${online ? (ops.length ? 'info' : 'good') : ''}`} role="status">
          <b>{online ? 'Online' : 'Offline'}.</b> {ops.length ? `${ops.length} change(s) waiting on this device.` : 'Everything is sent.'}
          {online && ops.length > failed.length && <> <button className="btn sm" onClick={() => void sync()}>Sync now</button></>}
        </div>
        {failed.map((o) => (
          <div className="note crit" key={o.key}><b>{o.label}: refused.</b> {o.error} <button className="btn sm" onClick={() => void drop(o.key)}>Discard</button></div>
        ))}
        {inspectionId ? <InspectionView id={inspectionId} /> : (
          <>
            <Tabs tabs={TABS} current={tab} onChange={setTab} />
            {tab === 'inspections' ? <Inspections /> : <Diary />}
          </>
        )}
      </div>
    </>
  );
}

function Inspections() {
  const navigate = useNavigate();
  const [mine, setMine] = useState(useAuth().session!.user.role === 'site');
  const list = useDeviceData<Inspection[]>('/inspections');
  if (list.error) return <ErrorState error={list.error} />;
  if (!list.data) return <Loading />;
  const rows = list.data.filter((i) => !mine || i.mine);
  return (
    <section className="panel">
      <div className="ph">
        <h3>Inspections</h3>
        <div className="filters">
          <button className="fbtn" aria-pressed={mine} onClick={() => setMine(true)}>Mine</button>
          <button className="fbtn" aria-pressed={!mine} onClick={() => setMine(false)}>All</button>
        </div>
      </div>
      {!rows.length && <Empty>No inspection assigned to you.</Empty>}
      <div className="list">
        {rows.map((i) => (
          <button className="li clk" key={i.id} onClick={() => navigate(`/field/${i.id}`)}>
            <div className="b"><div className="t">{i.title}</div><div className="s">{i.id} · {i.type} · due {i.due}</div></div>
            <Pill value={i.state} kind={i.state === 'Completed' ? 'good' : i.state === 'Failed' ? 'crit' : 'info'} />
          </button>
        ))}
      </div>
    </section>
  );
}

function InspectionView({ id }: { id: string }) {
  const list = useDeviceData<Inspection[]>('/inspections');
  const { online, ops, add } = useQueue();
  const { select } = useProject();
  const i = list.data?.find((x) => x.id === id);
  useFollowProject(i?.projectId);
  if (list.error) return <ErrorState error={list.error} />;
  if (!list.data) return <Loading />;
  if (!i) return <Empty>Unknown inspection. <Link to="/field">Back</Link></Empty>;

  const base = `/inspections/${encodeURIComponent(i.id)}`;
  const mine = ops.filter((o) => o.path.startsWith(`${base}/`) && !o.error);
  const queuedResult = (n: number) => {
    const op = [...mine].reverse().find((o) => o.path === `${base}/items/${n}`);
    return (op?.body as { result?: 'P' | 'F' } | undefined)?.result;
  };
  const queuedPhotos = mine.filter((o) => o.path.startsWith(`${base}/photos`));
  const queuedSubmit = mine.some((o) => o.path === `${base}/actions/submit`);
  const editable = i.state === 'Assigned' && !queuedSubmit;
  const submit = i.actions.find((a) => a.name === 'submit');

  const photo = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void add({ method: 'POST', path: `${base}/photos?name=${encodeURIComponent(file.name)}`, body: file, label: `Photo ${file.name}` });
  };

  return (
    <section className="panel">
      <div className="ph"><h3>{i.title}</h3><Link className="btn sm" to="/field">Back</Link></div>
      <div className="pb">
        <p className="small muted">{i.id} · {i.location} · {i.type} · {i.assigneeName}</p>
        {i.state !== 'Assigned' && (
          <div className={`note ${i.state === 'Failed' ? 'crit' : 'good'}`}>
            {i.state} · signed by {i.signedBy}.{i.ncrId && <> Point not released: <Link to={`/quality/${i.ncrId}`} onClick={() => select(i.projectId)}>{i.ncrId}</Link>.</>}
          </div>
        )}
        {i.items.map((item, n) => {
          const result = queuedResult(n) ?? item.result;
          return (
            <div className="itp" key={item.criterion}>
              <div><div>{item.criterion}</div><div className="small muted">{item.method}</div></div>
              <div className="btn-row">
                {(['P', 'F'] as const).map((value) => (
                  <button key={value} className={`fbtn ${result === value ? (value === 'P' ? 'pass' : 'fail') : ''}`} aria-pressed={result === value} disabled={!editable}
                    onClick={() => void add({ method: 'PATCH', path: `${base}/items/${n}`, body: { result: value }, label: `${i.id} criterion ${n + 1}` })}>
                    {value === 'P' ? 'Pass' : 'Fail'}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        <h3>Photos</h3>
        <ul>
          {i.photos.map((p) => <li key={p.id}>{p.name}</li>)}
          {queuedPhotos.map((o) => <li key={o.key} className="muted">{o.label.replace('Photo ', '')} (waiting)</li>)}
        </ul>
        {editable && <label className="btn">Add photo<input type="file" accept="image/*" capture="environment" hidden onChange={photo} /></label>}
        {queuedSubmit && <div className="note">Signature waiting to be sent. The server checks it on reception.</div>}
        {editable && submit && (
          <div className="actions">
            {online && !submit.allowed && <div className="note crit">{submit.blockers.map((b) => b.message).join(' ')}</div>}
            <button className="btn pri" disabled={online && !submit.allowed}
              onClick={() => void add({ method: 'POST', path: `${base}/actions/submit`, label: `Signature of ${i.id}` })}>{submit.label}</button>
          </div>
        )}
      </div>
    </section>
  );
}

function Diary() {
  const { project } = useProject();
  const list = useDeviceData<DiaryEntry[]>('/diary');
  const { ops, add } = useQueue();
  const [saved, setSaved] = useState(0);
  const waiting = ops.filter((o) => o.path === '/diary' && !o.error).map((o) => ({ key: o.key, ...(o.body as unknown as Omit<DiaryEntry, 'id' | 'authorName'>) }));
  const rows = [
    ...waiting.map((w) => ({ ...w, id: w.key, authorName: 'waiting to be sent' })),
    ...(list.data ?? []),
  ].filter((d) => d.projectId === project?.id);

  return (
    <section className="panel">
      <div className="ph"><h3>Site diary · {project?.id}</h3></div>
      <div className="pb">
        {project && (
          <Form key={`${project.id}-${saved}`} busy={false} submit="Add entry"
            fields={[
              { name: 'date', label: 'Date', type: 'date' },
              { name: 'weather', label: 'Weather' },
              { name: 'labour', label: 'Labour on site', type: 'number' },
              { name: 'plant', label: 'Plant', optional: true },
              { name: 'note', label: 'Note', type: 'textarea', full: true },
            ]}
            onSubmit={(v) => { setSaved(saved + 1); void add({ method: 'POST', path: '/diary', body: { ...v, labour: Number(v.labour), projectId: project.id }, label: `Diary ${v.date}` }); }} />
        )}
      </div>
      {list.error && <ErrorState error={list.error} />}
      <div className="list">
        {rows.map((d) => (
          <div className="li" key={d.id}>
            <div className="b"><div className="t">{d.date} · {d.weather} · {d.labour} on site</div><div className="s">{d.note}{d.plant && ` · ${d.plant}`} · {d.authorName}</div></div>
          </div>
        ))}
      </div>
    </section>
  );
}
