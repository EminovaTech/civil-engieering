import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api, type Project, type ProjectPage } from '../api/client';
import { DataTable, type Column } from '../components/DataTable';
import { Pill } from '../components/ui';
import { WorkspaceHead } from '../components/WorkspaceHead';
import { HEALTH, rand } from '../format';

const columns: Column<Project>[] = [
  { header: 'Project', cell: (p) => <><span className="ref">{p.id}</span><br />{p.name}</> },
  { header: 'Client', cell: (p) => <>{p.client}<br /><span className="small muted">{p.sector}</span></> },
  { header: 'Gate', cell: (p) => <>G{p.gate}<br /><span className="small muted">{p.stage}</span></> },
  { header: 'Fee', cell: (p) => rand(p.fee), numeric: true },
  { header: 'Health', cell: (p) => <Pill value={HEALTH[p.health]} kind={p.health} /> },
];

export function ProjectsPage() {
  const navigate = useNavigate();
  const list = useQuery({ queryKey: ['projects', 'list'], queryFn: () => api<ProjectPage>('/projects?pageSize=100') });

  return (
    <>
      <WorkspaceHead title="Project control centre" subtitle="Portfolio register. Open a project to work its gates, burn, risks and decisions." />
      <section className="panel">
        <div className="pb tight">
          <DataTable columns={columns} rows={list.data?.items} error={list.error} rowKey={(p) => p.id} onOpen={(p) => navigate(`/pcc/${p.id}`)} empty="No projects." />
        </div>
      </section>
    </>
  );
}
