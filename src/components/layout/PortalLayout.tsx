import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { NotificationBell } from './NotificationBell';

interface PortalLayoutProps {
  children: ReactNode;
}

export function PortalLayout({ children }: PortalLayoutProps) {
  const { user, profile, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const handleLogout = async () => {
    setMenuOpen(false);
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

            <div className="profile-menu-wrap" ref={profileRef}>
              <button
                type="button"
                className="portal-user-chip"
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
                <div className="profile-dropdown" role="menu">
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
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="portal-main page-fade-in">{children}</main>
    </div>
  );
}
