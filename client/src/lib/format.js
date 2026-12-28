export const CURRENCY_SYMBOL = { PKR: 'Rs', USD: '$', AED: 'AED', SAR: 'SAR', GBP: '£', EUR: '€' };
export const RATES = { PKR: 1, USD: 280, AED: 76, SAR: 74.5, GBP: 355, EUR: 305 };

/** Formats integer paisa with Indian/Pakistani digit grouping for PKR or standard grouping for foreign currencies. */
export function rs(paisa, currency = 'PKR') {
  const num = Number(paisa || 0);
  const neg = num < 0;
  const abs = Math.abs(Math.round(num));
  let whole = String(Math.trunc(abs / 100));
  const frac = String(abs % 100).padStart(2, '0');
  if (currency === 'PKR' && whole.length > 3) {
    whole = `${whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${whole.slice(-3)}`;
  } else if (whole.length > 3) {
    whole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  const sym = CURRENCY_SYMBOL[currency] || currency;
  return `${neg ? '-' : ''}${sym} ${whole}.${frac}`;
}

export const today = () => new Date().toISOString().slice(0, 10);

export function prettyDate(iso) {
  if (!iso) return '';
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function timeAgo(value) {
  const secs = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (secs < 60) return 'just now';
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  return new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

export function passwordStrength(pw = '') {
  const rules = [
    { key: 'len', label: '8+ characters', ok: pw.length >= 8 },
    { key: 'upper', label: 'Uppercase letter', ok: /[A-Z]/.test(pw) },
    { key: 'lower', label: 'Lowercase letter', ok: /[a-z]/.test(pw) },
    { key: 'num', label: 'Number', ok: /\d/.test(pw) },
    { key: 'sym', label: 'Special symbol', ok: /[^A-Za-z0-9\s]/.test(pw) }
  ];
  const score = rules.filter(r => r.ok).length;
  const label = score <= 1 ? 'Very weak' : score === 2 ? 'Weak' : score === 3 ? 'Fair' : score === 4 ? 'Good' : 'Strong';
  return { rules, score, label, valid: score === 5 };
}

export function maxDobForAge(minAge = 13) {
  const now = new Date();
  const y = now.getUTCFullYear() - minAge;
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const CATEGORIES = ['Food', 'Travel', 'Stay', 'Leisure', 'Utilities', 'Shopping', 'Emergency', 'Groceries', 'Rent', 'Other'];
export const CATEGORY_ICON = {
  Food: '🍽️', Travel: '🚗', Stay: '🏨', Leisure: '🎟️', Utilities: '⚡',
  Shopping: '🛍️', Emergency: '🩺', Groceries: '🛒', Rent: '🏠', Other: '🧾'
};
export const GROUP_CATEGORIES = ['Trips', 'Hostel', 'Friends', 'Office', 'Events', 'Family', 'Other'];
export const CURRENCIES = ['PKR', 'USD', 'AED', 'SAR', 'GBP', 'EUR'];
export const SPLIT_LABEL = { equal: 'Equal', exact: 'Exact amounts', percent: 'Percentages', shares: 'Shares' };
export const ROLE_LABEL = { OWNER: 'Owner', ADMIN: 'Admin', MEMBER: 'Member', VIEWER: 'Viewer' };
