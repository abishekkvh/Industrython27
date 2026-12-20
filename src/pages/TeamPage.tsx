import { useLocation } from 'react-router-dom';
import { NoTeamWorkspace } from '../components/portal/NoTeamWorkspace';
import { FinalRegistration } from '../components/portal/FinalRegistration';
import { TeamSettings } from '../components/portal/TeamSettings';
import { useEffect, useState } from 'react';
import { ChallengeDetailModal } from '../components/landing/LandingModals';
import { PortalLayout } from '../components/layout/PortalLayout';
import { ChallengePickerModal } from '../components/portal/ChallengePickerModal';
import { InviteTeammateModal } from '../components/portal/InviteTeammateModal';
import { MissionJourney } from '../components/portal/MissionJourney';
import { EVENT_INFO, TEAM_RULES } from '../config/constants';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ALL_PROBLEMS, DOMAIN_THEME_MAP } from '../data/problems';
import { formatStudyYear, getErrorMessage, isRegistrationWindowOpen } from '../lib/format';
import { getCachedProblems, loadProblems } from '../lib/referenceCache';
import { isSupabaseConfigured } from '../lib/supabase';
import { selectTeamProblemStatement } from '../services/api';
import type { ProblemStatement } from '../types/database';

export function TeamPage() {
  const { hash } = useLocation();
  const { profile, eventSettings, team, members, refreshUserState } =
    useAuth();
  const { showSuccess, showError } = useToast();

  const [problems, setProblems] = useState<ProblemStatement[]>(() =>
    getCachedProblems(ALL_PROBLEMS)
  );
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [inspectedProblem, setInspectedProblem] = useState<ProblemStatement | null>(null);
  const [selectingPsId, setSelectingPsId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    loadProblems()
      .then((list) => {
        if (active) setProblems(list);
      })
      .catch(() => { if (active) setErrorMsg('Unable to load current problem statements. Please reload to retry.'); });
    return () => {
      active = false;
    };
  }, []);

  const activeTeamId = team?.id;
  useEffect(() => {
    if (!activeTeamId || !['#registration', '#challenge'].includes(hash)) return;
    const frame = requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({block: 'start'}));
    return () => cancelAnimationFrame(frame);
  }, [hash, activeTeamId]);

  if (!team) return <PortalLayout><NoTeamWorkspace /></PortalLayout>;

  const isLeader = Boolean(profile && team.leader_id === profile.id);
  const isDraft = team.status === 'draft';
  const regStatus = isRegistrationWindowOpen(eventSettings);
  const selectedProblem = team.selected_ps_id
    ? problems.find((p) => p.id === team.selected_ps_id) ?? null
    : null;
  const leaderMember = members.find((m) => m.student_id === team.leader_id);
  const progressPct = Math.min(100, Math.round((members.length / TEAM_RULES.maxConfirmedMembers) * 100));

  const handleSelectPs = async (problem: ProblemStatement) => {
    setErrorMsg(null);
    setSelectingPsId(problem.id);
    try {
      await selectTeamProblemStatement(team.id, problem.id);
      await refreshUserState();
      const summary = `#${String(problem.id).padStart(2, '0')} — ${problem.title}`;
      setInfoMsg(`Selected ${summary}`);
      showSuccess('Challenge Selected!', summary);
    } catch (err) {
      const message = getErrorMessage(err, 'Unable to update problem statement.');
      setErrorMsg(message);
      showError('Selection Failed', message);
    } finally {
      setSelectingPsId(null);
    }
  };


  return (
    <PortalLayout>
      {/* A. Mission Header */}
      <section className="mission-header">
        <svg className="mission-cloud-decor" viewBox="0 0 260 120" fill="none" aria-hidden="true">
          <path
            d="M20 96C8 96 0 86 2 74C4 62 15 54 27 56C35 38 55 28 75 34C88 20 112 18 128 30C148 24 170 36 174 56C190 58 202 72 198 88C194 98 184 104 172 104H20V96Z"
            fill="rgba(255,255,255,0.16)"
          />
        </svg>

        <div className="mission-header-main">
          <div className="mission-kicker-row">
            <span className="mission-code-badge">{team.team_code}</span>
            <span className={`status-badge ${isDraft ? 'badge-draft' : 'badge-registered'}`}>
              {isDraft ? 'Draft Team' : 'Officially Registered'}
            </span>
            <span className="mission-date-pill">📅 {EVENT_INFO.eventDateLabel}</span>
          </div>

          <p className="mission-tagline">Great ideas take flight.</p>
          <div className="team-title-row"><h1>{team.team_name}</h1><TeamSettings /></div>
          <p className="mission-subline">
            Led by <strong>{leaderMember?.full_name ?? 'Team Leader'}</strong>
            {leaderMember?.roll_number ? ` (${leaderMember.roll_number})` : ''} &bull;{' '}
            {isLeader ? 'You have Team Leader controls' : 'Confirmed Crew Member'}
          </p>
        </div>

        <div className="mission-progress-card">
          <div className="mission-progress-top">
            <span>Crew Readiness</span>
            <strong>
              {members.length} / {TEAM_RULES.maxConfirmedMembers}
            </strong>
          </div>
          <div className="mission-progress-track" aria-hidden="true">
            <div className="mission-progress-fill" style={{ inlineSize: `${progressPct}%` }} />
          </div>
          <span className="mission-progress-note">
            {members.length < TEAM_RULES.minConfirmedMembers
              ? `${TEAM_RULES.minConfirmedMembers - members.length} more required to register`
              : 'Minimum 4-member requirement met'}
          </span>
        </div>
      </section>

      {/* B. 4-Stage Registration Journey */}
      <MissionJourney profile={profile} team={team} members={members} />

      {errorMsg && (
        <div className="alert-banner alert-error" role="alert">
          {errorMsg}
        </div>
      )}
      {infoMsg && (
        <div className="alert-banner alert-success" role="status">
          {infoMsg}
        </div>
      )}

      {/* C. Confirmed Crew Grid (6 Slots) */}
      <section className="portal-card" style={{ marginBottom: '1.25rem' }}>
        <div className="portal-card-head">
          <div>
            <h2>Team Crew ({members.length} / {TEAM_RULES.maxConfirmedMembers} Confirmed)</h2>
            <span className="field-hint">
              Only accepted members count toward the 4&ndash;6 member requirement. Mixed-gender teams (boys &amp; girls together) are welcome; forming an interdisciplinary team is optional and subject to the selected problem statement.
            </span>
          </div>
          <div className="row-actions">
            {isLeader && isDraft && regStatus.open && members.length < TEAM_RULES.maxConfirmedMembers && (
              <button
                type="button"
                className="btn-primary-blue"
                onClick={() => setInviteModalOpen(true)}
              >
                + Invite Teammate
              </button>
            )}

          </div>
        </div>

        <div className="crew-grid">
          {members.map((m) => {
            const memberIsLeader = m.student_id === team.leader_id;
            const initials = m.full_name
              .split(/\s+/)
              .filter(Boolean)
              .slice(0, 2)
              .map((p) => p[0]?.toUpperCase() ?? '')
              .join('');

            return (
              <article
                key={m.id}
                className={`crew-card${memberIsLeader ? ' is-leader' : ''}`}
              >
                <div className="crew-card-top">
                  {m.avatar_url ? (
                    <img
                      src={m.avatar_url}
                      alt=""
                      className="crew-avatar-img"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className="crew-avatar-fallback" aria-hidden="true">
                      {initials || 'M'}
                    </span>
                  )}
                  <span className={`status-badge ${memberIsLeader ? 'badge-draft' : 'badge-pending'}`}>
                    {memberIsLeader ? '★ Leader' : 'Member'}
                  </span>
                </div>

                <strong className="crew-name">{m.full_name}</strong>
                <span className="crew-roll">{m.roll_number}</span>
                <span className="crew-meta">
                  {m.department_code} &bull; {formatStudyYear(m.year_of_study)}
                  {m.section_code ? ` · Sec ${m.section_code}` : ''}
                </span>

              </article>
            );
          })}

          {isDraft &&
            Array.from({ length: Math.max(0, TEAM_RULES.maxConfirmedMembers - members.length) }).map(
              (_, idx) => {
                const slotNum = members.length + idx + 1;
                const isRequired = slotNum <= TEAM_RULES.minConfirmedMembers;
                return (
                  <button
                    key={`empty-slot-${slotNum}`}
                    type="button"
                    className={`crew-slot-empty${isLeader ? ' is-clickable' : ''}`}
                    disabled={!isLeader || !regStatus.open}
                    onClick={() => isLeader && setInviteModalOpen(true)}
                  >
                    <span className="crew-slot-plus" aria-hidden="true">
                      {isLeader ? '+' : '○'}
                    </span>
                    <strong>Open Slot {slotNum}</strong>
                    <span className={`status-badge ${isRequired ? 'badge-draft' : 'badge-pending'}`}>
                      {isRequired ? 'Required (Min 4)' : 'Optional (Up to 6)'}
                    </span>
                    {isLeader && <span className="crew-slot-hint">Click to invite</span>}
                  </button>
                );
              }
            )}
        </div>
      </section>

      <div className="dash-grid">
        {/* E. Selected Problem Statement Card */}
        <section className="portal-card dash-col-7" id="challenge">
          <div className="portal-card-head">
            <h2>Selected Challenge</h2>
            {isLeader && isDraft && regStatus.open && (
              <button
                type="button"
                className="btn-primary-blue"
                onClick={() => setPickerOpen(true)}
              >
                {selectedProblem ? 'Change Challenge' : 'Browse 22 Challenges'}
              </button>
            )}
          </div>

          {selectedProblem ? (
            <div
              className="selected-ps-showcase"
              data-domain-theme={DOMAIN_THEME_MAP[selectedProblem.domain]}
            >
              <div className="selected-ps-head">
                <span className="ps-badge">{selectedProblem.domain}</span>
                <span className="challenge-num-badge">
                  #{String(selectedProblem.id).padStart(2, '0')}
                </span>
              </div>
              <h3>{selectedProblem.title}</h3>
              <p>{selectedProblem.context}</p>
              <div className="selected-ps-foot">
                <span>
                  <strong>Expected Demo:</strong> {selectedProblem.demo}
                </span>
                <button
                  type="button"
                  className="btn-soft"
                  onClick={() => setInspectedProblem(selectedProblem)}
                >
                  Full Brief &rarr;
                </button>
              </div>
            </div>
          ) : (
            <div className="empty-sky-state">
              <strong>No challenge selected yet</strong>
              <span>
                {isLeader
                  ? 'Click "Browse 22 Challenges" above to pick any problem statement across all 7 domains.'
                  : 'Your Team Leader will select 1 of the 22 challenges before final registration.'}
              </span>
            </div>
          )}
        </section>

        <FinalRegistration problem={selectedProblem} />

      </div>

      <InviteTeammateModal
        open={inviteModalOpen}
        teamId={team.id}
        teamName={team.team_name}
        confirmedCount={members.length}
        onInvited={refreshUserState}
        onClose={() => setInviteModalOpen(false)}
      />

      <ChallengePickerModal
        open={pickerOpen}
        problems={problems}
        selectedPsId={team.selected_ps_id}
        selectingPsId={selectingPsId}
        onSelectProblem={handleSelectPs}
        onInspectProblem={setInspectedProblem}
        onClose={() => setPickerOpen(false)}
      />

      <ChallengeDetailModal
        problem={inspectedProblem}
        onClose={() => setInspectedProblem(null)}
      />
    </PortalLayout>
  );
}
