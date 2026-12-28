import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';

/**
 * Loads everything the trip page needs (trip, summary, payments, activity, filtered expenses)
 * and exposes loading / error state plus reload helpers.
 */
export function useTripData(tripId, filters) {
  const [core, setCore] = useState({ status: 'loading', error: '', trip: null, summary: null, settlements: [], activity: [], topExpenses: [], categoryTotals: {} });
  const [list, setList] = useState({ status: 'loading', error: '', expenses: [] });
  const seq = useRef(0);

  const loadCore = useCallback(async () => {
    try {
      const [trip, summary, s, a, top, cat] = await Promise.all([
        api(`/trips/${tripId}`), api(`/trips/${tripId}/summary`), api(`/trips/${tripId}/settlements`), api(`/trips/${tripId}/activity`),
        api(`/trips/${tripId}/top-expenses`), api(`/trips/${tripId}/category-totals`)
      ]);
      setCore({ status: 'ready', error: '', trip, summary, settlements: s.settlements, activity: a.activity, topExpenses: top.expenses, categoryTotals: cat.totals });
    } catch (err) {
      setCore(c => ({ ...c, status: 'error', error: err.message, notFound: err.status === 404 }));
    }
  }, [tripId]);

  const filterKey = JSON.stringify(filters);
  const loadExpenses = useCallback(async () => {
    const mine = ++seq.current; // ignore out-of-order responses while typing in the search box
    setList(l => ({ ...l, status: 'loading' }));
    try {
      const r = await api(`/trips/${tripId}/expenses`, { query: JSON.parse(filterKey) });
      if (mine === seq.current) setList({ status: 'ready', error: '', expenses: r.expenses });
    } catch (err) {
      if (mine === seq.current) setList({ status: 'error', error: err.message, expenses: [] });
    }
  }, [tripId, filterKey]);

  useEffect(() => { loadCore(); }, [loadCore]);
  useEffect(() => {
    const t = setTimeout(loadExpenses, 250); // small debounce for the search box
    return () => clearTimeout(t);
  }, [loadExpenses]);

  const reloadAll = useCallback(() => Promise.all([loadCore(), loadExpenses()]), [loadCore, loadExpenses]);
  return { core, list, reloadAll, loadCore };
}
