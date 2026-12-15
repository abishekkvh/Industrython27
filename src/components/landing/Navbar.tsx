import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { EVENT_INFO } from '../../config/constants';

const NAV_ITEMS = [
  { href: '#overview', id: 'overview', label: 'Overview' },
  { href: '#workflow', id: 'workflow', label: 'Process' },
  { href: '#domains', id: 'domains', label: 'Challenges' },
  { href: '#evaluation', id: 'evaluation', label: 'Evaluation' },
];

export function Navbar() {
  const { user, profile, isAdmin, logout } = useAuth();
  const headerRef = useRef<HTMLElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const [isWide, setIsWide] = useState(true);
  const [activeId, setActiveId] = useState('overview');
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const header = headerRef.current;
    const inner = innerRef.current;
    const menu = menuRef.current;
    if (!header || !inner || !menu) return;

    let lastWidth = header.clientWidth;

    const syncNavbarLayout = () => {
      if (header.clientWidth < 1040) {
        setIsWide(false);
        header.classList.remove('is-wide');
        menu.setAttribute('popover', 'auto');
        return;
      }
      header.classList.add('is-wide');
      menu.removeAttribute('popover');
      const fitsInline = inner.scrollWidth <= inner.clientWidth + 2;
      if (fitsInline) {
        setIsWide(true);
      } else {
        setIsWide(false);
        header.classList.remove('is-wide');
        menu.setAttribute('popover', 'auto');
      }
    };

    syncNavbarLayout();
    const ro = new ResizeObserver(() => {
      const currentWidth = header.clientWidth;
      if (currentWidth !== lastWidth || header.classList.contains('is-wide')) {
        syncNavbarLayout();
      }
      lastWidth = currentWidth;
    });
    ro.observe(header);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const sections = NAV_ITEMS.map((item) => ({
      id: item.id,
      el: document.getElementById(item.id),
    })).filter((item): item is { id: string; el: HTMLElement } => Boolean(item.el));

    if (!sections.length || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: '-25% 0px -55% 0px', threshold: [0.1, 0.35, 0.6] }
    );
    sections.forEach(({ el }) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const dashboardPath = isAdmin
    ? '/admin'
    : user && !profile
      ? '/complete-profile'
      : '/dashboard';

  const closeMobileMenu = () => {
    if (!isWide) {
      try {
        (menuRef.current as unknown as { hidePopover?: () => void })?.hidePopover?.();
      } catch {
        // Ignore if popover API unavailable
      }
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    closeMobileMenu();
    try {
      await logout();
    } catch {
      // Ignore sign-out errors on public landing navbar
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <header ref={headerRef} className={`site-header${isWide ? ' is-wide' : ''}`} id="site-header">
      <div ref={innerRef} className="header-inner">
        <a className="brand-mark" href="#top" aria-label="Mepco TechSprint Home">
          <span className="brand-icon" aria-hidden="true">
            <img src="/mepco-logo.png" alt="" className="brand-logo-img" />
          </span>
          <span className="brand-text">
            <strong>Mepco</strong>
            <span className="brand-year">TechSprint</span>
          </span>
        </a>

        <nav className="site-nav" aria-label="Primary">
          <button
            className="menu-button"
            type="button"
            popoverTarget="site-menu"
            popoverTargetAction="toggle"
            aria-controls="site-menu"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <line x1="4" y1="7" x2="20" y2="7" />
              <line x1="4" y1="12" x2="20" y2="12" />
              <line x1="4" y1="17" x2="20" y2="17" />
            </svg>
            <span>Menu</span>
          </button>

          <ul ref={menuRef} id="site-menu" className="site-menu">
            {NAV_ITEMS.map((item) => {
              const isActive = activeId === item.id;
              return (
                <li key={item.id}>
                  <a
                    href={item.href}
                    className={`nav-pill-link${isActive ? ' is-active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => {
                      if (!isWide) {
                        try {
                          (menuRef.current as unknown as { hidePopover?: () => void })?.hidePopover?.();
                        } catch {
                          // Ignore if popover API unavailable
                        }
                      }
                    }}
                  >
                    {item.label}
                  </a>
                </li>
              );
            })}
            <li className="site-menu-mobile-auth">
              <Link
                to={user ? dashboardPath : '/login'}
                className="nav-pill-link is-auth-link"
                onClick={closeMobileMenu}
              >
                {user ? (isAdmin ? 'Admin Portal' : 'My Dashboard') : 'Student Login'}
              </Link>
              {user && (
                <button
                  type="button"
                  className="nav-pill-link is-logout-link"
                  disabled={signingOut}
                  onClick={() => void handleSignOut()}
                >
                  {signingOut ? 'Signing out…' : 'Sign out'}
                </button>
              )}
            </li>
          </ul>
        </nav>

        <div className="header-action">
          {!user && (
            <div className="header-eligibility-pill" aria-label="Student eligibility">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                <path d="M6 12v5c3 3 9 3 12 0v-5" />
              </svg>
              <span>{EVENT_INFO.eligibilityLabel}</span>
            </div>
          )}

          <Link
            to={user ? dashboardPath : '/login'}
            className={`header-auth-btn${user ? ' is-authed' : ''}`}
          >
            {user ? (isAdmin ? 'Admin Portal' : 'My Dashboard') : 'Student Login'}
          </Link>

          {user && (
            <button
              type="button"
              className="header-logout-btn"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
            >
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
