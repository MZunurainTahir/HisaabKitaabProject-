import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Receipt,
  Settings,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  Wallet
} from 'lucide-react';
import { useAuth } from '../auth.jsx';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/groups', label: 'Groups', icon: Users },
  { to: '/ledger', label: 'Search & Export', icon: Receipt },
  { to: '/profile', label: 'Profile & Settings', icon: Settings }
];

export default function AppLayout({ children }) {
  const { user, logout, theme, setTheme } = useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const initials = user
    ? `${user.firstName?.[0] || ''}${user.lastName?.[0] || ''}`.toUpperCase() || user.displayName?.[0] || 'U'
    : 'HK';

  return (
    <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
      {mobileOpen && <div className="sidebar-backdrop" onClick={() => setMobileOpen(false)} />}

      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-brand">
          <Link to="/dashboard" className="brand-link" onClick={() => setMobileOpen(false)}>
            <span className="brand-logo"><Wallet size={20} /></span>
            {!collapsed && (
              <span className="brand-text">
                <strong>HisaabKitaab</strong>
                <small>v3.0 Ledger</small>
              </span>
            )}
          </Link>
          <button
            type="button"
            className="collapse-btn desktop-only"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setCollapsed(c => !c)}
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
          <button
            type="button"
            className="collapse-btn mobile-only"
            aria-label="Close navigation menu"
            onClick={() => setMobileOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              title={collapsed ? label : undefined}
            >
              <Icon size={18} />
              {!collapsed && <span>{label}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="nav-item nav-btn"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            title={collapsed ? 'Toggle theme' : undefined}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            {!collapsed && <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>}
          </button>
          <button
            type="button"
            className="nav-item nav-btn danger-text"
            onClick={() => { logout(); navigate('/login'); }}
            title={collapsed ? 'Sign out' : undefined}
          >
            <LogOut size={18} />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="menu-trigger mobile-only"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={20} />
            </button>
            <span className="topbar-pill">Supabase PostgreSQL · Live Ledger</span>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="tool-btn"
              aria-label="Toggle dark mode"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            {user && (
              <Link to="/profile" className="user-pill">
                {user.avatarUrl ? (
                  <img src={user.avatarUrl} alt={user.displayName} className="avatar-sm" />
                ) : (
                  <span className="avatar-fallback">{initials}</span>
                )}
                <span className="user-pill-text">
                  <strong>{user.displayName}</strong>
                  <small>{user.email}</small>
                </span>
              </Link>
            )}
          </div>
        </header>

        <main id="main" className="workspace-main">
          {children}
        </main>
      </div>
    </div>
  );
}
