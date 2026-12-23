import { Link, NavLink, useNavigate } from 'react-router';
import { useAuth } from '../lib/auth.jsx';
import SessionTimeout from './SessionTimeout.jsx';

const LINKS = {
  applicant: [['/applications', 'My applications'], ['/apply', 'Apply for benefits']],
  caseworker: [['/cases', 'Cases'], ['/audit', 'Audit log']],
};

export default function Layout({ children }) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  return (
    <>
      <a className="usa-skipnav" href="#main">Skip to main content</a>
      {/* The official .gov banner is left out on purpose: this is not a government website. */}
      <aside className="demo-banner" aria-label="Demonstration notice">
        <div className="grid-container">
          <p><strong>This is a demonstration, not a government website.</strong> Do not enter real personal information.</p>
        </div>
      </aside>
      <header className="site-header">
        <div className="grid-container site-header__row">
          <div className="site-header__name"><Link to="/">Cedar Valley Benefits</Link></div>
          {user && (
            <nav aria-label="Main">
              <ul>
                {LINKS[user.role].map(([to, label]) => (
                  <li key={to}><NavLink to={to}>{label}</NavLink></li>
                ))}
              </ul>
            </nav>
          )}
          <div className="site-header__user">
            {user ? (
              <>
                <span>{user.fullName}</span>
                <button type="button" className="usa-button usa-button--unstyled"
                  onClick={async () => { await signOut(); navigate('/'); }}>Sign out</button>
              </>
            ) : <Link className="usa-link" to="/sign-in">Sign in</Link>}
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <div className="grid-container padding-top-4">{children}</div>
      </main>
      <footer className="site-footer">
        <div className="grid-container padding-y-3">
          <p className="margin-0">
            Cedar Valley is a made-up place. This portfolio project uses the U.S. Web Design System but is not
            connected to any government agency.
          </p>
        </div>
      </footer>
      {user && <SessionTimeout />}
    </>
  );
}
