import { useState } from 'react';
import { Check, X, ArrowRight } from 'lucide-react';
import { prettyDate, rs } from '../lib/format.js';
import { EmptyState } from './Status.jsx';

export default function Payments({ summary, settlements, group, canWrite, onPropose, onResolve, busyId }) {
  const name = id => group.members.find(m => m.id === id)?.name ?? '?';
  const max = Math.max(1, ...summary.members.map(m => Math.abs(m.net)));
  const isPrivileged = group.myRole === 'OWNER' || group.myRole === 'ADMIN';

  const [custom, setCustom] = useState({
    from: group.myMemberId || group.members[0]?.id || '',
    to: group.members.find(m => m.id !== group.myMemberId)?.id || group.members[0]?.id || '',
    amount: '',
    note: ''
  });
  const [formErr, setFormErr] = useState('');

  async function submitCustom(e) {
    e.preventDefault();
    setFormErr('');
    const num = Number(custom.amount);
    if (!Number.isFinite(num) || num <= 0) return setFormErr('Enter a positive settlement amount.');
    if (custom.from === custom.to) return setFormErr('Payer and receiver must be different members.');
    try {
      await onPropose(custom.from, custom.to, Math.round(num * 100), custom.note.trim());
      setCustom(c => ({ ...c, amount: '', note: '' }));
    } catch (err) {
      setFormErr(err.message);
    }
  }

  return (
    <div className="stack">
      <section className="card">
        <h2>Member net balances</h2>
        <ul className="balance-list">
          {summary.members.map(m => (
            <li key={m.id}>
              <span className="balance-name">{m.name}</span>
              <span className="balance-track" aria-hidden="true">
                <span className={`balance-fill ${m.net >= 0 ? 'pos' : 'neg'}`} style={{ width: `${(Math.abs(m.net) / max) * 100}%` }} />
              </span>
              <span className={`balance-amt mono ${m.net > 0 ? 'pos-text' : m.net < 0 ? 'neg-text' : ''}`}>
                {m.net > 0 ? 'owed ' : m.net < 0 ? 'owes ' : 'settled '}
                {m.net !== 0 && rs(Math.abs(m.net))}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Minimum-cash-flow debt simplification</h2>
          <span className="pill">{summary.debts.length} transfer{summary.debts.length === 1 ? '' : 's'} needed</span>
        </div>
        {summary.debts.length === 0 ? (
          <EmptyState title="Everyone is settled up!">No transfers are needed right now.</EmptyState>
        ) : (
          <ul className="debts">
            {summary.debts.map(d => {
              const mine = d.from === group.myMemberId;
              const allowed = canWrite && (mine || isPrivileged);
              return (
                <li key={`${d.from}-${d.to}`}>
                  <span className="debt-line">
                    <strong>{name(d.from)}</strong> <ArrowRight size={14} /> <strong>{name(d.to)}</strong>{' '}
                    <b className="amt mono">{rs(d.amount)}</b>
                  </span>
                  {allowed && (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={busyId === 'new'}
                      onClick={() => onPropose(d.from, d.to, d.amount, 'Simplified debt settlement')}
                    >
                      {mine ? 'Mark paid' : 'Record settlement'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="hint">Recorded settlements stay pending until confirmed by the receiver (or an Owner/Admin).</p>
      </section>

      {canWrite && group.members.length >= 2 && (
        <form className="card" onSubmit={submitCustom}>
          <h2>Record partial or custom settlement</h2>
          {formErr && <p className="form-alert" role="alert">{formErr}</p>}
          <div className="grid-4">
            <div className="field">
              <label htmlFor="s-from">From (payer)</label>
              <select
                id="s-from"
                value={custom.from}
                disabled={!isPrivileged}
                onChange={e => setCustom({ ...custom, from: e.target.value })}
              >
                {group.members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="s-to">To (receiver)</label>
              <select id="s-to" value={custom.to} onChange={e => setCustom({ ...custom, to: e.target.value })}>
                {group.members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="s-amt">Amount (Rs)</label>
              <input
                id="s-amt"
                inputMode="decimal"
                placeholder="1500"
                value={custom.amount}
                onChange={e => setCustom({ ...custom, amount: e.target.value })}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="s-note">Reference / Note</label>
              <input
                id="s-note"
                placeholder="Raast / JazzCash ref"
                maxLength={200}
                value={custom.note}
                onChange={e => setCustom({ ...custom, note: e.target.value })}
              />
            </div>
          </div>
          <div className="actions" style={{ marginTop: 12 }}>
            <button className="btn btn-outline" disabled={busyId === 'new'}>Record settlement</button>
          </div>
        </form>
      )}

      <section className="card">
        <h2>
          Immutable settlement history{' '}
          {summary.pendingSettlements > 0 && <span className="badge badge-warn">{summary.pendingSettlements} pending</span>}
        </h2>
        {settlements.length === 0 ? (
          <EmptyState title="No settlements recorded yet." />
        ) : (
          <ul className="payments">
            {settlements.map(s => (
              <li key={s.id}>
                <div>
                  <strong>{s.fromName || name(s.from)} <ArrowRight size={13} style={{ verticalAlign: 'middle' }} /> {s.toName || name(s.to)}</strong>{' '}
                  <span className="amt mono">{rs(s.amountPaisa)}</span>
                  <br />
                  <span className="muted">
                    {prettyDate(String(s.createdAt).slice(0, 10))}
                    {s.note ? ` · ${s.note}` : ''}
                  </span>
                </div>
                <div className="pay-actions">
                  <span className={`badge badge-${s.status}`}>{s.status}</span>
                  {s.canResolve && (
                    <>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={busyId === s.id}
                        onClick={() => onResolve(s.id, 'confirm')}
                      >
                        <Check size={14} /> Confirm
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        disabled={busyId === s.id}
                        onClick={() => onResolve(s.id, 'reject')}
                      >
                        <X size={14} /> Reject
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
