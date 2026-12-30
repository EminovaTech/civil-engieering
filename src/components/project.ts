import { useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import type { Project } from '../api/client';

export interface ProjectSelection { project: Project | undefined; select: (id: string) => void }

/** The project chosen in the top bar. */
export const useProject = () => useOutletContext<ProjectSelection>();

/** A record opened from a link or a task becomes the context of the screen behind it. */
export function useFollowProject(projectId: string | undefined) {
  const { select } = useProject();
  useEffect(() => { if (projectId) select(projectId); }, [projectId, select]);
}
