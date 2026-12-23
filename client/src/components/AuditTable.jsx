import { Link } from 'react-router';
import { formatDateTime, STATUSES } from '../lib/format.js';

export const ACTIONS = {
  'auth.login': 'Sign in',
  'auth.logout': 'Sign out',
  'auth.register': 'Create account',
  'access.denied': 'Access refused',
  'application.create': 'Start application',
  'application.edit': 'Edit application',
  'application.status': 'Change status',
  'case.view': 'View case',
  'case.note': 'Add note',
  'case.reveal_ssn': 'Show full SSN',
  'ai.generate': 'Draft AI summary',
  'ai.approve': 'Approve AI summary',
  'ai.reject': 'Reject AI summary',
  'audit.verify': 'Check audit log',
};
export const OUTCOMES = { success: 'Success', failure: 'Failed', denied: 'Refused' };

const REASONS = { unknown_account: 'Unknown account', bad_password: 'Wrong password', locked: 'Account locked' };

export function describeDetails({ action, details: d }) {
  if (action === 'application.status') return `${STATUSES[d.from]} to ${STATUSES[d.to].toLowerCase()}`;
  if (action === 'case.reveal_ssn') return `Reason: ${d.reason}`;
  if (action === 'auth.login' && d.reason) return `${REASONS[d.reason]}${d.lockedNow ? '. Account is now locked' : ''}`;
  if (action === 'ai.generate') return `Provider: ${d.provider}`;
  if (action === 'audit.verify') return `${d.checked} entries checked`;
  if (action === 'access.denied') return `${d.method} ${d.area}`;
  return '';
}

export default function AuditTable({ items, showCase = true }) {
  return (
    <div className="table-wrap" role="region" aria-label="Audit entries" tabIndex={0}>
      <table className="usa-table usa-table--borderless usa-table--compact">
        <thead><tr>
          <th scope="col">Time</th><th scope="col">Person</th><th scope="col">Action</th>
          {showCase && <th scope="col">Case</th>}
          <th scope="col">Result</th><th scope="col">Details</th>
        </tr></thead>
        <tbody>
          {items.map((e) => (
            <tr key={e.id}>
              <td className="nowrap tabular">{formatDateTime(e.occurredAt)}</td>
              <td>{e.actorName || 'Unknown'}</td>
              <td>{ACTIONS[e.action] || e.action}</td>
              {showCase && (
                <td className="nowrap">{e.caseNumber ? <Link className="usa-link" to={`/cases/${e.entityId}`}>{e.caseNumber}</Link> : ''}</td>
              )}
              <td>{OUTCOMES[e.outcome]}</td>
              <td>{describeDetails(e)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
