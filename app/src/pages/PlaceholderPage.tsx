import { WorkspaceHead } from '../components/WorkspaceHead';
import { Empty } from '../components/states';
import type { Workspace } from '../workspaces';

export function PlaceholderPage({ workspace }: { workspace: Workspace }) {
  return (
    <>
      <WorkspaceHead title={workspace.label} subtitle={`Planned in lot ${workspace.lot}.`} />
      <section className="panel"><Empty>Not built yet.</Empty></section>
    </>
  );
}
