import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import AppLayout from './components/AppLayout.jsx';
import { ErrorBanner, Loading } from './components/Status.jsx';
import AuthPage from './pages/AuthPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import GroupDetailPage from './pages/GroupDetailPage.jsx';
import GroupsPage from './pages/GroupsPage.jsx';
import InviteJoinPage from './pages/InviteJoinPage.jsx';
import LandingPage from './pages/LandingPage.jsx';
import LedgerPage from './pages/LedgerPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';

function Protected({ children }) {
  const { user, ready, authError, retry } = useAuth();
  const location = useLocation();
  if (!ready) return <div className="center-screen"><Loading label="Checking your session…" /></div>;
  if (!user && authError) return <div className="center-screen"><ErrorBanner message={authError} onRetry={retry} /></div>;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  return <AppLayout>{children}</AppLayout>;
}

export default function App() {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="/dashboard" element={<Protected><DashboardPage /></Protected>} />
        <Route path="/groups" element={<Protected><GroupsPage /></Protected>} />
        <Route path="/groups/:groupId" element={<Protected><GroupDetailPage /></Protected>} />
        <Route path="/invite/:inviteCode" element={<Protected><InviteJoinPage /></Protected>} />
        <Route path="/ledger" element={<Protected><LedgerPage /></Protected>} />
        <Route path="/profile" element={<Protected><ProfilePage /></Protected>} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
}
