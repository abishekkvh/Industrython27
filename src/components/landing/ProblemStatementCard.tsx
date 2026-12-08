import { useCallback, useEffect, useRef, useState } from 'react';
import { DOMAIN_THEME_MAP } from '../../data/problems';
import { formatDemoPreview } from '../../lib/format';
import type { ProblemDomain, ProblemStatement } from '../../types/database';

function DomainIcon({ domain }: { domain: ProblemDomain }) {
  switch (domain) {
    case 'Civil':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 21h18" />
          <path d="M5 21V7l7-4 7 4v14" />
          <path d="M9 21v-6h6v6" />
        </svg>
      );
    case 'Mechanical':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      );
    case 'ECE':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="4" width="16" height="16" rx="2" />
          <rect x="9" y="9" width="6" height="6" />
          <path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3" />
        </svg>
      );
    case 'EEE':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </svg>
      );
    case 'Biomedical':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
        </svg>
      );
    case 'Biotechnology':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 2v7.31" />
          <path d="M14 9.3V2" />
          <path d="M8.5 2h7" />
          <path d="M14 9.3a6.5 6.5 0 1 1-4 0" />
          <path d="M5.52 16h12.96" />
        </svg>
      );
    default:
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="16 18 22 12 16 6" />
          <polyline points="8 6 2 12 8 18" />
        </svg>
      );
  }
}

function buildCardSvgPath(w: number, h: number, nw: number, nh: number): string {
  const r = 26;
  const rt = 20;
  const re = 18;
  const rr = 22;
  const safeNw = Math.max(re + rr + 8, Math.min(nw, w - r - rt - 28));
  const xCut = w - safeNw;
  return [
    `M 0 ${r}`,
    `A ${r} ${r} 0 0 1 ${r} 0`,
    `L ${xCut - rt} 0`,
    `A ${rt} ${rt} 0 0 1 ${xCut} ${rt}`,
    `L ${xCut} ${nh - re}`,
    `A ${re} ${re} 0 0 0 ${xCut + re} ${nh}`,
    `L ${w - rr} ${nh}`,
    `A ${rr} ${rr} 0 0 1 ${w} ${nh + rr}`,
    `L ${w} ${h - r}`,
    `A ${r} ${r} 0 0 1 ${w - r} ${h}`,
    `L ${r} ${h}`,
    `A ${r} ${r} 0 0 1 0 ${h - r}`,
    'Z',
  ].join(' ');
}

interface ProblemStatementCardProps {
  problem: ProblemStatement;
  onInspect: (problem: ProblemStatement) => void;
  canSelect?: boolean;
  isSelected?: boolean;
  isSelecting?: boolean;
  onSelect?: (problem: ProblemStatement) => void;
}

