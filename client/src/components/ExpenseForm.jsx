import { useMemo, useState } from 'react';
import { Paperclip, Trash2, UploadCloud } from 'lucide-react';
import { api } from '../api.js';
import { CATEGORIES, CURRENCIES, RATES, SPLIT_LABEL, rs, today } from '../lib/format.js';

function initial(group, editing) {
  if (editing) {
    const total = editing.amountPaisa;
    const values = {};
    editing.shares.forEach(s => {
      values[s.member] = editing.splitMode === 'percent'
        ? String(+((s.paisa / total) * 100).toFixed(2))
        : editing.splitMode === 'exact'
          ? String(s.paisa / 100)
          : String(s.paisa);
    });
    return {
      description: editing.description,
      amount: String(editing.originalPaisa / 100),
      currency: editing.currency,
      paidBy: editing.paidBy,
      date: editing.date,
      category: editing.category,
      note: editing.note || '',
      splitMode: editing.splitMode,
      participants: editing.shares.map(s => s.member),
      values,
      receiptUrl: editing.receiptUrl || null
    };
  }
  return {
    description: '',
    amount: '',
    currency: group.currency || 'PKR',
    paidBy: group.myMemberId || group.members[0]?.id || '',
    date: today(),
    category: 'Food',
    note: '',
    splitMode: 'equal',
    participants: group.members.map(m => m.id),
    values: {},
    receiptUrl: null
  };
}

