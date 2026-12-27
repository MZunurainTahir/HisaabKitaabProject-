import { invalid } from '../errors.js';
import { CATEGORIES, RATES, convertToPkrPaisa, toPaisa } from './money.js';
import { computeShares } from './splits.js';

function cleanText(v, label, min, max) {
  const t = String(v ?? '').replace(/\s+/g, ' ').trim();
  if (/[\u0000-\u001f\u007f]/.test(t)) throw invalid(`${label} contains invalid characters.`, label);
  if (t.length < min || t.length > max) {
    throw invalid(min === 0 ? `${label} must be at most ${max} characters.` : `${label} must be between ${min} and ${max} characters.`, label);
  }
  return t;
}

export function validDate(d) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw invalid('Please select a valid date for this expense.', 'date');
  const parsed = new Date(`${d}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== d) {
    throw invalid('Please select a valid date for this expense.', 'date');
  }
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  if (d > tomorrow) throw invalid('Expense date cannot be in the future.', 'date');
  if (d < '2000-01-01') throw invalid('Expense date is too far in the past.', 'date');
  return d;
}

export function buildExpense(body, group, rates = RATES, existing = null) {
  const description = cleanText(body.description, 'Description', 3, 80);
  const note = cleanText(body.note ?? '', 'Note', 0, 240);
  if (!(body.currency in RATES)) throw invalid('Unsupported currency.', 'currency');
  if (!CATEGORIES.includes(body.category)) throw invalid('Please choose a valid category.', 'category');
  if (!group.members.some(m => m.id === body.paidBy)) throw invalid('The payer must be a member of the group.', 'paidBy');

  const originalPaisa = toPaisa(body.amount, 'Amount');
  // An edit keeps the rate the expense was recorded at, unless the currency changes.
  const fxRate = existing?.currency === body.currency && existing.fxRate
    ? existing.fxRate
    : rates[body.currency] ?? RATES[body.currency];
  const amountPaisa = convertToPkrPaisa(originalPaisa, body.currency, fxRate);
  const shares = computeShares(body.splitMode, amountPaisa, body.participants, body.values, group.members);
  const receiptUrl = body.receiptUrl ? String(body.receiptUrl).trim() : null;

  return {
    description,
    note,
    currency: body.currency,
    originalPaisa,
    amountPaisa,
    fxRate,
    paidBy: body.paidBy,
    date: validDate(body.date),
    category: body.category,
    splitMode: body.splitMode,
    shares,
    receiptUrl
  };
}
