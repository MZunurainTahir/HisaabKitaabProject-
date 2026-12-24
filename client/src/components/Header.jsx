import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

export default function Header() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem('hk_theme') || 'light'; } catch { return 'light'; } });

  // Theme is the only thing kept in browser storage besides the login token (non-sensitive preference).
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('hk_theme', theme); } catch { /* ignore */ }
  }, [theme]);

  return (
    <header className="top">
      <div className="top-inner">
        <Link to="/" className="brand" aria-label="HisaabKitab home">
          <span className="flag" aria-hidden="true">🇵🇰</span>
          <span>
            <span className="brand-title">HisaabKitab <small className="chip">MERN</small></span>
            <span className="brand-sub">Smart Group Expense Tracker &amp; Debt Simplifier</span>
          </span>
        </Link>
        <div className="top-tools">
          {user && <span className="user-chip" title="Signed in">👤 {user.displayName}</span>}
          {user && <button type="button" className="tool-btn" onClick={() => { logout(); navigate('/login'); }}>Sign out</button>}
          <button type="button" className="tool-btn" aria-label="Toggle dark mode" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>
        </div>
      </div>
    </header>
  );
}
