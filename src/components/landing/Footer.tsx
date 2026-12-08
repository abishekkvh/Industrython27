export function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-inner container">
        <div className="footer-brand">
          <span className="brand-icon" aria-hidden="true">
            <svg viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path
                d="M14 2C15.8 7.5 20.5 12.2 26 14C20.5 15.8 15.8 20.5 14 26C12.2 20.5 7.5 15.8 2 14C7.5 12.2 12.2 7.5 14 2Z"
                fill="currentColor"
              />
            </svg>
          </span>
          <div>
            <strong>MEPCO INDUSTRYTHON 2027</strong>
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
