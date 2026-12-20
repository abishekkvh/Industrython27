import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EVENT_INFO } from '../../config/constants';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from './Navbar';

export function HeroSection() {
  const { user, profile, isAdmin, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const dashboardPath = isAdmin
    ? '/admin'
    : user && !profile
      ? '/complete-profile'
      : '/dashboard';

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
    } catch {
      // Ignore sign-out errors on landing hero
    } finally {
      setSigningOut(false);
    }
  };
  return (
    <div className="hero-sky" id="top">
      <div className="sky-grain-overlay" aria-hidden="true" />

      <Navbar />

      {/* Atmospheric Clouds & Paper Planes */}
      <div className="hero-decor" aria-hidden="true">
        <svg className="cloud cloud-left" viewBox="0 0 420 260" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M-20 42C18 18 74 28 96 68C124 54 166 64 184 94C212 92 246 112 246 144C246 176 218 202 182 204C158 228 104 236 62 218C26 238 -18 220 -20 184V42Z"
            fill="url(#cloudGradL)"
          />
          <path d="M138 196C166 184 218 192 232 214C202 224 158 222 138 196Z" fill="#E6F1FF" opacity="0.85" />
          <defs>
            <linearGradient id="cloudGradL" x1="80" y1="30" x2="110" y2="230" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="68%" stopColor="#F2F7FF" />
              <stop offset="100%" stopColor="#C8E0FF" />
            </linearGradient>
          </defs>
        </svg>

        <svg className="cloud cloud-right" viewBox="0 0 440 280" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M460 110C418 82 362 92 332 130C298 116 254 132 240 166C200 170 168 200 176 234C182 260 218 274 262 272H460V110Z"
            fill="url(#cloudGradR)"
          />
          <defs>
            <linearGradient id="cloudGradR" x1="320" y1="90" x2="320" y2="270" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="72%" stopColor="#EEF5FF" />
              <stop offset="100%" stopColor="#CDE3FF" />
            </linearGradient>
          </defs>
        </svg>

        <div className="paper-plane plane-left">
          <svg className="plane-trail" viewBox="0 0 180 90" fill="none">
            <path d="M4 84C48 76 112 46 168 12" stroke="rgba(255,255,255,0.45)" strokeWidth="1.6" strokeDasharray="4 5" strokeLinecap="round" />
          </svg>
          <svg className="plane-svg" viewBox="0 0 88 56" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M84 18L4 36L28 42L84 18Z" fill="#FFFFFF" />
            <path d="M84 18L28 42L36 53L48 44L84 18Z" fill="#D4E5FA" />
            <path d="M84 18L48 44L64 49L84 18Z" fill="#F4F9FF" />
          </svg>
        </div>

        <div className="paper-plane plane-right">
          <svg className="plane-svg plane-svg-right" viewBox="0 0 76 52" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M4 10L72 28L46 34L4 10Z" fill="#FFFFFF" />
            <path d="M4 10L46 34L39 45L28 36L4 10Z" fill="#D4E5FA" />
            <path d="M4 10L28 36L15 39L4 10Z" fill="#F2F8FF" />
          </svg>
          <svg className="plane-trail-right" viewBox="0 0 140 80" fill="none">
            <path d="M6 12C54 22 104 44 134 74" stroke="rgba(255,255,255,0.42)" strokeWidth="1.6" strokeDasharray="4 5" strokeLinecap="round" />
          </svg>
        </div>
      </div>

      {/* Hero Content Stage */}
      <div className="hero-stage">
        <div className="hero-center">
          <div className="hero-eyebrow">MEPCO SCHLENK ENGINEERING COLLEGE (AUTONOMOUS), SIVAKASI &bull; 626 005</div>
          <h1 className="hero-title">
            Engineer it.<br />
            Build Industry 2030
          </h1>
          <p className="hero-subtitle">
            <strong>Mepco TechSprint</strong> &mdash;{' '}
            <span className="hero-subtitle-desktop-extra">
              Industry Challenges. Innovative Minds. Impactful Solutions. Form an interdisciplinary team of 4&ndash;6 students and ship a working prototype in 24 hours.
            </span>
            <span className="hero-subtitle-mobile-only">
              Build a working prototype for real industrial challenges in 24 hours.
            </span>
          </p>
          <p className="hero-mobile-meta">
            {EVENT_INFO.eligibilityLabel} &bull; Teams of 4&ndash;6
          </p>
          <div className="hero-cta-row">
            <a href="#domains" className="cta-yellow">
              <span>Explore All 22 Challenges</span>
              <span className="cta-circle" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </span>
            </a>
            <Link to={user ? dashboardPath : '/login'} className="mobile-hero-login-cta">
              {user ? (isAdmin ? 'Admin Portal' : 'My Dashboard') : 'Student Login'}
            </Link>
            {user && (
              <button
                type="button"
                className="mobile-hero-logout-cta"
                disabled={signingOut}
                onClick={() => void handleSignOut()}
              >
                {signingOut ? 'Signing out…' : 'Sign out'}
              </button>
            )}
            <a href="#evaluation" className="cta-secondary">
              <span>100-Mark Rubric</span>
            </a>
          </div>

          <div className="hero-inclusive-card" role="note" aria-label="Team composition policy">
            <span className="hero-inclusive-icon" aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 36 36" fill="none">
                <circle cx="13" cy="14" r="4.2" fill="#2563EB" />
                <path d="M6.5 27.5C7 22.8 9.6 20.5 13 20.5C16.4 20.5 19 22.8 19.5 27.5" fill="#60A5FA" />
                <circle cx="23.5" cy="13.5" r="4" fill="#D97706" />
                <path d="M17.5 27.5C18 23.1 20.4 20.8 23.5 20.8C26.6 20.8 29 23.1 29.5 27.5" fill="#F6D258" />
              </svg>
            </span>
            <div className="hero-inclusive-copy">
              <span className="hero-inclusive-badge">Inclusive Teams</span>
              <strong>Mixed-gender teams (boys &amp; girls together) are welcome</strong>
            </div>
          </div>
        </div>

        <div className="hero-widgets-pair">
          <aside className="hero-date-widget" aria-label="Event Timeline: Round 1 on 31-12-26, Round 2 on 26-1-27, Round 3 on 25 and 26-2-2027">
            <div className="date-glass-frame timeline-glass-frame">
              <div className="hero-timeline-card">
                <div className="hero-timeline-header">
                  <span className="hero-timeline-spark" aria-hidden="true">✦</span>
                  <span>EVENT TIMELINE</span>
                </div>
                <ol className="hero-timeline-list">
                  <li className="hero-timeline-step is-r1">
                    <span className="timeline-node" aria-hidden="true" />
                    <div className="timeline-step-pill">
                      <span className="timeline-round-tag">Round 1</span>
                      <strong className="timeline-round-date">31-12-26</strong>
                    </div>
                  </li>
                  <li className="hero-timeline-step is-r2">
                    <span className="timeline-node" aria-hidden="true" />
                    <div className="timeline-step-pill">
                      <span className="timeline-round-tag">Round 2</span>
                      <strong className="timeline-round-date">26-1-27</strong>
                    </div>
                  </li>
                  <li className="hero-timeline-step is-r3">
                    <span className="timeline-node" aria-hidden="true" />
                    <div className="timeline-step-pill">
                      <span className="timeline-round-tag">Round 3</span>
                      <strong className="timeline-round-date">25 &amp; 26-2-2027</strong>
                    </div>
                  </li>
                </ol>
              </div>
            </div>
            <p className="date-caption">3 Rounds &bull; Save the dates!</p>
          </aside>

          <aside className="hero-mentor-widget" aria-label="Team Composition and Mentorship">
            <div className="mentor-device-frame">
              <div className="hero-team-mix-card">
                <div className="hero-team-mix-header">
                  <span className="hero-timeline-spark" aria-hidden="true">✦</span>
                  <span>TEAM POLICY</span>
                </div>
                <div className="hero-team-mix-body">
                  <div className="mentor-avatar-badge">
                    <svg width="46" height="46" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                      <circle cx="32" cy="32" r="28" fill="#EEF4FF" />
                      <circle cx="23.5" cy="24" r="6.5" fill="#2563EB" />
                      <path d="M12.5 43.5C13.5 36 17.5 32.5 23.5 32.5C29.5 32.5 33.5 36 34.5 43.5" fill="#60A5FA" />
                      <circle cx="40.5" cy="23.5" r="6.2" fill="#D97706" />
                      <path d="M30 43.5C31 36.2 34.7 32.7 40.5 32.7C46.3 32.7 50 36.2 51 43.5" fill="#F6D258" />
                    </svg>
                  </div>
                  <span className="ctrl-pill">4&ndash;6 members</span>
                  <p className="hero-team-mix-text">
                    Mixed-gender teams (boys &amp; girls together) are welcome
                  </p>
                </div>
              </div>
            </div>
            <p className="mentor-caption">Industry mentors<br />guide your build!</p>
          </aside>
        </div>

        <div className="hero-lower-grid">
          <div className="hero-tagline">
            <p>Thoughtful engineering meets real-world industry challenges</p>
          </div>

          {/* Floating Sky Rewards & Opportunities Composition */}
          <section className="rewards-sky-stage" aria-labelledby="rewards-sky-heading">
            <div className="rewards-sky-head">
              <span className="rewards-sky-kicker">Beyond the 24-Hour Sprint</span>
              <h2 id="rewards-sky-heading" className="rewards-sky-title">Build. Win. Go Beyond.</h2>
            </div>

            <div className="rewards-constellation">
              <svg className="rewards-flight-paths" viewBox="0 0 960 360" fill="none" aria-hidden="true">
                <path d="M165 92 C 255 62, 315 110, 385 136" stroke="rgba(255, 255, 255, 0.44)" strokeWidth="1.8" strokeDasharray="5 6" strokeLinecap="round" />
                <path d="M175 236 C 265 256, 325 212, 385 186" stroke="rgba(255, 255, 255, 0.38)" strokeWidth="1.8" strokeDasharray="5 6" strokeLinecap="round" />
                <path d="M795 92 C 705 62, 645 110, 575 136" stroke="rgba(255, 255, 255, 0.44)" strokeWidth="1.8" strokeDasharray="5 6" strokeLinecap="round" />
                <path d="M785 236 C 695 256, 635 212, 575 186" stroke="rgba(255, 255, 255, 0.38)" strokeWidth="1.8" strokeDasharray="5 6" strokeLinecap="round" />
                <path d="M480 232 C 480 255, 480 268, 480 285" stroke="rgba(255, 255, 255, 0.4)" strokeWidth="1.8" strokeDasharray="4 5" strokeLinecap="round" />
              </svg>

              <span className="sky-sparkle sp-1" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" /></svg>
              </span>
              <span className="sky-sparkle sp-2" aria-hidden="true">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" /></svg>
              </span>
              <span className="sky-sparkle sp-3" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" /></svg>
              </span>
              <span className="sky-sparkle sp-4" aria-hidden="true">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" /></svg>
              </span>

              <div className="rewards-wing rewards-wing-left">
                <article className="reward-chip reward-chip-awards">
                  <span className="reward-illus illus-blush" aria-hidden="true">
                    <svg width="28" height="28" viewBox="0 0 36 36" fill="none">
                      <path d="M12 5L16 14H10L7 5H12Z" fill="#FB7185" />
                      <path d="M24 5L20 14H26L29 5H24Z" fill="#F43F5E" />
                      <circle cx="18" cy="21" r="9.5" fill="#FDE047" stroke="#F59E0B" strokeWidth="1.8" />
                      <path d="M18 15.6L19.6 18.8L23.1 19.3L20.5 21.8L21.1 25.2L18 23.6L14.9 25.2L15.5 21.8L12.9 19.3L16.4 18.8L18 15.6Z" fill="#FFFBEB" />
                    </svg>
                  </span>
                  <div className="reward-copy">
                    <h3>Awards &amp; Recognition</h3>
                    <p>Possible category &amp; domain honors</p>
                  </div>
                </article>

                <article className="reward-chip reward-chip-certs">
                  <span className="reward-illus illus-sky" aria-hidden="true">
                    <svg width="28" height="28" viewBox="0 0 36 36" fill="none">
                      <rect x="6" y="7" width="24" height="17" rx="4" fill="#FFFFFF" stroke="#3B82F6" strokeWidth="1.8" />
                      <line x1="11" y1="13" x2="22" y2="13" stroke="#93C5FD" strokeWidth="2" strokeLinecap="round" />
                      <line x1="11" y1="17.5" x2="18" y2="17.5" stroke="#BFDBFE" strokeWidth="2" strokeLinecap="round" />
                      <circle cx="24" cy="21" r="4.5" fill="#FBBF24" stroke="#FFFFFF" strokeWidth="1.5" />
                      <path d="M22.2 25L21.5 30L24 28.4L26.5 30L25.8 25" fill="#3B82F6" />
                    </svg>
                  </span>
                  <div className="reward-copy">
                    <h3>Certificates</h3>
                    <p>Official participant recognition</p>
                  </div>
                </article>
              </div>

              <div className="rewards-center-stack">
                <article className="reward-hero-card">
                  <div className="reward-hero-illus" aria-hidden="true">
                    <svg width="62" height="62" viewBox="0 0 72 72" fill="none">
                      <circle cx="36" cy="36" r="32" fill="rgba(255,255,255,0.42)" />
                      <path d="M22 22H15C15 30 18.5 34 24 34" stroke="#B45309" strokeWidth="3" strokeLinecap="round" />
                      <path d="M50 22H57C57 30 53.5 34 48 34" stroke="#B45309" strokeWidth="3" strokeLinecap="round" />
                      <path d="M22 18C22 16.9 22.9 16 24 16H48C49.1 16 50 16.9 50 18V29C50 37.3 43.7 44 36 44C28.3 44 22 37.3 22 29V18Z" fill="#FFF8DC" stroke="#B45309" strokeWidth="2.4" />
                      <path d="M26 21H31V32C28 31 26 28 26 24V21Z" fill="#FDE68A" />
                      <path d="M36 22.5L37.9 26.4L42.2 27L39.1 30L39.8 34.3L36 32.3L32.2 34.3L32.9 30L29.8 27L34.1 26.4L36 22.5Z" fill="#F59E0B" />
                      <rect x="33" y="44" width="6" height="8" rx="2" fill="#D97706" />
                      <rect x="25" y="51" width="22" height="6" rx="3" fill="#B45309" />
                      <circle cx="54" cy="14" r="2.2" fill="#FFFFFF" />
                      <circle cx="17" cy="15" r="1.8" fill="#FFFFFF" />
                    </svg>
                  </div>
                  <div className="reward-hero-copy">
                    <span className="reward-hero-badge">Main Reward</span>
                    <h3>Win Exciting Cash Prizes</h3>
                    <p>Recognizing standout teams and impactful prototypes built in 24 hours</p>
                  </div>
                </article>

                <article className="reward-chip reward-chip-beyond">
                  <span className="reward-illus illus-indigo" aria-hidden="true">
                    <svg width="30" height="30" viewBox="0 0 36 36" fill="none">
                      <path d="M18 6C22.5 9.5 24 14.5 23.2 21H12.8C12 14.5 13.5 9.5 18 6Z" fill="#6366F1" />
                      <circle cx="18" cy="14.5" r="2.6" fill="#E0E7FF" />
                      <path d="M12.8 18L9.5 21.5L13 22.5" fill="#A5B4FC" />
                      <path d="M23.2 18L26.5 21.5L23 22.5" fill="#A5B4FC" />
                      <path d="M16 22.5C16 25.5 18 28.5 18 28.5C18 28.5 20 25.5 20 22.5" fill="#FBBF24" />
                      <path d="M27.5 11.5C29.5 11.5 31 10 31 8C29 8 27.5 9.5 27.5 11.5Z" fill="#34D399" />
                    </svg>
                  </span>
                  <div className="reward-copy">
                    <h3>Further Project Development &amp; Commercialization</h3>
                    <p>Selected concepts may advance to pilots, incubation, or venture pathways</p>
                  </div>
                </article>
              </div>

              <div className="rewards-wing rewards-wing-right">
                <article className="reward-chip reward-chip-mentor">
                  <span className="reward-illus illus-mint" aria-hidden="true">
                    <svg width="28" height="28" viewBox="0 0 36 36" fill="none">
                      <path d="M18 7C13 7 9.5 10.6 9.5 15.2C9.5 18.2 11.2 20.6 13.2 22.3C13.9 22.9 14.3 23.7 14.4 24.6H21.6C21.7 23.7 22.1 22.9 22.8 22.3C24.8 20.6 26.5 18.2 26.5 15.2C26.5 10.6 23 7 18 7Z" fill="#FDE047" stroke="#059669" strokeWidth="1.7" />
                      <rect x="14.5" y="25" width="7" height="3" rx="1.5" fill="#6EE7B7" stroke="#059669" strokeWidth="1.4" />
                      <line x1="16" y1="30" x2="20" y2="30" stroke="#059669" strokeWidth="2" strokeLinecap="round" />
                      <path d="M16 15.5C16 14 17 13 18 13" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                  </span>
                  <div className="reward-copy">
                    <h3>Industry Mentorship</h3>
                    <p>Live checkpoints &amp; follow-on reviews</p>
                  </div>
                </article>

                <article className="reward-chip reward-chip-intern">
                  <span className="reward-illus illus-peach" aria-hidden="true">
                    <svg width="28" height="28" viewBox="0 0 36 36" fill="none">
                      <path d="M14 11V9.5C14 8.4 14.9 7.5 16 7.5H20C21.1 7.5 22 8.4 22 9.5V11" stroke="#EA580C" strokeWidth="1.8" />
                      <rect x="7" y="11" width="22" height="16.5" rx="4.5" fill="#FDBA74" stroke="#EA580C" strokeWidth="1.7" />
                      <path d="M7 17.5C12 20 24 20 29 17.5" stroke="#EA580C" strokeWidth="1.6" />
                      <rect x="16" y="16.5" width="4" height="3.5" rx="1.2" fill="#FFF7ED" stroke="#EA580C" strokeWidth="1.3" />
                    </svg>
                  </span>
                  <div className="reward-copy">
                    <h3>Internship Opportunities</h3>
                    <p>Discussions for standout performers</p>
                  </div>
                </article>
              </div>
            </div>
          </section>

          <div className="hero-accolade">
            <div className="accolade-orb" aria-hidden="true">
              <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
                <circle cx="32" cy="32" r="24" fill="#E0433E" />
                <path d="M12 22C22 17 42 17 52 22" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
                <path d="M8 32C20 26 44 26 56 32" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
                <path d="M12 42C22 37 42 37 52 42" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
                <path d="M22 10C17 22 17 42 22 54" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.85" />
                <path d="M42 10C47 22 47 42 42 54" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.85" />
              </svg>
            </div>
            <div className="accolade-year">2027</div>
            <div className="accolade-label">22 Statements &bull; 7 Domains</div>
          </div>
        </div>
      </div>

      {/* Bottom Cloud Bank Transition */}
      <div className="cloud-horizon" aria-hidden="true">
        <svg viewBox="0 0 1440 160" preserveAspectRatio="none" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M0 95C65 48 155 48 215 92C275 38 380 42 440 94C510 52 605 56 675 96C745 34 865 36 935 94C1005 46 1110 48 1175 95C1245 45 1365 44 1440 90V160H0V95Z" fill="rgba(255,255,255,0.58)" />
          <path d="M0 116C85 74 190 78 265 118C340 72 455 76 530 116C610 68 725 74 805 118C890 66 1010 72 1090 118C1170 76 1295 72 1440 114V160H0V116Z" fill="#F6F9FF" />
        </svg>
      </div>
    </div>
  );
}
