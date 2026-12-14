import { useState } from 'react';
import { EVAL_CRITERIA } from '../../data/problems';
import type { OfficialResource } from '../../types/database';

interface EvaluationSectionProps {
  resources: OfficialResource[];
}

export function EvaluationSection({ resources }: EvaluationSectionProps) {
  const [selectedId, setSelectedId] = useState<string>(EVAL_CRITERIA[0].id);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const activeId = hoveredId ?? selectedId;
  const activeItem = EVAL_CRITERIA.find((c) => c.id === activeId) ?? EVAL_CRITERIA[0];

  const R = 106;
  const C = 2 * Math.PI * R;
  const GAP_ARC = 31;
  const DRAWABLE = C - EVAL_CRITERIA.length * GAP_ARC;

  let offsetCursor = 0;
  const segments = EVAL_CRITERIA.map((item) => {
    const arcLen = (item.weight / 100) * DRAWABLE;
    const baseStroke = item.top ? 25 : 20;
    const dashOffset = -offsetCursor;
    offsetCursor += arcLen + GAP_ARC;
    return {
      ...item,
      arcLen,
      baseStroke,
      dashOffset,
    };
  });

  return (
    <section className="section section-tinted reveal-on-scroll" id="evaluation" aria-labelledby="eval-heading">
      <div className="container">
        <div className="section-header">
          <span className="section-kicker">04 &bull; Evaluation &amp; Templates</span>
          <h2 id="eval-heading" className="section-title">How will they evaluate you?</h2>
          <p className="section-lead">
            100 total marks judged by industry experts and academic faculty &mdash; paired with your official submission starter kit.
          </p>
        </div>

        <div className="eval-showcase-grid">
          {/* Left Card: Segmented Radial Scorecard */}
          <article className="eval-wheel-card" aria-labelledby="wheel-card-title">
            <div className="eval-card-head">
              <div>
                <span className="eval-mini-kicker">Scorecard Breakdown</span>
                <h3 id="wheel-card-title" className="eval-card-title">Your Road to 100</h3>
              </div>
              <span className="top-weight-badge">Top Pillars: 20% + 20%</span>
            </div>

            <div className="wheel-stage">
              <div className="wheel-visual-wrap">
                <svg
                  className="score-wheel-svg"
                  viewBox="0 0 280 280"
                  role="img"
                  aria-label="Segmented circular chart showing all 8 evaluation criteria summing to 100 marks"
                  onMouseLeave={() => setHoveredId(null)}
                >
                  <circle cx="140" cy="140" r={R} fill="none" stroke="#EDF3FF" strokeWidth="24" />
                  {segments.map((seg) => {
                    const isHighlighted = hoveredId !== null && hoveredId === seg.id;
                    const isDimmed = hoveredId !== null && hoveredId !== seg.id;
                    return (
                      <circle
                        key={seg.id}
                        cx="140"
                        cy="140"
                        r={R}
                        stroke={seg.color}
                        strokeWidth={isHighlighted ? seg.baseStroke + 5 : seg.baseStroke}
                        strokeDasharray={`${seg.arcLen.toFixed(2)} ${(C - seg.arcLen).toFixed(2)}`}
                        strokeDashoffset={seg.dashOffset.toFixed(2)}
                        transform="rotate(-90 140 140)"
                        className={`wheel-segment${isHighlighted ? ' is-highlighted' : ''}${isDimmed ? ' is-dimmed' : ''}`}
                        onMouseEnter={() => setHoveredId(seg.id)}
                        onClick={() => setSelectedId(seg.id)}
                      />
                    );
                  })}
                </svg>
                <div className="wheel-center-readout">
                  <strong className="wheel-center-num">
                    {hoveredId ? `${activeItem.weight}%` : '100'}
                  </strong>
                  <span className="wheel-center-label">
                    {hoveredId ? activeItem.name : 'Total Marks'}
                  </span>
                </div>
              </div>

              <div
                className="wheel-legend"
                role="list"
                aria-label="Evaluation criteria legend"
                onMouseLeave={() => setHoveredId(null)}
              >
                {EVAL_CRITERIA.map((item) => {
                  const isActive = activeId === item.id;
                  return (
                    <div key={item.id} role="listitem">
                      <button
                        type="button"
                        className={`wheel-legend-btn${item.top ? ' is-top' : ''}${isActive ? ' is-active' : ''}`}
                        aria-pressed={selectedId === item.id}
                        onMouseEnter={() => setHoveredId(item.id)}
                        onFocus={() => setHoveredId(item.id)}
                        onBlur={() => setHoveredId(null)}
                        onClick={() => setSelectedId(item.id)}
                      >
                        <span className="legend-left">
                          <span className="legend-swatch" style={{ background: item.color }} aria-hidden="true" />
                          <span className="legend-name">{item.name}</span>
                        </span>
                        <span className="legend-badges">
                          {item.top && (
                            <span className="legend-top-star" title="Top-weighted pillar" aria-label="Top-weighted pillar">
                              &#9733;
                            </span>
                          )}
                          <span className="legend-pct">{item.weight}%</span>
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="wheel-focus-box" aria-live="polite">
              <div className="focus-box-head">
                <strong>
                  {activeItem.name} &bull; {activeItem.weight}%
                </strong>
                <span className="focus-priority-tag">
                  {activeItem.top ? 'Top Priority Weight' : 'Evaluation Criterion'}
                </span>
              </div>
              <p>{activeItem.focus}</p>
            </div>
          </article>

          {/* Right Card: Presentation Starter Kit */}
          <article className="starter-kit-card" aria-labelledby="starter-kit-title">
            <div className="starter-kit-top">
              <div className="starter-kit-copy">
                <span className="eval-mini-kicker">Submission Resources</span>
                <h3 id="starter-kit-title" className="eval-card-title">Your Presentation Starter Kit</h3>
                <p className="starter-kit-lead">
                  Download the official reference guidelines and editable slide template to structure a clear, jury-ready presentation.
                </p>
              </div>

              <div className="kit-illus-stage" aria-hidden="true">
                <svg className="kit-scene-svg" viewBox="0 0 210 150" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M22 118C12 118 5 110 7 100C8 92 15 86 23 87C28 74 42 66 57 70C64 60 80 58 91 67C102 63 116 69 120 81C130 82 138 91 136 102C135 111 127 118 117 118H22Z" fill="#FFFFFF" opacity="0.88" />
                  <path d="M18 46C46 28 78 24 106 32" stroke="#60A5FA" strokeWidth="1.6" strokeDasharray="4 4" strokeLinecap="round" />
                  <path d="M126 24L104 30L113 34L126 24Z" fill="#3575E3" />
                  <path d="M126 24L113 34L116 41L120 35L126 24Z" fill="#93C5FD" />
                  <path d="M168 20L170 26L176 28L170 30L168 36L166 30L160 28L166 26L168 20Z" fill="#F6D04D" />
                  <path d="M40 24L41.5 28L45.5 29.5L41.5 31L40 35L38.5 31L34.5 29.5L38.5 28L40 24Z" fill="#93C5FD" />
                  <g transform="translate(36 38) rotate(-7)">
                    <rect x="0" y="0" width="66" height="86" rx="12" fill="#FFFFFF" stroke="#DCE7FA" strokeWidth="1.5" />
                    <path d="M44 0H54C60.6 0 66 5.4 66 12V22L44 0Z" fill="#FFE4E6" />
                    <rect x="11" y="14" width="28" height="12" rx="6" fill="#F43F5E" />
                    <text x="25" y="22.5" textAnchor="middle" fill="#FFFFFF" fontSize="7.2" fontWeight="800" fontFamily="sans-serif">PDF</text>
                    <line x1="12" y1="38" x2="52" y2="38" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
                    <line x1="12" y1="48" x2="46" y2="48" stroke="#E2E8F0" strokeWidth="3" strokeLinecap="round" />
                    <line x1="12" y1="58" x2="50" y2="58" stroke="#E2E8F0" strokeWidth="3" strokeLinecap="round" />
                    <rect x="12" y="67" width="42" height="9" rx="4.5" fill="#EFF6FF" />
                  </g>
                  <g transform="translate(94 34) rotate(6)">
                    <rect x="0" y="0" width="84" height="72" rx="13" fill="#FFFFFF" stroke="#D5E3FA" strokeWidth="1.5" />
                    <rect x="10" y="11" width="32" height="12" rx="6" fill="#F59E0B" />
                    <text x="26" y="19.5" textAnchor="middle" fill="#FFFFFF" fontSize="7" fontWeight="800" fontFamily="sans-serif">PPTX</text>
                    <rect x="10" y="30" width="30" height="28" rx="6" fill="#EFF6FF" />
                    <rect x="15" y="45" width="4" height="9" rx="1.5" fill="#60A5FA" />
                    <rect x="22" y="40" width="4" height="14" rx="1.5" fill="#3575E3" />
                    <rect x="29" y="36" width="4" height="18" rx="1.5" fill="#F6D04D" />
                    <line x1="47" y1="35" x2="73" y2="35" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
                    <line x1="47" y1="45" x2="69" y2="45" stroke="#E2E8F0" strokeWidth="3" strokeLinecap="round" />
                    <line x1="47" y1="55" x2="64" y2="55" stroke="#E2E8F0" strokeWidth="3" strokeLinecap="round" />
                  </g>
                </svg>
              </div>
            </div>

            <div className="starter-kit-resources">
              {resources.map((res) => {
                const isPdf = res.resource_key === 'guidelines_pdf';
                return (
                  <div key={res.id} className="resource-row">
                    <div className="resource-row-main">
                      <span className={`resource-file-icon ${isPdf ? 'is-pdf' : 'is-pptx'}`} aria-hidden="true">
                        {isPdf ? (
                          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                            <polyline points="14 2 14 8 20 8" />
                            <line x1="16" y1="13" x2="8" y2="13" />
                            <line x1="16" y1="17" x2="8" y2="17" />
                          </svg>
                        ) : (
                          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="2" y="3" width="20" height="14" rx="2" />
                            <line x1="8" y1="21" x2="16" y2="21" />
                            <line x1="12" y1="17" x2="12" y2="21" />
                            <path d="M7 12l3-3 3 2 4-4" />
                          </svg>
                        )}
                      </span>
                      <div className="resource-meta">
                        <div className="resource-title-line">
                          <strong>{res.title}</strong>
                          <span className="resource-ext-badge">{res.format_label}</span>
                        </div>
                        <p>{res.description}</p>
                      </div>
                    </div>
                    {res.public_url ? (
                      <a className="resource-action-btn" href={res.public_url} download={res.filename} target="_blank" rel="noreferrer">
                        Download {res.format_label.split(' ')[0]} &darr;
                      </a>
                    ) : (
                      <span className="resource-action-btn is-unavailable" aria-label={`${res.title} download coming soon`}>
                        Coming Soon
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="kit-footer-note">
              <span className="kit-note-dot" aria-hidden="true" />
              <span>
                <strong>Submission Note:</strong> PPT and PDF files are not collected on this website &mdash; these documents will be collected separately through a G-Form. Include problem framing, architecture, live prototype demo, testing results, limitations, and AI/dataset disclosures.
              </span>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
