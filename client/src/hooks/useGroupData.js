import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';

/** Loads core group data (info, summary, settlements, activity) + paginated/filtered expense list. */
export function useGroupData(groupId, filters) {
  const [core, setCore] = useState({ status: 'loading', group: null, summary: null, settlements: [], activity: [], error: '', notFound: false });
  const [list, setList] = useState({ status: 'loading', expenses: [], total: 0, page: 1, totalPages: 1, error: '' });
  const firstRun = useRef(true);
  const coreReq = useRef(0);
  const listReq = useRef(0);

  const loadCore = useCallback(async () => {
    const id = ++coreReq.current;
    setCore(c => ({ ...c, status: 'loading', error: '', notFound: false }));
    try {
      const base = `/groups/${groupId}`;
      const [group, summary, sRes, aRes] = await Promise.all([
        api(base),
        api(`${base}/summary`),
        api(`${base}/settlements`),
        api(`${base}/activity`)
      ]);
      if (id !== coreReq.current) return;
      setCore({ status: 'ready', group, summary, settlements: sRes.settlements, activity: aRes.activity, error: '', notFound: false });
    } catch (err) {
      if (id !== coreReq.current) return;
      setCore(c => ({ ...c, status: 'error', error: err.message, notFound: err.status === 404 }));
    }
  }, [groupId]);

  const loadList = useCallback(async f => {
    const id = ++listReq.current;
    setList(l => ({ ...l, status: 'loading', error: '' }));
    try {
      const r = await api(`/groups/${groupId}/expenses`, { query: f });
      if (id !== listReq.current) return;
      setList({
        status: 'ready',
        expenses: r.expenses,
        total: r.total,
        page: r.page,
        totalPages: r.totalPages,
        error: ''
      });
    } catch (err) {
      if (id !== listReq.current) return;
      setList(l => ({ ...l, status: 'error', error: err.message }));
    }
  }, [groupId]);

  useEffect(() => {
    firstRun.current = true;
    loadCore();
  }, [loadCore]);

  useEffect(() => {
    const delay = firstRun.current ? 0 : 280;
    firstRun.current = false;
    const t = setTimeout(() => loadList(filters), delay);
    return () => clearTimeout(t);
  }, [loadList, filters]);

  const reloadAll = useCallback(() => Promise.all([loadCore(), loadList(filters)]), [loadCore, loadList, filters]);

  return { core, list, reloadAll };
}
