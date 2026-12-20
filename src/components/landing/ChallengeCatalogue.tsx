import { useMemo, useState } from 'react';
import { DOMAIN_ORDER } from '../../data/problems';
import type { ProblemDomain, ProblemStatement } from '../../types/database';
import { ProblemStatementCard } from './ProblemStatementCard';

interface ChallengeCatalogueProps {
  problems: ProblemStatement[];
  onInspectProblem: (problem: ProblemStatement) => void;
  canSelect?: boolean;
  selectedPsId?: number | null;
  selectingPsId?: number | null;
  onSelectProblem?: (problem: ProblemStatement) => void;
}

export function ChallengeCatalogue({
  problems,
  onInspectProblem,
  canSelect = false,
  selectedPsId = null,
  selectingPsId = null,
  onSelectProblem,
}: ChallengeCatalogueProps) {
  const [activeDomain, setActiveDomain] = useState<'all' | ProblemDomain>('all');
  const [query, setQuery] = useState('');

  const activeProblems = useMemo(
    () =>
      problems
        .filter((p) => p.is_active !== false)
        .map((p) => {
          const visibleMix = p.mix && !/suggested\s*stack/i.test(p.mix) ? p.mix : '';
          return {
            problem: p,
            haystack: `${p.id} #${String(p.id).padStart(2, '0')} ${p.domain} ${p.title} ${p.context} ${p.challenge} ${p.demo} ${visibleMix}`.toLowerCase(),
          };
        }),
    [problems]
  );

  const domainCounts = useMemo(() => {
    const map = new Map<ProblemDomain, number>();
    activeProblems.forEach(({ problem: p }) => map.set(p.domain, (map.get(p.domain) ?? 0) + 1));
    return map;
  }, [activeProblems]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeProblems
      .filter(({ problem: p, haystack }) => {
        if (activeDomain !== 'all' && p.domain !== activeDomain) return false;
        if (!q) return true;
        return haystack.includes(q);
      })
      .map(({ problem }) => problem);
  }, [activeProblems, activeDomain, query]);

  return (
    <section className="section reveal-on-scroll" id="domains" aria-labelledby="domains-heading">
      <div className="container">
        <div className="section-header-row">
          <div>
            <span className="section-kicker">03 &bull; Challenge Catalogue</span>
            <h2 id="domains-heading" className="section-title">
              All {activeProblems.length} industry problem statements
            </h2>
            <p className="section-lead">
              Browse every challenge across all 7 engineering departments. Click any card to inspect its Industry Context, Team Challenge, and Expected Demonstration.
            </p>
          </div>
          <div className="domain-filter-wrap">
            <label htmlFor="domain-search" className="sr-only">
              Search all 22 problem statements
            </label>
            <input
              id="domain-search"
              className="search-input"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search 22 challenges (e.g. water, RAG, battery)..."
            />
          </div>
        </div>

        <div className="catalogue-team-note" role="note">
          <span className="catalogue-team-note-badge">Team Composition</span>
          <p>
            Mixed-gender teams (boys &amp; girls together) are welcome. Forming an interdisciplinary team is optional and is subject to the problem statement of selection.
          </p>
        </div>

        <div className="catalogue-controls">
          <div className="domain-pills" role="group" aria-label="Filter problem statements by domain">
            <button
              type="button"
              className={`domain-pill-btn${activeDomain === 'all' ? ' is-active' : ''}`}
              aria-pressed={activeDomain === 'all'}
              onClick={() => setActiveDomain('all')}
            >
              All Domains <span className="pill-num">{activeProblems.length}</span>
            </button>
            {DOMAIN_ORDER.map((domain) => (
              <button
                key={domain}
                type="button"
                className={`domain-pill-btn${activeDomain === domain ? ' is-active' : ''}`}
                aria-pressed={activeDomain === domain}
                onClick={() => setActiveDomain(domain)}
              >
                {domain} <span className="pill-num">{domainCounts.get(domain) ?? 0}</span>
              </button>
            ))}
          </div>
          <span className="catalogue-count" aria-live="polite">
            Showing {filtered.length} of {activeProblems.length} statements
          </span>
        </div>

        {filtered.length > 0 ? (
          <div className="ps-catalogue-grid" id="ps-catalogue-grid">
            {filtered.map((problem) => (
              <ProblemStatementCard
                key={problem.id}
                problem={problem}
                onInspect={onInspectProblem}
                canSelect={canSelect}
                isSelected={selectedPsId === problem.id}
                isSelecting={selectingPsId === problem.id}
                onSelect={onSelectProblem}
              />
            ))}
          </div>
        ) : (
          <p className="catalogue-empty">
            No matching problem statements found. Try clearing your search or selecting &ldquo;All Domains&rdquo;.
          </p>
        )}
      </div>
    </section>
  );
}
