import { useEffect, useRef } from 'react';
import { SPLIT_LABEL, prettyDate, rs } from '../lib/format.js';

/** Native <dialog> (keyboard accessible, Esc closes) showing how one expense was split. */
export default function DetailsDialog({ expense, members, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (expense && d && !d.open) d.showModal();
    if (!expense && d?.open) d.close();
  }, [expense]);
  const name = id => members.find(m => m.id === id)?.name ?? '?';
  return (
    <dialog ref={ref} className="dialog" onClose={onClose} aria-labelledby="dlg-title">
      {expense && (
        <>
          <h2 id="dlg-title">{expense.description}</h2>
          <p className="muted">{prettyDate(expense.date)} · {expense.category} · {SPLIT_LABEL[expense.splitMode]}</p>
          <p>Total <strong>{rs(expense.amountPaisa)}</strong>, paid by <strong>{name(expense.paidBy)}</strong></p>
          <table className="table">
            <thead><tr><th>Member</th><th className="num">Share</th></tr></thead>
            <tbody>{expense.shares.map(s => <tr key={s.member}><td>{name(s.member)}</td><td className="num">{rs(s.paisa)}</td></tr>)}</tbody>
          </table>
          {expense.note && <p className="note">“{expense.note}”</p>}
          <button type="button" className="btn btn-primary" onClick={() => ref.current.close()}>Close</button>
        </>
      )}
    </dialog>
  );
}
