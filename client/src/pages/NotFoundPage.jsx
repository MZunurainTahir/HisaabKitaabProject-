import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

export default function NotFoundPage() {
  const { user } = useAuth();
  return (
    <div className="not-found-shell">
      <div className="card not-found-card">
        <span className="pill">404</span>
        <h1>Page not found</h1>
        <p className="muted">The page you requested does not exist or may have moved.</p>
        <div className="actions" style={{ justifyContent: 'center', marginTop: 16 }}>
          <Link to={user ? '/dashboard' : '/'} className="btn btn-primary">
            {user ? 'Back to Dashboard' : 'Back to Home'}
          </Link>
        </div>
      </div>
    </div>
  );
}