export default function ExpenseForm({ group, editing, onSubmit, onCancel }) {
  const [f, setF] = useState(() => initial(group, editing));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const set = k => e => {
    const val = e.target.value;
    setF(prev => ({ ...prev, [k]: val }));
  };

  const totalPaisa = useMemo(() => {
    const n = parseFloat(f.amount);
    return Number.isFinite(n) && n > 0 ? Math.round(Math.round(n * 100) * (RATES[f.currency] || 1)) : 0;
  }, [f.amount, f.currency]);

  const typed = f.participants.reduce((s, id) => s + (parseFloat(f.values[id]) || 0), 0);
  const hint = {
    equal: totalPaisa && f.participants.length
      ? `≈ ${rs(Math.floor(totalPaisa / f.participants.length))} per person`
      : 'Split equally among selected participants',
    exact: totalPaisa
      ? `Allocated ${rs(Math.round(typed * 100))} of ${rs(totalPaisa)}`
      : 'Enter total amount first',
    percent: `Total ${typed.toFixed(1)}% (must equal 100%)`,
    shares: `Total ${typed} shares`
  }[f.splitMode];

  function toggle(id) {
    setF(prev => ({
      ...prev,
      participants: prev.participants.includes(id)
        ? prev.participants.filter(x => x !== id)
        : [...prev.participants, id]
    }));
  }

  async function handleReceiptUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api('/uploads/receipt', { method: 'POST', body: fd, isForm: true });
      setF(prev => ({ ...prev, receiptUrl: res.url }));
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const values = {};
      if (f.splitMode !== 'equal') f.participants.forEach(id => { values[id] = f.values[id] ?? '0'; });
      await onSubmit({
        description: f.description,
        amount: f.amount,
        currency: f.currency,
        paidBy: f.paidBy,
        date: f.date,
        category: f.category,
        note: f.note,
        splitMode: f.splitMode,
        participants: f.participants,
        receiptUrl: f.receiptUrl || null,
        ...(f.splitMode !== 'equal' && { values })
      });
      if (!editing) setF(initial(group, null));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card expense-form" onSubmit={submit} noValidate aria-labelledby="form-title">
      <div className="card-head">
        <h2 id="form-title">{editing ? 'Edit expense' : 'Add expense'}</h2>
        <span className="pill">Exact paisa reconciliation</span>
      </div>

      <div className="grid-2">
        <div className="field">
          <label htmlFor="description">Title / Description *</label>
          <input id="description" value={f.description} onChange={set('description')} maxLength={80} required placeholder="e.g. Trout fish dinner at Attabad" />
        </div>

        <div className="field amount-field">
          <label htmlFor="amount">Amount *</label>
          <div className="input-group">
            <input id="amount" inputMode="decimal" value={f.amount} onChange={set('amount')} required placeholder="7800" />
            <select aria-label="Currency" value={f.currency} onChange={set('currency')}>
              {CURRENCIES.map(c => <option key={c}>{c}</option>)}
            </select>
          </div>
          {f.currency !== 'PKR' && totalPaisa > 0 && (
            <span className="hint">≈ {rs(totalPaisa)} (1 {f.currency} = Rs {RATES[f.currency]})</span>
          )}
        </div>

        <div className="field">
          <label htmlFor="paidBy">Paid by *</label>
          <select id="paidBy" value={f.paidBy} onChange={set('paidBy')}>
            {group.members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>

        <div className="field">
          <label htmlFor="date">Date *</label>
          <input id="date" type="date" value={f.date} max={today()} onChange={set('date')} required />
        </div>

        <div className="field">
          <label htmlFor="category">Category *</label>
          <select id="category" value={f.category} onChange={set('category')}>
            {CATEGORIES.map(c => <option key={c}>{c}</option>)}
          </select>
        </div>

        <div className="field">
          <label htmlFor="splitMode">Split mode *</label>
          <select id="splitMode" value={f.splitMode} onChange={set('splitMode')}>
            {Object.entries(SPLIT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
      </div>

      <div className="grid-2" style={{ marginTop: 10 }}>
        <div className="field">
          <label htmlFor="note">Notes (optional)</label>
          <input id="note" value={f.note} onChange={set('note')} maxLength={240} placeholder="e.g. Paid via JazzCash or Raast" />
        </div>

        <div className="field">
          <label htmlFor="receipt-upload">Receipt attachment (optional)</label>
          <div className="receipt-upload-row">
            <label htmlFor="receipt-upload" className="btn btn-sm btn-outline upload-trigger">
              <UploadCloud size={15} /> {uploading ? 'Uploading…' : f.receiptUrl ? 'Replace receipt' : 'Upload receipt'}
            </label>
            <input
              id="receipt-upload"
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              onChange={handleReceiptUpload}
              disabled={uploading}
              style={{ display: 'none' }}
            />
            {f.receiptUrl && (
              <span className="receipt-chip">
                <Paperclip size={13} /> Attached
                <button type="button" className="btn-icon-sm" aria-label="Remove receipt" onClick={() => setF(prev => ({ ...prev, receiptUrl: null }))}>
                  <Trash2 size={13} />
                </button>
              </span>
            )}
          </div>
        </div>
      </div>

      <fieldset className="split-box">
        <legend>Split among ({f.participants.length} of {group.members.length} members)</legend>
        <div className="split-grid">
          {group.members.map(m => {
            const on = f.participants.includes(m.id);
            return (
              <div className="split-item" key={m.id}>
                <label className="check">
                  <input type="checkbox" checked={on} onChange={() => toggle(m.id)} /> {m.name}
                </label>
                {on && f.splitMode !== 'equal' && (
                  <input
                    aria-label={`${SPLIT_LABEL[f.splitMode]} for ${m.name}`}
                    inputMode="decimal"
                    className="split-input"
                    placeholder={f.splitMode === 'percent' ? '%' : f.splitMode === 'shares' ? 'shares' : 'Rs'}
                    value={f.values[m.id] ?? ''}
                    onChange={e => {
                      const val = e.target.value;
                      setF(prev => ({ ...prev, values: { ...prev.values, [m.id]: val } }));
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
        {hint && <p className="hint" aria-live="polite">{hint}</p>}
      </fieldset>

      {error && <p className="form-alert" role="alert">{error}</p>}
      <div className="actions">
        <button type="submit" className="btn btn-primary" disabled={busy || uploading}>
          {busy ? 'Saving…' : editing ? 'Save changes' : '+ Add expense'}
        </button>
        {editing && <button type="button" className="btn btn-outline" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
