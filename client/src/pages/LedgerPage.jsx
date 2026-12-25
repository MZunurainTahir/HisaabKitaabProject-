import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { api, apiBaseUrl, getToken } from '../api.js';
import DetailsDialog from '../components/DetailsDialog.jsx';
import ExpenseList, { Filters } from '../components/ExpenseList.jsx';
import { useToast } from '../toast.jsx';

const INITIAL_FILTERS = {
  q: '',
  groupId: '',
  category: '',
  from: '',
  to: '',
  minAmount: '',
  maxAmount: '',
  status: 'active',
  sort: 'date_desc',
  page: 1,
  limit: 12
};

export default function LedgerPage() {
  const toast = useToast();
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [list, setList] = useState({ status: 'loading', expenses: [], groups: [], total: 0, page: 1, totalPages: 1, error: '' });
  const [details, setDetails] = useState(null);

  const load = useCallback(async f => {
    setList(l => ({ ...l, status: 'loading', error: '' }));
    try {
      const r = await api('/expenses', { query: f });
      setList({
        status: 'ready',
        expenses: r.expenses,
        groups: r.groups || [],
        total: r.total,
        page: r.page,
        totalPages: r.totalPages,
        error: ''
      });
    } catch (err) {
      setList(l => ({ ...l, status: 'error', error: err.message }));
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load(filters), 280);
    return () => clearTimeout(t);
  }, [load, filters]);

  const filtersActive = useMemo(() => !!(
    filters.q || filters.groupId || filters.category || filters.from || filters.to
    || filters.minAmount || filters.maxAmount || filters.status !== 'active'
  ), [filters]);

  async function exportSelectedGroupCsv() {
    const targetGroup = filters.groupId || list.groups[0]?.id;
    if (!targetGroup) return toast('Create or select a group first.', { kind: 'error' });
    const url = `${apiBaseUrl()}/api/groups/${targetGroup}/export.csv`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${getToken()}` } }).catch(() => null);
    if (!res?.ok) return toast('Could not export CSV.', { kind: 'error' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await res.blob());
    link.download = 'hisaabkitab-ledger.csv';
    link.click();
    URL.revokeObjectURL(link.href);
    toast('CSV ledger exported.');
  }

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Search, Filter &amp; Export</h1>
          <p className="muted">Cross-group paginated ledger search, multi-criteria filtering, CSV download, and printable PDF report.</p>
        </div>
        <div className="actions no-print">
          <button type="button" className="btn btn-outline" onClick={exportSelectedGroupCsv}>
            <Download size={15} /> Export CSV
          </button>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            <Printer size={15} /> Print / PDF Report
          </button>
        </div>
      </div>

      <section className="card">
        <div className="card-head">
          <h2>All expenses {list.status === 'ready' && <span className="muted">({list.total} matching)</span>}</h2>
        </div>
        <Filters filters={filters} setFilters={setFilters} groups={list.groups} />
        <ExpenseList
          list={list}
          filtersActive={filtersActive}
          page={filters.page}
          onPageChange={page => setFilters(f => ({ ...f, page }))}
          onRetry={() => load(filters)}
          onDetails={setDetails}
        />
      </section>

      <DetailsDialog
        expense={details}
        members={details ? [{ id: details.paidBy, name: details.paidByName }] : []}
        onClose={() => setDetails(null)}
      />
    </div>
  );
}
