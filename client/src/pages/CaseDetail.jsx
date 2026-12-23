import { useState } from 'react';
import { useParams } from 'react-router';
import AiSummary from '../components/AiSummary.jsx';
import ApplicationFacts from '../components/ApplicationFacts.jsx';
import AuditTable from '../components/AuditTable.jsx';
import History from '../components/History.jsx';
import { Alert, ErrorSummary, Facts, Field, Loading, LoadError, Options, PageTitle, StatusTag } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { formatDateTime, formatMoney, PROGRAMS } from '../lib/format.js';
import { useLoad } from '../lib/useLoad.js';

const SCREENING = {
  within_limit: 'Within the demo limit', over_limit: 'Over the demo limit', incomplete: 'Not enough information',
};
const DECISIONS = { info_requested: 'Ask for more information', approved: 'Approve', denied: 'Deny' };

function Decision({ onSubmit }) {
  const [status, setStatus] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const fields = {
      ...(!status && { decision: 'Select a next step.' }),
      ...(message.trim().length < 5 && { 'decision-message': 'Enter a message of at least 5 characters.' }),
    };
    if (Object.keys(fields).length) return setError({ fields });
    setBusy(true);
    try { return await onSubmit({ status, message }); } catch (err) { setBusy(false); return setError(err); }
  }

  return (
    <section className="panel" aria-labelledby="decision-heading">
      <h2 id="decision-heading">Next step</h2>
      <ErrorSummary error={error} fieldIds={{ message: 'decision-message', status: 'decision' }} />
      <form onSubmit={submit} noValidate>
        <Field id="decision" label="What should happen now?" as="select" value={status} error={error?.fields?.decision}
          onChange={(e) => setStatus(e.target.value)}><Options values={DECISIONS} /></Field>
        <Field id="decision-message" label="Message to the applicant" as="textarea" rows={5} className="height-auto"
          hint="They will see this. Explain the reason in plain language." value={message}
          error={error?.fields?.['decision-message']} onChange={(e) => setMessage(e.target.value)} />
        <button className="usa-button margin-top-3" disabled={busy}>Send and update case</button>
        {['approved', 'denied'].includes(status) && <p className="muted">This decision is final and cannot be changed here.</p>}
      </form>
    </section>
  );
}

function RevealSsn({ caseId, onReveal, onAudit }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);

  async function submit(e) {
    e.preventDefault();
    try {
      onReveal((await api.post(`/cases/${caseId}/reveal-ssn`, { reason })).ssn);
      onAudit();
    } catch (err) { setError(err); }
  }
  if (!open) {
    return <button type="button" className="usa-button usa-button--unstyled" onClick={() => setOpen(true)}>Show full SSN…</button>;
  }
  return (
    <form className="panel" onSubmit={submit} noValidate>
      <ErrorSummary error={error} fieldIds={{ reason: 'ssn-reason' }} />
      <Field id="ssn-reason" label="Why do you need the full SSN?" hint="Your name and reason go in the audit log."
        value={reason} error={error?.fields?.reason} onChange={(e) => setReason(e.target.value)} />
      <div className="actions">
        <button className="usa-button">Show SSN</button>
        <button type="button" className="usa-button usa-button--unstyled" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}

function Notes({ notes, canWrite, onAdd }) {
  const [body, setBody] = useState('');
  const [error, setError] = useState(null);
  async function submit(e) {
    e.preventDefault();
    try { await onAdd({ body }); setBody(''); setError(null); } catch (err) { setError(err); }
  }
  return (
    <section aria-labelledby="notes-heading">
      <h2 id="notes-heading">Internal notes</h2>
      <p className="muted">Applicants cannot see these.</p>
      {!notes.length && <p>No notes yet.</p>}
      {notes.map((n) => (
        <div key={n.id} className="margin-bottom-3">
          <p className="prewrap margin-bottom-05">{n.body}</p>
          <p className="muted margin-0">{n.authorName}, {formatDateTime(n.createdAt)}</p>
        </div>
      ))}
      {canWrite && (
        <form onSubmit={submit} noValidate>
          <Field id="note-body" label="Add a note" as="textarea" rows={3} className="maxw-none height-auto" value={body}
            error={error?.fields?.body || (error && !error.fields?.body ? error.message : undefined)} onChange={(e) => setBody(e.target.value)} />
          <button className="usa-button usa-button--outline margin-top-2">Save note</button>
        </form>
      )}
    </section>
  );
}