export function ProblemStatementCard({
  problem,
  onInspect,
  canSelect = false,
  isSelected = false,
  isSelecting = false,
  onSelect,
}: ProblemStatementCardProps) {
  const cardRef = useRef<HTMLElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const footRef = useRef<HTMLDivElement>(null);

  const [geom, setGeom] = useState({ w: 380, h: 300, d: buildCardSvgPath(380, 300, 140, 46), footY: 230, fh: 70, reserve: 148 });

  const syncGeometry = useCallback(() => {
    const card = cardRef.current;
    const pill = pillRef.current;
    const foot = footRef.current;
    if (!card || !pill || !foot) return;

    const w = card.clientWidth;
    const h = card.clientHeight;
    if (!w || !h) return;

    const nw = Math.ceil(pill.offsetWidth) + 14;
    const nh = 46;
    const fh = Math.ceil(foot.offsetHeight);
    const d = buildCardSvgPath(w, h, nw, nh);

    setGeom({ w, h, d, footY: h - fh, fh, reserve: nw + 8 });
  }, []);

  useEffect(() => {
    syncGeometry();
    const card = cardRef.current;
    if (!card || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(syncGeometry);
    ro.observe(card);
    document.fonts?.ready?.then(syncGeometry);
    return () => ro.disconnect();
  }, [syncGeometry]);

  const meta = DOMAIN_THEME_MAP[problem.domain];
  const numStr = String(problem.id).padStart(2, '0');
  const { primary, short } = formatDemoPreview(problem.demo);

  return (
    <article
      ref={cardRef}
      className="challenge-card"
      data-theme={meta.theme}
      style={{ '--cutout-reserve': `${geom.reserve}px` } as React.CSSProperties}
    >
      <svg className="challenge-card-svg" viewBox={`0 0 ${geom.w} ${geom.h}`} aria-hidden="true">
        <defs>
          <linearGradient id={`card-base-${problem.id}`} x1="0%" y1="0%" x2="85%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor="#FBFCFF" />
            <stop offset="100%" stopColor="#F4F8FF" />
          </linearGradient>
          <radialGradient id={`card-glow-${problem.id}`} cx="14%" cy="14%" r="64%">
            <stop offset="0%" stopColor={meta.glow} />
            <stop offset="100%" stopColor="rgba(255, 255, 255, 0)" />
          </radialGradient>
          <linearGradient id={`card-rim-${problem.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(25, 55, 115, 0.13)" />
            <stop offset="50%" stopColor="rgba(25, 55, 115, 0.08)" />
            <stop offset="100%" stopColor="rgba(25, 55, 115, 0.12)" />
          </linearGradient>
          <clipPath id={`card-clip-${problem.id}`}>
            <path d={geom.d} />
          </clipPath>
        </defs>
        <path d={geom.d} fill={`url(#card-base-${problem.id})`} />
        <path className="challenge-svg-glow" d={geom.d} fill={`url(#card-glow-${problem.id})`} />
        <g clipPath={`url(#card-clip-${problem.id})`}>
          <rect x="0" y={geom.footY} width={geom.w} height={geom.fh} fill="rgba(235, 242, 255, 0.62)" />
          <line x1="0" y1={geom.footY} x2={geom.w} y2={geom.footY} stroke="rgba(25, 55, 115, 0.08)" strokeWidth="1" />
        </g>
        <path d={geom.d} fill="none" stroke={`url(#card-rim-${problem.id})`} strokeWidth="1" />
      </svg>

      <span ref={pillRef} className="challenge-cat-pill">
        <span className="cat-pill-emblem" aria-hidden="true">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
            <path d="M3 18h18v2H3v-2zm0-2l2-9 4.5 4L12 5l2.5 6L19 7l2 9H3z" />
          </svg>
        </span>
        <span>{problem.domain}</span>
      </span>

      <div className="challenge-card-main">
        <div className="challenge-shoulder">
          <span className="challenge-icon-box" aria-hidden="true">
            <DomainIcon domain={problem.domain} />
          </span>
          <div className="challenge-id-group">
            <span className="challenge-index">PS #{numStr}</span>
            <span className="challenge-verified-dot" aria-hidden="true">
              <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </span>
          </div>
        </div>

        <h3>{problem.title}</h3>
        <p className="challenge-snippet">{problem.context}</p>
      </div>

      <div ref={footRef} className="challenge-card-foot">
        <div className="challenge-demo-summary">
          <span className="demo-label">Expected Demo</span>
          <span className="challenge-demo-value" title={primary}>
            {short}
          </span>
        </div>
        <div className="challenge-card-actions">
          {canSelect && onSelect && (
            <button
              type="button"
              className={`btn-select-ps${isSelected ? ' is-selected' : ''}`}
              disabled={isSelecting || isSelected}
              onClick={() => onSelect(problem)}
            >
              {isSelected ? 'Selected' : isSelecting ? 'Saving...' : 'Select PS'}
            </button>
          )}
          <button type="button" className="btn-challenge-brief" onClick={() => onInspect(problem)}>
            Full Brief
          </button>
        </div>
      </div>
    </article>
  );
}
