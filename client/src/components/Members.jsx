import { useState } from 'react';
import { ROLE_LABEL } from '../lib/format.js';
import { RoleBadge } from './Status.jsx';

export default function Members({ trip, isLeader, onAdd, onRole, onRemove, onUpdateTrip }) {
  const [form, setForm] = useState({ name: '', username: '', role: 'member' });
  const [error, setError] = useState('');
  const [settings, setSettings] = useState({ title: trip.title, budget: trip.budgetPaisa ? String(trip.budgetPaisa / 100) : '' });
  const [settingsError, setSettingsError] = useState('');

  async function add(e) {
    e.preventDefault();
    setError('');
    try {
      await onAdd({ name: form.name, role: form.role, ...(form.username.trim() && { username: form.username.trim() }) });
      setForm({ name: '', username: '', role: 'member' });
    } catch (err) { setError(err.message); }
  }
  async function saveSettings(e) {
    e.preventDefault();
    setSettingsError('');
    try { await onUpdateTrip({ title: settings.title, budget: settings.budget }); } catch (err) { setSettingsError(err.message); }
  }

  return (
    <div className="stack">
      <section className="card">
        <h2>Group members ({trip.members.length})</h2>
        <p className="muted">
          Leaders manage the trip. Members add expenses and edit their own. Viewers can only look.
          {!isLeader && ' Only a leader can change this list.'}
        </p>
        <ul className="member-list">
          {trip.members.map(m => (
            <li key={m.id}>
              <span><strong>{m.name}</strong> {m.isMe && <span className="badge badge-me">you</span>} <span className="muted">{m.hasAccount ? 'has an account' : 'guest'}</span></span>
              <span className="member-actions">
                {isLeader ? (
                  <select aria-label={`Role of ${m.name}`} value={m.role} onChange={e => onRole(m, e.target.value)}>
                    {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                ) : <RoleBadge role={m.role} />}
                {isLeader && <button type="button" className="btn btn-sm btn-outline danger" onClick={() => onRemove(m)}>Remove</button>}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {isLeader && (
        <>
          <form className="card" onSubmit={add}>
            <h2>Add a member</h2>
            {error && <p className="form-alert" role="alert">{error}</p>}
            <div className="grid-3">
              <div className="field"><label htmlFor="mn">Name *</label><input id="mn" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} maxLength={20} required /></div>
              <div className="field"><label htmlFor="mu">Account username (optional)</label><input id="mu" value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} placeholder="links a registered user" maxLength={24} /></div>
              <div className="field"><label htmlFor="mr">Role</label>
                <select id="mr" value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>{Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            </div>
            <button className="btn btn-primary">+ Add member</button>
          </form>

          <form className="card" onSubmit={saveSettings}>
            <h2>Trip settings</h2>
            {settingsError && <p className="form-alert" role="alert">{settingsError}</p>}
            <div className="grid-2">
              <div className="field"><label htmlFor="st">Trip name</label><input id="st" value={settings.title} onChange={e => setSettings({ ...settings, title: e.target.value })} maxLength={80} /></div>
              <div className="field"><label htmlFor="sb">Budget (Rs)</label><input id="sb" inputMode="decimal" value={settings.budget} onChange={e => setSettings({ ...settings, budget: e.target.value })} placeholder="85000" /></div>
            </div>
            <button className="btn btn-primary">Save settings</button>
          </form>
        </>
      )}
    </div>
  );
}
