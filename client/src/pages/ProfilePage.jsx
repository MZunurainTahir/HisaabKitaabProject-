import { useState } from 'react';
import { Camera, KeyRound, Moon, Sun, UserCheck } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { CURRENCIES, passwordStrength, today } from '../lib/format.js';
import { useToast } from '../toast.jsx';

export default function ProfilePage() {
  const { user, setUser, theme, setTheme } = useAuth();
  const toast = useToast();

  const [profile, setProfile] = useState({
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    dob: user?.dob || '',
    defaultCurrency: user?.defaultCurrency || 'PKR'
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileErr, setProfileErr] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [savingPw, setSavingPw] = useState(false);
  const [pwErr, setPwErr] = useState('');

  const strength = passwordStrength(pw.newPassword);
  const initials = `${user?.firstName?.[0] || ''}${user?.lastName?.[0] || ''}`.toUpperCase() || 'HK';

  async function saveProfile(e) {
    e.preventDefault();
    setProfileErr('');
    setSavingProfile(true);
    try {
      const r = await api('/auth/profile', {
        method: 'PATCH',
        body: {
          firstName: profile.firstName.trim(),
          lastName: profile.lastName.trim(),
          dob: profile.dob,
          defaultCurrency: profile.defaultCurrency
        }
      });
      setUser(r.user);
      toast('Profile settings saved');
    } catch (err) {
      setProfileErr(err.message);
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleAvatarUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const r = await api('/uploads/avatar', { method: 'POST', body: fd, isForm: true });
      if (r.user) setUser(r.user);
      toast('Avatar updated in Supabase Storage');
    } catch (err) {
      toast(err.message, { kind: 'error' });
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  }

  async function changePassword(e) {
    e.preventDefault();
    setPwErr('');
    if (!strength.valid) return setPwErr('New password does not meet all security requirements.');
    if (pw.newPassword !== pw.confirmPassword) return setPwErr('New passwords do not match.');
    setSavingPw(true);
    try {
      await api('/auth/change-password', { method: 'POST', body: pw });
      setPw({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast('Password updated securely');
    } catch (err) {
      setPwErr(err.message);
    } finally {
      setSavingPw(false);
    }
  }

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Profile &amp; Settings</h1>
          <p className="muted">Manage your personal details, avatar, default currency, theme, and password security.</p>
        </div>
      </div>

      <div className="grid-2 gap">
        <section className="card">
          <div className="card-head">
            <h2><UserCheck size={18} style={{ verticalAlign: 'middle' }} /> Personal Information</h2>
          </div>

          <div className="avatar-row">
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt={user.displayName} className="avatar-lg" />
            ) : (
              <span className="avatar-lg avatar-fallback">{initials}</span>
            )}
            <div>
              <strong>{user?.displayName}</strong>
              <p className="muted" style={{ margin: '2px 0 8px' }}>{user?.email}</p>
              <label htmlFor="avatar-file" className="btn btn-sm btn-outline upload-trigger">
                <Camera size={14} /> {uploadingAvatar ? 'Uploading…' : 'Upload avatar'}
              </label>
              <input
                id="avatar-file"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleAvatarUpload}
                disabled={uploadingAvatar}
                style={{ display: 'none' }}
              />
            </div>
          </div>

          {profileErr && <p className="form-alert" role="alert">{profileErr}</p>}

          <form onSubmit={saveProfile} style={{ marginTop: 16 }}>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="p-fn">First Name</label>
                <input id="p-fn" value={profile.firstName} onChange={e => setProfile({ ...profile, firstName: e.target.value })} required />
              </div>
              <div className="field">
                <label htmlFor="p-ln">Last Name</label>
                <input id="p-ln" value={profile.lastName} onChange={e => setProfile({ ...profile, lastName: e.target.value })} required />
              </div>
              <div className="field">
                <label htmlFor="p-dob">Date of Birth</label>
                <input id="p-dob" type="date" max={today()} value={profile.dob} onChange={e => setProfile({ ...profile, dob: e.target.value })} required />
              </div>
              <div className="field">
                <label htmlFor="p-cur">Default Currency</label>
                <select id="p-cur" value={profile.defaultCurrency} onChange={e => setProfile({ ...profile, defaultCurrency: e.target.value })}>
                  {CURRENCIES.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
            </div>

            <div className="theme-row">
              <div>
                <strong>Appearance Theme</strong>
                <p className="muted" style={{ margin: 0 }}>Switch between light and dark fintech surfaces.</p>
              </div>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              >
                {theme === 'dark' ? <><Sun size={15} /> Switch to Light</> : <><Moon size={15} /> Switch to Dark</>}
              </button>
            </div>

            <div className="actions" style={{ marginTop: 14 }}>
              <button className="btn btn-primary" disabled={savingProfile}>
                {savingProfile ? 'Saving…' : 'Save Profile'}
              </button>
            </div>
          </form>
        </section>

        <section className="card">
          <div className="card-head">
            <h2><KeyRound size={18} style={{ verticalAlign: 'middle' }} /> Change Password</h2>
          </div>
          <p className="muted">Use a strong password with at least 8 characters, uppercase, lowercase, a digit, and a symbol.</p>
          {pwErr && <p className="form-alert" role="alert">{pwErr}</p>}

          <form onSubmit={changePassword}>
            <div className="field">
              <label htmlFor="pw-cur">Current Password</label>
              <input
                id="pw-cur"
                type="password"
                value={pw.currentPassword}
                onChange={e => setPw({ ...pw, currentPassword: e.target.value })}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="pw-new">New Password</label>
              <input
                id="pw-new"
                type="password"
                value={pw.newPassword}
                onChange={e => setPw({ ...pw, newPassword: e.target.value })}
                required
              />
              {pw.newPassword && (
                <small className="muted">Strength: <strong>{strength.label}</strong> ({strength.score}/5 rules)</small>
              )}
            </div>
            <div className="field">
              <label htmlFor="pw-conf">Confirm New Password</label>
              <input
                id="pw-conf"
                type="password"
                value={pw.confirmPassword}
                onChange={e => setPw({ ...pw, confirmPassword: e.target.value })}
                required
              />
            </div>
            <div className="actions" style={{ marginTop: 14 }}>
              <button className="btn btn-primary" disabled={savingPw}>
                {savingPw ? 'Updating…' : 'Update Password'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
