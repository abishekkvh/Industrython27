import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { EVENT_INFO } from '../config/constants';
import { useAuth } from '../context/AuthContext';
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
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to start Google sign-in. Please try again.'
      );
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-split-page">
      <aside className="auth-sky-panel">
        <Link to="/" className="brand-wordmark" aria-label="Back to MEPCO INDUSTRYTHON 2027 Home">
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

        <div className="auth-sky-content">
          <span className="hero-pill">
            {EVENT_INFO.eligibilityLabel} &bull; {EVENT_INFO.eventDateLabel}
          </span>
          <h1 className="auth-sky-title">Sign in with your college Google account.</h1>
          <p className="auth-sky-subtitle">
            One-click Google authentication exclusively for <strong>@mepcoeng.ac.in</strong> students.
            Form your 4&ndash;6 member team, choose an industry challenge, and track live invitations in-app.
          </p>

          <div className="auth-illus-card">
            <div>
              <strong>Official College Google Account Only</strong>
              <span>Personal Gmail accounts are automatically blocked at sign-in.</span>
            </div>
          </div>
        </div>

        <div style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.84)' }}>
          {EVENT_INFO.institution}
        </div>
      </aside>

      <main className="auth-form-panel">
        <div className="auth-card">
          <Link to="/" className="btn-soft" style={{ marginBottom: '0.85rem' }}>
            &larr; Back to Event Home
          </Link>

          {!isSupabaseConfigured && (
            <div className="alert-banner alert-warning" role="alert">
              <strong>Supabase not configured:</strong> Set <code>VITE_SUPABASE_URL</code> and{' '}
              <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> in <code>.env</code> to enable Google OAuth.
            </div>
          )}

          <h1>Student Sign In</h1>
          <p className="auth-card-sub">
            Choose your official <strong>@mepcoeng.ac.in</strong> Google Workspace account to continue to
            the registration portal.
          </p>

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
            <span>{submitting ? 'Redirecting to Google...' : 'Sign in with Google'}</span>
          </button>

          <div className="alert-banner alert-info" style={{ marginTop: '1.15rem', marginBottom: 0 }}>
            <strong>Note:</strong> Only 2nd-year (<code>25...</code>) and 3rd-year (<code>24...</code>){' '}
            students with a verified <code>@mepcoeng.ac.in</code> Google account are eligible.
          </div>
        </div>
      </main>
    </div>
  );
}
