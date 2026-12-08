import { useState } from 'react';
import { FLIGHT_PLAN_STEPS } from '../../data/problems';

function StepIcon({ step }: { step: number }) {
  switch (step) {
    case 1:
      return (
        <svg className="hex-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case 2:
      return (
        <svg className="hex-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M5 3v18h2v-7h11l-2-4 2-4H7V3H5z" />
        </svg>
      );
    case 3:
      return (
        <svg className="hex-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
      );
    case 4:
      return (
        <svg className="hex-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polygon points="12 2 2 7 12 12 22 7 12 2" />
          <polyline points="2 17 12 22 22 17" />
          <polyline points="2 12 12 17 22 12" />
        </svg>
      );
    case 5:
      return (
        <svg className="hex-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="16 18 22 12 16 6" />
          <polyline points="8 6 2 12 8 18" />
        </svg>
      );
    case 6:
      return (
        <svg className="hex-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <rect x="4" y="11" width="3.5" height="8" rx="1" />
          <rect x="10.25" y="6" width="3.5" height="13" rx="1" />
          <rect x="16.5" y="9" width="3.5" height="10" rx="1" />
        </svg>
      );
    default:
      return (
        <svg className="hex-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 2l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 16.9 6.1 20l1.2-6.5L2.5 8.9 9.1 8 12 2z" />
        </svg>
      );
  }
}

export function FlightPlan() {
  const [activeStep, setActiveStep] = useState(1);
  const activeMeta = FLIGHT_PLAN_STEPS.find((s) => s.step === activeStep) ?? FLIGHT_PLAN_STEPS[0];

  return (
    <section className="section section-process-wave reveal-on-scroll" id="workflow" aria-labelledby="workflow-heading">
      <div className="container process-shell">
        <span className="process-ghost-mark" aria-hidden="true">24H</span>

        <header className="process-header">
          <div className="process-eyebrow">
            <span className="eyebrow-rule" aria-hidden="true" />
            <span>02 &bull; Hackathon Flight Plan</span>
            <span className="eyebrow-rule" aria-hidden="true" />
          </div>
          <h2 id="workflow-heading" className="process-title">
            What are you supposed to do<span className="title-dot">.</span>
          </h2>
          <p className="process-lead">
            Follow the 7-stage execution wave from team formation to final jury demonstration. Click any node to highlight a milestone.
          </p>
        </header>

        <div className="wave-serpentine">
          <svg className="wave-svg" viewBox="0 0 1200 680" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="waveStrokeSerpentine" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#1E6DE2" />
                <stop offset="50%" stopColor="#357CE8" />
                <stop offset="100%" stopColor="#1E6DE2" />
              </linearGradient>
            </defs>
            <path
              className="wave-shadow-path"
              transform="translate(0, 24)"
              d="M 0 176 C 65 202, 95 224, 150 224 C 265 224, 335 96, 450 96 C 565 96, 635 224, 750 224 C 865 224, 935 96, 1050 96 C 1135 96, 1192 165, 1192 295 C 1192 435, 1125 564, 1000 564 C 855 564, 745 436, 600 436 C 455 436, 345 564, 200 564 C 115 564, 55 530, 0 492"
            />
            <path
              className="wave-main-path"
              stroke="url(#waveStrokeSerpentine)"
              d="M 0 176 C 65 202, 95 224, 150 224 C 265 224, 335 96, 450 96 C 565 96, 635 224, 750 224 C 865 224, 935 96, 1050 96 C 1135 96, 1192 165, 1192 295 C 1192 435, 1125 564, 1000 564 C 855 564, 745 436, 600 436 C 455 436, 345 564, 200 564 C 115 564, 55 530, 0 492"
            />
            <circle cx="1192" cy="295" r="6" fill="#FFFFFF" stroke="#2275E6" strokeWidth="3" />
          </svg>

          {FLIGHT_PLAN_STEPS.map((item) => {
            const isActive = activeStep === item.step;
            const isPeak = item.positionClass.includes('is-peak');
            const copy = (
              <div className="wave-step-copy">
                <span className="wave-watermark" aria-hidden="true">{item.step}</span>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </div>
            );

            const hexBtn = (
              <button
                type="button"
                className={`wave-hex-btn${item.step === 7 ? ' hex-final' : ''}`}
                aria-pressed={isActive}
                aria-label={`Step ${item.step}: ${item.title}`}
                onClick={() => setActiveStep(item.step)}
                onMouseEnter={() => setActiveStep(item.step)}
              >
                <svg className="hex-bg" viewBox="0 0 80 88" aria-hidden="true">
                  <path
                    d="M36 3.5C38.5 2 41.5 2 44 3.5L72.5 20C75 21.5 76.5 24 76.5 27V61C76.5 64 75 66.5 72.5 68L44 84.5C41.5 86 38.5 86 36 84.5L7.5 68C5 66.5 3.5 64 3.5 61V27C3.5 24 5 21.5 7.5 20L36 3.5Z"
                    fill="#FFFFFF"
                  />
                </svg>
                <StepIcon step={item.step} />
              </button>
            );

            return (
              <article
                key={item.step}
                className={`wave-step ${item.positionClass}${isActive ? ' is-active' : ''}`}
                data-step={item.step}
              >
                {isPeak ? (
                  <>
                    {hexBtn}
                    {copy}
                  </>
                ) : (
                  <>
                    {copy}
                    {hexBtn}
                  </>
                )}
              </article>
            );
          })}
        </div>

        <div className="process-status-strip">
          <div className="process-active-pill" id="wave-status-pill" aria-live="polite">
            <span className="pill-step-tag">Step 0{activeMeta.step} / 07</span>
            <span className="pill-step-name">{activeMeta.title}</span>
          </div>
          <span className="process-domain-note">&#8599; 40% marks depend on feasibility &amp; working prototype</span>
        </div>

        <div className="mentor-banner">
          <div className="mentor-banner-icon" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2L15 8.5L22 9.2L17 14L18.5 21L12 17.5L5.5 21L7 14L2 9.2L9 8.5L12 2Z" />
            </svg>
          </div>
          <div>
            <strong>Mentorship Support:</strong> Industry mentors will guide you during development &mdash; validate your constraints and architecture early with them.
          </div>
        </div>
      </div>
    </section>
  );
}
