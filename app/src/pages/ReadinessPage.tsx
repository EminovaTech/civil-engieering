import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, type ReadinessList, type ReadinessPack, type VaultItem } from '../api/client';
import { ActionBar, ChangeError, useChange } from '../components/actions';
import { DataTable, type Column } from '../components/DataTable';
import { Form } from '../components/Form';
import { useProject } from '../components/project';
import { Empty, ErrorState, Loading } from '../components/states';
import { Kpi, Pill } from '../components/ui';
import { WorkspaceHead } from '../components/WorkspaceHead';

const STATUSES = ['Covered', 'Gap', 'Open', 'Needs clarification'];
const ROLE_LABEL: Record<string, string> = { bm: 'Bid manager', tl: 'Technical lead', com: 'Commercial lead', dc: 'Document controller' };

export function ReadinessPage() {
  const { tenderId } = useParams();
  const navigate = useNavigate();
  const list = useQuery({ queryKey: ['readiness'], queryFn: () => api<ReadinessList>('/readiness') });
  const change = useChange();
  const current = tenderId ?? list.data?.packs[0]?.tenderId;

  return (
    <>
      <WorkspaceHead title="Readiness assessment" subtitle="Readiness pack built from a frozen tender document set, approved by four reviewers."
        actions={list.data && list.data.packs.length > 0 && (
          <label className="ctl">Tender
            <select value={current} onChange={(e) => navigate(`/ready/${e.target.value}`)}>
              {list.data.packs.map((p) => <option key={p.tenderId} value={p.tenderId}>{p.tenderId} · {p.status}</option>)}
            </select>
          </label>
        )} />
      <ChangeError error={change.error} />
      {list.error && <ErrorState error={list.error} />}
      {list.data?.candidates.map((c) => (
        <div className="note info" style={{ marginBottom: 14 }} key={c.tenderId}>
          <b>{c.tenderId}</b> is approved for analysis: {c.title}{' '}
          <button className="btn sm" disabled={change.isPending}
            onClick={() => change.mutate({ path: `/tenders/${c.tenderId}/readiness` }, { onSuccess: () => navigate(`/ready/${c.tenderId}`) })}>Generate readiness pack</button>
        </div>
      ))}
      {list.data && !current && <Empty>Approve a tender for analysis in <Link to="/tender">Tender discovery</Link> first.</Empty>}
      {current && <Pack key={current} id={encodeURIComponent(current)} />}
    </>
  );
}

