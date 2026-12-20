import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ALL_PROBLEMS, DEFAULT_RESOURCES } from '../data/problems';
import {
  getCachedProblems,
  getCachedResources,
  loadProblems,
  loadResources,
} from '../lib/referenceCache';
import { isSupabaseConfigured } from '../lib/supabase';
import { selectTeamProblemStatement } from '../services/api';
import type { OfficialResource, ProblemStatement } from '../types/database';
import { ChallengeCatalogue } from '../components/landing/ChallengeCatalogue';
import { EvaluationSection } from '../components/landing/EvaluationSection';
import { EventOverview } from '../components/landing/EventOverview';
import { FlightPlan } from '../components/landing/FlightPlan';
import { Footer } from '../components/landing/Footer';
import { HeroSection } from '../components/landing/HeroSection';
import { ChallengeDetailModal } from '../components/landing/LandingModals';
import { MobileTimelineSection } from '../components/landing/MobileTimelineSection';

export function LandingPage() {
  const { profile, team, refreshUserState } = useAuth();
  const { showSuccess, showError } = useToast();
  const [problems, setProblems] = useState<ProblemStatement[]>(() =>
    getCachedProblems(ALL_PROBLEMS)
  );
  const [resources, setResources] = useState<OfficialResource[]>(() =>
    getCachedResources(DEFAULT_RESOURCES)
  );
  const [inspectedProblem, setInspectedProblem] = useState<ProblemStatement | null>(null);
  const [selectingPsId, setSelectingPsId] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;

    Promise.allSettled([loadProblems(), loadResources()]).then(([psRes, resRes]) => {
      if (!active) return;
      if (psRes.status === 'rejected' || resRes.status === 'rejected') {
        setToastMessage('Unable to load current event data. Please reload to retry.');
      }
      if (psRes.status === 'fulfilled') {
        setProblems(psRes.value);
      }
      if (resRes.status === 'fulfilled') {
        setResources(resRes.value);
      }
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const targets = Array.from(document.querySelectorAll('.reveal-on-scroll'));
    if (targets.length === 0) return;

    if (!('IntersectionObserver' in window)) {
      targets.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
    );

    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const canSelectProblem = Boolean(
    profile &&
      team &&
      team.leader_id === profile.id &&
      team.status === 'draft'
  );

  const handleSelectProblem = async (problem: ProblemStatement) => {
    if (!team || !canSelectProblem) return;
    setSelectingPsId(problem.id);
    setToastMessage(null);
    try {
      await selectTeamProblemStatement(team.id, problem.id);
      await refreshUserState();
      const summary = `#${String(problem.id).padStart(2, '0')} — ${problem.title} for ${team.team_name}.`;
      setToastMessage(`Selected ${summary}`);
      showSuccess('Challenge Selected!', summary);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to select problem statement.';
      setToastMessage(message);
      showError('Selection Failed', message);
    } finally {
      setSelectingPsId(null);
    }
  };

  return (
    <div className="landing-page-root">
      <HeroSection />

      <main id="main-content">
        <MobileTimelineSection />
        <EventOverview />
        <FlightPlan />

        {toastMessage && (
          <div className="container" style={{ marginTop: 18 }}>
            <div className="alert-banner alert-info" role="status">
              {toastMessage}
            </div>
          </div>
        )}

        <ChallengeCatalogue
          problems={problems}
          onInspectProblem={setInspectedProblem}
          canSelect={canSelectProblem}
          selectedPsId={team?.selected_ps_id ?? null}
          selectingPsId={selectingPsId}
          onSelectProblem={handleSelectProblem}
        />

        <EvaluationSection resources={resources} />
      </main>

      <Footer />

      <ChallengeDetailModal
        problem={inspectedProblem}
        onClose={() => setInspectedProblem(null)}
      />
    </div>
  );
}
