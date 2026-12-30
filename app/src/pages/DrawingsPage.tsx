import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, type Boq, type Drawing, type Quantity } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { ChangeError, useChange } from '../components/actions';
import { DataTable, type Column } from '../components/DataTable';
import { Form } from '../components/Form';
import { Empty } from '../components/states';
import { Pill } from '../components/ui';
import { WorkspaceHead } from '../components/WorkspaceHead';

const STATUS_KIND = { 'Extracted': 'good', 'Needs calibration': 'warn', 'Unsupported': 'crit', 'Awaiting extraction': 'info' } as const;
const DISPOSITION_KIND = { Pending: 'warn', Accepted: 'good', Edited: 'good', Rejected: 'neutral' } as const;
const percent = (value: number) => `${Math.round(value * 100)}%`;

async function download(revision: string) {
  const file = await api<{ name: string; csv: string }>(`/boq/${revision}/export`);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([file.csv], { type: 'text/csv' }));
  link.download = file.name;
  link.click();
  URL.revokeObjectURL(link.href);
}

/** Schematic sheet: one zone per quantity read from the drawing, and the title block. */
function Evidence({ drawing, quantities }: { drawing: Drawing; quantities: Quantity[] }) {
  return (
    <svg viewBox="0 0 420 230" role="img" aria-label={`Evidence zones on ${drawing.id}`} style={{ width: '100%', maxWidth: 520, border: '1px solid var(--line)', borderRadius: 6 }}>
      {quantities.map((q, i) => (
        <g key={q.id}>
          <rect x={14} y={14 + i * 32} width={270} height={26} fill="none" stroke={q.confidence < 0.7 ? 'var(--crit)' : 'var(--accent)'} strokeDasharray="4 2" />
          <text x={20} y={30 + i * 32} fontSize="9" fill="currentColor">{q.id} · {q.value.toLocaleString('en-ZA')} {q.unit} · {q.source} · {percent(q.confidence)}</text>
        </g>
      ))}
      <rect x={296} y={170} width={112} height={48} fill="none" stroke="currentColor" />
      <text x={302} y={186} fontSize="9" fill="currentColor">{drawing.id}</text>
      <text x={302} y={200} fontSize="9" fill="currentColor">REV {drawing.revision}</text>
      <text x={302} y={212} fontSize="7" fill="currentColor">title block</text>
    </svg>
  );
}

