import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, type Profile, type Source, type Tender, type TenderList } from '../api/client';
import { ActionBar, ChangeError, useChange } from '../components/actions';
import { Bars } from '../components/Bars';
import { DataTable, type Column } from '../components/DataTable';
import { Drawer } from '../components/Drawer';
import { Form } from '../components/Form';
import { ErrorState, Loading } from '../components/states';
import { Kpi, Pill } from '../components/ui';
import { WorkspaceHead } from '../components/WorkspaceHead';
import { millions, rand } from '../format';

export const PROVINCES = ['KwaZulu-Natal', 'Gauteng', 'Western Cape', 'Eastern Cape', 'Mpumalanga', 'North West', 'Limpopo', 'Free State', 'Northern Cape'];
export const DISCIPLINES = ['Roads', 'Water', 'Stormwater', 'Structures', 'Geotechnical', 'Rail'];
const SECTORS = ['Mining', 'Power', 'Ports', 'Residential'];

const FILTERS: Record<string, [label: string, keep: (t: Tender) => boolean]> = {
  all: ['Open notices', (t) => t.status === 'Open'],
  recommended: ['Recommended', (t) => t.match.verdict === 'Recommended'],
  other: ['Ineligible, clarification or low fit', (t) => t.match.verdict !== 'Recommended'],
  decided: ['Decided', (t) => t.decision !== 'New'],
};

const columns: Column<Tender>[] = [
  { header: 'Tender', cell: (t) => <><span className="ref">{t.id}</span> {t.addenda > 0 && <Pill value={`Addendum ${t.addenda}`} kind="warn" />}<br />{t.title}</> },
  { header: 'Buyer', cell: (t) => <>{t.buyer}<br /><span className="small muted">{t.province}</span></> },
  { header: 'Value', cell: (t) => millions(t.value), numeric: true },
  { header: 'Closes', cell: (t) => (t.status === 'Open' ? t.closing : 'closed') },
  { header: 'Score', cell: (t) => t.match.score, numeric: true },
  { header: 'Verdict', cell: (t) => <Pill value={t.match.verdict} /> },
  { header: 'Decision', cell: (t) => <Pill value={t.decision} /> },
];
const sourceColumns: Column<Source>[] = [
  { header: 'Source', cell: (s) => s.name },
  { header: 'Method', cell: (s) => s.kind },
  { header: 'Status', cell: (s) => <Pill value={s.enabled ? s.status : 'Disabled'} /> },
  { header: 'Last run', cell: (s) => s.lastRun },
  { header: 'Records', cell: (s) => s.count, numeric: true },
];