function CaseAudit({ caseId, version }) {
  const { data } = useLoad(`/cases/${caseId}/audit?page=1&_=${version}`);
  return (
    <section aria-labelledby="audit-heading">
      <h2 id="audit-heading">Audit trail</h2>
      {data ? <AuditTable items={data.items} showCase={false} /> : <Loading what="audit trail" />}
      {data && data.total > data.items.length && <p>Showing the latest {data.items.length} of {data.total} entries.</p>}
    </section>
  );
}

export default function CaseDetail() {
  const { id } = useParams();
  const { data: item, error, loading, reload, setData } = useLoad(`/cases/${id}`);
  const [actionError, setActionError] = useState(null);
  const [notice, setNotice] = useState('');
  const [ssn, setSsn] = useState(null);
  const [auditVersion, setAuditVersion] = useState(0);
  const refreshAudit = () => setAuditVersion((n) => n + 1);

  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!item || loading) return <Loading what="case" />;

  async function act(path, body, message) {
    const updated = await api.post(`/cases/${id}/${path}`, body);
    setActionError(null);
    setNotice(message);
    setData(updated);
    refreshAudit();
  }
  const click = (path, message) => () => act(path, undefined, message).catch(setActionError);

  const working = item.assignedToMe && item.status === 'in_review';
  return (
    <>
      <PageTitle title={`Case ${item.caseNumber}`}>{item.firstName} {item.lastName}, {PROGRAMS[item.program].name.toLowerCase()}</PageTitle>
      <p>
        Case {item.caseNumber} <StatusTag status={item.status} />{' '}
        {item.assignedToMe ? 'Assigned to you' : item.assigneeName ? `Assigned to ${item.assigneeName}` : 'Not assigned'}
      </p>
      {notice && <Alert type="success" focus>{notice}</Alert>}
      <ErrorSummary error={actionError} />
      <div className="actions margin-bottom-4 margin-top-2">
        {item.status === 'submitted' && (
          <button type="button" className="usa-button" onClick={click('claim', 'This case is now assigned to you.')}>Assign to me</button>
        )}
        {working && (
          <button type="button" className="usa-button usa-button--outline"
            onClick={click('release', 'This case is back in the queue.')}>Return to queue</button>
        )}
      </div>
      <div className="case-layout">
        <div>
          <AiSummary caseId={id} canGenerate={working} onChange={refreshAudit} />
          <ApplicationFacts application={item} ssn={ssn} ssnAction={ssn
            ? <Alert type="info" focus>The full SSN is shown above. It will be hidden when you leave this page.</Alert>
            : item.assignedToMe && <RevealSsn caseId={id} onReveal={setSsn} onAudit={refreshAudit} />} />
          <Notes notes={item.notes} canWrite={item.assignedToMe} onAdd={(body) => act('notes', body, 'Your note was saved.')} />
        </div>
        <div>
          {working && <Decision onSubmit={(body) => act('status', body, 'The case was updated and the applicant can see your message.')} />}
          <section aria-labelledby="screening-heading">
            <h2 id="screening-heading">Income check</h2>
            <p className="muted">Uses made-up limits. It is context, not a decision.</p>
            <Facts items={[
              ['Result', SCREENING[item.screening.result]],
              ['Demo limit', item.screening.limitCents && `${formatMoney(item.screening.limitCents)} a month`],
              ['Income', item.screening.percentOfLimit !== null && `${item.screening.percentOfLimit}% of the limit`],
            ]} />
          </section>
          <section aria-labelledby="history-heading">
            <h2 id="history-heading">History</h2>
            <History items={item.history} />
          </section>
        </div>
      </div>
      <CaseAudit caseId={id} version={auditVersion} />
    </>
  );
}
