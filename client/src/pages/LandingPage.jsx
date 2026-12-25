import { Link, Navigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Lock,
  PieChart,
  Receipt,
  Scale,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet
} from 'lucide-react';
import { useAuth } from '../auth.jsx';

const FEATURES = [
  {
    icon: Scale,
    title: 'Exact Paisa Split Engine',
    desc: 'Split equally, by exact amounts, percentages, or weighted shares with deterministic rounding reconciliation.'
  },
  {
    icon: Sparkles,
    title: 'Minimum-Cash-Flow Simplifier',
    desc: 'Graph-based greedy simplification reduces complex group debts to the fewest possible transfers.'
  },
  {
    icon: ShieldCheck,
    title: 'Enterprise RBAC & Auth',
    desc: 'OWNER, ADMIN, MEMBER, and VIEWER roles, strict IDOR checks, CAPTCHA, and brute-force protection.'
  },
  {
    icon: PieChart,
    title: 'Executive Analytics',
    desc: 'Real-time KPIs, category breakdowns, monthly spend trends, and per-group balance charts.'
  },
  {
    icon: Receipt,
    title: 'Receipts & Immutable Ledger',
    desc: 'Attach receipt images or PDFs to Supabase Storage, audit activity logs, and confirm/reject settlements.'
  },
  {
    icon: Users,
    title: 'Multi-Currency & Exports',
    desc: 'Record expenses in PKR, USD, AED, SAR, GBP, or EUR and export formula-safe CSV or printable PDF reports.'
  }
];

export default function LandingPage() {
  const { user } = useAuth();
  if (user) return <Navigate to="/dashboard" replace />;

  return (
    <div className="landing-page">
      <header className="landing-nav">
        <Link to="/" className="brand-link">
          <span className="brand-logo"><Wallet size={20} /></span>
          <span className="brand-text">
            <strong>HisaabKitaab</strong>
            <small>v3.0 Ledger</small>
          </span>
        </Link>
        <div className="landing-nav-actions">
          <Link to="/login" className="btn btn-outline">Sign in</Link>
          <Link to="/register" className="btn btn-primary">Create free account</Link>
        </div>
      </header>

      <section className="landing-hero">
        <div className="hero-copy">
          <span className="pill"><ShieldCheck size={14} /> Powered by Supabase PostgreSQL &amp; Row-Level Security</span>
          <h1>Split group expenses with precision. Settle up in seconds.</h1>
          <p className="hero-lead">
            HisaabKitaab 3.0 is a production-grade expense-splitting and group ledger built for trips, hostels, offices,
            and shared households — engineered with exact integer-paisa accounting and minimum-transfer debt simplification.
          </p>
          <div className="hero-cta">
            <Link to="/register" className="btn btn-primary btn-lg">
              Get Started Free <ArrowRight size={17} />
            </Link>
            <Link to="/login" className="btn btn-outline btn-lg">
              Sign In to Ledger
            </Link>
          </div>
          <div className="trust-row">
            <span><CheckCircle2 size={15} /> Zero floating-point drift</span>
            <span><CheckCircle2 size={15} /> Role-based access control</span>
            <span><CheckCircle2 size={15} /> CSV &amp; PDF exports</span>
          </div>
        </div>

        <div className="hero-preview card">
          <div className="preview-top">
            <div>
              <span className="muted">Executive Snapshot</span>
              <h3>Hunza &amp; Skardu Expedition</h3>
            </div>
            <span className="badge badge-role-owner">OWNER</span>
          </div>
          <div className="preview-kpis">
            <div className="preview-kpi">
              <small>You Are Owed</small>
              <strong className="pos-text mono">Rs 14,550.00</strong>
            </div>
            <div className="preview-kpi">
              <small>Total Group Spend</small>
              <strong className="mono">Rs 69,700.00</strong>
            </div>
          </div>
          <div className="preview-debts">
            <p className="muted" style={{ marginBottom: 8 }}>Simplified Settlements (2 transfers)</p>
            <div className="preview-debt-row">
              <span><strong>Bilal</strong> → <strong>Zun</strong></span>
              <strong className="mono">Rs 8,400.00</strong>
            </div>
            <div className="preview-debt-row">
              <span><strong>Hira</strong> → <strong>Ali</strong></span>
              <strong className="mono">Rs 6,150.00</strong>
            </div>
          </div>
          <div className="preview-security">
            <Lock size={14} /> Protected by bcrypt, JWT, CAPTCHA &amp; Supabase RLS
          </div>
        </div>
      </section>

      <section className="landing-features">
        <div className="section-head">
          <h2>Built for real-world group finances</h2>
          <p className="muted">Every workflow from receipt upload to confirmed settlement is verified on server and database.</p>
        </div>
        <div className="features-grid">
          {FEATURES.map(({ icon: Icon, title, desc }) => (
            <article className="card feature-card" key={title}>
              <div className="feature-icon"><Icon size={20} /></div>
              <h3>{title}</h3>
              <p className="muted">{desc}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="landing-footer">
        <span>HisaabKitaab 3.0 · Production Group Ledger</span>
        <div className="actions">
          <Link to="/login">Sign in</Link>
          <Link to="/register">Register</Link>
        </div>
      </footer>
    </div>
  );
}
