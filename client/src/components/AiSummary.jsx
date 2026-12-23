import { useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { formatDateTime, linesToList } from '../lib/format.js';
import { useLoad } from '../lib/useLoad.js';
import { Alert, ErrorSummary, Field } from './ui.jsx';

const LISTS = [
  ['keyFacts', 'Key facts'],
  ['missingInformation', 'Information that may be missing'],
  ['questionsForCaseworker', 'Questions to consider'],
];
const source = (s) => (s.provider === 'mock' ? 'the built-in mock' : `Claude (${s.model})`);

function Approved({ summary }) {
  return (
    <div className="panel">
      <p>{summary.reviewed.overview}</p>
      {LISTS.map(([key, label]) => summary.reviewed[key].length > 0 && (
        <div key={key}>
          <h3>{label}</h3>
          <ul className="usa-list">{summary.reviewed[key].map((item, i) => <li key={i}>{item}</li>)}</ul>
        </div>
      ))}
      <p className="muted margin-bottom-0">
        Drafted by {source(summary)}. {summary.editedByReviewer ? 'Edited and approved' : 'Approved'} by {summary.reviewedByName} on{' '}
        {formatDateTime(summary.reviewedAt)}.
      </p>
      {summary.outOfDate && <Alert type="warning">The application changed after this summary was approved.</Alert>}
    </div>
  );
}

/** The human review step. Nothing here is saved to the case until a caseworker approves it. */
function Review({ summary, caseId, onDone }) {
  const [form, setForm] = useState(() => ({
    overview: summary.draft.overview,
    ...Object.fromEntries(LISTS.map(([key]) => [key, summary.draft[key].join('\n')])),
  }));
  const [checked, setChecked] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function send(body) {
    setBusy(true);
    setError(null);
    try {
      onDone(await api.post(`/cases/${caseId}/summaries/${summary.id}/review`, body));
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  function approve(e) {
    e.preventDefault();
    if (!checked) {
      return setError({ fields: { confirmedAccurate: 'Confirm that you checked the summary against the application.' } });
    }
    return send({
      decision: 'approve', confirmedAccurate: true,
      content: { overview: form.overview, ...Object.fromEntries(LISTS.map(([key]) => [key, linesToList(form[key])])) },
    });
  }

  const bind = (key) => ({ id: `ai-${key}`, value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) });
  return (
    <div className="panel panel--draft">
      <p><span className="draft-label">AI draft, not reviewed</span></p>
      <p>
        Written by {source(summary)}. It can be wrong or leave things out. Compare it with the application and fix any
        mistakes before you approve it.
      </p>
      {summary.warnings.map((w) => <Alert key={w} type="warning">{w}</Alert>)}
      {summary.outOfDate && <Alert type="warning">The application changed after this draft was written. Reject it and create a new one.</Alert>}
      <ErrorSummary error={error} fieldIds={{ 'content.overview': 'ai-overview', note: 'ai-note' }} />
      <form onSubmit={approve} noValidate>
        <Field label="Overview" as="textarea" rows={6} className="maxw-none height-auto" {...bind('overview')} />
        {LISTS.map(([key, label]) => (
          <Field key={key} label={label} as="textarea" rows={4} hint="One item per line"
            className="maxw-none height-auto" {...bind(key)} />
        ))}
        <div className="usa-checkbox margin-top-3">
          <input className="usa-checkbox__input" type="checkbox" id="confirmedAccurate" checked={checked}
            onChange={(e) => setChecked(e.target.checked)} />
          <label className="usa-checkbox__label" htmlFor="confirmedAccurate">I checked this summary against the application.</label>
        </div>
        <div className="actions">
          <button className="usa-button" disabled={busy || summary.outOfDate}>Approve summary</button>
          {!rejecting && (
            <button type="button" className="usa-button usa-button--outline" disabled={busy} onClick={() => setRejecting(true)}>
              Reject…
            </button>
          )}
        </div>
      </form>
      {rejecting && (
        <form noValidate onSubmit={(e) => { e.preventDefault(); send({ decision: 'reject', note }); }}>
          <Field id="ai-note" label="What was wrong with it?" as="textarea" rows={3} className="maxw-none height-auto"
            value={note} error={error?.fields?.note} onChange={(e) => setNote(e.target.value)} />
          <div className="actions">
            <button className="usa-button usa-button--secondary" disabled={busy}>Reject summary</button>
            <button type="button" className="usa-button usa-button--unstyled" onClick={() => setRejecting(false)}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}

export default function AiSummary({ caseId, canGenerate, onChange }) {
  const { data, error: loadError, setData } = useLoad(`/cases/${caseId}/summaries`);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const heading = useRef(null);

  async function generate() {
    setBusy(true);
    setError(null);
    try { update(await api.post(`/cases/${caseId}/summaries`)); } catch (err) { setError(err); } finally { setBusy(false); }
  }
  function update(next) {
    setData(next);
    onChange?.();
    heading.current?.focus(); // the button that was pressed is gone, so move focus to the new content
  }

  const pending = data?.items.find((s) => s.status === 'pending_review');
  const approved = data?.items.find((s) => s.status === 'approved');
  return (
    <section aria-labelledby="ai-heading">
      <h2 id="ai-heading" ref={heading} tabIndex={-1}>Case summary</h2>
      <ErrorSummary error={error || loadError} />
      <p role="status" className={busy ? '' : 'usa-sr-only'}>{busy ? 'Writing a draft. This can take up to a minute.' : ''}</p>
      {pending && canGenerate && <Review key={pending.id} summary={pending} caseId={caseId} onDone={update} />}
      {pending && !canGenerate && <p>A draft is waiting for the assigned caseworker to review.</p>}
      {!pending && approved && <Approved summary={approved} />}
      {data && !pending && !approved && !canGenerate && <p>There is no reviewed summary for this case.</p>}
      {data && !pending && canGenerate && (
        <>
          {!approved && <p>AI can draft a summary from the answers below. Names, contact details and the SSN are left out of what it reads.</p>}
          <button type="button" className={`usa-button ${approved ? 'usa-button--outline margin-top-2' : ''}`} disabled={busy} onClick={generate}>
            {approved ? 'Draft a new summary' : 'Draft a summary'}
          </button>
        </>
      )}
    </section>
  );
}