export function TenderPage() {
  const { tenderId } = useParams();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('all');
  const [importing, setImporting] = useState(false);
  const close = useCallback(() => navigate('/tender'), [navigate]);
  const list = useQuery({ queryKey: ['tenders'], queryFn: () => api<TenderList>('/tenders') });
  const alerts = useQuery({ queryKey: ['alerts'], queryFn: () => api<{ id: string; text: string }[]>('/alerts') });
  const sources = useQuery({ queryKey: ['sources'], queryFn: () => api<Source[]>('/sources') });
  const change = useChange();
  const data = list.data;
  const counts: Record<string, number | undefined> = { all: data?.open, recommended: data?.recommended, other: data?.other, decided: data?.decided };

  return (
    <>
      <WorkspaceHead title="Tender discovery" subtitle="Mandatory gates run before any score; a failed gate is never recommended."
        actions={<>
          <button className="btn" disabled={change.isPending} onClick={() => change.mutate({ path: '/sources/refresh' })}>↻ Refresh sources</button>
          <button className="btn pri" onClick={() => setImporting(!importing)}>{importing ? 'Cancel' : '+ Manual import'}</button>
        </>} />
      <ChangeError error={change.error} />
      {!!alerts.data?.length && (
        <div className="note crit" style={{ marginBottom: 14 }}>
          <b>{alerts.data.length} unacknowledged alert(s).</b> {alerts.data.map((a) => a.text).join(' · ')}{' '}
          <button className="btn sm" disabled={change.isPending} onClick={() => change.mutate({ path: '/alerts/acknowledge' })}>Acknowledge and re-run analysis</button>
        </div>
      )}
      <div className="grid g4" style={{ marginBottom: 14 }}>
        {Object.entries(FILTERS).map(([key, [label]]) => <Kpi key={key} value={counts[key] ?? '…'} label={label} selected={filter === key} onClick={() => setFilter(key)} />)}
      </div>
      {importing && <ImportTender onDone={(id) => { setImporting(false); navigate(`/tender/${id}`); }} />}
      <section className="panel" style={{ marginBottom: 14 }}>
        <div className="ph"><h3>Ranked tenders</h3>{data && <span className="small muted">profile v{data.profileVersion}</span>}</div>
        <div className="pb tight">
          <DataTable columns={columns} rows={data?.items.filter(FILTERS[filter][1])} error={list.error} rowKey={(t) => t.id} onOpen={(t) => navigate(`/tender/${t.id}`)} empty="No tender here." />
        </div>
      </section>
      <div className="grid g2">
        <ProfilePanel />
        <section className="panel">
          <div className="ph"><h3>Sources</h3></div>
          <div className="pb tight"><DataTable columns={sourceColumns} rows={sources.data} error={sources.error} rowKey={(s) => s.id} empty="No source." /></div>
        </section>
      </div>
      {tenderId && <TenderDrawer key={tenderId} id={encodeURIComponent(tenderId)} title={tenderId} onClose={close} />}
    </>
  );
}

function ImportTender({ onDone }: { onDone: (id: string) => void }) {
  const change = useChange();
  return (
    <section className="panel" style={{ marginBottom: 14 }}>
      <div className="ph"><h3>Manual import</h3></div>
      <div className="pb">
        <ChangeError error={change.error} />
        <Form busy={change.isPending} submit="Import tender"
          fields={[
            { name: 'title', label: 'Title', full: true },
            { name: 'buyer', label: 'Buyer' },
            { name: 'type', label: 'Type', options: ['Professional services', 'Construction works'] },
            { name: 'sector', label: 'Sector' },
            { name: 'discipline', label: 'Discipline', options: DISCIPLINES },
            { name: 'province', label: 'Province', options: PROVINCES },
            { name: 'value', label: 'Estimated value (ZAR)', type: 'number' },
            { name: 'closing', label: 'Closing date', type: 'date' },
            { name: 'cidbRequirement', label: 'CIDB requirement (e.g. 7CE)', optional: true },
          ]}
          onSubmit={(v) => change.mutate({ path: '/tenders', body: { ...v, value: Number(v.value) } }, { onSuccess: (t) => onDone((t as Tender).id) })} />
      </div>
    </section>
  );
}

const split = (value = '') => value.split(',').map((v) => v.trim()).filter(Boolean);

