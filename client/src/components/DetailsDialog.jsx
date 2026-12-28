import { useEffect, useRef } from 'react';
import { ExternalLink, FileText } from 'lucide-react';
import { SPLIT_LABEL, prettyDate, rs } from '../lib/format.js';

export default function DetailsDialog({ expense, members, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (expense && d && !d.open) d.showModal();
    if (!expense && d?.open) d.close();
  }, [expense]);

  const name = id => members.find(m => m.id === id)?.name ?? 'Unknown';

  return (
    <dialog ref={ref} className="dialog" onClose={onClose} aria-labelledby="dlg-title">
      {expense && (
        <>
          <h2 id="dlg-title">{expense.description}</h2>
          <p className="muted">
            {prettyDate(expense.date)} · {expense.category} · {SPLIT_LABEL[expense.splitMode]}
          </p>
          <p>
            Total <strong className="mono">{rs(expense.amountPaisa)}</strong>, paid by <strong>{name(expense.paidBy)}</strong>
          </p>
          <table className="table">
            <thead>
              <tr><th>Member</th><th className="num">Share</th></tr>
            </thead>
            <tbody>
              {expense.shares.map(s => (
                <tr key={s.member}>
                  <td>{name(s.member)}</td>
                  <td className="num mono">{rs(s.paisa)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {expense.note && <p className="note">“{expense.note}”</p>}
          {expense.receiptUrl && (
            <div className="receipt-preview">
              <p className="muted" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <FileText size={14} /> Attached Receipt
              </p>
              {expense.receiptUrl.endsWith('.pdf') ? (
                <a href={expense.receiptUrl} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline">
                  Open PDF Receipt <ExternalLink size={14} />
                </a>
              ) : (
                <a href={expense.receiptUrl} target="_blank" rel="noreferrer">
                  <img src={expense.receiptUrl} alt="Expense receipt" className="receipt-img" />
                </a>
              )}
            </div>
          )}
          <div className="actions" style={{ marginTop: 16 }}>
            <button type="button" className="btn btn-primary" onClick={() => ref.current.close()}>Close</button>
          </div>
        </>
      )}
    </dialog>
  );
}
