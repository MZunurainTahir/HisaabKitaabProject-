export function Loading({ label = 'Loading…' }) {
  return (
    <div className="status status-loading" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" /> <span>{label}</span>
    </div>
  );
}

export function SkeletonCards({ count = 4 }) {
  return (
    <div className="kpi-grid" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div className="card skeleton-card" key={i}>
          <div className="skeleton skeleton-sm" />
          <div className="skeleton skeleton-lg" />
          <div className="skeleton skeleton-md" />
        </div>
      ))}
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
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

export function RoleBadge({ role }) {
  const norm = String(role || 'MEMBER').toUpperCase();
  return <span className={`badge badge-role-${norm.toLowerCase()}`}>{norm}</span>;
}
