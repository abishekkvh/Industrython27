import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { PortalLayout } from '../layout/PortalLayout';

function LoadingShell() {
  return (
    <div className="portal-page">
      <main className="portal-main">
        <div className="portal-card" style={{ maxWidth: 480, marginInline: 'auto', textAlign: 'center' }}>
          <h2>Loading your session...</h2>
          <p className="field-hint">Verifying college authentication and team status.</p>
        </div>
      </main>
    </div>
  );
}

function WorkspaceError() {
  const { stateError, refreshUserState, logout } = useAuth();
  return <div className="portal-page"><main className="portal-main"><div className="portal-card" role="alert">
    <h2>Workspace unavailable</h2><p>{stateError}</p>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
      <button className="cta-yellow" onClick={() => void refreshUserState().catch(() => {})}>Retry loading</button>
      <button type="button" className="btn-soft" onClick={() => void logout().catch(() => {})}>Sign in again</button>
    </div>
  </div></main></div>;
}

export function ProtectedStudentRoute() {
  const { loading, stateError, user, profile, logout } = useAuth();
  const location = useLocation();

  if (loading) return <LoadingShell />;
  if (stateError) return <WorkspaceError />;

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (profile?.is_suspended) {
    return (
      <PortalLayout>
        <div className="portal-card" style={{ maxWidth: 560, marginInline: 'auto' }}>
          <span className="status-badge badge-rejected">Account Suspended</span>
          <h2 style={{ marginTop: '0.8rem' }}>Access Restricted</h2>
          <p className="field-hint" style={{ fontSize: '0.92rem', marginTop: '0.5rem' }}>
            Your hackathon portal account has been suspended by an administrator. Please contact the
            Mepco TechSprint organizing committee for assistance.
          </p>
          <div style={{ marginTop: '1.25rem' }}>
            <button type="button" className="btn-soft" onClick={() => void logout()}>
              Sign out
            </button>
          </div>
        </div>
      </PortalLayout>
    );
  }

  return <Outlet />;
}

export function ProfileCompletedRoute() {
  const { loading, stateError, user, profile, isAdmin } = useAuth();

  if (loading) return <LoadingShell />;
  if (stateError) return <WorkspaceError />;
  if (!user) return <Navigate to="/login" replace />;

  if (!profile?.roll_number) {
    if (isAdmin) return <Navigate to="/admin" replace />;
    return <Navigate to="/complete-profile" replace />;
  }

  return <Outlet />;
}

export function ProtectedAdminRoute() {
  const { loading, stateError, user, isAdmin } = useAuth();
  const location = useLocation();

  if (loading) return <LoadingShell />;
  if (stateError) return <WorkspaceError />;

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (!isAdmin) {
    return (
      <PortalLayout>
        <div className="portal-card" style={{ maxWidth: 560, marginInline: 'auto' }}>
          <span className="status-badge badge-rejected">Unauthorized</span>
          <h2 style={{ marginTop: '0.8rem' }}>Admin Access Required</h2>
          <p className="field-hint" style={{ fontSize: '0.92rem', marginTop: '0.5rem' }}>
            Only authorized Mepco TechSprint coordinators with an active admin role can access this console.
          </p>
          <div style={{ marginTop: '1.25rem', display: 'flex', gap: '0.75rem' }}>
            <Link to="/dashboard" className="btn-primary-blue">
              Go to Student Dashboard
            </Link>
            <Link to="/" className="btn-soft">
              Back to Event Home
            </Link>
          </div>
        </div>
      </PortalLayout>
    );
  }

  return <Outlet />;
}