function Pack({ id }: { id: string }) {
  const pack = useQuery({
    queryKey: ['pack', id],
    queryFn: () => api<ReadinessPack>(`/readiness/${id}`),
    refetchInterval: (query) => (query.state.data?.status === 'Processing' ? 500 : false),
  });
  const change = useChange();
  const { select } = useProject();
  const [answering, setAnswering] = useState<string>();
  const k = pack.data;
  if (pack.error) return <ErrorState error={pack.error} />;
  if (!k) return <Loading />;
  if (k.status === 'Processing') return <p className="state muted" role="status">Analysing the tender documents…</p>;
  const locked = change.isPending || k.status === 'Superseded' || !!k.projectId;
  const run = (path: string, more: Partial<Parameters<typeof change.mutate>[0]> = {}, onSuccess?: () => void) =>
    change.mutate({ path: `/readiness/${id}${path}`, version: k.version, ...more }, { onSuccess });

  const requirementColumns: Column<ReadinessPack['requirements'][number]>[] = [
    { header: 'Requirement', cell: (r) => <><span className="ref">{r.id}{r.mandatory && ' · mandatory'}</span><br />{r.text}</> },
    { header: 'Owner', cell: (r) => ROLE_LABEL[r.ownerRole] ?? r.ownerRole },
    { header: 'Evidence', cell: (r) => <span className="small">{r.evidence}</span> },
    { header: 'Confidence', cell: (r) => `${Math.round(r.confidence * 100)}%`, numeric: true },
    {
      header: 'Status', cell: (r) => (
        <select aria-label={`Status of ${r.id}`} value={r.status} disabled={locked}
          onChange={(e) => run(`/requirements/${r.id}`, { method: 'PATCH', body: { status: e.target.value } })}>
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
      ),
    },
  ];

  return (
    <>
      <p className="muted">{k.tenderId} · {k.title} · snapshot <span className="mono">{k.snapshot}</span> ({k.frozenAt})</p>
      {k.status === 'Superseded' && <div className="note crit">An addendum replaced this snapshot. Acknowledge the alert in <Link to="/tender">Tender discovery</Link> to re-run the analysis.</div>}
      {k.projectId && <div className="note good">Project <Link to={`/pcc/${k.projectId}`} onClick={() => select(k.projectId!)}>{k.projectId}</Link> was created from this pack.</div>}
      <ChangeError error={change.error} />
      <div className="grid g4" style={{ margin: '14px 0' }}>
        <Kpi value={`${k.score}%`} label="Readiness score" hint="70% coverage · 15% no critical gap · 15% questions" />
        <Kpi value={<Pill value={k.status} />} label="Status" />
        <Kpi value={k.gaps.filter((g) => g.state === 'Open').length} label="Open gaps" />
        <Kpi value={`${k.approvals.filter((a) => a.approved).length}/${k.approvals.length}`} label="Approvals" />
      </div>
      <section className="panel" style={{ marginBottom: 14 }}>
        <div className="ph"><h3>Requirements matrix</h3></div>
        <div className="pb tight"><DataTable columns={requirementColumns} rows={k.requirements} error={null} rowKey={(r) => r.id} empty="No requirement." /></div>
      </section>
      <div className="grid g3">
        <section className="panel">
          <div className="ph"><h3>Frozen document set</h3></div>
          <div className="list">{k.docs.map((d) => <div className="li" key={d.name}><div className="b"><div className="t">{d.name}</div><div className="s mono">{d.pages} pp · sha256 {d.hash} · v{d.version}</div></div></div>)}</div>
        </section>
        <section className="panel">
          <div className="ph"><h3>Gaps</h3></div>
          <div className="list">
            {k.gaps.map((g) => (
              <div className="li" key={g.id}>
                <span className={`stripe ${g.severity === 'Critical' ? 'crit' : 'warn'}`} />
                <div className="b"><div className="t">{g.text}</div><div className="s">{g.severity} · {g.ownerName} · due {g.due}</div></div>
                {g.state === 'Open' ? <button className="btn sm" disabled={locked} onClick={() => run(`/gaps/${g.id}/actions/resolve`)}>Resolve</button> : <Pill value={g.state} />}
              </div>
            ))}
          </div>
        </section>
        <Vault />
        <section className="panel span2">
          <div className="ph"><h3>Questions to the client</h3></div>
          <div className="list">
            {k.questions.map((q) => (
              <div className="li" key={q.id}>
                <div className="b"><div className="t">{q.text}</div><div className="s">{q.to} · due {q.due}{q.answer && ` · ${q.answer}`}</div></div>
                {q.answer ? <Pill value="Answered" kind="good" /> : <button className="btn sm" disabled={locked} onClick={() => setAnswering(q.id)}>Record answer</button>}
              </div>
            ))}
          </div>
          {answering && !k.questions.find((q) => q.id === answering)?.answer && (
            <div className="pb">
              <Form key={answering} busy={locked} submit="Save answer" fields={[{ name: 'answer', label: `Answer to ${answering}`, type: 'textarea', full: true }]}
                onSubmit={(v) => run(`/questions/${answering}/answer`, { body: v }, () => setAnswering(undefined))} />
            </div>
          )}
        </section>
        <section className="panel">
          <div className="ph"><h3>Preliminary WBS and resources</h3></div>
          <div className="pb">
            <ol>{k.wbs.map((w) => <li key={w}>{w}</li>)}</ol>
            <dl className="facts">{k.resources.map((r) => <div key={r.role} style={{ display: 'contents' }}><dt>{r.role}</dt><dd>{r.who} · {r.availability}</dd></div>)}</dl>
          </div>
        </section>
        <section className="panel span3">
          <div className="ph"><h3>Recommendation and approvals</h3><Pill value={k.status} /></div>
          <div className="pb">
            <p>{k.recommendation}</p>
            <div className="btn-row">{k.approvals.map((a) => <Pill key={a.role} value={`${a.label}: ${a.approved ? 'approved' : 'pending'}`} kind={a.approved ? 'good' : 'neutral'} />)}</div>
            {k.actions.length > 0 && <ActionBar actions={k.actions} busy={change.isPending} onRun={(name) => run(`/actions/${name}`)} />}
          </div>
        </section>
      </div>
    </>
  );
}

function Vault() {
  const items = useQuery({ queryKey: ['vault'], queryFn: () => api<VaultItem[]>('/vault') });
  const change = useChange();
  const [renewing, setRenewing] = useState<VaultItem>();
  return (
    <section className="panel">
      <div className="ph"><h3>Compliance vault</h3></div>
      {items.error && <ErrorState error={items.error} />}
      <div className="list">
        {items.data?.map((v) => (
          <div className="li" key={v.id}>
            <span className={`stripe ${v.status === 'Valid' ? 'good' : v.status === 'Expiring' ? 'warn' : 'crit'}`} />
            <div className="b"><div className="t">{v.item}</div><div className="s">{v.status} · {v.expires === '—' ? 'no expiry' : `expires ${v.expires}`} · {v.ownerName}</div></div>
            {v.status !== 'Valid' && <button className="btn sm" onClick={() => setRenewing(v)}>Renew</button>}
          </div>
        ))}
      </div>
      {renewing && (
        <div className="pb">
          <h3>Renew {renewing.item}</h3>
          <ChangeError error={change.error} />
          <Form key={renewing.id} busy={change.isPending} submit="Record renewal"
            fields={[{ name: 'expires', label: 'New expiry date', type: 'date', full: true }, { name: 'file', label: 'Renewed document', type: 'file', full: true }]}
            onSubmit={(v, file) => change.mutate({ path: `/vault/${renewing.id}/renewal`, body: v, file }, { onSuccess: () => setRenewing(undefined) })} />
        </div>
      )}
    </section>
  );
}
