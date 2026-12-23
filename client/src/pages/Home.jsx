import { Link } from 'react-router';
import { PageTitle } from '../components/ui.jsx';
import { homeFor, useAuth } from '../lib/auth.jsx';
import { PROGRAMS } from '../lib/format.js';

export default function Home() {
  const { user } = useAuth();
  return (
    <>
      <PageTitle title="Home">Apply for food, medical, cash or energy assistance</PageTitle>
      <p className="usa-intro">Fill out one short form, save it as you go, and follow your application online.</p>
      <div className="actions margin-bottom-6">
        {user ? (
          <Link className="usa-button usa-button--big" to={homeFor(user)}>
            {user.role === 'caseworker' ? 'Go to cases' : 'Go to my applications'}
          </Link>
        ) : (
          <>
            <Link className="usa-button usa-button--big" to="/register">Create an account</Link>
            <Link className="usa-link" to="/sign-in">Sign in to continue an application</Link>
          </>
        )}
      </div>
      <h2>Programs</h2>
      <dl className="facts maxw-tablet">
        {Object.values(PROGRAMS).map(({ name, about }) => (
          <div key={name} className="display-contents"><dt>{name}</dt><dd>{about}</dd></div>
        ))}
      </dl>
      <h2 className="margin-top-6">What happens after you apply</h2>
      <ol className="usa-list">
        <li>A caseworker reads your application.</li>
        <li>If something is missing, they ask you for it here.</li>
        <li>A caseworker makes the decision and explains it to you. Software never decides.</li>
      </ol>
    </>
  );
}
