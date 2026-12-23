import { formatDateTime, STATUSES } from '../lib/format.js';

const describe = (h) => {
  if (h.from === 'in_review' && h.to === 'submitted') return 'Returned to the queue';
  if (h.from === 'info_requested' && h.to === 'in_review') return 'Updated and sent back for review';
  return STATUSES[h.to];
};

export default function History({ items }) {
  if (!items.length) return <p>Nothing has happened yet.</p>;
  return (
    <ol className="history">
      {[...items].reverse().map((h) => (
        <li key={h.at + h.to}>
          <strong>{describe(h)}</strong>
          <p className="muted">{formatDateTime(h.at)}, {h.byName || (h.byRole === 'caseworker' ? 'caseworker' : 'you')}</p>
          {h.message && <p className="prewrap">{h.message}</p>}
        </li>
      ))}
    </ol>
  );
}
