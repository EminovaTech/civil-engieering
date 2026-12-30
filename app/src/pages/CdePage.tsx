import { useCallback, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { api, type Doc, type DocumentList, type HistoryEntry, type Transmittal } from '../api/client';
import { ActionBar, ChangeError, useChange } from '../components/actions';
import { DataTable, type Column } from '../components/DataTable';
import { Drawer } from '../components/Drawer';
import { useFollowProject, useProject } from '../components/project';
import { Empty, ErrorState, Loading } from '../components/states';
import { Kpi, Pill } from '../components/ui';
import { WorkspaceHead } from '../components/WorkspaceHead';

const columns: Column<Doc>[] = [
  { header: 'Document', cell: (d) => <><span className="ref">{d.id}</span><br />{d.title}</> },
  { header: 'Type', cell: (d) => d.type },
  { header: 'Rev', cell: (d) => <span className="mono">{d.revision}</span> },
  { header: 'Suitability', cell: (d) => d.suitability },
  { header: 'State', cell: (d) => <Pill value={d.state} /> },
  { header: 'Class', cell: (d) => <Pill value={d.classification} kind={d.classification === 'Client' ? 'info' : 'neutral'} /> },
  { header: 'Owner', cell: (d) => d.ownerName },
  { header: 'Date', cell: (d) => d.date },
];

export function CdePage() {
  const { project } = useProject();
  const { documentId } = useParams();
  const navigate = useNavigate();
  const [state, setState] = useState('');
  const close = useCallback(() => navigate('/cde'), [navigate]);
  const list = useQuery({
    queryKey: ['documents', project?.id, state],
    queryFn: () => api<DocumentList>(`/documents?projectId=${project!.id}${state && `&state=${encodeURIComponent(state)}`}`),
    enabled: !!project,
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <WorkspaceHead title="CDE console" subtitle={`${project?.name ?? ''}. Document status, revisions, suitability codes and transmittals (ISO 19650).`} />
      <div className="grid g4" style={{ marginBottom: 14 }}>
        {list.data?.states.map((s) => (
          <Kpi key={s.name} value={s.count} label={s.name} selected={state === s.name} onClick={() => setState(state === s.name ? '' : s.name)} />
        ))}
      </div>
      <section className="panel" style={{ marginBottom: 14 }}>
        <div className="ph"><h3>Document register{state && ` · ${state}`}</h3>{state && <button className="btn sm" onClick={() => setState('')}>Show all</button>}</div>
        <div className="pb tight">
          <DataTable columns={columns} rows={list.data?.items} error={list.error} rowKey={(d) => d.id} onOpen={(d) => navigate(`/cde/${d.id}`)} empty="No document here." />
        </div>
      </section>
      {project && <Transmittals projectId={project.id} />}
      {documentId && <DocumentDrawer key={documentId} id={encodeURIComponent(documentId)} title={documentId} onClose={close} />}
    </>
  );
}

function Transmittals({ projectId }: { projectId: string }) {
  const list = useQuery({ queryKey: ['transmittals', projectId], queryFn: () => api<Transmittal[]>(`/transmittals?projectId=${projectId}`) });
  const change = useChange();
  return (
    <section className="panel">
      <div className="ph"><h3>Transmittals</h3></div>
      {list.error && <ErrorState error={list.error} />}
      {!list.data && !list.error && <Loading />}
      {list.data?.length === 0 && <Empty>No transmittal yet.</Empty>}
      <ChangeError error={change.error} />
      <div className="list">
        {list.data?.map((t) => (
          <div className="li" key={t.id}>
            <span className={`stripe ${t.acknowledged ? 'good' : 'warn'}`} />
            <div className="b"><div className="t mono">{t.id}</div><div className="s">{t.recipient} · {t.documentCount} document(s) · {t.purpose} · {t.date}</div></div>
            {t.acknowledged ? <Pill value="Acknowledged" kind="good" />
              : <button className="btn sm" disabled={change.isPending} onClick={() => change.mutate({ path: `/transmittals/${t.id}/acknowledge` })}>Record acknowledgement</button>}
          </div>
        ))}
      </div>
    </section>
  );
}

function DocumentDrawer({ id, title, onClose }: { id: string; title: string; onClose: () => void }) {
  const doc = useQuery({ queryKey: ['document', id], queryFn: () => api<Doc>(`/documents/${id}`) });
  const history = useQuery({ queryKey: ['history', id], queryFn: () => api<HistoryEntry[]>(`/documents/${id}/history`) });
  const change = useChange();
  const d = doc.data;
  useFollowProject(d?.projectId);

  return (
    <Drawer reference={title} title={d?.title ?? 'Document'} onClose={onClose}
      footer={d && <ActionBar actions={d.actions} busy={change.isPending} onRun={(name) => change.mutate({ path: `/documents/${id}/actions/${name}`, version: d.version })} />}>
      {doc.error && <ErrorState error={doc.error} />}
      {!d && !doc.error && <Loading />}
      {d && (
        <>
          <div><Pill value={d.state} /></div>
          <ChangeError error={change.error} />
          <dl className="facts">
            <dt>Type</dt><dd>{d.type}</dd>
            <dt>Revision</dt><dd className="mono">{d.revision}</dd>
            <dt>Suitability</dt><dd>{d.suitability}</dd>
            <dt>Classification</dt><dd>{d.classification}</dd>
            <dt>Owner</dt><dd>{d.ownerName}</dd>
            <dt>Date</dt><dd>{d.date}</dd>
          </dl>
          <div>
            <h3>Revision history</h3>
            {history.error && <ErrorState error={history.error} />}
            <div className="tl">{history.data?.map((h, i) => <div className="e" key={i}><div className="w">{h.date}</div><div>{h.text}</div></div>)}</div>
          </div>
        </>
      )}
    </Drawer>
  );
}
