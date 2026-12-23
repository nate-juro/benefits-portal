import { useState } from 'react';
import AuditTable, { ACTIONS, OUTCOMES } from '../components/AuditTable.jsx';
import { Alert, ErrorSummary, Field, Loading, LoadError, Options, PageTitle, Pagination } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { useLoad } from '../lib/useLoad.js';

export default function AuditLog() {
  const [filters, setFilters] = useState({ action: '', outcome: '', page: 1 });
  const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => v));
  const { data, error, reload } = useLoad(`/audit?${query}`);
  const [check, setCheck] = useState(null);
  const [checkError, setCheckError] = useState(null);

  if (error) return <LoadError error={error} onRetry={reload} />;
  const bind = (key) => ({
    id: key, value: filters[key], onChange: (e) => setFilters({ ...filters, [key]: e.target.value, page: 1 }),
  });
  return (
    <>
      <PageTitle>Audit log</PageTitle>
      <p>Entries cannot be edited or deleted. Each one is linked to the one before it, so tampering can be detected.</p>
      <button type="button" className="usa-button usa-button--outline"
        onClick={() => { setCheckError(null); api.get('/audit/verify').then((r) => { setCheck(r); reload(); }, setCheckError); }}>
        Check for tampering
      </button>
      <ErrorSummary error={checkError} />
      {check && (check.valid
        ? <Alert type="success">No tampering found. {check.checked} entries checked.</Alert>
        : <Alert type="error">Entry {check.brokenAtId} does not match its recorded fingerprint. The log was changed at or before that entry.</Alert>)}
      <div className="filters margin-top-4" role="group" aria-label="Filter the audit log">
        <Field label="Action" as="select" {...bind('action')}><Options values={ACTIONS} placeholder="Any action" /></Field>
        <Field label="Result" as="select" {...bind('outcome')}><Options values={OUTCOMES} placeholder="Any result" /></Field>
      </div>
      {!data ? <Loading what="audit log" /> : (
        <>
          <p role="status">{data.total} {data.total === 1 ? 'entry' : 'entries'}, newest first</p>
          {data.items.length > 0 && <AuditTable items={data.items} />}
          <Pagination {...data} label="Audit log pages" onPage={(page) => setFilters({ ...filters, page })} />
        </>
      )}
    </>
  );
}
