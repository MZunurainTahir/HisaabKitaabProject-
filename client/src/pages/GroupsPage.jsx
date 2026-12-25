import { useCallback, useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Sparkles, Archive } from 'lucide-react';
import { api } from '../api.js';
import { EmptyState, ErrorBanner, RoleBadge, SkeletonCards } from '../components/Status.jsx';
import { CURRENCIES, GROUP_CATEGORIES, rs } from '../lib/format.js';
import { useToast } from '../toast.jsx';

export default function GroupsPage() {
  const [state, setState] = useState({ status: 'loading', groups: [], error: '' });
  const [showArchived, setShowArchived] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', category: 'Trips', currency: 'PKR', budget: '' });
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const navigate = useNavigate();

  const load = useCallback(async () => {
    setState(s => ({ ...s, status: 'loading' }));
    try {
      const r = await api('/groups');
      setState({ status: 'ready', groups: r.groups, error: '' });
    } catch (err) {
      setState({ status: 'error', groups: [], error: err.message });
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function create(demo) {
    setFormError('');
    setBusy(true);
    try {
      const g = await api('/groups', {
        method: 'POST',
        body: demo
          ? { title: form.title.trim() || 'Hunza & Skardu Expedition, Autumn 2026', demo: true }
          : {
              title: form.title.trim(),
              description: form.description.trim(),
              category: form.category,
              currency: form.currency,
              budget: form.budget
            }
      });
      toast(demo ? 'Demo group loaded with 7 expenses & 2 settlements' : 'Group created');
      navigate(`/groups/${g.id}`);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const visibleGroups = state.groups.filter(g => (showArchived ? !!g.archivedAt : !g.archivedAt));
  const archivedCount = state.groups.filter(g => !!g.archivedAt).length;

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Groups &amp; Ledgers</h1>
          <p className="muted">Organize shared expenses by trip, hostel, office, or event with role-based permissions.</p>
        </div>
        {archivedCount > 0 && (
          <button type="button" className="btn btn-outline" onClick={() => setShowArchived(s => !s)}>
            <Archive size={15} /> {showArchived ? 'Show Active Groups' : `Archived (${archivedCount})`}
          </button>
        )}
      </div>

      <section className="card">
        <div className="card-head">
          <h2>{showArchived ? 'Archived groups' : 'Your active groups'}</h2>
          <span className="pill">{visibleGroups.length} group{visibleGroups.length === 1 ? '' : 's'}</span>
        </div>

        {state.status === 'loading' && <SkeletonCards count={2} />}
        {state.status === 'error' && <ErrorBanner message={state.error} onRetry={load} />}
        {state.status === 'ready' && visibleGroups.length === 0 && (
          <EmptyState title={showArchived ? 'No archived groups' : 'No groups yet'}>
            {showArchived
              ? 'Archived groups appear here when you archive them from group settings.'
              : 'Create your first group below, or load the Hunza demo group.'}
          </EmptyState>
        )}

        {state.status === 'ready' && visibleGroups.length > 0 && (
          <div className="groups-grid">
            {visibleGroups.map(g => (
              <Link to={`/groups/${g.id}`} className="group-card" key={g.id}>
                <div className="group-card-top">
                  <span className="pill">{g.category}</span>
                  <RoleBadge role={g.myRole} />
                </div>
                <h3>{g.title}</h3>
                {g.description && <p className="muted group-desc">{g.description}</p>}
                <div className="group-card-stats">
                  <div>
                    <small>Total Spent</small>
                    <strong className="mono">{rs(g.totalPaisa)}</strong>
                  </div>
                  <div>
                    <small>Your Net</small>
                    <strong className={`mono ${g.myNetPaisa > 0 ? 'pos-text' : g.myNetPaisa < 0 ? 'neg-text' : ''}`}>
                      {rs(g.myNetPaisa)}
                    </strong>
                  </div>
                </div>
                <div className="group-card-foot muted">
                  <span>{g.memberCount} members · {g.expenseCount} expenses</span>
                  {g.pendingSettlements > 0 && <span className="badge badge-warn">{g.pendingSettlements} pending</span>}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Create a new group</h2>
          <button type="button" className="btn btn-sm btn-outline" disabled={busy} onClick={() => create(true)}>
            <Sparkles size={14} /> Load Hunza Demo Group
          </button>
        </div>
        {formError && <p className="form-alert" role="alert">{formError}</p>}
        <form onSubmit={e => { e.preventDefault(); create(false); }}>
          <div className="grid-4">
            <div className="field">
              <label htmlFor="g-title">Group name *</label>
              <input
                id="g-title"
                value={form.title}
                onChange={e => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Hostel Room 402"
                maxLength={80}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="g-cat">Category</label>
              <select id="g-cat" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
                {GROUP_CATEGORIES.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="g-cur">Currency</label>
              <select id="g-cur" value={form.currency} onChange={e => setForm({ ...form, currency: e.target.value })}>
                {CURRENCIES.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="g-budget">Budget (Rs, optional)</label>
              <input
                id="g-budget"
                inputMode="decimal"
                value={form.budget}
                onChange={e => setForm({ ...form, budget: e.target.value })}
                placeholder="75000"
              />
            </div>
          </div>
          <div className="field" style={{ marginTop: 10 }}>
            <label htmlFor="g-desc">Description (optional)</label>
            <input
              id="g-desc"
              value={form.description}
              onChange={e => setForm({ ...form, description: e.target.value })}
              placeholder="Shared monthly utilities, groceries, and rent"
              maxLength={240}
            />
          </div>
          <div className="actions" style={{ marginTop: 14 }}>
            <button className="btn btn-primary" disabled={busy}>
              <Plus size={15} /> Create Group
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
