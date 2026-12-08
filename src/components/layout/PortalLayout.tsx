import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { FloatingPanel } from '../shared/FloatingPanel';
import { WorkspaceDialog } from '../portal/WorkspaceDialog';
import { NotificationBell } from './NotificationBell';

interface PortalLayoutProps {
  children: ReactNode;
}

export function PortalLayout({ children }: PortalLayoutProps) {
  const { user, profile, isAdmin, logout } = useAuth();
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

  const displayName = profile?.full_name || (user?.user_metadata?.full_name as string | undefined) || 'Student';

  return (
    <div className="portal-page">
      <header className="portal-topbar">
        <div className="portal-topbar-inner">
          <Link to="/" className="portal-brand-wordmark" aria-label="MEPCO INDUSTRYTHON 2027 Home">
            <span className="brand-icon" aria-hidden="true">
              <svg viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path
                  d="M14 2C15.8 7.5 20.5 12.2 26 14C20.5 15.8 15.8 20.5 14 26C12.2 20.5 7.5 15.8 2 14C7.5 12.2 12.2 7.5 14 2Z"
                  fill="currentColor"
                />
              </svg>
            </span>
            <span>
              <span className="portal-brand-name">industrython</span>
              <span className="portal-brand-year">&rsquo;27</span>
            </span>
          </Link>

          <nav className="portal-nav-pills" aria-label="Portal navigation">
            <NavLink to="/" end className={navClass}>
              Event Home
            </NavLink>
            <NavLink to="/dashboard" className={navClass}>
              Dashboard
            </NavLink>
            <NavLink to="/team" className={navClass}>
              My Team
            </NavLink>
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
                    {profile?.roll_number && (
                      <div className="profile-dropdown-meta">
                        {profile.roll_number} &bull; {profile.department_code} &bull;{' '}
                        {profile.year_of_study === 3 ? '3rd Year' : '2nd Year'}
                        {profile.section_code ? ` · Sec ${profile.section_code}` : ''}
                      </div>
                    )}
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
        <div className="mobile-profile-summary"><span className="status-badge badge-draft">Student profile</span><strong>{displayName}</strong><span>{user?.email}</span>
          {profile && <span>{profile.roll_number} · {profile.department_code} · Year {profile.year_of_study} · Sec {profile.section_code}</span>}
        </div>
        <nav className="mobile-portal-nav" aria-label="Mobile portal navigation">
          <NavLink to="/" end className={navClass} onClick={() => setMobileMenuOpen(false)}>Event Home</NavLink>
          <NavLink to="/dashboard" className={navClass} onClick={() => setMobileMenuOpen(false)}>Dashboard</NavLink>
          <NavLink to="/team" className={navClass} onClick={() => setMobileMenuOpen(false)}>My Team</NavLink>
          {isAdmin && <NavLink to="/admin" className={navClass} onClick={() => setMobileMenuOpen(false)}>Admin</NavLink>}
        </nav>
        <button type="button" className="profile-dropdown-signout" onClick={() => void handleLogout()}>Sign out</button>
        {logoutError && <p role="alert" className="alert-banner alert-error">{logoutError}</p>}
      </WorkspaceDialog>}
      <main className="portal-main page-fade-in">{children}</main>
    </div>
  );
}
