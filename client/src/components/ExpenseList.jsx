import { Paperclip, ChevronLeft, ChevronRight } from 'lucide-react';
import { CATEGORIES, CATEGORY_ICON, SPLIT_LABEL, prettyDate, rs } from '../lib/format.js';
import { EmptyState, ErrorBanner, Loading } from './Status.jsx';

export function Filters({ filters, setFilters, members = [], groups = null }) {
  const set = k => e => setFilters({ ...filters, [k]: e.target.value, page: 1 });
  const active = !!(
    filters.q || filters.category || filters.payer || filters.groupId
    || filters.from || filters.to || filters.minAmount || filters.maxAmount
    || (filters.status && filters.status !== 'active')
  );

  return (
    <form className="filters card-flat" role="search" aria-label="Filter expenses" onSubmit={e => e.preventDefault()}>
      <div className="field">
        <label htmlFor="fq">Search</label>
        <input id="fq" type="search" value={filters.q || ''} onChange={set('q')} placeholder="Title or note…" />
      </div>

      {groups && (
        <div className="field">
          <label htmlFor="fg">Group</label>
          <select id="fg" value={filters.groupId || ''} onChange={set('groupId')}>
            <option value="">All groups</option>
            {groups.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}
          </select>
        </div>
      )}

      <div className="field">
        <label htmlFor="fc">Category</label>
        <select id="fc" value={filters.category || ''} onChange={set('category')}>
          <option value="">All</option>
          {CATEGORIES.map(c => <option key={c}>{c}</option>)}
        </select>
      </div>

      {members.length > 0 && (
        <div className="field">
          <label htmlFor="fp">Paid by</label>
          <select id="fp" value={filters.payer || ''} onChange={set('payer')}>
            <option value="">Anyone</option>
            {members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>
      )}

      <div className="field">
        <label htmlFor="ff">From</label>
        <input id="ff" type="date" value={filters.from || ''} onChange={set('from')} />
      </div>

      <div className="field">
        <label htmlFor="ft">To</label>
        <input id="ft" type="date" value={filters.to || ''} onChange={set('to')} />
      </div>

      <div className="field">
        <label htmlFor="fmin">Min (Rs)</label>
        <input id="fmin" inputMode="decimal" value={filters.minAmount || ''} onChange={set('minAmount')} placeholder="0" />
      </div>

      <div className="field">
        <label htmlFor="fmax">Max (Rs)</label>
        <input id="fmax" inputMode="decimal" value={filters.maxAmount || ''} onChange={set('maxAmount')} placeholder="Any" />
      </div>

      <div className="field">
        <label htmlFor="fst">Status</label>
        <select id="fst" value={filters.status || 'active'} onChange={set('status')}>
          <option value="active">Active</option>
          <option value="deleted">Deleted</option>
        </select>
      </div>

      <div className="field">
        <label htmlFor="fs">Sort</label>
        <select id="fs" value={filters.sort || 'date_desc'} onChange={set('sort')}>
          <option value="date_desc">Newest first</option>
          <option value="date_asc">Oldest first</option>
          <option value="amount_desc">Highest amount</option>
          <option value="amount_asc">Lowest amount</option>
        </select>
      </div>

      {active && (
        <button
          type="button"
          className="btn btn-sm btn-outline"
          onClick={() => setFilters({
            q: '', groupId: '', category: '', payer: '', from: '', to: '',
            minAmount: '', maxAmount: '', status: 'active', sort: filters.sort || 'date_desc', page: 1
          })}
        >
          Clear filters
        </button>
      )}
    </form>
  );
}

export default function ExpenseList({
  list,
  members = [],
  filtersActive,
  page = 1,
  onPageChange,
  onRetry,
  onEdit,
  onDelete,
  onRestore,
  onRepeat,
  onDetails
}) {
  const name = (e) => e.paidByName || members.find(m => m.id === e.paidBy)?.name || 'Member';

  if (list.status === 'loading' && list.expenses.length === 0) return <Loading label="Loading expenses…" />;
  if (list.status === 'error') return <ErrorBanner message={list.error} onRetry={onRetry} />;
  if (list.expenses.length === 0) {
    return (
      <EmptyState title={filtersActive ? 'No expenses match your filters.' : 'No expenses yet.'}>
        {filtersActive ? 'Try broadening your search or clearing filters.' : 'Add your first expense to start tracking balances.'}
      </EmptyState>
    );
  }

  return (
    <>
      <ul className="ledger" aria-busy={list.status === 'loading'}>
        {list.expenses.map(e => (
          <li key={e.id} className="ledger-item">
            <span className="ledger-icon" aria-hidden="true">{CATEGORY_ICON[e.category] || '🧾'}</span>
            <div className="ledger-main">
              <h3>
                {e.description}
                {e.edited && <span className="badge badge-warn">edited</span>}
                {e.deletedAt && <span className="badge badge-rejected">deleted</span>}
                {e.receiptUrl && <span className="badge badge-confirmed" title="Receipt attached"><Paperclip size={11} /> Receipt</span>}
              </h3>
              <p className="muted">
                {e.groupTitle ? <><strong>{e.groupTitle}</strong> · </> : null}
                Paid by <strong>{name(e)}</strong> · {SPLIT_LABEL[e.splitMode]} ({e.shares.length}) · {prettyDate(e.date)}
                {e.createdByMe ? ' · added by you' : ''}
              </p>
              {e.note && <p className="note">“{e.note}”</p>}
              <div className="row-actions">
                {onDetails && <button type="button" className="link-btn" onClick={() => onDetails(e)}>Details</button>}
                {!e.deletedAt && e.canModify && onEdit && <button type="button" className="link-btn" onClick={() => onEdit(e)}>Edit</button>}
                {!e.deletedAt && e.canModify && onDelete && <button type="button" className="link-btn danger" onClick={() => onDelete(e)}>Delete</button>}
                {e.deletedAt && e.canModify && onRestore && <button type="button" className="link-btn" onClick={() => onRestore(e)}>Restore</button>}
                {!e.deletedAt && onRepeat && <button type="button" className="link-btn" onClick={() => onRepeat(e)}>Repeat</button>}
              </div>
            </div>
            <div className="ledger-amount">
              <strong className="mono">{rs(e.amountPaisa)}</strong>
              {e.currency !== 'PKR' && <small className="mono">{e.currency} {(e.originalPaisa / 100).toFixed(2)}</small>}
            </div>
          </li>
        ))}
      </ul>

      {list.totalPages > 1 && onPageChange && (
        <div className="pagination" role="navigation" aria-label="Expense pagination">
          <span className="muted">
            Page {list.page} of {list.totalPages} ({list.total} total)
          </span>
          <div className="actions">
            <button
              type="button"
              className="btn btn-sm btn-outline"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
            >
              <ChevronLeft size={14} /> Prev
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              disabled={page >= list.totalPages}
              onClick={() => onPageChange(page + 1)}
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
