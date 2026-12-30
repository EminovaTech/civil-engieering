import type { Role } from './api/client';

export interface Workspace { path: string; label: string; icon: string; lot: number; group?: string }

export const WORKSPACES: Workspace[] = [
  { path: 'exec', label: 'Executive cockpit', lot: 3, group: 'Overview', icon: 'M12 20V10M18 20V4M6 20v-4' },
  { path: 'tender', label: 'Tender discovery', lot: 4, group: 'Win work', icon: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5M8 11h6M11 8v6' },
  { path: 'ready', label: 'Readiness assessment', lot: 4, icon: 'M9 3h6l1 2h3v16H5V5h3zM9 12l2 2 4-4' },
  { path: 'opp', label: 'Opportunity & proposal', lot: 4, icon: 'M3 12l4-4 4 4 5-6 5 5M3 20h18' },
  { path: 'pcc', label: 'Project control centre', lot: 2, group: 'Deliver', icon: 'M4 6h16M4 12h10M4 18h7M17 15l2 2 4-4' },
  { path: 'design', label: 'Design control', lot: 2, icon: 'M4 4h16v12H4zM8 20h8M4 10h16M10 4v6' },
  { path: 'drawings', label: 'Drawings & BOQ', lot: 6, icon: 'M4 4h16v16H4zM4 9h16M9 9v11M14 13h4M14 16h4' },
  { path: 'mywork', label: 'My work', lot: 2, icon: 'M9 11l3 3 8-8M20 12v6a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h9' },
  { path: 'quality', label: 'Quality hub', lot: 3, group: 'Assure', icon: 'M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7zM9 12l2 2 4-4' },
  { path: 'cde', label: 'CDE console', lot: 2, icon: 'M4 7a2 2 0 012-2h4l2 2h6a2 2 0 012 2v9a2 2 0 01-2 2H6a2 2 0 01-2-2zM4 11h16' },
  { path: 'field', label: 'Field app (offline)', lot: 5, icon: 'M7 2h10a2 2 0 012 2v16a2 2 0 01-2 2H7a2 2 0 01-2-2V4a2 2 0 012-2zM11 18h2' },
  { path: 'comm', label: 'Commercial control', lot: 3, group: 'Commercial & risk', icon: 'M12 2v20M17 6H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6' },
  { path: 'risk', label: 'Risk, HSE & compliance', lot: 3, icon: 'M12 3l10 18H2zM12 10v4M12 17.5v.5' },
  { path: 'hub', label: 'Communications hub', lot: 6, group: 'Platform', icon: 'M4 5h16v10H9l-5 4zM8 9h8M8 12h5' },
  { path: 'portal', label: 'External portal', lot: 5, icon: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18' },
  { path: 'admin', label: 'Administration', lot: 6, icon: 'M12 8a4 4 0 100 8 4 4 0 000-8zM4 12h2M18 12h2M12 4v2M12 18v2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4' },
];

/* Menu visibility only. Access to data is enforced by the API. */
export function workspacesFor(role: Role) {
  if (role === 'client') return WORKSPACES.filter((w) => w.path === 'portal');
  return WORKSPACES.filter((w) => w.path !== 'admin' || role === 'admin');
}

export const homeFor = (role: Role) => (role === 'client' ? '/portal' : role === 'admin' ? '/admin' : '/pcc');
