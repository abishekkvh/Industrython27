import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { formatStudyYear } from '../../lib/format';
import { FloatingPanel } from '../shared/FloatingPanel';
import { WorkspaceDialog } from '../portal/WorkspaceDialog';
import { NotificationBell } from './NotificationBell';

interface PortalLayoutProps {
  children: ReactNode;
}

export function PortalLayout({ children }: PortalLayoutProps) {
  const { user, profile, isAdmin, adminProfile, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const profileRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();

  useEffect(() => { setMenuOpen(false); setMobileMenuOpen(false); }, [location.pathname, location.hash]);
  useEffect(() => {
    const media=window.matchMedia('(min-width: 1024px)');
    const close=()=>{ setMobileMenuOpen(false); setMenuOpen(false); };
    media.addEventListener('change',close);
    return ()=>media.removeEventListener('change',close);
  }, []);
  const handleLogout = async () => {
    setLogoutError(null);
    try { await logout(); setMenuOpen(false); setMobileMenuOpen(false); navigate('/login'); }
    catch { setLogoutError('Unable to sign out. Please retry.'); }
  };

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `portal-nav-link${isActive ? ' is-active' : ''}`;

  const avatarUrl =
    profile?.avatar_url ||
    (user?.user_metadata?.avatar_url as string | undefined) ||
    (user?.user_metadata?.picture as string | undefined) ||
    null;

  const isFacultyCoordinator = isAdmin && !profile?.roll_number;
  const displayName =
    profile?.full_name ||
    adminProfile?.full_name ||
    (user?.user_metadata?.full_name as string | undefined) ||
    (isFacultyCoordinator ? 'Faculty Coordinator' : 'Student');

  return (
    <div className="portal-page">
      <header className="portal-topbar">
        <div className="portal-topbar-inner">
          <Link to="/" className="portal-brand-wordmark" aria-label="Mepco TechSprint Home">
            <span className="brand-icon" aria-hidden="true">
              <img src="/mepco-logo.png" alt="" className="brand-logo-img" />
            </span>
            <span>
              <span className="portal-brand-name">Mepco</span>
              <span className="portal-brand-year">TechSprint</span>
            </span>
          </Link>

          <nav className="portal-nav-pills" aria-label="Portal navigation">
            <NavLink to="/" end className={navClass}>
              Event Home
            </NavLink>
            {!isFacultyCoordinator && (
              <>
                <NavLink to="/dashboard" className={navClass}>
                  Dashboard
                </NavLink>
                <NavLink to="/team" className={navClass}>
                  My Team
                </NavLink>
              </>
            )}
            {isAdmin && (
              <NavLink to="/admin" className={navClass}>
                Admin
              </NavLink>
            )}
          </nav>

          <div className="portal-user-bar">
            {user && <NotificationBell />}

            <button type="button" className="portal-mobile-menu-button" aria-label="Open navigation menu" aria-haspopup="dialog" aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(true)}><span aria-hidden="true">☰</span> Menu</button>
            <div className="profile-menu-wrap">
              <button
                type="button"
                ref={profileRef}
                className="portal-user-chip"
                aria-label="Open profile menu"
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                onClick={() => setMenuOpen((prev) => !prev)}
              >
                {avatarUrl ? (
                  <img src={avatarUrl} alt="" className="portal-user-avatar" referrerPolicy="no-referrer" />
                ) : (
                  <span className="portal-user-initial" aria-hidden="true">
                    {displayName[0]?.toUpperCase() ?? 'S'}
                  </span>
                )}
                <span className="portal-user-chip-label">
                  {profile?.roll_number ? profile.roll_number : displayName}
                </span>
                <span aria-hidden="true" style={{ fontSize: '0.68rem', opacity: 0.85 }}>
                  ▾
                </span>
              </button>

              {menuOpen && (
                <FloatingPanel anchor={profileRef} className="profile-dropdown" role="menu" label="Profile" onClose={() => setMenuOpen(false)}>
                  <div className="profile-dropdown-head">
                    <strong>{displayName}</strong>
                    <span>{user?.email ?? ''}</span>
                    {profile?.roll_number ? (
                      <div className="profile-dropdown-meta">
                        {profile.roll_number} &bull; {profile.department_code} &bull;{' '}
                        {formatStudyYear(profile.year_of_study)}
                        {profile.section_code ? ` · Sec ${profile.section_code}` : ''}
                      </div>
                    ) : isFacultyCoordinator ? (
                      <div className="profile-dropdown-meta">
                        {[adminProfile?.designation, adminProfile?.qualification].filter(Boolean).join(' · ') ||
                          'Faculty Coordinator'}
                      </div>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    className="profile-dropdown-signout"
                    onClick={handleLogout}
                  >
                    Sign out
                  </button>
                  {logoutError && <p role="alert">{logoutError}</p>}
                </FloatingPanel>
              )}
            </div>
          </div>
        </div>
      </header>

      {mobileMenuOpen && <WorkspaceDialog title="Your Mission Control" className="portal-mobile-sheet" onClose={() => setMobileMenuOpen(false)}>
        <div className="mobile-profile-summary">
          <span className="status-badge badge-draft">
            {isFacultyCoordinator ? 'Faculty Coordinator' : 'Student profile'}
          </span>
          <strong>{displayName}</strong>
          <span>{user?.email}</span>
          {profile?.roll_number ? (
            <span>{profile.roll_number} · {profile.department_code} · Year {profile.year_of_study} · Sec {profile.section_code}</span>
          ) : isFacultyCoordinator && (adminProfile?.designation || adminProfile?.qualification) ? (
            <span>{[adminProfile.designation, adminProfile.qualification].filter(Boolean).join(' · ')}</span>
          ) : null}
        </div>
        <nav className="mobile-portal-nav" aria-label="Mobile portal navigation">
          <NavLink to="/" end className={navClass} onClick={() => setMobileMenuOpen(false)}>Event Home</NavLink>
          {!isFacultyCoordinator && (
            <>
              <NavLink to="/dashboard" className={navClass} onClick={() => setMobileMenuOpen(false)}>Dashboard</NavLink>
              <NavLink to="/team" className={navClass} onClick={() => setMobileMenuOpen(false)}>My Team</NavLink>
            </>
          )}
          {isAdmin && <NavLink to="/admin" className={navClass} onClick={() => setMobileMenuOpen(false)}>Admin</NavLink>}
        </nav>
        <button type="button" className="profile-dropdown-signout" onClick={() => void handleLogout()}>Sign out</button>
        {logoutError && <p role="alert" className="alert-banner alert-error">{logoutError}</p>}
      </WorkspaceDialog>}
      <main className="portal-main page-fade-in">{children}</main>
    </div>
  );
}
