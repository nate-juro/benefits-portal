import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Field, Loading, LoadError, Options, PageTitle, Pagination, StatusTag } from '../components/ui.jsx';
import { formatDate, PROGRAMS, STATUSES } from '../lib/format.js';
import { useLoad } from '../lib/useLoad.js';

const programNames = Object.fromEntries(Object.entries(PROGRAMS).map(([k, v]) => [k, v.name]));
const { draft: _draft, ...caseStatuses } = STATUSES; // drafts are private to applicants

export default function CaseQueue() {
  // Filters live in the URL, so the Back button returns to the same list.
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') || '');
  const { data, error, loading, reload } = useLoad(`/cases?${params}`);
  const { data: stats } = useLoad('/cases/stats');

  const update = (changes) => {
    const next = new URLSearchParams(params);
    if (!('page' in changes)) next.delete('page');
    for (const [key, value] of Object.entries(changes)) value ? next.set(key, value) : next.delete(key);
    setParams(next, { replace: true });
  };
  const filter = (key) => ({ id: key, value: params.get(key) || '', onChange: (e) => update({ [key]: e.target.value }) });

  if (error) return <LoadError error={error} onRetry={reload} />;
  return (
    <>
      <PageTitle>Cases</PageTitle>
      <dl className="stats">
        {[['Waiting for a caseworker', 'waiting'], ['My open reviews', 'myReviews'],
          ['Waiting on applicants (mine)', 'myInfoRequests'], ['Decided, all staff', 'decided']].map(([label, key]) => (
            <div key={key}><dt>{label}</dt><dd>{stats ? stats[key] : '…'}</dd></div>
        ))}
      </dl>
      <form className="filters" role="search" aria-label="Filter cases"
        onSubmit={(e) => { e.preventDefault(); update({ q: search.trim() }); }}>
        <Field label="Status" as="select" {...filter('status')}><Options values={caseStatuses} placeholder="Any status" /></Field>
        <Field label="Program" as="select" {...filter('program')}><Options values={programNames} placeholder="Any program" /></Field>
        <Field label="Assigned to" as="select" {...filter('assigned')}>
          <Options values={{ me: 'Me', none: 'No one' }} placeholder="Anyone" />
        </Field>
        <Field label="Name or case number" id="q" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className="usa-button margin-bottom-0">Search</button>
      </form>
      <p role="status">{loading ? 'Loading cases…' : `${data.total} ${data.total === 1 ? 'case' : 'cases'}, oldest first`}</p>
      {!data ? <Loading what="cases" /> : !data.items.length ? <p>No cases match these filters.</p> : (
        <div className="table-wrap" role="region" aria-label="Cases" tabIndex={0}>
          <table className="usa-table usa-table--borderless">
            <thead><tr>
              <th scope="col">Case</th><th scope="col">Applicant</th><th scope="col">Program</th>
              <th scope="col">Status</th><th scope="col">Submitted</th><th scope="col">Assigned to</th>
            </tr></thead>
            <tbody>
              {data.items.map((c) => (
                <tr key={c.id}>
                  <th scope="row" className="nowrap"><Link className="usa-link" to={`/cases/${c.id}`}>{c.caseNumber}</Link></th>
                  <td>{c.applicantName}</td>
                  <td>{PROGRAMS[c.program].name}</td>
                  <td><StatusTag status={c.status} /></td>
                  <td className="nowrap">{formatDate(c.submittedAt)}</td>
                  <td>{c.assignedToMe ? 'Me' : c.assigneeName || 'No one'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pagination {...data} label="Case pages" onPage={(page) => update({ page: String(page) })} />}
    </>
  );
}
