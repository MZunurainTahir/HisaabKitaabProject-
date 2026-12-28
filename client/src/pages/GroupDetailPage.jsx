import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import Activity from '../components/Activity.jsx';
import DetailsDialog from '../components/DetailsDialog.jsx';
import ExpenseForm from '../components/ExpenseForm.jsx';
import ExpenseList, { Filters } from '../components/ExpenseList.jsx';
import ExportBar from '../components/ExportBar.jsx';
import Members from '../components/Members.jsx';
import Payments from '../components/Payments.jsx';
import { ErrorBanner, Loading, RoleBadge } from '../components/Status.jsx';
import { BudgetBar, CategoryBars, DailyBars, StatCards } from '../components/SummaryCards.jsx';
import { useGroupData } from '../hooks/useGroupData.js';
import { useToast } from '../toast.jsx';

const TABS = [
  ['overview', 'Overview'],
  ['expenses', 'Expenses & Split'],
  ['balances', 'Balances & Settlements'],
  ['members', 'Members & Settings'],
  ['activity', 'Activity Log']
];

const EMPTY_FILTERS = {
  q: '', category: '', payer: '', from: '', to: '',
  minAmount: '', maxAmount: '', status: 'active', sort: 'date_desc', page: 1, limit: 15
};

export default function GroupDetailPage() {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [tab, setTab] = useState('overview');
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [editing, setEditing] = useState(null);
  const [details, setDetails] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const formRef = useRef(null);
  const { core, list, reloadAll } = useGroupData(groupId, filters);

  const base = `/groups/${groupId}`;
  const group = core.group;
  const role = group?.myRole;
  const canWrite = (role === 'OWNER' || role === 'ADMIN' || role === 'MEMBER') && !group?.archivedAt;
  const isOwner = role === 'OWNER';
  const isPrivileged = role === 'OWNER' || role === 'ADMIN';

  const filtersActive = useMemo(() => !!(
    filters.q || filters.category || filters.payer || filters.from || filters.to
    || filters.minAmount || filters.maxAmount || filters.status !== 'active'
  ), [filters]);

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
    { success: editing ? 'Expense updated' : 'Expense added', rethrow: true }
  ).then(r => { if (editing) setEditing(null); return r; });

  const deleteExpense = async e => {
    const r = await act(() => api(`${base}/expenses/${e.id}`, { method: 'DELETE' }));
    if (r) {
      toast(`Deleted "${e.description}"`, {
        action: {
          label: 'Undo',
          run: () => act(() => api(`${base}/expenses/${e.id}/restore`, { method: 'POST' }), { success: 'Expense restored' })
        }
      });
    }
  };

  if (core.status === 'loading' && !group) return <Loading label="Loading group ledger…" />;
  if (core.status === 'error' && !group) {
    return (
      <div className="stack">
        <ErrorBanner
          message={core.notFound ? 'This group does not exist or you do not have access to it.' : core.error}
          onRetry={core.notFound ? undefined : reloadAll}
        />
        <p><Link to="/groups" className="btn btn-outline">← Back to Groups</Link></p>
      </div>
    );
  }

  const summary = core.summary;

  return (
    <div className="stack">
      <section className="hero">
        <div className="hero-top-row no-print">
          <Link to="/groups" className="hero-kicker">← All groups</Link>
          <div className="actions">
            <span className="pill">{group.category}</span>
            {group.archivedAt && <span className="badge badge-warn">Archived</span>}
            <RoleBadge role={role} />
          </div>
        </div>
        <h1>{group.title}</h1>
        {group.description && <p className="hero-desc">{group.description}</p>}
        {core.status === 'error' && <ErrorBanner message={core.error} onRetry={reloadAll} />}
        <StatCards summary={summary} />
        <div className="hero-budget">
          <h2 className="h-sm">Group budget</h2>
          <BudgetBar summary={summary} />
        </div>
      </section>

      <div className="tabs no-print" role="tablist" aria-label="Group workspace sections">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            className={`tab ${tab === id ? 'active' : ''}`}
            onClick={() => setTab(id)}
          >
            {label}
            {id === 'balances' && summary.pendingSettlements > 0 ? <span className="dot" aria-label="pending settlements" /> : null}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'overview' && (
          <div className="stack">
            <ExportBar base={base} />
            <div className="grid-2 gap">
              <section className="card">
                <h2>Spending by category</h2>
                <CategoryBars summary={summary} />
              </section>
              <section className="card">
                <h2>Daily spending</h2>
                <DailyBars summary={summary} />
              </section>
            </div>
          </div>
        )}

        {tab === 'expenses' && (
          <div className="stack">
            {canWrite ? (
              <div ref={formRef} className="no-print">
                <ExpenseForm
                  key={editing?.id ?? 'new'}
                  group={group}
                  editing={editing}
                  onSubmit={saveExpense}
                  onCancel={() => setEditing(null)}
                />
              </div>
            ) : (
              <p className="notice">
                {group.archivedAt
                  ? 'This group is archived and read-only.'
                  : 'You have VIEWER access: you can browse and export the ledger, but cannot add or edit expenses.'}
              </p>
            )}

            <section className="card">
              <div className="card-head">
                <h2>Expense ledger {list.status === 'ready' && <span className="muted">({list.total})</span>}</h2>
                <ExportBar base={base} />
              </div>
              <Filters filters={filters} setFilters={setFilters} members={group.members} />
              <ExpenseList
                list={list}
                members={group.members}
                filtersActive={filtersActive}
                page={filters.page}
                onPageChange={page => setFilters(f => ({ ...f, page }))}
                onRetry={reloadAll}
                onDetails={setDetails}
                onEdit={e => { setEditing(e); setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth' }), 50); }}
                onDelete={deleteExpense}
                onRestore={e => act(() => api(`${base}/expenses/${e.id}/restore`, { method: 'POST' }), { success: 'Expense restored' })}
                onRepeat={canWrite ? e => act(() => api(`${base}/expenses/${e.id}/repeat`, { method: 'POST' }), { success: 'Expense repeated for today' }) : null}
              />
            </section>
          </div>
        )}

        {tab === 'balances' && (
          <div className="stack">
            <ExportBar base={base} />
            <Payments
              summary={summary}
              settlements={core.settlements}
              group={group}
              canWrite={canWrite}
              busyId={busyId}
              onPropose={(from, to, amountPaisa, note) => {
                setBusyId('new');
                return act(() => api(`${base}/settlements`, { method: 'POST', body: { from, to, amountPaisa, note } }), {
                  success: 'Settlement recorded (pending confirmation)',
                  rethrow: true
                }).finally(() => setBusyId(null));
              }}
              onResolve={(id, action) => {
                setBusyId(id);
                act(() => api(`${base}/settlements/${id}/${action}`, { method: 'POST' }), {
                  success: action === 'confirm' ? 'Settlement confirmed' : 'Settlement rejected'
                }).finally(() => setBusyId(null));
              }}
            />
          </div>
        )}

        {tab === 'members' && (
          <Members
            group={group}
            onAdd={body => act(() => api(`${base}/members`, { method: 'POST', body }), { success: 'Member added', rethrow: true })}
            onRole={(m, newRole) => act(() => api(`${base}/members/${m.id}`, { method: 'PATCH', body: { role: newRole } }), { success: `${m.name} is now ${newRole}` })}
            onRemove={m => window.confirm(`Remove ${m.name} from this group?`) && act(() => api(`${base}/members/${m.id}`, { method: 'DELETE' }), { success: 'Member removed' })}
            onUpdateGroup={body => act(() => api(base, { method: 'PATCH', body }), { success: 'Group settings updated', rethrow: true })}
          />
        )}

        {tab === 'activity' && (
          <Activity
            items={core.activity}
            isPrivileged={isPrivileged}
            onClear={() => act(() => api(`${base}/activity`, { method: 'DELETE' }), { success: 'Activity log cleared' })}
          />
        )}
      </div>

      {isOwner && tab === 'members' && (
        <section className="card danger-zone no-print">
          <h2>Danger zone</h2>
          <p className="muted">Permanently deleting this group removes all expenses, receipts metadata, settlements, and audit logs.</p>
          <button
            type="button"
            className="btn btn-outline danger"
            onClick={async () => {
              if (!window.confirm(`Delete "${group.title}" permanently? This cannot be undone.`)) return;
              try {
                await api(base, { method: 'DELETE' });
                toast('Group deleted');
                navigate('/groups');
              } catch (err) {
                toast(err.message, { kind: 'error' });
              }
            }}
          >
            Delete this group
          </button>
        </section>
      )}

      <DetailsDialog expense={details} members={group.members} onClose={() => setDetails(null)} />
    </div>
  );
}
