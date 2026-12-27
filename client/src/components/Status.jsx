/** Reusable loading / empty / error / success building blocks used on every page. */
export function Loading({ label = 'Loading…' }) {
  return (
    <div className="status status-loading" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" /> {label}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  return (
    <div className="status status-error" role="alert">
      <span>{message}</span>
      {onRetry && <button type="button" className="btn btn-sm btn-outline" onClick={onRetry}>Retry</button>}
    </div>
  );
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function RoleBadge({ role }) {
  return <span className={`badge badge-${role}`}>{role}</span>;
}
