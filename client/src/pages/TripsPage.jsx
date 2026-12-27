import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { EmptyState, ErrorBanner, Loading, RoleBadge } from '../components/Status.jsx';
import { useToast } from '../toast.jsx';
import { rs } from '../lib/format.js';

export default function TripsPage() {
  const [state, setState] = useState({ status: 'loading', trips: [], error: '' });
  const [title, setTitle] = useState('');
  const [budget, setBudget] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const navigate = useNavigate();

  const load = useCallback(async () => {
    setState(s => ({ ...s, status: 'loading' }));
    try {
      const r = await api('/trips');
      setState({ status: 'ready', trips: r.trips, error: '' });
    } catch (err) {
      setState({ status: 'error', trips: [], error: err.message });
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function create(demo) {
    setFormError('');
    setBusy(true);
    try {
      const t = await api('/trips', { method: 'POST', body: { title: demo ? (title.trim() || 'Hunza & Skardu Expedition, Autumn 2026') : title.trim(), budget: demo ? undefined : budget, demo } });
      toast(demo ? 'Demo trip loaded with 7 expenses and 2 payments' : 'Trip created');
      navigate(`/trips/${t.id}`);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="card">
        <h1>Your trips</h1>
        {state.status === 'loading' && <Loading label="Loading your trips…" />}
        {state.status === 'error' && <ErrorBanner message={state.error} onRetry={load} />}
        {state.status === 'ready' && state.trips.length === 0 && (
          <EmptyState title="No trips yet">Create your first group below, or load the Hunza &amp; Skardu demo trip to explore every feature.</EmptyState>
        )}
        {state.status === 'ready' && state.trips.length > 0 && (
          <ul className="trip-list">
            {state.trips.map(t => (
              <li key={t.id}>
                <Link to={`/trips/${t.id}`} className="trip-link">
                  <span><strong>{t.title}</strong><br /><span className="muted">{t.memberCount} members · budget {t.budgetPaisa ? rs(t.budgetPaisa) : 'not set'}</span></span>
                  <RoleBadge role={t.myRole} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>Start a new trip</h2>
        {formError && <p className="form-alert" role="alert">{formError}</p>}
        <form className="row-form" onSubmit={e => { e.preventDefault(); create(false); }}>
          <div className="field grow">
            <label htmlFor="title">Trip name</label>
            <input id="title" value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Naran weekend" maxLength={80} />
          </div>
          <div className="field">
            <label htmlFor="budget">Budget (Rs, optional)</label>
            <input id="budget" inputMode="decimal" value={budget} onChange={e => setBudget(e.target.value)} placeholder="75000" />
          </div>
          <button className="btn btn-primary" disabled={busy}>Create trip</button>
          <button type="button" className="btn btn-outline" disabled={busy} onClick={() => create(true)}>Load Hunza demo trip</button>
        </form>
        <p className="hint">You become the trip leader. Add friends later, as guests or by linking their account username.</p>
      </section>
    </>
  );
}
