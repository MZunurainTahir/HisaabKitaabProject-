/** "Rs 24,000.00" with Indian digit grouping (same helper as Assignments 1 and 2). */
export function rs(paisa) {
  const neg = paisa < 0;
  const abs = Math.abs(paisa);
  let whole = String(Math.trunc(abs / 100));
  const frac = String(abs % 100).padStart(2, '0');
  if (whole.length > 3) whole = `${whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${whole.slice(-3)}`;
  return `${neg ? '-' : ''}Rs ${whole}.${frac}`;
}

export const today = () => new Date().toISOString().slice(0, 10);

export function prettyDate(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function timeAgo(value) {
  const secs = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (secs < 60) return 'just now';
  if (secs < 3600) return `${Math.floor(secs / 60)} min ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)} h ago`;
  return new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

export const CATEGORIES = ['Food', 'Travel', 'Stay', 'Leisure', 'Utilities', 'Shopping', 'Emergency'];
export const CATEGORY_ICON = { Food: '🍽️', Travel: '⛽', Stay: '🏨', Leisure: '🎟️', Utilities: '📱', Shopping: '🛍️', Emergency: '🚑' };
export const CURRENCIES = ['PKR', 'USD', 'AED', 'SAR', 'GBP', 'EUR'];
export const SPLIT_LABEL = { equal: 'Split equally', exact: 'Exact amounts', percent: 'Percentages', shares: 'Weighted shares' };
export const ROLE_LABEL = { leader: 'Leader', member: 'Member', viewer: 'Viewer' };
