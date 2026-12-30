import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api, type Task } from '../api/client';
import { ChangeError, useChange } from '../components/actions';
import { useProject } from '../components/project';
import { Empty, ErrorState, Loading } from '../components/states';
import { WorkspaceHead } from '../components/WorkspaceHead';

export function MyWorkPage() {
  const { project } = useProject();
  const tasks = useQuery({ queryKey: ['tasks', project?.id], queryFn: () => api<Task[]>(`/me/tasks?projectId=${project!.id}`), enabled: !!project });
  const change = useChange();
  const done = tasks.data?.filter((t) => t.done).length ?? 0;

  return (
    <>
      <WorkspaceHead title="My work" subtitle={`Your queue on ${project?.name ?? 'the selected project'}, derived from the state of the records.`} />
      <ChangeError error={change.error} />
      <section className="panel">
        <div className="ph"><h3>Queue</h3>{tasks.data && <span className="small muted">{done}/{tasks.data.length} done</span>}</div>
        {tasks.error && <ErrorState error={tasks.error} />}
        {!tasks.data && !tasks.error && <Loading />}
        {tasks.data?.length === 0 && <Empty>Nothing open for you on this project.</Empty>}
        <div className="list">
          {tasks.data?.map((t) => (
            <div className="li" key={t.id}>
              <input type="checkbox" checked={t.done} aria-label={`Done: ${t.title}`} disabled={change.isPending}
                onChange={() => change.mutate({ path: `/me/tasks/${encodeURIComponent(t.id)}/done`, method: 'PUT', body: { done: !t.done } })} />
              <div className="b" style={t.done ? { opacity: 0.5, textDecoration: 'line-through' } : undefined}>
                <div className="t">{t.title}</div><div className="s">{t.detail}</div>
              </div>
              <Link className="btn sm" to={t.url}>Open</Link>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
