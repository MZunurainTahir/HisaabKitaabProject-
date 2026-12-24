import { invalid } from '../errors.js';
import { rs, toPaisa } from './money.js';

/** Equal split in whole paisa; the leftover paisa go one by one to the first members. */
export function equalSplit(total, memberIds) {
  const n = memberIds.length;
  const base = Math.floor(total / n);
  const rem = total - base * n;
  return memberIds.map((member, i) => ({ member, paisa: base + (i < rem ? 1 : 0) }));
}

function weight(v, who) {
  const text = typeof v === 'number' ? String(v) : v;
  if (typeof text !== 'string' || !/^\d{1,7}(\.\d{1,4})?$/.test(text.trim())) {
    throw invalid(`Please enter a valid positive number for ${who}.`, 'split');
  }
  return Number(text);
}

/**
 * Turns the form inputs into per-member shares that always add up to the bill.
 * @param mode        equal | exact | percent | shares
 * @param total       bill total in paisa
 * @param participants member ids chosen in the split
 * @param values      { memberId: typed value } for non-equal modes
 * @param roster      [{id, name}] in roster order
 * @returns [{ member, paisa }]
 */
export function computeShares(mode, total, participants, values, roster) {
  if (!Array.isArray(participants) || participants.length === 0) {
    throw invalid('Please select at least one group member to split between.', 'split');
  }
  const known = new Map(roster.map(m => [m.id, m]));
  const chosen = new Set();
  for (const p of participants) {
    if (!known.has(p)) throw invalid('Unknown member in split.', 'split');
    chosen.add(p);
  }
  const ids = roster.map(m => m.id).filter(id => chosen.has(id)); // roster order
  const nameOf = id => known.get(id).name;

  if (mode === 'equal') return equalSplit(total, ids);

  if (!values || typeof values !== 'object') throw invalid('Split values are missing.', 'split');
  const typed = ids.map(id => {
    if (!(id in values)) throw invalid(`Please enter a valid positive number for ${nameOf(id)}.`, 'split');
    return [id, mode === 'exact' ? toPaisa(values[id], nameOf(id), { allowZero: true }) : weight(values[id], nameOf(id))];
  });

  if (mode === 'exact') {
    const allocated = typed.reduce((s, [, v]) => s + v, 0);
    if (allocated !== total) {
      const dir = allocated > total ? 'over' : 'short';
      throw invalid(`Sum of exact amounts (${rs(allocated)}) is ${dir} by ${rs(Math.abs(total - allocated))} compared to bill total (${rs(total)}).`, 'split');
    }
    return typed.map(([member, paisa]) => ({ member, paisa }));
  }

  const sum = typed.reduce((s, [, v]) => s + v, 0);
  if (mode === 'percent') {
    if (Math.abs(sum - 100) > 0.05) throw invalid(`Percentages sum to ${sum.toFixed(1)}%. They must total exactly 100%.`, 'split');
    let running = 0;
    return typed.map(([member, pct], i) => {
      if (i === typed.length - 1) return { member, paisa: total - running }; // last absorbs rounding drift
      const paisa = Math.round(total * pct / 100);
      running += paisa;
      return { member, paisa };
    });
  }

  if (mode === 'shares') {
    if (sum <= 0) throw invalid('Total shares must be greater than zero.', 'split');
    const out = typed.map(([member, w]) => ({ member, paisa: Math.floor(total * w / sum), w }));
    const running = out.reduce((s, x) => s + x.paisa, 0);
    const first = out.find(x => x.w > 0);
    first.paisa += total - running;
    return out.map(({ member, paisa }) => ({ member, paisa }));
  }
  throw invalid('Unknown split mode selected.', 'splitMode');
}
