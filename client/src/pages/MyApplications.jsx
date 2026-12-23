import { Link } from 'react-router';
import { Loading, LoadError, PageTitle, StatusTag } from '../components/ui.jsx';
import { formatDate, PROGRAMS } from '../lib/format.js';
import { useLoad } from '../lib/useLoad.js';

export default function MyApplications() {
  const { data, error, loading, reload } = useLoad('/applications');
  if (error) return <LoadError error={error} onRetry={reload} />;
  return (
    <>
      <PageTitle>My applications</PageTitle>
      {loading ? <Loading what="list" /> : !data.items.length ? (
        <p>You have not started an application yet.</p>
      ) : (
        <div className="table-wrap" role="region" aria-label="My applications" tabIndex={0}>
          <table className="usa-table usa-table--borderless">
            <thead><tr>
              <th scope="col">Program</th><th scope="col">Case number</th><th scope="col">Status</th>
              <th scope="col">Submitted</th>
            </tr></thead>
            <tbody>
              {data.items.map((a) => (
                <tr key={a.id}>
                  <th scope="row">
                    <Link className="usa-link" to={a.status === 'draft' ? `/applications/${a.id}/edit` : `/applications/${a.id}`}>
                      {PROGRAMS[a.program].name}
                    </Link>
                  </th>
                  <td className="nowrap">{a.caseNumber}</td>
                  <td><StatusTag status={a.status} /></td>
                  <td className="nowrap">{formatDate(a.submittedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="actions"><Link className="usa-button" to="/apply">Apply for benefits</Link></div>
    </>
  );
}
