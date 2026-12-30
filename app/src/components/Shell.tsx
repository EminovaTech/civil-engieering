import { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api, type ProjectPage, type Session } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { setOffline, useOnline } from '../offline/network';
import { workspacesFor } from '../workspaces';
import type { ProjectSelection } from './project';

type Theme = 'auto' | 'light' | 'dark';

function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('civiqms.theme') as Theme) || 'auto');
  useEffect(() => {
    if (theme === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    localStorage.setItem('civiqms.theme', theme);
  }, [theme]);
  return [theme, setTheme] as const;
}

export function Shell({ session }: { session: Session }) {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const [theme, setTheme] = useTheme();
  const { user, today } = session;
  const internal = user.role !== 'client';
  const online = useOnline();

  const projects = useQuery({ queryKey: ['projects', 'picker'], queryFn: () => api<ProjectPage>('/projects?pageSize=100&sort=id'), enabled: internal });
  const { pathname } = useLocation();
  const [chosen, setChosen] = useState(() => sessionStorage.getItem('civiqms.project'));
  const project = projects.data?.items.find((p) => p.id === chosen) ?? projects.data?.items[0];

  const select = useCallback((id: string) => { sessionStorage.setItem('civiqms.project', id); setChosen(id); }, []);
  // A project page opened from a link or a task becomes the selected project.
  const linked = /^\/pcc\/([^/]+)/.exec(pathname)?.[1];
  useEffect(() => { if (linked) select(decodeURIComponent(linked)); }, [linked, select]);

  function choose(id: string) {
    select(id);
    const [, space, record] = pathname.split('/');
    if (space === 'pcc') navigate(`/pcc/${id}`);
    else if (record) navigate(`/${space}`);
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><div className="mark">E</div><div className="hide-m"><div className="name">Eminova Technologies</div><div className="tag">Civil Engineering Platform</div></div></div>
        <div className="spacer" />
        {internal && (
          <label className="ctl">Project
            <select value={project?.id ?? ''} onChange={(e) => choose(e.target.value)}>
              {projects.data?.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        )}
        <label className="ctl hide-m">Theme
          <select value={theme} onChange={(e) => setTheme(e.target.value as Theme)}>
            <option value="auto">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
        {internal && (
          <button className="chip is-btn" aria-pressed={!online} title="Simulate losing the connection (field app)" onClick={() => setOffline(online)}>
            {online ? 'Online' : 'Offline'}
          </button>
        )}
        <span className="chip hide-m" title="Demonstration date">{today}</span>
        <div className="who"><strong>{user.name}</strong><span>{user.roleLabel}</span></div>
        <button className="chip is-btn" onClick={signOut}>Sign out</button>
      </header>
      <nav className="rail" aria-label="Workspaces">
        {workspacesFor(user.role).map((w) => (
          <div key={w.path}>
            {w.group && internal && <div className="group">{w.group}</div>}
            <NavLink to={`/${w.path}`} className="tab">
              <span className="ic"><svg viewBox="0 0 24 24"><path d={w.icon} /></svg></span>
              <span className="lbl">{w.label}</span>
            </NavLink>
          </div>
        ))}
      </nav>
      <main className="main"><Outlet context={{ project, select } satisfies ProjectSelection} /></main>
    </div>
  );
}
