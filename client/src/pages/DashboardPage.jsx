import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { ArrowDownLeft, ArrowUpRight, Plus, Scale, Sparkles, TrendingUp, Users } from 'lucide-react';
import { api } from '../api.js';
import { EmptyState, ErrorBanner, SkeletonCards } from '../components/Status.jsx';
import { rs, timeAgo } from '../lib/format.js';
import { useToast } from '../toast.jsx';

const PIE_COLORS = ['#0d9488', '#2563eb', '#f59e0b', '#8b5cf6', '#ec4899', '#10b981', '#64748b'];

export default function DashboardPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [state, setState] = useState({ status: 'loading', data: null, error: '' });
  const [activityFilter, setActivityFilter] = useState({ groupId: '', q: '' });
  const [creatingDemo, setCreatingDemo] = useState(false);

  const load = useCallback(async () => {
    setState(s => ({ ...s, status: 'loading', error: '' }));
    try {
      const data = await api('/dashboard');
      setState({ status: 'ready', data, error: '' });
    } catch (err) {
      setState({ status: 'error', data: null, error: err.message });
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function loadDemoGroup() {
    setCreatingDemo(true);
    try {
      const g = await api('/groups', { method: 'POST', body: { title: 'Hunza & Skardu Expedition, Autumn 2026', demo: true } });
      toast('Demo group loaded with 7 expenses & 2 settlements!');
      navigate(`/groups/${g.id}`);
    } catch (err) {
      toast(err.message, { kind: 'error' });
    } finally {
      setCreatingDemo(false);
    }
  }

  const filteredActivity = useMemo(() => {
    if (!state.data) return [];
    const q = activityFilter.q.trim().toLowerCase();
    return state.data.recentActivity.filter(a => {
      if (activityFilter.groupId && a.groupId !== activityFilter.groupId) return false;
      if (q && !a.message.toLowerCase().includes(q) && !a.groupTitle.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [state.data, activityFilter]);

  if (state.status === 'loading') {
    return (
      <div className="stack">
        <div className="page-head">
          <div>
            <h1>Executive Dashboard</h1>
            <p className="muted">Loading real-time financial metrics…</p>
          </div>
        </div>
        <SkeletonCards count={4} />
      </div>
    );
  }

  if (state.status === 'error') {
    return <ErrorBanner message={state.error} onRetry={load} />;
  }

  const { kpis, spendingByCategory, monthlyTrend, groupBreakdown } = state.data;
  const catData = spendingByCategory.map(c => ({ name: c.category, value: Math.round(c.totalPaisa / 100), paisa: c.totalPaisa }));
  const trendData = monthlyTrend.map(m => ({ month: m.month, rupees: Math.round(m.totalPaisa / 100) }));
  const groupBarData = groupBreakdown.slice(0, 6).map(g => ({
    name: g.title.length > 16 ? `${g.title.slice(0, 15)}…` : g.title,
    net: Math.round(g.myNetPaisa / 100)
  }));

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Executive Dashboard</h1>
          <p className="muted">Real-time balances, cash-flow analytics, and recent ledger activity across {kpis.activeGroupsCount} active group{kpis.activeGroupsCount === 1 ? '' : 's'}.</p>
        </div>
        <div className="actions">
          <button type="button" className="btn btn-outline" disabled={creatingDemo} onClick={loadDemoGroup}>
            <Sparkles size={15} /> {creatingDemo ? 'Loading…' : 'Load Demo Group'}
          </button>
          <Link to="/groups" className="btn btn-primary">
            <Plus size={15} /> Manage Groups
          </Link>
        </div>
      </div>

      <section className="kpi-grid" aria-label="Key financial metrics">
        <article className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Total You Owe</span>
            <span className="kpi-icon neg-bg"><ArrowUpRight size={16} /></span>
          </div>
          <strong className="kpi-value mono neg-text">{rs(kpis.totalYouOwePaisa)}</strong>
          <span className="muted">Across active group debts</span>
        </article>

        <article className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Total You Are Owed</span>
            <span className="kpi-icon pos-bg"><ArrowDownLeft size={16} /></span>
          </div>
          <strong className="kpi-value mono pos-text">{rs(kpis.totalYouAreOwedPaisa)}</strong>
          <span className="muted">Receivable from group members</span>
        </article>

        <article className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Net Balance</span>
            <span className="kpi-icon neutral-bg"><Scale size={16} /></span>
          </div>
          <strong className={`kpi-value mono ${kpis.netBalancePaisa >= 0 ? 'pos-text' : 'neg-text'}`}>
            {rs(kpis.netBalancePaisa)}
          </strong>
          <span className="muted">{kpis.pendingSettlementsCount} pending settlement{kpis.pendingSettlementsCount === 1 ? '' : 's'}</span>
        </article>

        <article className="card kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Your Monthly Spend</span>
            <span className="kpi-icon neutral-bg"><TrendingUp size={16} /></span>
          </div>
          <strong className="kpi-value mono">{rs(kpis.monthlySpendPaisa)}</strong>
          <span className="muted">Group volume: {rs(kpis.totalGroupSpendPaisa)}</span>
        </article>
      </section>

      {groupBreakdown.length === 0 ? (
        <section className="card">
          <EmptyState
            title="Welcome to HisaabKitaab 3.0"
            action={
              <div className="actions" style={{ justifyContent: 'center' }}>
                <Link to="/groups" className="btn btn-primary">Create Your First Group</Link>
                <button type="button" className="btn btn-outline" disabled={creatingDemo} onClick={loadDemoGroup}>
                  Explore Hunza Demo Group
                </button>
              </div>
            }
          >
            Create a group for your trip, hostel, office, or household — or load the pre-populated demo group to test charts and settlements immediately.
          </EmptyState>
        </section>
      ) : (
        <>
          <div className="grid-2 gap">
            <section className="card">
              <div className="card-head">
                <h2>Spending by category</h2>
                <span className="pill">{catData.length} categories</span>
              </div>
              {catData.length === 0 ? (
                <p className="muted">Add expenses to view category breakdown.</p>
              ) : (
                <div className="chart-split">
                  <div style={{ width: '100%', height: 220 }}>
                    <ResponsiveContainer>
                      <PieChart>
                        <Pie data={catData} dataKey="value" nameKey="name" innerRadius={52} outerRadius={84} paddingAngle={3}>
                          {catData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                        </Pie>
                        <Tooltip formatter={v => rs(v * 100)} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="legend-list">
                    {catData.slice(0, 6).map((d, i) => (
                      <li key={d.name}>
                        <span className="legend-dot" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                        <span>{d.name}</span>
                        <strong className="mono">{rs(d.paisa)}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            <section className="card">
              <div className="card-head">
                <h2>Monthly spend trend</h2>
                <span className="pill">Last 6 months</span>
              </div>
              {trendData.length === 0 ? (
                <p className="muted">Monthly trend appears once expenses are added.</p>
              ) : (
                <div style={{ width: '100%', height: 220 }}>
                  <ResponsiveContainer>
                    <AreaChart data={trendData}>
                      <defs>
                        <linearGradient id="hkTrend" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#0d9488" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#0d9488" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip formatter={v => rs(v * 100)} />
                      <Area type="monotone" dataKey="rupees" stroke="#0d9488" strokeWidth={2.5} fill="url(#hkTrend)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          </div>

          <div className="grid-2 gap">
            <section className="card">
              <div className="card-head">
                <h2>Net balance across groups</h2>
                <Link to="/groups" className="link-btn">View all <Users size={13} /></Link>
              </div>
              {groupBarData.length === 0 ? (
                <p className="muted">No group balance data yet.</p>
              ) : (
                <div style={{ width: '100%', height: 240 }}>
                  <ResponsiveContainer>
                    <BarChart data={groupBarData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip formatter={v => rs(v * 100)} />
                      <Bar dataKey="net" radius={[6, 6, 0, 0]}>
                        {groupBarData.map((entry, idx) => (
                          <Cell key={idx} fill={entry.net >= 0 ? '#0d9488' : '#e11d48'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="card">
              <div className="card-head">
                <h2>Recent activity feed</h2>
              </div>
              <div className="feed-filters">
                <input
                  type="search"
                  placeholder="Filter activity…"
                  value={activityFilter.q}
                  onChange={e => setActivityFilter(f => ({ ...f, q: e.target.value }))}
                />
                <select
                  value={activityFilter.groupId}
                  onChange={e => setActivityFilter(f => ({ ...f, groupId: e.target.value }))}
                  aria-label="Filter activity by group"
                >
                  <option value="">All groups</option>
                  {groupBreakdown.map(g => <option key={g.groupId} value={g.groupId}>{g.title}</option>)}
                </select>
              </div>
              {filteredActivity.length === 0 ? (
                <EmptyState title="No matching activity" />
              ) : (
                <ul className="activity">
                  {filteredActivity.slice(0, 10).map(a => (
                    <li key={a.id}>
                      <span>
                        <Link to={`/groups/${a.groupId}`} className="feed-group">{a.groupTitle}</Link> · {a.message}
                      </span>
                      <time dateTime={a.createdAt}>{timeAgo(a.createdAt)}</time>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
