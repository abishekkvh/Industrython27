export function EventOverview() {
  return (
    <section className="section reveal-on-scroll" id="overview" aria-labelledby="overview-heading">
      <div className="container">
        <div className="section-header">
          <span className="section-kicker">01 &bull; Event Overview</span>
          <h2 id="overview-heading" className="section-title">
            Everything you need for the 24-hour sprint
          </h2>
          <p className="section-lead">
            Mepco TechSprint brings together cross-departmental student teams, industry mentors, and
            academic faculty to engineer practical solutions for Industry 2030.
          </p>
        </div>

        <div className="overview-bento">
          <article className="bento-card bento-blue">
            <span className="bento-label">Theme</span>
            <h3 className="bento-value">Engineering Solutions for Industry 2030</h3>
            <p className="bento-note">
              Real-world industrial challenges evaluated by industry experts and academic faculty.
            </p>
          </article>
          <article className="bento-card">
            <span className="bento-label">Duration &amp; Output</span>
            <h3 className="bento-value">24-hour hackathon</h3>
            <p className="bento-note">
              Deliver a working prototype, application, simulation, or functional model.
            </p>
          </article>
          <article className="bento-card">
            <span className="bento-label">Team Size &amp; Mix</span>
            <h3 className="bento-value">4&ndash;6 Students</h3>
            <p className="bento-note">
              Mixed-gender teams (boys &amp; girls together) are welcome. Forming an interdisciplinary team is optional and is subject to the problem statement of selection.
            </p>
          </article>
          <article className="bento-card bento-gold">
            <span className="bento-label">AI Tools Policy</span>
            <h3 className="bento-value">Allowed (Disclose Usage)</h3>
            <p className="bento-note">
              Document every AI tool, library, and dataset used in your final submission.
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}
