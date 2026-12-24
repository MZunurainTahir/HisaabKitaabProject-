import { timeAgo } from '../lib/format.js';
import { EmptyState } from './Status.jsx';

export default function Activity({ items, isLeader, onClear }) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>Activity log</h2>
        {isLeader && items.length > 0 && <button type="button" className="btn btn-sm btn-outline" onClick={onClear}>Clear history</button>}
      </div>
      {items.length === 0 ? <EmptyState title="Nothing here yet.">Changes to this trip will appear here.</EmptyState> : (
        <ul className="activity">
          {items.map(a => <li key={a.id}><span>{a.message}</span><time dateTime={a.createdAt}>{timeAgo(a.createdAt)}</time></li>)}
        </ul>
      )}
    </section>
  );
}
