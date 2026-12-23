import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import ApplicationFacts from '../components/ApplicationFacts.jsx';
import History from '../components/History.jsx';
import { Alert, Dialog, ErrorSummary, Loading, LoadError, PageTitle, StatusTag } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { PROGRAMS } from '../lib/format.js';
import { useLoad } from '../lib/useLoad.js';

const NEXT = {
  draft: 'You have not submitted this application yet.',
  submitted: 'We have your application. A caseworker will pick it up next.',
  in_review: 'A caseworker is reading your application. You do not need to do anything.',
  info_requested: 'Your caseworker needs more information before they can go on.',
  approved: 'Your application was approved.',
  denied: 'Your application was denied.',
  withdrawn: 'You withdrew this application. You can apply again at any time.',
};

export default function ApplicationDetail() {
  const { id } = useParams();
  const justSubmitted = useLocation().state?.submitted;
  const { data: app, error, loading, reload, setData } = useLoad(`/applications/${id}`);
  const [confirming, setConfirming] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [withdrawn, setWithdrawn] = useState(false);

  if (error) return <LoadError error={error} onRetry={reload} />;
  if (loading) return <Loading what="application" />;

  const latest = app.history.findLast((h) => h.byRole === 'caseworker' && h.message);
  const canEdit = ['draft', 'info_requested'].includes(app.status);
  const canWithdraw = ['draft', 'submitted', 'in_review', 'info_requested'].includes(app.status);

  async function withdraw() {
    setConfirming(false);
    try {
      setData(await api.post(`/applications/${id}/withdraw`));
      setWithdrawn(true);
    } catch (err) { setActionError(err); }
  }

  return (
    <>
      <PageTitle>{PROGRAMS[app.program].name}</PageTitle>
      <p>Case {app.caseNumber} <StatusTag status={app.status} /></p>
      {justSubmitted && <Alert type="success">Your application was submitted.</Alert>}
      {withdrawn && <Alert type="success" focus>Your application was withdrawn.</Alert>}
      <ErrorSummary error={actionError} />
      <p className="usa-intro">{NEXT[app.status]}</p>
      {latest && ['info_requested', 'approved', 'denied'].includes(app.status) && (
        <div className="usa-summary-box maxw-tablet" role="region" aria-label="Message from your caseworker">
          <div className="usa-summary-box__body">
            <h2 className="usa-summary-box__heading">Message from your caseworker</h2>
            <div className="usa-summary-box__text prewrap">{latest.message}</div>
          </div>
        </div>
      )}
      {(canEdit || canWithdraw) && (
        <div className="actions margin-bottom-5">
          {canEdit && <Link className="usa-button" to={`/applications/${id}/edit`}>Update application</Link>}
          {canWithdraw && (
            <button type="button" className="usa-button usa-button--outline" onClick={() => setConfirming(true)}>
              Withdraw application
            </button>
          )}
        </div>
      )}
      <div className="case-layout">
        <div><ApplicationFacts application={app} /></div>
        <aside aria-label="Application history"><section><h2>History</h2><History items={app.history} /></section></aside>
      </div>
      {confirming && (
        <Dialog title="Withdraw this application?" onClose={() => setConfirming(false)}>
          <p>We will stop reviewing it. You cannot undo this, but you can start a new application.</p>
          <div className="actions">
            <button type="button" className="usa-button usa-button--secondary" onClick={withdraw}>Withdraw application</button>
            <button type="button" className="usa-button usa-button--unstyled" onClick={() => setConfirming(false)}>Keep it</button>
          </div>
        </Dialog>
      )}
    </>
  );
}
