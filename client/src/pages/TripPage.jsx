import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import Activity from '../components/Activity.jsx';
import DetailsDialog from '../components/DetailsDialog.jsx';
import ExportBar from '../components/ExportBar.jsx';
import ExpenseForm from '../components/ExpenseForm.jsx';
import ExpenseList, { Filters } from '../components/ExpenseList.jsx';
import Members from '../components/Members.jsx';
import Payments from '../components/Payments.jsx';
import { ErrorBanner, Loading, RoleBadge } from '../components/Status.jsx';
import { BudgetBar, CategoryBars, DailyBars, StatCards, TopExpenses } from '../components/SummaryCards.jsx';
import { useTripData } from '../hooks/useTripData.js';
import { useToast } from '../toast.jsx';

const TABS = [['overview', 'Overview'], ['expenses', 'Expenses'], ['balances', 'Balances & payments'], ['members', 'Members & settings'], ['activity', 'Activity']];
const EMPTY_FILTERS = { q: '', category: '', payer: '', from: '', to: '', sort: 'date_desc' };

export default function TripPage() {
  const { tripId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [tab, setTab] = useState('overview');
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [editing, setEditing] = useState(null);
  const [details, setDetails] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const formRef = useRef(null);
  const { core, list, reloadAll } = useTripData(tripId, filters);

  const base = `/trips/${tripId}`;
  const trip = core.trip;
  const role = trip?.myRole;
  const canWrite = role === 'leader' || role === 'member';
  const isLeader = role === 'leader';
  const filtersActive = useMemo(() => !!(filters.q || filters.category || filters.payer || filters.from || filters.to), [filters]);

  /** Runs a request, then refreshes everything. Errors become toasts unless the caller wants to show them itself. */
  async function act(fn, { success, rethrow = false } = {}) {
    try {
      const r = await fn();
      await reloadAll();
      if (success) toast(typeof success === 'function' ? success(r) : success);
      return r;
    } catch (err) {
      if (rethrow) throw err;
      toast(err.message, { kind: 'error' });
      return null;
    }
  }

  const saveExpense = payload => act(
    () => (editing ? api(`${base}/expenses/${editing.id}`, { method: 'PUT', body: payload }) : api(`${base}/expenses`, { method: 'POST', body: payload })),
    { success: editing ? 'Correction saved' : 'Expense successfully added', rethrow: true }
  ).then(r => { if (editing) setEditing(null); return r; });

  const deleteExpense = async e => {
    const r = await act(() => api(`${base}/expenses/${e.id}`, { method: 'DELETE' }));
    if (r) toast(`Deleted “${e.description}”`, { action: { label: 'Undo', run: () => act(() => api(`${base}/expenses/${e.id}/restore`, { method: 'POST' }), { success: 'Expense restored' }) } });
  };

  if (core.status === 'loading' && !trip) return <Loading label="Loading trip from the server…" />;
  if (core.status === 'error' && !trip) {
    return (
      <>
        <ErrorBanner message={core.notFound ? 'This trip does not exist or you are not a member of it.' : core.error} onRetry={core.notFound ? undefined : reloadAll} />
        <p><Link to="/">← Back to your trips</Link></p>
      </>
    );
  }
  const summary = core.summary;

  return (
    <>
      <section className="hero">
        <p className="hero-kicker"><Link to="/">← All trips</Link></p>
        <div className="hero-row">
          <h1>{trip.title}</h1>
          <span className="role-pill">Your role: <RoleBadge role={role} /></span>
        </div>
        {core.status === 'error' && <ErrorBanner message={core.error} onRetry={reloadAll} />}
        <StatCards summary={summary} />
        <div className="hero-budget"><h2 className="h-sm">Trip budget</h2><BudgetBar summary={summary} /></div>
      </section>

      <div className="tabs" role="tablist" aria-label="Trip sections">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls={`panel-${id}`} className={`tab ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}>
            {label}{id === 'balances' && summary.pendingSettlements > 0 ? <span className="dot" aria-label="pending payments" /> : null}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'overview' && (
          <div className="grid-2 gap">
            <section className="card"><h2>Spending by category</h2><CategoryBars totals={core.categoryTotals} /></section>
            <section className="card"><h2>Daily spending</h2>{summary.byDay.length ? <DailyBars summary={summary} /> : <p className="muted">No expenses yet.</p>}</section>
            <section className="card"><h2>Top expenses</h2><TopExpenses expenses={core.topExpenses} /></section>
          </div>
        )}

        {tab === 'expenses' && (
          <div className="stack">
            {canWrite ? (
              <div ref={formRef}>
                <ExpenseForm key={editing?.id ?? 'new'} trip={trip} editing={editing} onSubmit={saveExpense} onCancel={() => setEditing(null)} />
              </div>
            ) : <p className="notice">You are a <strong>viewer</strong>: you can browse everything but not add or change expenses.</p>}
            <section className="card">
              <h2>Expense ledger {list.status === 'ready' && <span className="muted">({list.expenses.length})</span>}</h2>
              <Filters filters={filters} setFilters={setFilters} members={trip.members} />
              <ExpenseList list={list} members={trip.members} filtersActive={filtersActive} onRetry={reloadAll}
                onDetails={setDetails}
                onEdit={e => { setEditing(e); setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth' }), 50); }}
                onDelete={deleteExpense}
                onRepeat={canWrite ? e => act(() => api(`${base}/expenses/${e.id}/repeat`, { method: 'POST' }), { success: 'Expense repeated for today' }) : null} />
            </section>
          </div>
        )}

        {tab === 'balances' && <ExportBar base={base} />}
        {tab === 'balances' && (
          <Payments summary={summary} settlements={core.settlements} trip={trip} canWrite={canWrite} busyId={busyId}
            onPropose={(from, to, amountPaisa) => { setBusyId('new'); act(() => api(`${base}/settlements`, { method: 'POST', body: { from, to, amountPaisa } }), { success: 'Payment recorded. Waiting for confirmation.' }).finally(() => setBusyId(null)); }}
            onResolve={(id, action) => { setBusyId(id); act(() => api(`${base}/settlements/${id}/${action}`, { method: 'POST' }), { success: action === 'confirm' ? 'Payment confirmed' : 'Payment rejected' }).finally(() => setBusyId(null)); }} />
        )}

        {tab === 'members' && (
          <Members trip={trip} isLeader={isLeader}
            onAdd={body => act(() => api(`${base}/members`, { method: 'POST', body }), { success: 'Member added', rethrow: true })}
            onRole={(m, newRole) => act(() => api(`${base}/members/${m.id}`, { method: 'PATCH', body: { role: newRole } }), { success: `${m.name} is now a ${newRole}` })}
            onRemove={m => confirm(`Remove ${m.name} from the group?`) && act(() => api(`${base}/members/${m.id}`, { method: 'DELETE' }), { success: 'Member removed' })}
            onUpdateTrip={body => act(() => api(base, { method: 'PATCH', body }), { success: 'Trip settings saved', rethrow: true })} />
        )}

        {tab === 'activity' && (
          <Activity items={core.activity} isLeader={isLeader}
            onClear={() => act(() => api(`${base}/activity`, { method: 'DELETE' }), { success: 'Activity log cleared' })} />
        )}
      </div>

      {isLeader && tab === 'members' && (
        <section className="card danger-zone">
          <h2>Danger zone</h2>
          <p className="muted">Deleting the trip removes all its expenses, payments and history for everybody.</p>
          <button type="button" className="btn btn-outline danger" onClick={async () => {
            if (!confirm(`Delete "${trip.title}" permanently?`)) return;
            try { await api(base, { method: 'DELETE' }); toast('Trip deleted'); navigate('/'); } catch (err) { toast(err.message, { kind: 'error' }); }
          }}>Delete this trip</button>
        </section>
      )}
      <DetailsDialog expense={details} members={trip.members} onClose={() => setDetails(null)} />
    </>
  );
}
