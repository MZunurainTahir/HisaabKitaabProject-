import { useMemo, useState } from 'react';
import { CATEGORIES, CURRENCIES, SPLIT_LABEL, rs, today } from '../lib/format.js';

const RATES = { PKR: 1, USD: 280, AED: 76, SAR: 74.5, GBP: 355, EUR: 305 };

function initial(trip, editing) {
  if (editing) {
    const total = editing.amountPaisa;
    const values = {};
    editing.shares.forEach(s => {
      values[s.member] = editing.splitMode === 'percent' ? String(+(s.paisa / total * 100).toFixed(2)) : editing.splitMode === 'exact' ? String(s.paisa / 100) : String(s.paisa);
    });
    return {
      description: editing.description, amount: String(editing.originalPaisa / 100), currency: editing.currency, paidBy: editing.paidBy,
      date: editing.date, category: editing.category, note: editing.note, splitMode: editing.splitMode,
      participants: editing.shares.map(s => s.member), values
    };
  }
  return {
    description: '', amount: '', currency: 'PKR', paidBy: trip.myMemberId || trip.members[0].id, date: today(), category: 'Food', note: '',
    splitMode: 'equal', participants: trip.members.map(m => m.id), values: {}
  };
}

/** Add / correct an expense. The server recomputes and validates everything; this form only helps the user. */
export default function ExpenseForm({ trip, editing, onSubmit, onCancel }) {
  const [f, setF] = useState(() => initial(trip, editing));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = k => e => setF({ ...f, [k]: e.target.value });

  const totalPaisa = useMemo(() => {
    const n = parseFloat(f.amount);
    return Number.isFinite(n) && n > 0 ? Math.round(Math.round(n * 100) * RATES[f.currency]) : 0;
  }, [f.amount, f.currency]);

  const typed = f.participants.reduce((s, id) => s + (parseFloat(f.values[id]) || 0), 0);
  const hint = {
    exact: totalPaisa ? `Allocated ${rs(Math.round(typed * 100))} of ${rs(totalPaisa)}` : 'Enter the amount first',
    percent: `Total ${typed.toFixed(1)}% (must be 100%)`,
    shares: `Total ${typed} shares`
  }[f.splitMode];

  function toggle(id) {
    setF({ ...f, participants: f.participants.includes(id) ? f.participants.filter(x => x !== id) : [...f.participants, id] });
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const values = {};
      if (f.splitMode !== 'equal') f.participants.forEach(id => { values[id] = f.values[id] ?? '0'; });
      await onSubmit({
        description: f.description, amount: f.amount, currency: f.currency, paidBy: f.paidBy, date: f.date, category: f.category,
        note: f.note, splitMode: f.splitMode, participants: f.participants, ...(f.splitMode !== 'equal' && { values })
      });
      if (!editing) setF(initial(trip, null));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card expense-form" onSubmit={submit} noValidate aria-labelledby="form-title">
      <h2 id="form-title">{editing ? 'Correct expense' : 'Add an expense'}</h2>
      <div className="grid-2">
        <div className="field">
          <label htmlFor="description">Description *</label>
          <input id="description" value={f.description} onChange={set('description')} maxLength={60} required placeholder="e.g. Trout fish dinner" />
        </div>
        <div className="field amount-field">
          <label htmlFor="amount">Amount *</label>
          <div className="input-group">
            <input id="amount" inputMode="decimal" value={f.amount} onChange={set('amount')} required placeholder="7800" />
            <select aria-label="Currency" value={f.currency} onChange={set('currency')}>{CURRENCIES.map(c => <option key={c}>{c}</option>)}</select>
          </div>
          {f.currency !== 'PKR' && totalPaisa > 0 && <span className="hint">≈ {rs(totalPaisa)} at 1 {f.currency} = Rs {RATES[f.currency]}</span>}
        </div>
        <div className="field">
          <label htmlFor="paidBy">Paid by *</label>
          <select id="paidBy" value={f.paidBy} onChange={set('paidBy')}>{trip.members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
        </div>
        <div className="field">
          <label htmlFor="date">Date *</label>
          <input id="date" type="date" value={f.date} max={today()} onChange={set('date')} required />
        </div>
        <div className="field">
          <label htmlFor="category">Category *</label>
          <select id="category" value={f.category} onChange={set('category')}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select>
        </div>
        <div className="field">
          <label htmlFor="splitMode">Split method *</label>
          <select id="splitMode" value={f.splitMode} onChange={set('splitMode')}>
            {Object.entries(SPLIT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor="note">Note (optional)</label>
        <input id="note" value={f.note} onChange={set('note')} maxLength={120} placeholder="e.g. Paid via JazzCash" />
      </div>

      <fieldset className="split-box">
        <legend>Split between ({f.participants.length} of {trip.members.length})</legend>
        <div className="split-grid">
          {trip.members.map(m => {
            const on = f.participants.includes(m.id);
            return (
              <div className="split-item" key={m.id}>
                <label className="check"><input type="checkbox" checked={on} onChange={() => toggle(m.id)} /> {m.name}</label>
                {on && f.splitMode !== 'equal' && (
                  <input aria-label={`${SPLIT_LABEL[f.splitMode]} for ${m.name}`} inputMode="decimal" className="split-input" placeholder={f.splitMode === 'percent' ? '%' : f.splitMode === 'shares' ? 'shares' : 'Rs'}
                    value={f.values[m.id] ?? ''} onChange={e => setF({ ...f, values: { ...f.values, [m.id]: e.target.value } })} />
                )}
              </div>
            );
          })}
        </div>
        {hint && <p className="hint" aria-live="polite">{hint}</p>}
      </fieldset>

      {error && <p className="form-alert" role="alert">{error}</p>}
      <div className="actions">
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save correction' : '+ Add expense'}</button>
        {editing && <button type="button" className="btn btn-outline" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
