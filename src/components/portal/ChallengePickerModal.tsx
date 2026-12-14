import { useDialogViewport } from '../../hooks/useDialogViewport';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DOMAIN_ORDER } from '../../data/problems';
import type { ProblemDomain, ProblemStatement } from '../../types/database';
import { ProblemStatementCard } from '../landing/ProblemStatementCard';

interface ChallengePickerModalProps {
  open: boolean;
  problems: ProblemStatement[];
  selectedPsId: number | null;
  selectingPsId: number | null;
  onSelectProblem: (problem: ProblemStatement) => Promise<void>;
  onInspectProblem: (problem: ProblemStatement) => void;
  onClose: () => void;
}

export function ChallengePickerModal({
  open,
  problems,
  selectedPsId,
  selectingPsId,
  onSelectProblem,
  onInspectProblem,
  onClose,
}: ChallengePickerModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useDialogViewport(dialogRef, open);
  const [activeDomain, setActiveDomain] = useState<'all' | ProblemDomain>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open && typeof dialog.showModal === 'function') {
        dialog.showModal();
      }
    } else if (dialog.open && typeof dialog.close === 'function') {
      dialog.close();
    }
  }, [open]);

  const activeProblems = useMemo(
    () => problems.filter((p) => p.is_active !== false),
    [problems]
  );

  const domainCounts = useMemo(() => {
    const map = new Map<ProblemDomain, number>();
    activeProblems.forEach((p) => map.set(p.domain, (map.get(p.domain) ?? 0) + 1));
    return map;
  }, [activeProblems]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeProblems.filter((p) => {
      if (activeDomain !== 'all' && p.domain !== activeDomain) return false;
      if (!q) return true;
      const visibleMix = p.mix && !/suggested\s*stack/i.test(p.mix) ? p.mix : '';
      return `${p.domain} ${p.title} ${p.context} ${p.challenge} ${p.demo} ${visibleMix}`
        .toLowerCase()
        .includes(q);
    });
  }, [activeProblems, activeDomain, query]);

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog modal-dialog-picker"
      aria-labelledby="ps-picker-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="dialog-shell picker-dialog-shell">
        <div className="dialog-head">
          <div>
            <span className="ps-badge">22 Industry Challenges</span>
            <h1 id="ps-picker-title" className="dialog-title" style={{ marginTop: '0.45rem' }}>
              Choose Your Team&rsquo;s Problem Statement
            </h1>
          </div>
          <button
            type="button"
            className="dialog-close-btn"
            aria-label="Close challenge browser"
            onClick={onClose}
          >
            &times;
          </button>
        </div>

        <div className="picker-controls">
          <input
            type="search"
            aria-label="Search team challenges"
            className="field-input"
            placeholder="Search by keyword, domain, or technology..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}

          />
          <div className="domain-pills" role="group" aria-label="Filter by domain">
            <button
              type="button"
              className={`domain-pill${activeDomain === 'all' ? ' is-active' : ''}`}
              aria-pressed={activeDomain === 'all'}
              onClick={() => setActiveDomain('all')}
            >
              All ({activeProblems.length})
            </button>
            {DOMAIN_ORDER.map((domain) => (
              <button
                key={domain}
                type="button"
                className={`domain-pill${activeDomain === domain ? ' is-active' : ''}`}
                aria-pressed={activeDomain === domain}
                onClick={() => setActiveDomain(domain)}
              >
                {domain} ({domainCounts.get(domain) ?? 0})
              </button>
            ))}
          </div>
        </div>

        <div className="picker-cards-scroll">
          {filtered.length === 0 ? (
            <div className="empty-sky-state">
              <strong>No challenges match &ldquo;{query}&rdquo;</strong>
              <span>Try clearing your search or switching domains.</span>
            </div>
          ) : (
            <div className="picker-cards-grid">
              {filtered.map((problem) => (
                <ProblemStatementCard
                  key={problem.id}
                  problem={problem}
                  onInspect={onInspectProblem}
                  canSelect
                  isSelected={selectedPsId === problem.id}
                  isSelecting={selectingPsId === problem.id}
                  onSelect={async (p) => {
                    await onSelectProblem(p);
                    onClose();
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
