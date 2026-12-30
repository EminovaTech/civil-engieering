import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, type PortalDocument, type Submission } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { ChangeError, useChange } from '../components/actions';
import { DataTable, type Column } from '../components/DataTable';
import { Form } from '../components/Form';
import { Pill } from '../components/ui';
import { WorkspaceHead } from '../components/WorkspaceHead';

const documentColumns: Column<PortalDocument>[] = [
  { header: 'Document', cell: (d) => <><span className="ref">{d.id}</span><br />{d.title}</> },
  { header: 'Revision', cell: (d) => d.revision },
  { header: 'Suitability', cell: (d) => d.suitability },
  { header: 'State', cell: (d) => <Pill value={d.state} /> },
  { header: 'Date', cell: (d) => d.date },
];

export function PortalPage() {
  const client = useAuth().session!.user.role === 'client';
  const submissions = useQuery({ queryKey: ['submissions'], queryFn: () => api<Submission[]>('/portal/submissions') });
  const documents = useQuery({ queryKey: ['portal-documents'], queryFn: () => api<PortalDocument[]>('/portal/documents') });
  const change = useChange();
  const [adding, setAdding] = useState(false);
  const projects = [...new Set([...(submissions.data ?? []), ...(documents.data ?? [])].map((x) => x.projectId))];

  const columns: Column<Submission>[] = [
    { header: 'Submission', cell: (s) => <><span className="ref">{s.id}</span><br />{s.item}</> },
    ...(client ? [] : [{ header: 'Organisation', cell: (s: Submission) => s.organisation }]),
    { header: 'Type', cell: (s) => s.type },
    { header: 'Due', cell: (s) => s.due },
    { header: 'State', cell: (s) => <Pill value={s.state} kind={s.state === 'Accepted' ? 'good' : s.state.startsWith('Returned') ? 'warn' : 'info'} /> },
    ...(client ? [{
      header: 'Action', cell: (s: Submission) => (
        <div className="btn-row">
          {s.actions.map((a) => (
            <button key={a.name} className="btn sm" disabled={!a.allowed || change.isPending}
              onClick={() => change.mutate({ path: `/portal/submissions/${s.id}/actions/${a.name}`, version: s.version })}>{a.label}</button>
          ))}
        </div>
      ),
    }] : []),
  ];

  return (
    <>
      <WorkspaceHead title="External portal"
        subtitle={client ? 'Your organisation’s submissions and the documents published to you.' : 'What external organisations see. Read-only for internal roles.'}
        actions={client && <button className="btn pri" onClick={() => setAdding(!adding)}>{adding ? 'Cancel' : '+ New submission'}</button>} />
      <ChangeError error={change.error} />
      <section className="panel" style={{ marginBottom: 14 }}>
        <div className="ph"><h3>Submissions</h3></div>
        {adding && (
          <div className="pb">
            <Form busy={change.isPending} submit="Submit"
              fields={[
                { name: 'item', label: 'Item', full: true },
                { name: 'type', label: 'Type', options: ['Review', 'Submittal', 'RFI', 'Report'] },
                { name: 'projectId', label: 'Project', options: projects },
                { name: 'due', label: 'Response due', type: 'date' },
              ]}
              onSubmit={(v) => change.mutate({ path: '/portal/submissions', body: v }, { onSuccess: () => setAdding(false) })} />
          </div>
        )}
        <div className="pb tight"><DataTable columns={columns} rows={submissions.data} error={submissions.error} rowKey={(s) => s.id} empty="No submission." /></div>
      </section>
      <section className="panel">
        <div className="ph"><h3>Published documents</h3></div>
        <div className="pb tight"><DataTable columns={documentColumns} rows={documents.data} error={documents.error} rowKey={(d) => d.id} empty="Nothing published yet." /></div>
      </section>
    </>
  );
}
