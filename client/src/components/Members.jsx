import { useState } from 'react';
import { Copy, Archive, ArchiveRestore } from 'lucide-react';
import { GROUP_CATEGORIES, ROLE_LABEL } from '../lib/format.js';
import { useToast } from '../toast.jsx';
import { RoleBadge } from './Status.jsx';

export default function Members({ group, onAdd, onRole, onRemove, onUpdateGroup }) {
  const toast = useToast();
  const isOwner = group.myRole === 'OWNER';
  const isAdmin = group.myRole === 'ADMIN';
  const isPrivileged = isOwner || isAdmin;

  const [form, setForm] = useState({ name: '', email: '', role: 'MEMBER' });
  const [error, setError] = useState('');
  const [settings, setSettings] = useState({
    title: group.title,
    description: group.description || '',
    category: group.category || 'Trips',
    budget: group.budgetPaisa ? String(group.budgetPaisa / 100) : ''
  });
  const [settingsError, setSettingsError] = useState('');

  const inviteUrl = `${window.location.origin}/invite/${group.inviteCode}`;

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      toast('Shareable invite link copied!');
    } catch {
      toast('Could not copy link', { kind: 'error' });
    }
  }

  async function add(e) {
    e.preventDefault();
    setError('');
    try {
      await onAdd({
        name: form.name,
        role: form.role,
        ...(form.email.trim() && { email: form.email.trim().toLowerCase() })
      });
      setForm({ name: '', email: '', role: 'MEMBER' });
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveSettings(e) {
    e.preventDefault();
    setSettingsError('');
    try {
      await onUpdateGroup({
        title: settings.title,
        description: settings.description,
        category: settings.category,
        budget: settings.budget
      });
    } catch (err) {
      setSettingsError(err.message);
    }
  }

  const availableRolesForAdd = isOwner
    ? Object.entries(ROLE_LABEL)
    : [['MEMBER', 'Member'], ['VIEWER', 'Viewer']];

  return (
    <div className="stack">
      <section className="card">
        <div className="card-head">
          <h2>Shareable invite link</h2>
          <span className="pill">Code: {group.inviteCode}</span>
        </div>
        <p className="muted">Share this link with friends or teammates so they can join directly with a Member role.</p>
        <div className="invite-box">
          <input type="text" readOnly value={inviteUrl} aria-label="Group invite link" />
          <button type="button" className="btn btn-primary" onClick={copyInvite}>
            <Copy size={15} /> Copy invite link
          </button>
        </div>
      </section>

      <section className="card">
        <h2>Group members ({group.members.length})</h2>
        <p className="muted">
          <strong>OWNER</strong> has full control · <strong>ADMIN</strong> manages members &amp; expenses · <strong>MEMBER</strong> splits &amp; settles · <strong>VIEWER</strong> is read-only.
        </p>
        <ul className="member-list">
          {group.members.map(m => {
            const canEditTarget = isOwner || (isAdmin && m.role !== 'OWNER' && m.role !== 'ADMIN');
            return (
              <li key={m.id}>
                <span>
                  <strong>{m.name}</strong> {m.isMe && <span className="badge badge-me">you</span>}{' '}
                  <span className="muted">{m.email ? m.email : m.hasAccount ? 'linked account' : 'guest member'}</span>
                </span>
                <span className="member-actions">
                  {canEditTarget ? (
                    <select aria-label={`Role of ${m.name}`} value={m.role} onChange={e => onRole(m, e.target.value)}>
                      {(isOwner ? Object.entries(ROLE_LABEL) : [['MEMBER', 'Member'], ['VIEWER', 'Viewer']]).map(([k, v]) => (
                        <option key={k} value={k}>{v}</option>
                      ))}
                    </select>
                  ) : (
                    <RoleBadge role={m.role} />
                  )}
                  {canEditTarget && m.role !== 'OWNER' && (
                    <button type="button" className="btn btn-sm btn-outline danger" onClick={() => onRemove(m)}>
                      Remove
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      {isPrivileged && (
        <>
          <form className="card" onSubmit={add}>
            <h2>Invite / add member</h2>
            {error && <p className="form-alert" role="alert">{error}</p>}
            <div className="grid-3">
              <div className="field">
                <label htmlFor="mn">Display Name *</label>
                <input id="mn" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} maxLength={24} required placeholder="e.g. Ayesha" />
              </div>
              <div className="field">
                <label htmlFor="me">Email (links registered user)</label>
                <input id="me" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="friend@example.com" />
              </div>
              <div className="field">
                <label htmlFor="mr">Role</label>
                <select id="mr" value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>
                  {availableRolesForAdd.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
            </div>
            <button className="btn btn-primary">+ Add member</button>
          </form>

          <form className="card" onSubmit={saveSettings}>
            <div className="card-head">
              <h2>Group settings</h2>
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => onUpdateGroup({ archived: !group.archivedAt })}
              >
                {group.archivedAt ? <><ArchiveRestore size={14} /> Unarchive group</> : <><Archive size={14} /> Archive group</>}
              </button>
            </div>
            {settingsError && <p className="form-alert" role="alert">{settingsError}</p>}
            <div className="grid-3">
              <div className="field">
                <label htmlFor="st">Group name</label>
                <input id="st" value={settings.title} onChange={e => setSettings({ ...settings, title: e.target.value })} maxLength={80} />
              </div>
              <div className="field">
                <label htmlFor="scat">Category</label>
                <select id="scat" value={settings.category} onChange={e => setSettings({ ...settings, category: e.target.value })}>
                  {GROUP_CATEGORIES.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="sb">Budget (Rs)</label>
                <input id="sb" inputMode="decimal" value={settings.budget} onChange={e => setSettings({ ...settings, budget: e.target.value })} placeholder="85000" />
              </div>
            </div>
            <div className="field" style={{ marginTop: 10 }}>
              <label htmlFor="sd">Description</label>
              <input id="sd" value={settings.description} onChange={e => setSettings({ ...settings, description: e.target.value })} maxLength={240} />
            </div>
            <div className="actions" style={{ marginTop: 12 }}>
              <button className="btn btn-primary">Save settings</button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}