export function DrawingsPage() {
  const role = useAuth().session!.user.role;
  const drawings = useQuery({ queryKey: ['drawings'], queryFn: () => api<Drawing[]>('/drawings') });
  const quantities = useQuery({ queryKey: ['quantities'], queryFn: () => api<Quantity[]>('/quantities') });
  const boqs = useQuery({ queryKey: ['boq'], queryFn: () => api<Boq[]>('/boq') });
  const change = useChange();
  const [selected, setSelected] = useState('DWG-001');
  const [panel, setPanel] = useState<'upload' | 'calibrate' | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const drawing = drawings.data?.find((d) => d.id === selected) ?? drawings.data?.[0];
  const boq = boqs.data?.[0];
  const pending = quantities.data?.filter((q) => q.disposition === 'Pending').length ?? 0;
  const close = { onSuccess: () => { setPanel(null); setEditing(null); } };
  const run = (path: string, body?: Record<string, unknown>) => change.mutate({ path, body }, close);

  const columns: Column<Quantity>[] = [
    { header: 'Item', cell: (q) => <><span className="ref">{q.id}</span> {q.item}<br /><span className="small muted">{q.section}</span></> },
    { header: 'Basis', cell: (q) => <><span className="small">{q.basis}</span><br /><span className="small muted">{q.drawingId} · {q.source}</span></> },
    { header: 'Quantity', numeric: true, cell: (q) => <>{q.value.toLocaleString('en-ZA')} {q.unit}{q.value !== q.rawValue && <><br /><span className="small muted">read: {q.rawValue.toLocaleString('en-ZA')}</span></>}</> },
    { header: 'Conf.', numeric: true, cell: (q) => <span style={q.confidence < 0.7 ? { color: 'var(--crit)' } : undefined}>{percent(q.confidence)}</span> },
    { header: 'Decision', cell: (q) => <Pill value={q.disposition} kind={DISPOSITION_KIND[q.disposition]} /> },
    {
      header: '', cell: (q) => editing === q.id ? (
        <form className="btn-row" onSubmit={(e) => { e.preventDefault(); run(`/quantities/${q.id}/actions/edit`, { value: Number(new FormData(e.currentTarget).get('value')) }); }}>
          <input name="value" type="number" step="any" min="0" required aria-label={`Measured quantity for ${q.id}`} style={{ width: 90 }} />
          <button className="btn sm pri">Save</button>
          <button type="button" className="btn sm" onClick={() => setEditing(null)}>Cancel</button>
        </form>
      ) : (
        <div className="btn-row">
          <button className="btn sm" disabled={q.confidence < 0.7 || change.isPending} title={q.confidence < 0.7 ? 'Below 70%: capture manually' : ''} onClick={() => run(`/quantities/${q.id}/actions/accept`)}>Accept</button>
          <button className="btn sm" onClick={() => setEditing(q.id)}>Edit</button>
          <button className="btn sm" disabled={change.isPending} onClick={() => run(`/quantities/${q.id}/actions/reject`)}>Reject</button>
        </div>
      ),
    },
  ];

  return (
    <>
      <WorkspaceHead title="Drawings & BOQ" subtitle="Extracted fields and quantities stay proposals until a reviewer decides. Below 70% confidence they are captured by hand."
        actions={<button className="btn" onClick={() => setPanel(panel === 'upload' ? null : 'upload')}>{panel === 'upload' ? 'Cancel' : '+ Register drawing'}</button>} />
      <ChangeError error={change.error ?? drawings.error} />
      {panel === 'upload' && (
        <section className="panel"><div className="pb">
          <Form busy={change.isPending} submit="Register" fields={[{ name: 'name', label: 'Name' }, { name: 'file', label: 'File (PDF, IFC, DWG)', type: 'file' }]}
            onSubmit={(v, file) => change.mutate({ path: '/drawings', body: v, file }, close)} />
        </div></section>
      )}
      <div className="grid g3" style={{ marginBottom: 14 }}>
        <section className="panel">
          <div className="ph"><h3>Drawing set</h3></div>
          <div className="list">
            {drawings.data?.map((d) => (
              <button key={d.id} className="li clk" aria-pressed={d.id === drawing?.id} style={d.id === drawing?.id ? { background: 'var(--accent-soft)' } : undefined}
                onClick={() => { setSelected(d.id); setPanel(null); }}>
                <span className="b"><div className="t">{d.name}</div><div className="s">{d.id} · {d.format} · rev {d.revision}</div></span>
                <Pill value={d.status} kind={STATUS_KIND[d.status]} />
              </button>
            ))}
          </div>
        </section>
        {drawing && (
          <section className="panel span2">
            <div className="ph">
              <h3>{drawing.name}</h3><span className="small muted">{drawing.calibration}</span>
              {drawing.status === 'Needs calibration' && <button className="btn sm pri" onClick={() => setPanel('calibrate')}>Calibrate</button>}
            </div>
            <div className="pb">
              {panel === 'calibrate' && (
                <Form busy={change.isPending} submit="Record calibration" fields={[{ name: 'scale', label: 'Scale (1:n)' }, { name: 'cue', label: 'Read from', options: ['scale bar', 'chainage table', 'dimension line'] }]}
                  onSubmit={(v) => run(`/drawings/${drawing.id}/actions/calibrate`, v)} />
              )}
              <Evidence drawing={drawing} quantities={quantities.data?.filter((q) => q.drawingId === drawing.id) ?? []} />
              {!drawing.fields.length && <Empty>No field extracted yet.</Empty>}
              <dl className="kv">
                {drawing.fields.map((f) => <div key={f.name} style={{ display: 'contents' }}><dt>{f.name}</dt><dd>{f.value} <span className="small muted">({percent(f.confidence)})</span></dd></div>)}
              </dl>
            </div>
          </section>
        )}
      </div>
      <section className="panel" style={{ marginBottom: 14 }}>
        <div className="ph"><h3>Quantity candidates</h3><span className="small muted">{pending} to decide</span>
          <button className="btn sm" disabled={change.isPending} onClick={() => run('/quantities/actions/accept-high')}>Accept all ≥ 90%</button>
        </div>
        <div className="pb tight"><DataTable columns={columns} rows={quantities.data} error={quantities.error} rowKey={(q) => q.id} empty="No candidate." /></div>
      </section>
      <section className="panel">
        <div className="ph">
          <h3>Preliminary BOQ{boq && ` · ${boq.revision}`}</h3>
          {boq && <Pill value={boq.state} kind={boq.state === 'Approved' ? 'good' : 'warn'} />}
          <button className="btn sm pri" disabled={pending > 0 || change.isPending} title={pending ? 'Decide every candidate first' : ''} onClick={() => run('/boq')}>{boq ? 'Regenerate' : 'Generate'} draft</button>
          {boq?.state === 'Draft' && <button className="btn sm" disabled={role !== 'qs' || change.isPending} title={role === 'qs' ? '' : 'Quantity reviewer only'} onClick={() => run(`/boq/${boq.revision}/actions/approve`)}>Approve</button>}
          {boq?.state === 'Approved' && <button className="btn sm" onClick={() => void download(boq.revision)}>Export CSV</button>}
        </div>
        {boq ? (
          <div className="pb tight">
            <DataTable rows={boq.items} error={null} rowKey={(i) => i.number} empty="No item." columns={[
              { header: 'Section', cell: (i) => <span className="small">{i.section}</span> },
              { header: 'Item', cell: (i) => <span className="mono">{i.number}</span> },
              { header: 'Description', cell: (i) => i.description },
              { header: 'Specification', cell: (i) => <span className="small">{i.specification}</span> },
              { header: 'Quantity', numeric: true, cell: (i) => `${i.quantity.toLocaleString('en-ZA')} ${i.unit}` },
              { header: 'Source', cell: (i) => <span className="small mono">{i.source}</span> },
            ]} />
            <p className="small muted" style={{ padding: '0 14px' }}>{boq.approvedBy && `Approved by ${boq.approvedBy}. `}{boq.assumptions.join(' ')}</p>
          </div>
        ) : <Empty>Decide every candidate, then generate the draft.</Empty>}
      </section>
    </>
  );
}
