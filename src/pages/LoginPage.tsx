import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AUTH_CONFIG, EVENT_INFO } from '../config/constants';
import { useAuth } from '../context/AuthContext';
import { isSupabaseConfigured } from '../lib/supabase';
import { emailSchema, normalizeEmail, otpSchema } from '../lib/validation';
import { sendCollegeOtp, verifyCollegeOtp } from '../services/api';

export function LoginPage() {
  const { user, profile, refreshUserState } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = (location.state as { from?: string } | null)?.from ?? '/dashboard';

  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [emailInput, setEmailInput] = useState('');
  const [normalizedEmail, setNormalizedEmail] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [cooldown, setCooldown] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const digitRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  if (user) {
    if (profile?.roll_number) {
      return <Navigate to={fromPath} replace />;
    }
    return <Navigate to="/complete-profile" replace />;
  }

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const parsed = emailSchema.safeParse(emailInput);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Enter a valid @mepcoeng.ac.in email.');
      return;
    }

    const cleanEmail = normalizeEmail(parsed.data);
    setSubmitting(true);
    try {
      await sendCollegeOtp(cleanEmail);
      setNormalizedEmail(cleanEmail);
      setOtpDigits(['', '', '', '', '', '']);
      setStep('otp');
      setCooldown(AUTH_CONFIG.resendCooldownSeconds);
      setInfoMsg(`A 6-digit verification code has been sent to ${cleanEmail}.`);
      window.setTimeout(() => digitRefs.current[0]?.focus(), 50);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send OTP. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const token = otpDigits.join('');
    const parsed = otpSchema.safeParse(token);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Enter all 6 digits of your OTP.');
      return;
    }

    setSubmitting(true);
    try {
      await verifyCollegeOtp(normalizedEmail, parsed.data);
      await refreshUserState();
      navigate(fromPath, { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid or expired OTP code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await sendCollegeOtp(normalizedEmail);
      setCooldown(AUTH_CONFIG.resendCooldownSeconds);
      setInfoMsg(`A fresh 6-digit code was sent to ${normalizedEmail}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to resend OTP.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDigitChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }
    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      chars.forEach((c, i) => {
        next[i] = c;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(chars.length, 5);
      digitRefs.current[focusIdx]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[index] = cleaned;
    setOtpDigits(next);
    if (index < 5) {
      digitRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      digitRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      digitRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      digitRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ['', '', '', '', '', ''];
    pasted.split('').forEach((c, i) => {
      next[i] = c;
    });
    setOtpDigits(next);
    digitRefs.current[Math.min(pasted.length, 5)]?.focus();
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
          <h1 className="auth-sky-title">Verify with your college email.</h1>
          <p className="auth-sky-subtitle">
            Passwordless 6-digit OTP sign-in exclusively for <strong>@mepcoeng.ac.in</strong> students.
            Form your 4&ndash;6 member team, choose an industry challenge, and lock in your registration.
          </p>

          <div className="auth-illus-card">
            <div>
              <strong>No Passwords Needed</strong>
              <span>Instant one-time verification code sent to your Mepco inbox.</span>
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
              <code>VITE_SUPABASE_ANON_KEY</code> in <code>.env</code> to enable live OTP sign-in.
            </div>
          )}

          {step === 'email' ? (
            <>
              <h1>Student Sign In</h1>
              <p className="auth-card-sub">
                Enter your official <strong>@mepcoeng.ac.in</strong> email address to receive a 6-digit login code.
              </p>

              {errorMsg && (
                <div className="alert-banner alert-error" role="alert">
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleSendOtp} noValidate>
                <div className="field-group">
                  <label htmlFor="login-email" className="field-label">
                    College Email Address
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    className="field-input"
                    placeholder="24cs001@mepcoeng.ac.in"
                    autoComplete="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    required
                  />
                  <span className="field-hint">
                    Only exact <code>@mepcoeng.ac.in</code> addresses are accepted.
                  </span>
                </div>

                <button
                  type="submit"
                  className="btn-primary-blue btn-full"
                  disabled={submitting || !isSupabaseConfigured}
                >
                  {submitting ? 'Sending 6-Digit Code...' : 'Send 6-Digit OTP'}
                </button>
              </form>
            </>
          ) : (
            <>
              <h1>Enter 6-Digit OTP</h1>
              <p className="auth-card-sub">
                Code sent to <strong>{normalizedEmail}</strong>. Check your Mepco inbox or spam folder.
              </p>

              {infoMsg && (
                <div className="alert-banner alert-info" role="status">
                  {infoMsg}
                </div>
              )}
              {errorMsg && (
                <div className="alert-banner alert-error" role="alert">
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleVerifyOtp} noValidate>
                <div className="otp-grid" role="group" aria-label="6-digit OTP code">
                  {otpDigits.map((digit, index) => (
                    <input
                      key={index}
                      ref={(el) => {
                        digitRefs.current[index] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      aria-label={`OTP digit ${index + 1}`}
                      className="otp-digit"
                      value={digit}
                      onChange={(e) => handleDigitChange(index, e.target.value)}
                      onKeyDown={(e) => handleDigitKeyDown(index, e)}
                      onPaste={handlePaste}
                    />
                  ))}
                </div>

                <button
                  type="submit"
                  className="btn-primary-blue btn-full"
                  disabled={submitting}
                >
                  {submitting ? 'Verifying...' : 'Verify & Continue'}
                </button>
              </form>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  marginTop: '1rem',
                }}
              >
                <button
                  type="button"
                  className="btn-soft"
                  disabled={cooldown > 0 || submitting}
                  onClick={handleResend}
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
                </button>

                <button
                  type="button"
                  className="btn-soft"
                  onClick={() => {
                    setStep('email');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                >
                  Change Email
                </button>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
