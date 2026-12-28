import { useCallback, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Check, Circle, Wallet } from 'lucide-react';
import { z } from 'zod';
import { useAuth } from '../auth.jsx';
import CaptchaWidget from '../components/CaptchaWidget.jsx';
import { maxDobForAge, passwordStrength, today } from '../lib/format.js';

const registerClientSchema = z.object({
  firstName: z.string().trim().min(2, 'First name must be at least 2 characters').max(40),
  lastName: z.string().trim().min(2, 'Last name must be at least 2 characters').max(40),
  email: z.string().trim().email('Please enter a valid email address'),
  dob: z.string().min(1, 'Date of birth is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  confirmPassword: z.string().min(1, 'Please confirm your password'),
  termsAccepted: z.literal(true, { errorMap: () => ({ message: 'You must accept the Terms & Privacy Policy' }) })
}).superRefine((d, ctx) => {
  if (d.password !== d.confirmPassword) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['confirmPassword'], message: 'Passwords do not match' });
  }
  if (d.dob > today()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['dob'], message: 'Date of birth cannot be in the future' });
  } else if (d.dob > maxDobForAge(13)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['dob'], message: 'You must be at least 13 years old to sign up' });
  }
});

const loginClientSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required')
});

export default function AuthPage({ mode }) {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const captchaRef = useRef(null);

  const isRegister = mode === 'register';
  const nextPath = new URLSearchParams(location.search).get('next') || '/dashboard';

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    dob: '',
    password: '',
    confirmPassword: '',
    termsAccepted: false,
    rememberMe: true
  });
  const [captcha, setCaptcha] = useState({ captchaToken: '', captchaAnswer: '' });
  const [showPw, setShowPw] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = k => e => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const onCaptchaChange = useCallback(val => setCaptcha(val), []);

  if (user) return <Navigate to={nextPath} replace />;

  const strength = passwordStrength(form.password);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setFieldErrors({});

    const parsed = isRegister
      ? registerClientSchema.safeParse(form)
      : loginClientSchema.safeParse(form);

    if (!parsed.success) {
      const errs = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] || 'form';
        if (!errs[key]) errs[key] = issue.message;
      }
      setFieldErrors(errs);
      setError(parsed.error.issues[0].message);
      return;
    }

    if (isRegister && !strength.valid) {
      setFieldErrors({ password: 'Password must meet all 5 security requirements below.' });
      setError('Please choose a stronger password.');
      return;
    }

    if (!captcha.captchaToken) {
      setFieldErrors({ captcha: 'Please complete the security CAPTCHA.' });
      setError('Please complete the security CAPTCHA.');
      return;
    }

    setBusy(true);
    try {
      if (isRegister) {
        await register({
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          email: form.email.trim().toLowerCase(),
          password: form.password,
          confirmPassword: form.confirmPassword,
          dob: form.dob,
          termsAccepted: form.termsAccepted,
          captchaToken: captcha.captchaToken,
          captchaAnswer: captcha.captchaAnswer
        });
      } else {
        await login({
          email: form.email.trim().toLowerCase(),
          password: form.password,
          rememberMe: form.rememberMe,
          captchaToken: captcha.captchaToken,
          captchaAnswer: captcha.captchaAnswer
        });
      }
      navigate(nextPath, { replace: true });
    } catch (err) {
      setError(err.message);
      if (err.details?.field) {
        setFieldErrors({ [err.details.field]: err.message });
      }
      captchaRef.current?.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-topbar">
        <Link to="/" className="brand-link">
          <span className="brand-logo"><Wallet size={20} /></span>
          <span className="brand-text">
            <strong>HisaabKitaab</strong>
            <small>v3.0 Ledger</small>
          </span>
        </Link>
        <Link to={isRegister ? '/login' : '/register'} className="btn btn-sm btn-outline">
          {isRegister ? 'Sign in' : 'Create account'}
        </Link>
      </div>

      <section className={`auth-card card ${isRegister ? 'auth-card-wide' : ''}`} aria-labelledby="auth-title">
        <div className="auth-header">
          <h1 id="auth-title">{isRegister ? 'Create your HisaabKitaab account' : 'Welcome back'}</h1>
          <p className="muted">
            {isRegister
              ? 'Enterprise-secured group expense splitting backed by Supabase PostgreSQL.'
              : 'Sign in to access your executive dashboard, groups, and settlements.'}
          </p>
        </div>

        {error && <p className="form-alert" role="alert">{error}</p>}

        <form onSubmit={submit} noValidate>
          {isRegister && (
            <div className="grid-2">
              <div className="field">
                <label htmlFor="firstName">First Name *</label>
                <input
                  id="firstName"
                  value={form.firstName}
                  onChange={set('firstName')}
                  autoComplete="given-name"
                  placeholder="Zun"
                  required
                />
                {fieldErrors.firstName && <span className="field-error">{fieldErrors.firstName}</span>}
              </div>
              <div className="field">
                <label htmlFor="lastName">Last Name *</label>
                <input
                  id="lastName"
                  value={form.lastName}
                  onChange={set('lastName')}
                  autoComplete="family-name"
                  placeholder="Tahir"
                  required
                />
                {fieldErrors.lastName && <span className="field-error">{fieldErrors.lastName}</span>}
              </div>
            </div>
          )}

          <div className={isRegister ? 'grid-2' : ''}>
            <div className="field">
              <label htmlFor="email">Email Address *</label>
              <input
                id="email"
                type="email"
                value={form.email}
                onChange={set('email')}
                autoComplete="email"
                placeholder="you@example.com"
                required
              />
              {fieldErrors.email && <span className="field-error">{fieldErrors.email}</span>}
            </div>

            {isRegister && (
              <div className="field">
                <label htmlFor="dob">Date of Birth (13+) *</label>
                <input
                  id="dob"
                  type="date"
                  value={form.dob}
                  max={today()}
                  onChange={set('dob')}
                  autoComplete="bday"
                  required
                />
                {fieldErrors.dob && <span className="field-error">{fieldErrors.dob}</span>}
              </div>
            )}
          </div>

          <div className={isRegister ? 'grid-2' : ''}>
            <div className="field">
              <label htmlFor="password">Password *</label>
              <div className="password-wrap">
                <input
                  id="password"
                  type={showPw ? 'text' : 'password'}
                  value={form.password}
                  onChange={set('password')}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  placeholder={isRegister ? 'Min 8 chars, A-z, 0-9, !@#' : 'Enter your password'}
                  required
                />
                <button
                  type="button"
                  className="pw-toggle"
                  onClick={() => setShowPw(v => !v)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {fieldErrors.password && <span className="field-error">{fieldErrors.password}</span>}
            </div>

            {isRegister && (
              <div className="field">
                <label htmlFor="confirmPassword">Confirm Password *</label>
                <div className="password-wrap">
                  <input
                    id="confirmPassword"
                    type={showConfirm ? 'text' : 'password'}
                    value={form.confirmPassword}
                    onChange={set('confirmPassword')}
                    autoComplete="new-password"
                    placeholder="Re-enter password"
                    required
                  />
                  <button
                    type="button"
                    className="pw-toggle"
                    onClick={() => setShowConfirm(v => !v)}
                    aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {fieldErrors.confirmPassword && <span className="field-error">{fieldErrors.confirmPassword}</span>}
              </div>
            )}
          </div>

          {isRegister && (
            <div className="pw-strength-box" aria-live="polite">
              <div className="pw-meter-row">
                <div className="pw-bars">
                  {[1, 2, 3, 4, 5].map(step => (
                    <span
                      key={step}
                      className={`pw-bar ${strength.score >= step ? `score-${strength.score}` : ''}`}
                    />
                  ))}
                </div>
                <small className="muted">Strength: <strong>{strength.label}</strong></small>
              </div>
              <ul className="pw-checklist">
                {strength.rules.map(r => (
                  <li key={r.key} className={r.ok ? 'met' : ''}>
                    {r.ok ? <Check size={12} /> : <Circle size={10} />} {r.label}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!isRegister && (
            <div className="field-row">
              <label className="check">
                <input type="checkbox" checked={form.rememberMe} onChange={set('rememberMe')} />
                Remember me for 15 days
              </label>
            </div>
          )}

          <CaptchaWidget ref={captchaRef} onChange={onCaptchaChange} error={fieldErrors.captcha} />

          {isRegister && (
            <div className="field-row" style={{ marginTop: 12 }}>
              <label className="check">
                <input type="checkbox" checked={form.termsAccepted} onChange={set('termsAccepted')} />
                <span>
                  I confirm I am 13+ and agree to the <strong>Terms of Service</strong> and <strong>Privacy Policy</strong>.
                </span>
              </label>
              {fieldErrors.termsAccepted && <span className="field-error">{fieldErrors.termsAccepted}</span>}
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-block" style={{ marginTop: 16 }} disabled={busy}>
            {busy ? 'Verifying…' : isRegister ? 'Create Account' : 'Sign In'}
          </button>
        </form>

        <p className="auth-switch">
          {isRegister ? (
            <>Already have an account? <Link to="/login">Sign in</Link></>
          ) : (
            <>New to HisaabKitaab? <Link to="/register">Create an account</Link></>
          )}
        </p>
      </section>
    </div>
  );
}
