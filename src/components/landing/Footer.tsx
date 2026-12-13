export function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-inner container">
        <div className="footer-brand">
          <span className="brand-icon" aria-hidden="true">
            <img src="/mepco-logo.png" alt="" className="brand-logo-img" />
          </span>
          <div>
            <strong>Mepco TechSprint</strong>
            <p>Mepco Schlenk Engineering College (Autonomous), Sivakasi &bull; Engineering Solutions for Industry 2030</p>
          </div>
        </div>
        <div className="footer-links">
          <a href="#overview">Overview</a>
          <a href="#workflow">Process</a>
          <a href="#domains">22 Challenges</a>
          <a href="#evaluation">Evaluation</a>
        </div>
      </div>
    </footer>
  );
}
