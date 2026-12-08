import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { EVENT_INFO } from '../config/constants';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../lib/format';
import { isSupabaseConfigured } from '../lib/supabase';
import { signInWithGoogle } from '../services/api';

export function LoginPage() {
  const { user, profile, authError, clearAuthError } = useAuth();
  const location = useLocation();
  const fromPath = (location.state as { from?: string } | null)?.from ?? '/dashboard';

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (user) {
    if (profile?.roll_number) {
      return <Navigate to={fromPath} replace />;
    }
    return <Navigate to="/complete-profile" replace />;
  }

  const activeError = errorMsg || authError;

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    clearAuthError();
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Unable to start Google sign-in. Please try again.'));
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-sky-shell">
      <div className="sky-grain-overlay" aria-hidden="true" />

      {/* Atmospheric Clouds & Paper Plane */}
      <div className="hero-decor" aria-hidden="true">
        <svg className="cloud cloud-left" viewBox="0 0 420 260" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M-20 42C18 18 74 28 96 68C124 54 166 64 184 94C212 92 246 112 246 144C246 176 218 202 182 204C158 228 104 236 62 218C26 238 -18 220 -20 184V42Z"
            fill="url(#authCloudGradL)"
          />
          <defs>
            <linearGradient id="authCloudGradL" x1="80" y1="30" x2="110" y2="230" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="70%" stopColor="#F2F7FF" />
              <stop offset="100%" stopColor="#C8E0FF" />
            </linearGradient>
          </defs>
        </svg>

        <svg className="cloud cloud-right" viewBox="0 0 440 280" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M460 110C418 82 362 92 332 130C298 116 254 132 240 166C200 170 168 200 176 234C182 260 218 274 262 272H460V110Z"
            fill="url(#authCloudGradR)"
          />
          <defs>
            <linearGradient id="authCloudGradR" x1="320" y1="90" x2="320" y2="270" gradientUnits="userSpaceOnUse">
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
      </div>

      <header className="auth-sky-topbar">
        <Link to="/" className="auth-brand-lg" aria-label="Back to MEPCO INDUSTRYTHON 2027 Home">
          <span className="brand-icon" aria-hidden="true">
            <svg viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path
                d="M14 2C15.8 7.5 20.5 12.2 26 14C20.5 15.8 15.8 20.5 14 26C12.2 20.5 7.5 15.8 2 14C7.5 12.2 12.2 7.5 14 2Z"
                fill="currentColor"
              />
            </svg>
          </span>
          <span>
            <span className="brand-name">industrython</span>
            <span className="brand-year">&rsquo;27</span>
          </span>
        </Link>

        <Link to="/" className="auth-back-pill">
          &larr; Event Home
        </Link>
      </header>

      <main className="auth-sky-stage">
        <div className="auth-center-card">
          <span className="auth-kicker-pill">
            {EVENT_INFO.eligibilityLabel} &bull; {EVENT_INFO.eventDateShort}
          </span>
          <h1>Welcome aboard.</h1>
          <p className="auth-center-sub">
            Sign in with your official <strong>@mepcoeng.ac.in</strong> Google account to form your team
            and join the 24-hour sprint.
          </p>

          {!isSupabaseConfigured && (
            <div className="alert-banner alert-warning" role="alert">
              Portal configuration is missing. Please check your environment settings.
            </div>
          )}

          {activeError && (
            <div className="alert-banner alert-error" role="alert">
              {activeError}
            </div>
          )}

          <button
            type="button"
            className="google-signin-btn"
            disabled={submitting || !isSupabaseConfigured}
            onClick={handleGoogleSignIn}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0 0 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.29 14.29A7.2 7.2 0 0 1 4.91 12c0-.8.14-1.57.38-2.29V6.61H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l4-3.1Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76Z"
              />
            </svg>
            <span>{submitting ? 'Opening Google...' : 'Sign in with Google'}</span>
          </button>

          <p className="auth-domain-note">
            Personal Gmail accounts are automatically declined.
          </p>
        </div>
      </main>

      <footer className="auth-sky-footer">
        {EVENT_INFO.institution}
      </footer>
    </div>
  );
}
