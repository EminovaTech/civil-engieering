import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth/AuthProvider';
import { LoginPage } from './auth/LoginPage';
import { Shell } from './components/Shell';
import { ErrorState, Loading } from './components/states';
import { AdminPage } from './pages/AdminPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { CdePage } from './pages/CdePage';
import { CommercialPage } from './pages/CommercialPage';
import { DrawingsPage } from './pages/DrawingsPage';
import { ExecPage } from './pages/ExecPage';
import { HubPage } from './pages/HubPage';
import { FieldPage } from './pages/FieldPage';
import { PortalPage } from './pages/PortalPage';
import { QualityPage } from './pages/QualityPage';
import { RiskPage } from './pages/RiskPage';
import { DesignPage } from './pages/DesignPage';
import { MyWorkPage } from './pages/MyWorkPage';
import { OpportunityPage } from './pages/OpportunityPage';
import { ReadinessPage } from './pages/ReadinessPage';
import { TenderPage } from './pages/TenderPage';
import { ProjectPage } from './pages/ProjectPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { homeFor, workspacesFor } from './workspaces';

/* Spaces with their own screen. The path may carry a record id. */
const SCREENS: Record<string, { path: string; element: ReactNode }[]> = {
  pcc: [{ path: 'pcc', element: <ProjectsPage /> }, { path: 'pcc/:projectId', element: <ProjectPage /> }],
  design: [{ path: 'design/:packageId?', element: <DesignPage /> }],
  cde: [{ path: 'cde/:documentId?', element: <CdePage /> }],
  mywork: [{ path: 'mywork', element: <MyWorkPage /> }],
  exec: [{ path: 'exec', element: <ExecPage /> }],
  quality: [{ path: 'quality/:ncrId?', element: <QualityPage /> }],
  risk: [{ path: 'risk/:riskId?', element: <RiskPage /> }],
  comm: [{ path: 'comm/:changeId?', element: <CommercialPage /> }],
  tender: [{ path: 'tender/:tenderId?', element: <TenderPage /> }],
  ready: [{ path: 'ready/:tenderId?', element: <ReadinessPage /> }],
  opp: [{ path: 'opp/:opportunityId?', element: <OpportunityPage /> }],
  field: [{ path: 'field/:inspectionId?', element: <FieldPage /> }],
  portal: [{ path: 'portal', element: <PortalPage /> }],
  drawings: [{ path: 'drawings', element: <DrawingsPage /> }],
  hub: [{ path: 'hub', element: <HubPage /> }],
  admin: [{ path: 'admin', element: <AdminPage /> }],
};

export function App() {
  const { session, loading, error, signedOut, signOut } = useAuth();
  const location = useLocation();

  if (loading) return <Loading />;
  if (error && !session) return <ErrorState error={error} action={<button className="btn" onClick={signOut}>Back to sign in</button>} />;

  if (!session) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace state={signedOut ? null : { from: location.pathname }} />} />
      </Routes>
    );
  }

  const { role } = session.user;
  const home = homeFor(role);
  const allowed = workspacesFor(role);
  const from: string | undefined = location.state?.from;
  const canReturn = from && allowed.some((w) => from === `/${w.path}` || from.startsWith(`/${w.path}/`));

  return (
    <Routes>
      <Route path="/login" element={<Navigate to={canReturn ? from : home} replace />} />
      <Route element={<Shell session={session} />}>
        {allowed.flatMap((w) => (SCREENS[w.path] ?? [{ path: w.path, element: <PlaceholderPage workspace={w} /> }]).map((screen) => (
          <Route key={screen.path} path={screen.path} element={screen.element} />
        )))}
        <Route path="*" element={<Navigate to={home} replace />} />
      </Route>
    </Routes>
  );
}