function ProfilePanel() {
  const profile = useQuery({ queryKey: ['profile'], queryFn: () => api<Profile>('/profile') });
  const change = useChange();
  const p = profile.data;
  return (
    <section className="panel">
      <div className="ph"><h3>Opportunity profile</h3>{p && <Pill value={`v${p.version}`} kind="info" />}</div>
      <div className="pb">
        {profile.error && <ErrorState error={profile.error} />}
        {!p && !profile.error && <Loading />}
        <ChangeError error={change.error} />
        {p && (
          <>
            <Form key={p.version} busy={change.isPending} submit="Save new version"
              fields={[
                { name: 'cidbGrade', label: 'CIDB grade', options: ['1', '2', '3', '4', '5', '6', '7', '8', '9'], initial: p.cidbGrade },
                { name: 'cidbClass', label: 'Class of works', options: ['CE', 'GB', 'ME', 'EP'], initial: p.cidbClass },
                { name: 'valueMin', label: 'Minimum value (ZAR)', type: 'number', initial: p.valueMin },
                { name: 'valueMax', label: 'Maximum value (ZAR)', type: 'number', initial: p.valueMax },
                { name: 'capacityPM', label: 'Project managers available', type: 'number', initial: p.capacityPM },
                { name: 'capacityEng', label: 'Engineers available', type: 'number', initial: p.capacityEng },
                { name: 'provinces', label: 'Provinces', type: 'checks', options: PROVINCES, initial: p.provinces.join(), optional: true },
                { name: 'disciplines', label: 'Disciplines', type: 'checks', options: DISCIPLINES, initial: p.disciplines.join(), optional: true },
                { name: 'exclusions', label: 'Excluded sectors', type: 'checks', options: SECTORS, initial: p.exclusions.join(), optional: true },
                { name: 'watchlist', label: 'Watched buyers (comma-separated)', initial: p.watchlist.join(', '), optional: true, full: true },
              ]}
              onSubmit={(v) => change.mutate({
                path: '/profile', method: 'PUT',
                body: {
                  ...p, cidbGrade: Number(v.cidbGrade), cidbClass: v.cidbClass, valueMin: Number(v.valueMin), valueMax: Number(v.valueMax),
                  capacityPM: Number(v.capacityPM), capacityEng: Number(v.capacityEng),
                  provinces: split(v.provinces), disciplines: split(v.disciplines), exclusions: split(v.exclusions), watchlist: split(v.watchlist),
                },
              })} />
            <div className="note info" style={{ marginTop: 12 }}>Grade {p.cidbGrade}{p.cidbClass} permits tenders up to {p.cidbLimit} (illustrative limits, to be verified).</div>
          </>
        )}
      </div>
    </section>
  );
}

function TenderDrawer({ id, title, onClose }: { id: string; title: string; onClose: () => void }) {
  const tender = useQuery({ queryKey: ['tender', id], queryFn: () => api<Tender>(`/tenders/${id}`) });
  const change = useChange();
  const t = tender.data;
  return (
    <Drawer reference={title} title={t?.title ?? 'Tender'} onClose={onClose}
      footer={t && <ActionBar actions={t.actions} busy={change.isPending} onRun={(decision) => change.mutate({ path: `/tenders/${id}/actions/decide`, body: { decision }, version: t.version })} />}>
      {tender.error && <ErrorState error={tender.error} />}
      {!t && !tender.error && <Loading />}
      {t && (
        <>
          <div className="btn-row"><Pill value={t.match.verdict} /><Pill value={t.decision} />{t.addenda > 0 && <Pill value={`Addendum ${t.addenda}`} kind="warn" />}</div>
          <ChangeError error={change.error} />
          {t.decision === 'Approved for analysis' && <p><Link to={`/ready/${t.id}`}>Open the readiness assessment</Link></p>}
          <dl className="facts">
            <dt>Buyer</dt><dd>{t.buyer}</dd>
            <dt>Reference</dt><dd className="mono">{t.reference}{t.ocid && ` · ${t.ocid}`}</dd>
            <dt>Sources</dt><dd>{t.sources.join(', ')}</dd>
            <dt>Value</dt><dd>{rand(t.value)}</dd>
            <dt>Briefing</dt><dd>{t.briefing}</dd>
            <dt>Closing</dt><dd>{t.closing} ({t.status})</dd>
            <dt>CIDB</dt><dd>{t.cidbRequirement || 'not applicable'}</dd>
            <dt>Documents</dt><dd>{t.documentCount}</dd>
          </dl>
          <h3>Mandatory gates</h3>
          <div className="list">
            {t.match.gates.map((g) => (
              <div className="li" key={g.name}>
                <span className={`stripe ${g.ok ? 'good' : 'crit'}`} />
                <div className="b"><div className="t">{g.name}: {g.ok ? 'met' : 'failed'}</div><div className="s">{g.why}</div></div>
              </div>
            ))}
          </div>
          <h3>Score {t.match.score}/100 · confidence {Math.round(t.match.confidence * 100)}%</h3>
          <Bars max={30} rows={t.match.components.map((c) => ({ label: c.label, value: c.points, text: `${c.points}/${c.weight}` }))} />
          <p className="small muted">The score helps to rank; it does not determine eligibility.</p>
        </>
      )}
    </Drawer>
  );
}
