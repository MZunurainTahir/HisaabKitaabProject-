import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

export default function AuthPage({ mode }) {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: '', displayName: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isRegister = mode === 'register';
  const set = k => e => setForm({ ...form, [k]: e.target.value });

  if (user) return <Navigate to="/" replace />;

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (isRegister) await register(form.username, form.displayName, form.password);
      else await login(form.username, form.password);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-card card" aria-labelledby="auth-title">
      <h1 id="auth-title">{isRegister ? 'Create your account' : 'Sign in to your ledger'}</h1>
      <p className="muted">Trips, members and expenses are stored in MongoDB. What you can do depends on your role in each trip.</p>
      {error && <p className="form-alert" role="alert">{error}</p>}
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="username">Username</label>
          <input id="username" value={form.username} onChange={set('username')} autoComplete="username" required minLength={3} maxLength={24} />
        </div>
        {isRegister && (
          <div className="field">
            <label htmlFor="displayName">Your name</label>
            <input id="displayName" value={form.displayName} onChange={set('displayName')} autoComplete="name" required minLength={2} maxLength={30} />
          </div>
        )}
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" type="password" value={form.password} onChange={set('password')} autoComplete={isRegister ? 'new-password' : 'current-password'} required minLength={isRegister ? 8 : 1} maxLength={72} />
          {isRegister && <span className="hint">At least 8 characters.</span>}
        </div>
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}</button>
      </form>
      <p className="auth-switch">
        {isRegister ? <>Already registered? <Link to="/login">Sign in</Link></> : <>New here? <Link to="/register">Create an account</Link></>}
      </p>
    </section>
  );
}
