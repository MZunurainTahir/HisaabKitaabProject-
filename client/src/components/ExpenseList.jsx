import { CATEGORIES, CATEGORY_ICON, SPLIT_LABEL, prettyDate, rs } from '../lib/format.js';
import { EmptyState, ErrorBanner, Loading } from './Status.jsx';

export function Filters({ filters, setFilters, members }) {
  const set = k => e => setFilters({ ...filters, [k]: e.target.value });
  const active = Object.values(filters).some(Boolean) && (filters.q || filters.category || filters.payer || filters.from || filters.to);
  return (
    <form className="filters card-flat" role="search" aria-label="Filter expenses" onSubmit={e => e.preventDefault()}>
      <div className="field"><label htmlFor="q">Search</label><input id="q" type="search" value={filters.q} onChange={set('q')} placeholder="Title or note…" /></div>
      <div className="field"><label htmlFor="fc">Category</label>
        <select id="fc" value={filters.category} onChange={set('category')}><option value="">All</option>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></div>
      <div className="field"><label htmlFor="fp">Paid by</label>
        <select id="fp" value={filters.payer} onChange={set('payer')}><option value="">Anyone</option>{members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
      <div className="field"><label htmlFor="ff">From</label><input id="ff" type="date" value={filters.from} onChange={set('from')} /></div>
      <div className="field"><label htmlFor="ft">To</label><input id="ft" type="date" value={filters.to} onChange={set('to')} /></div>
      <div className="field"><label htmlFor="fs">Sort</label>
        <select id="fs" value={filters.sort} onChange={set('sort')}>
          <option value="date_desc">Newest first</option><option value="date_asc">Oldest first</option>
          <option value="amount_desc">Highest amount</option><option value="amount_asc">Lowest amount</option>
        </select></div>
      {active && <button type="button" className="btn btn-sm btn-outline" onClick={() => setFilters({ q: '', category: '', payer: '', from: '', to: '', sort: filters.sort })}>Clear filters</button>}
    </form>
  );
}

export default function ExpenseList({ list, members, filtersActive, onRetry, onEdit, onDelete, onRepeat, onDetails }) {
  const name = id => members.find(m => m.id === id)?.name ?? '?';
  if (list.status === 'loading' && list.expenses.length === 0) return <Loading label="Loading expenses…" />;
  if (list.status === 'error') return <ErrorBanner message={list.error} onRetry={onRetry} />;
  if (list.expenses.length === 0) {
    return <EmptyState title={filtersActive ? 'No expenses match these filters.' : 'No expenses yet.'}>{filtersActive ? 'Try clearing the search or choosing "All" categories.' : 'Add the first one with the form above.'}</EmptyState>;
  }
  return (
    <ul className="ledger" aria-busy={list.status === 'loading'}>
      {list.expenses.map(e => (
        <li key={e.id} className="ledger-item">
          <span className="ledger-icon" aria-hidden="true">{CATEGORY_ICON[e.category]}</span>
          <div className="ledger-main">
            <h3>{e.description} {e.edited && <span className="badge badge-warn">corrected</span>}</h3>
            <p className="muted">Paid by <strong>{name(e.paidBy)}</strong> · {SPLIT_LABEL[e.splitMode]} among {e.shares.length} · {prettyDate(e.date)}{e.createdByMe ? ' · added by you' : ''}</p>
            {e.note && <p className="note">“{e.note}”</p>}
            <div className="row-actions">
              <button type="button" className="link-btn" onClick={() => onDetails(e)}>Details</button>
              {e.canModify && <button type="button" className="link-btn" onClick={() => onEdit(e)}>Correct</button>}
              {e.canModify && <button type="button" className="link-btn danger" onClick={() => onDelete(e)}>Delete</button>}
              {onRepeat && <button type="button" className="link-btn" onClick={() => onRepeat(e)}>Repeat</button>}
            </div>
          </div>
          <div className="ledger-amount">
            <strong>{rs(e.amountPaisa)}</strong>
            {e.currency !== 'PKR' && <small>{e.currency} {(e.originalPaisa / 100).toFixed(2)}</small>}
          </div>
        </li>
      ))}
    </ul>
  );
}
