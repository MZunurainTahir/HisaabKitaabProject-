import { Navigate, Route, Routes } from 'react-router-dom';
import Header from './components/Header.jsx';
import { ErrorBanner, Loading } from './components/Status.jsx';
import { useAuth } from './auth.jsx';
import AuthPage from './pages/AuthPage.jsx';
import TripPage from './pages/TripPage.jsx';
import TripsPage from './pages/TripsPage.jsx';

function Protected({ children }) {
  const { user, ready, authError, retry } = useAuth();
  if (!ready) return <Loading label="Checking your session…" />;
  if (!user && authError) return <ErrorBanner message={authError} onRetry={retry} />;
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <Header />
      <main id="main" className="container">
        <Routes>
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/register" element={<AuthPage mode="register" />} />
          <Route path="/" element={<Protected><TripsPage /></Protected>} />
          <Route path="/trips/:tripId" element={<Protected><TripPage /></Protected>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer className="footer">
        <span>HisaabKitab · CS-344 Web Engineering · Group Project</span>
        <span>Zun U Rain Tahir (Team Lead) · Ehsan Ullah Jamshed · Taha Hassnain Shah</span>
      </footer>
    </>
  );
}
