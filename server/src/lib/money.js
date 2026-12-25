import { invalid } from '../errors.js';

export const RATES = { PKR: 1, USD: 280, AED: 76, SAR: 74.5, GBP: 355, EUR: 305 };
export const CURRENCIES = Object.keys(RATES);
export const CATEGORIES = ['Food', 'Travel', 'Stay', 'Leisure', 'Utilities', 'Shopping', 'Emergency', 'Groceries', 'Rent', 'Other'];
export const GROUP_CATEGORIES = ['Trips', 'Hostel', 'Friends', 'Office', 'Events', 'Family', 'Other'];
export const SPLIT_MODES = ['equal', 'exact', 'percent', 'shares'];
export const MAX_RUPEES = 10_000_000;

const CURRENCY_SYMBOL = { PKR: 'Rs', USD: '$', AED: 'AED', SAR: 'SAR', GBP: '£', EUR: '€' };

/** Formats integer paisa as "Rs 24,000.00" (or converted display if currency provided). */
export function rs(paisa, currency = 'PKR') {
  const neg = paisa < 0;
  const abs = Math.abs(Math.round(paisa));
  let whole = String(Math.trunc(abs / 100));
  const frac = String(abs % 100).padStart(2, '0');
  if (currency === 'PKR' && whole.length > 3) {
    const last3 = whole.slice(-3);
    const rest = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    whole = `${rest},${last3}`;
  } else if (whole.length > 3) {
    whole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  const sym = CURRENCY_SYMBOL[currency] || currency;
  return `${neg ? '-' : ''}${sym} ${whole}.${frac}`;
}

/**
 * Decimal rupees/units ("7800", "12.5", 12.25) to integer paisa/cents WITHOUT floating-point
 * arithmetic, so 0.1 + 0.2 style errors cannot creep into balances.
 */
export function toPaisa(value, label, { allowZero = false } = {}) {
  let text = value;
  if (typeof text === 'number') {
    if (!Number.isFinite(text)) throw invalid(`${label} must be a number.`, label);
    text = text.toFixed(2).replace(/\.?0+$/, '');
  }
  const m = typeof text === 'string' ? /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(text.trim()) : null;
  if (!m) throw invalid(`${label} must be a positive number with at most 2 decimals.`, label);
  const paisa = Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0') || 0);
  if ((paisa === 0 && !allowZero) || paisa > MAX_RUPEES * 100) {
    throw invalid(`${label} must be between Rs 0.01 and Rs ${MAX_RUPEES.toLocaleString('en-US')}.`, label);
  }
  return paisa;
}

export function convertToPkrPaisa(originalPaisa, currency) {
  const rate = RATES[currency];
  if (!rate) throw invalid('Unsupported currency.', 'currency');
  return Math.round(originalPaisa * rate);
}
