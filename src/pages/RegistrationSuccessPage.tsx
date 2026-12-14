import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { SubmissionFormNotice } from '../components/portal/SubmissionFormNotice';
import { EVENT_INFO } from '../config/constants';
import { useAuth } from '../context/AuthContext';
import { ALL_PROBLEMS } from '../data/problems';
import { downloadRegistrationConfirmation, formatISTDateTime } from '../lib/format';
import { isSupabaseConfigured } from '../lib/supabase';
import { fetchProblemStatements } from '../services/api';
import type { ProblemStatement } from '../types/database';

export function RegistrationSuccessPage() {
  const { team, members, profile } = useAuth();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [problems, setProblems] = useState<ProblemStatement[]>(isSupabaseConfigured ? [] : ALL_PROBLEMS);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    fetchProblemStatements()
      .then((list) => {
        if (active) setProblems(list);
      })
      .catch(() => { if (active) setErrorMsg('Unable to load current problem statements. Please reload to retry.'); });
    return () => {
      active = false;
    };
  }, []);

  if (!team || team.status !== 'registered') {
    return <Navigate to="/dashboard" replace />;
  }

  const selectedProblem = team.selected_ps_id
    ? problems.find((p) => p.id === team.selected_ps_id) ?? null
    : null;

  return (
    <div className="success-sky-shell">
      <div className="success-card">
        {errorMsg && <p className="alert-banner alert-error" role="alert">{errorMsg}</p>}
        <span className="status-badge badge-registered">Registration Confirmed</span>
        <h1>You&rsquo;re Officially Registered!</h1>
        <p className="field-hint" style={{ fontSize: '0.98rem' }}>
          {EVENT_INFO.title} &bull; {EVENT_INFO.institution}
        </p>

        <div className="success-team-id">{team.team_code}</div>

        <div className="success-details-grid">
          <div className="member-row">
            <div className="member-info">
              <strong>Team Name</strong>
              <span>{team.team_name}</span>
            </div>
            <div className="member-info" style={{ textAlign: 'right' }}>
              <strong>Registered At (IST)</strong>
              <span>{formatISTDateTime(team.registered_at)} IST</span>
            </div>
          </div>

          <div className="member-row">
            <div className="member-info">
              <strong>Selected Problem Statement</strong>
              <span>
                {selectedProblem
                  ? `#${String(selectedProblem.id).padStart(2, '0')} [${selectedProblem.domain}] — ${selectedProblem.title}`
                  : 'Not specified'}
              </span>
            </div>
          </div>

          <div className="portal-card" style={{ padding: '1rem 1.15rem' }}>
            <h2 style={{ fontSize: '0.96rem', marginBottom: '0.65rem' }}>
              Confirmed Roster ({members.length} Members)
            </h2>
            <div className="member-list">
              {members.map((m) => (
                <div key={m.id} className="member-row">
                  <div className="member-info">
                    <strong>
                      {m.full_name} ({m.roll_number})
                    </strong>
                    <span>
                      {m.department_code}-{m.section_code} &bull; {m.year_of_study} Year &bull;{' '}
                      {m.role.toUpperCase()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div style={{ marginTop: '1rem' }}>
          <SubmissionFormNotice
            team={team}
            members={members}
            profile={profile}
            problem={selectedProblem}
          />
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0.75rem' }}>
          <button
            type="button"
            className="cta-yellow"
            onClick={() => downloadRegistrationConfirmation(team, members, selectedProblem)}
          >
            Download Confirmation (.txt)
          </button>
          <Link to="/dashboard" className="btn-primary-blue">
            Back to Dashboard
          </Link>
          <Link to="/" className="btn-soft">
            Event Home
          </Link>
        </div>
      </div>
    </div>
  );
}
