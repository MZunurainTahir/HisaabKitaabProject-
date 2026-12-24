import { equalSplit } from './splits.js';

/**
 * The Hunza & Skardu sample trip from Assignments 1 and 2 (8 records),
 * plus one pending payment so the confirm/reject feature has something to show.
 * Used by the seed script, the "Load demo trip" button and the tests.
 */
export async function createDemoTrip(repo, { leader, leaderName = 'Zun (Leader)', guests = {} }) {
  // guests: { Ali: userOrNull, ... } -> optionally link real accounts so roles can be demonstrated
  const trip = await repo.createTrip({
    title: 'Hunza & Skardu Expedition, Autumn 2026',
    budgetPaisa: 8_500_000,
    createdBy: leader.id,
    members: [
      { name: leaderName, userId: leader.id, role: 'leader' },
      { name: 'Ali', userId: guests.Ali?.id ?? null, role: 'member' },
      { name: 'Hira', userId: guests.Hira?.id ?? null, role: 'member' },
      { name: 'Bilal', userId: guests.Bilal?.id ?? null, role: guests.Bilal ? 'viewer' : 'member' }
    ]
  });
  const L = leaderName;
  const id = Object.fromEntries(trip.members.map(m => [m.name, m.id]));
  const all = trip.members.map(m => m.id);
  const rows = [
    ['Karimabad Hunza Hotel (2 Nights)', 24000, 'Ali', '2026-10-24', 'Stay', all, { note: 'Advance deposit paid via JazzCash' }],
    ['Islamabad to Gilgit High-Octane Fuel', 12500, L, '2026-10-24', 'Travel', all, { note: 'Filled tank at PSO Babusar' }],
    ['Trout Fish Dinner at Attabad Lake', 7800, 'Hira', '2026-10-25', 'Food', all, {}],
    ['Baltit Fort Guided Tour Tickets', 3200, 'Bilal', '2026-10-25', 'Leisure', [id[L], id.Hira, id.Bilal], { note: 'Ali rested at hotel due to fatigue' }],
    ['Local SCOM 4G Connectivity SIMs', 2400, 'Hira', '2026-10-26', 'Utilities', all, {}],
    ['Deosai Plains 4x4 Jeep Safari Rental', 15000, L, '2026-10-26', 'Travel', all, { currency: 'USD', originalPaisa: 5357, note: 'Foreign tourist driver rate paid in USD' }],
    ['Dry Fruit & Walnut Cake Souvenirs', 4800, 'Ali', '2026-10-27', 'Shopping', all, {
      splitMode: 'percent', edited: true, note: 'Zun purchased extra apricot oil',
      shares: [[id[L], 192000], [id.Ali, 96000], [id.Hira, 96000], [id.Bilal, 96000]]
    }]
  ];
  for (const [description, rupees, payer, date, category, who, extra] of rows) {
    const amountPaisa = rupees * 100;
    await repo.createExpense({
      tripId: trip.id, description, amountPaisa, currency: extra.currency || 'PKR', originalPaisa: extra.originalPaisa || amountPaisa,
      paidBy: id[payer], date, category, splitMode: extra.splitMode || 'equal',
      shares: extra.shares ? extra.shares.map(([member, paisa]) => ({ member, paisa })) : equalSplit(amountPaisa, who),
      note: extra.note || '', edited: !!extra.edited, createdBy: leader.id
    });
  }
  await repo.createSettlement({ tripId: trip.id, from: id.Bilal, to: id.Ali, amountPaisa: 400_000, status: 'confirmed', createdBy: leader.id, resolvedBy: leader.id });
  await repo.createSettlement({ tripId: trip.id, from: id.Hira, to: id[L], amountPaisa: 100_000, status: 'pending', createdBy: leader.id });
  await repo.addActivity({ tripId: trip.id, userId: leader.id, message: `${leaderName.replace(' (Leader)', '')} created the Hunza & Skardu Expedition group with 4 members.` });
  await repo.addActivity({ tripId: trip.id, userId: leader.id, message: 'Sample dataset of 7 expenses and 2 payments loaded.' });
  return repo.getTrip(trip.id);
}
