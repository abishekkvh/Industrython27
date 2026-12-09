interface MobileTimelineSectionProps {
  onOpenSchedule: () => void;
}

export function MobileTimelineSection({ onOpenSchedule }: MobileTimelineSectionProps) {
  return (
    <section className="section mobile-timeline-section" aria-labelledby="mobile-timeline-heading">
      <div className="container">
        <div className="section-header" style={{ marginBottom: '1.5rem' }}>
          <span className="section-kicker">Event Timeline</span>
          <h2 id="mobile-timeline-heading" className="section-title">
            Three rounds to Industry 2030
          </h2>
        </div>

        <ol className="mobile-editorial-timeline">
          <li className="mobile-timeline-item">
            <span className="mobile-timeline-dot" aria-hidden="true" />
            <div className="mobile-timeline-content">
              <span className="mobile-timeline-round">Round 1</span>
              <strong className="mobile-timeline-date">31-12-26</strong>
              <span className="mobile-timeline-note">Problem framing &amp; initial team alignment</span>
            </div>
          </li>

          <li className="mobile-timeline-item">
            <span className="mobile-timeline-dot is-r2" aria-hidden="true" />
            <div className="mobile-timeline-content">
              <span className="mobile-timeline-round">Round 2</span>
              <strong className="mobile-timeline-date">26-1-27</strong>
              <span className="mobile-timeline-note">Architecture review &amp; mentor checkpoint</span>
            </div>
          </li>

          <li className="mobile-timeline-item">
            <span className="mobile-timeline-dot is-r3" aria-hidden="true" />
            <div className="mobile-timeline-content">
              <span className="mobile-timeline-round">Round 3 &bull; Finale</span>
              <strong className="mobile-timeline-date">25 &amp; 26-2-2027</strong>
              <span className="mobile-timeline-note">24-hour sprint &amp; live jury demonstration</span>
            </div>
          </li>
        </ol>

        <div className="mobile-mentor-callout">
          <div className="mobile-mentor-avatar" aria-hidden="true">
            <svg width="42" height="42" viewBox="0 0 64 64" fill="none">
              <circle cx="32" cy="32" r="28" fill="#F8D44C" />
              <circle cx="32" cy="24" r="9" fill="#182644" />
              <path d="M16 50C18 39 24 35 32 35C40 35 46 39 48 50" fill="#182644" />
              <path d="M22 22C22 15 26 12 32 12C38 12 42 15 42 22" stroke="#D93D3D" strokeWidth="3.5" strokeLinecap="round" />
            </svg>
          </div>
          <div>
            <strong>Industry Mentorship</strong>
            <p>Validate constraints and architecture early with industry experts &amp; faculty.</p>
          </div>
        </div>

        <div className="mobile-timeline-links">
          <button type="button" className="btn-soft" onClick={onOpenSchedule}>
            24-Hour Event Flow &rarr;
          </button>
          <a href="#evaluation" className="btn-soft">
            100-Mark Rubric &rarr;
          </a>
        </div>
      </div>
    </section>
  );
}
