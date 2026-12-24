import { prettyDate, rs } from '../lib/format.js';
import { EmptyState } from './Status.jsx';

/** Net balances, suggested payments, and the NEW confirm/reject payment workflow. */
export default function Payments({ summary, settlements, trip, canWrite, onPropose, onResolve, busyId }) {
  const name = id => trip.members.find(m => m.id === id)?.name ?? '?';
  const max = Math.max(1, ...summary.members.map(m => Math.abs(m.net)));
  return (
    <div className="stack">
      <section className="card">
        <h2>Who owes whom</h2>
        <ul className="balance-list">
          {summary.members.map(m => (
            <li key={m.id}>
              <span className="balance-name">{m.name}</span>
              <span className="balance-track" aria-hidden="true">
                <span className={`balance-fill ${m.net >= 0 ? 'pos' : 'neg'}`} style={{ width: `${(Math.abs(m.net) / max) * 100}%` }} />
              </span>
              <span className={`balance-amt ${m.net > 0 ? 'pos-text' : m.net < 0 ? 'neg-text' : ''}`}>
                {m.net > 0 ? 'gets back ' : m.net < 0 ? 'owes ' : 'settled '}{m.net !== 0 && rs(Math.abs(m.net))}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2>Smart debt simplification</h2>
        {summary.debts.length === 0 ? (
          <EmptyState title="Everyone is settled up 🎉">No payments are needed right now.</EmptyState>
        ) : (
          <ul className="debts">
            {summary.debts.map(d => {
              const mine = d.from === trip.myMemberId;
              const allowed = canWrite && (mine || trip.myRole === 'leader');
              return (
                <li key={`${d.from}-${d.to}`}>
                  <span><strong>{name(d.from)}</strong> pays <strong>{name(d.to)}</strong> <b className="amt">{rs(d.amount)}</b></span>
                  {allowed && (
                    <button type="button" className="btn btn-sm btn-outline" disabled={busyId === 'new'}
                      onClick={() => onPropose(d.from, d.to, d.amount)}>
                      {mine ? 'I paid this' : 'Record payment'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="hint">A recorded payment stays <em>pending</em> until the person who receives the money (or the trip leader) confirms it.</p>
      </section>

      <section className="card">
        <h2>Payments {summary.pendingSettlements > 0 && <span className="badge badge-warn">{summary.pendingSettlements} pending</span>}</h2>
        {settlements.length === 0 ? <EmptyState title="No payments recorded yet." /> : (
          <ul className="payments">
            {settlements.map(s => (
              <li key={s.id}>
                <div>
                  <strong>{name(s.from)} ➔ {name(s.to)}</strong> <span className="amt">{rs(s.amountPaisa)}</span>
                  <br /><span className="muted">{prettyDate(String(s.createdAt).slice(0, 10))}</span>
                </div>
                <div className="pay-actions">
                  <span className={`badge badge-${s.status}`}>{s.status}</span>
                  {s.canResolve && (
                    <>
                      <button type="button" className="btn btn-sm btn-primary" disabled={busyId === s.id} onClick={() => onResolve(s.id, 'confirm')}>Confirm</button>
                      <button type="button" className="btn btn-sm btn-outline" disabled={busyId === s.id} onClick={() => onResolve(s.id, 'reject')}>Reject</button>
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
