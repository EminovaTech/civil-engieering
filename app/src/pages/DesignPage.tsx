import { useCallback, useState, type FormEvent } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { api, type Comment, type Package, type PackageList } from '../api/client';
import { ActionBar, ChangeError, useChange } from '../components/actions';
import { DataTable, type Column } from '../components/DataTable';
import { Drawer } from '../components/Drawer';
import { useFollowProject, useProject } from '../components/project';
import { ErrorState, Loading } from '../components/states';
import { Check, Flow, Kpi, Pill, tierKind } from '../components/ui';
import { WorkspaceHead } from '../components/WorkspaceHead';

const Approver = ({ person }: { person: Package['approver'] }) => (
  <>{person.name} <Pill value={person.registrationStatus} /></>
);

const columns: Column<Package>[] = [
  { header: 'Package', cell: (k) => <><span className="ref">{k.id}</span><br />{k.name}</> },
  { header: 'Discipline', cell: (k) => <>{k.discipline}<br /><Pill value={`Tier ${k.tier}`} kind={tierKind[k.tier]} /></> },
  { header: 'State', cell: (k) => <Pill value={k.state} /> },
  { header: 'Checks', cell: (k) => `${k.checks.filter((c) => c.done).length}/${k.checks.length}` },
  { header: 'Comments', cell: (k) => `${k.openComments} open` },
  { header: 'RTM', cell: (k) => `${k.rtm}/${k.rtmTotal}` },
  { header: 'Approver', cell: (k) => <Approver person={k.approver} /> },
  { header: 'Planned', cell: (k) => k.planned },
];

export function DesignPage() {
  const { project } = useProject();
  const { packageId } = useParams();
  const navigate = useNavigate();
  const [state, setState] = useState('');
  const close = useCallback(() => navigate('/design'), [navigate]);
  const list = useQuery({
    queryKey: ['packages', project?.id, state],
    queryFn: () => api<PackageList>(`/packages?projectId=${project!.id}${state && `&state=${encodeURIComponent(state)}`}`),
    enabled: !!project,
    placeholderData: keepPreviousData,
  });
  const data = list.data;

  return (
    <>
      <WorkspaceHead title="Design control" subtitle={`${project?.name ?? ''}. Self-check, independent check, reviews, authorised approval, controlled issue.`} />
      {data && (
        <div className="grid g4" style={{ marginBottom: 14 }}>
          <Kpi value={data.total} label="Packages" />
          <Kpi value={data.awaitingReview} label="Awaiting review" />
          <Kpi value={data.openComments} label="Open comments" hint="Comments are never deleted" />
          <Kpi value={`${data.coveragePercent}%`} label="Requirements coverage" />
        </div>
      )}
      <section className="panel">
        <div className="ph">
          <h3>Design packages</h3>
          <div className="filters">
            <button className="fbtn" aria-pressed={!state} onClick={() => setState('')}>All</button>
            {data?.states.map((s) => (
              <button key={s.name} className="fbtn" aria-pressed={state === s.name} onClick={() => setState(s.name)}>{s.name} ({s.count})</button>
            ))}
          </div>
        </div>
        <div className="pb tight">
          <DataTable columns={columns} rows={data?.items} error={list.error} rowKey={(k) => k.id} onOpen={(k) => navigate(`/design/${k.id}`)} empty="No package here." />
        </div>
      </section>
      {packageId && <PackageDrawer key={packageId} id={encodeURIComponent(packageId)} title={packageId} onClose={close} />}
    </>
  );
}

function PackageDrawer({ id, title, onClose }: { id: string; title: string; onClose: () => void }) {
  const pkg = useQuery({ queryKey: ['package', id], queryFn: () => api<Package>(`/packages/${id}`) });
  const change = useChange();
  const k = pkg.data;
  useFollowProject(k?.projectId);

  return (
    <Drawer reference={title} title={k?.name ?? 'Design package'} onClose={onClose}
      footer={k && <ActionBar actions={k.actions} busy={change.isPending} onRun={(name) => change.mutate({ path: `/packages/${id}/actions/${name}`, version: k.version })} />}>
      {pkg.error && <ErrorState error={pkg.error} />}
      {!k && !pkg.error && <Loading />}
      {k && (
        <>
          <Flow steps={['Draft', 'Submitted', 'In Review', 'Changes Required', 'Approved', 'Issued']} current={k.state} />
          <ChangeError error={change.error} />
          <dl className="facts">
            <dt>Discipline</dt><dd>{k.discipline} · tier {k.tier}</dd>
            <dt>Author</dt><dd>{k.author.name}</dd>
            <dt>Checker</dt><dd>{k.checker.name}</dd>
            <dt>Approver</dt><dd><Approver person={k.approver} /></dd>
            <dt>Planned issue</dt><dd>{k.planned}</dd>
            <dt>Requirements</dt><dd>{k.rtm}/{k.rtmTotal} traced</dd>
            <dt>Comments</dt><dd>{k.openComments} open · {k.closedComments} closed</dd>
          </dl>
          <div>
            <h3>Review chain</h3>
            {k.checks.map((c) => (
              <Check key={c.name} on={c.done} label={c.label} disabled={!k.checksEditable || change.isPending}
                onClick={() => change.mutate({ path: `/packages/${id}/checks/${c.name}`, method: 'PUT', body: { done: !c.done }, version: k.version })} />
            ))}
          </div>
          <Comments id={id} editable={k.checksEditable} />
        </>
      )}
    </Drawer>
  );
}

function Comments({ id, editable }: { id: string; editable: boolean }) {
  const comments = useQuery({ queryKey: ['comments', id], queryFn: () => api<Comment[]>(`/packages/${id}/comments`) });
  const change = useChange();
  const [text, setText] = useState('');

  function add(event: FormEvent) {
    event.preventDefault();
    change.mutate({ path: `/packages/${id}/comments`, body: { text } }, { onSuccess: () => setText('') });
  }

  return (
    <div>
      <h3>Comment register</h3>
      {comments.error && <ErrorState error={comments.error} />}
      {!comments.data && !comments.error && <Loading />}
      {comments.data?.length === 0 && <p className="small muted">No comment in the register.</p>}
      <div className="list">
        {comments.data?.map((c) => (
          <div className="li" key={c.id}>
            <div className="b"><div className="t">{c.text}</div><div className="s">{c.authorName} · {c.createdAt}</div></div>
            {c.state === 'resolved' ? <Pill value="resolved" kind="good" />
              : <button className="btn sm" disabled={change.isPending} onClick={() => change.mutate({ path: `/packages/${id}/comments/${encodeURIComponent(c.id)}/resolve` })}>Resolve</button>}
          </div>
        ))}
      </div>
      <ChangeError error={change.error} />
      {editable && (
        <form className="field" onSubmit={add}>
          <label htmlFor="comment">New comment</label>
          <textarea id="comment" value={text} onChange={(e) => setText(e.target.value)} required />
          <div><button className="btn sm" disabled={change.isPending}>Add comment</button></div>
        </form>
      )}
    </div>
  );
}
