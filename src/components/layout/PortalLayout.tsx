import type { ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { NotificationBell } from './NotificationBell';

interface PortalLayoutProps {
  children: ReactNode;
}

export function PortalLayout({ children }: PortalLayoutProps) {
  const { user, profile, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `portal-nav-link${isActive ? ' is-active' : ''}`;

  const avatarUrl =
    profile?.avatar_url ||
    (user?.user_metadata?.avatar_url as string | undefined) ||
    (user?.user_metadata?.picture as string | undefined) ||
    null;

  return (
    <div className="portal-page">
      <header className="portal-topbar">
        <div className="portal-topbar-inner">
          <Link to="/" className="brand-wordmark" aria-label="MEPCO INDUSTRYTHON 2027 Home">
            <span className="brand-icon" aria-hidden="true">
              <svg viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path
                  d="M14 2C15.8 7.5 20.5 12.2 26 14C20.5 15.8 15.8 20.5 14 26C12.2 20.5 7.5 15.8 2 14C7.5 12.2 12.2 7.5 14 2Z"
                  fill="currentColor"
                />
              </svg>
            </span>
            <span className="brand-text">
              <span className="brand-name">industrython</span>
              <span className="brand-year">&rsquo;27</span>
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
              Team
            </NavLink>
            <NavLink to="/register" className={navClass}>
              Register
            </NavLink>
            {isAdmin && (
              <NavLink to="/admin" className={navClass}>
                Admin
              </NavLink>
            )}
          </nav>

          <div className="portal-user-bar">
            {user && <NotificationBell />}
            <span className="portal-user-chip" title={user?.email ?? ''}>
              {avatarUrl && (
                <img src={avatarUrl} alt="" className="portal-user-avatar" referrerPolicy="no-referrer" />
              )}
              <span>
                {profile?.roll_number
                  ? `${profile.roll_number} · ${profile.full_name}`
                  : user?.email ?? 'Authenticated'}
              </span>
            </span>
            <button type="button" className="portal-logout-btn" onClick={handleLogout}>
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="portal-main">{children}</main>
    </div>
  );
}
