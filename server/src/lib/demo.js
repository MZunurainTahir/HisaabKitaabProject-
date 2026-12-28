import { equalSplit } from './splits.js';

/**
 * Seeds a rich Hunza & Skardu sample group (7 expenses + 2 settlements)
 * so new users or reviewers can explore every feature right away.
 */
export async function createDemoGroup(repo, { leader, leaderName, guests = {} }) {
  const ownerDisplay = leaderName || leader.firstName || leader.displayName || 'Zun';
  const group = await repo.createGroup({
    title: 'Hunza & Skardu Expedition, Autumn 2026',
    description: 'Road trip ledger across Islamabad, Hunza, Attabad Lake, and Deosai Plains.',
    category: 'Trips',
    currency: 'PKR',
    budgetPaisa: 8_500_000,
    createdBy: leader.id,
    members: [
      { name: ownerDisplay.slice(0, 24), userId: leader.id, email: leader.email, role: 'OWNER' },
      { name: 'Ali', userId: guests.Ali?.id ?? null, email: guests.Ali?.email ?? null, role: 'ADMIN' },
      { name: 'Hira', userId: guests.Hira?.id ?? null, email: guests.Hira?.email ?? null, role: 'MEMBER' },
      { name: 'Bilal', userId: guests.Bilal?.id ?? null, email: guests.Bilal?.email ?? null, role: guests.Bilal ? 'VIEWER' : 'MEMBER' }
    ]
  });

  const ownerMember = group.members[0];
  const id = Object.fromEntries(group.members.map(m => [m.name, m.id]));
  const all = group.members.map(m => m.id);
  const today = new Date().toISOString().slice(0, 10);
  const monthPrefix = today.slice(0, 7);

  const rows = [
    ['Karimabad Hunza Hotel (2 Nights)', 24000, 'Ali', `${monthPrefix}-04`, 'Stay', all, { note: 'Advance deposit paid via JazzCash' }],
    ['Islamabad to Gilgit High-Octane Fuel', 12500, ownerMember.name, `${monthPrefix}-05`, 'Travel', all, { note: 'Filled tank at PSO Babusar' }],
    ['Trout Fish Dinner at Attabad Lake', 7800, 'Hira', `${monthPrefix}-06`, 'Food', all, {}],
    ['Baltit Fort Guided Tour Tickets', 3200, 'Bilal', `${monthPrefix}-07`, 'Leisure', [ownerMember.id, id.Hira, id.Bilal], { note: 'Ali rested at hotel due to fatigue' }],
    ['Local SCOM 4G Connectivity SIMs', 2400, 'Hira', `${monthPrefix}-08`, 'Utilities', all, {}],
    ['Deosai Plains 4x4 Jeep Safari Rental', 15000, ownerMember.name, `${monthPrefix}-09`, 'Travel', all, { currency: 'USD', originalPaisa: 5357, note: 'Foreign tourist driver rate paid in USD' }],
    ['Dry Fruit & Walnut Cake Souvenirs', 4800, 'Ali', `${monthPrefix}-10`, 'Shopping', all, {
      splitMode: 'percent',
      edited: true,
      note: 'Purchased extra apricot oil for group',
      shares: [[ownerMember.id, 192000], [id.Ali, 96000], [id.Hira, 96000], [id.Bilal, 96000]]
    }]
  ];

  for (const [description, rupees, payer, rawDate, category, who, extra] of rows) {
    const safeDate = rawDate > today ? today : rawDate;
    const amountPaisa = rupees * 100;
    await repo.createExpense({
      groupId: group.id,
      description,
      amountPaisa,
      currency: extra.currency || 'PKR',
      originalPaisa: extra.originalPaisa || amountPaisa,
      paidBy: id[payer] || ownerMember.id,
      date: safeDate,
      category,
      splitMode: extra.splitMode || 'equal',
      shares: extra.shares ? extra.shares.map(([member, paisa]) => ({ member, paisa })) : equalSplit(amountPaisa, who),
      note: extra.note || '',
      edited: !!extra.edited,
      createdBy: leader.id
    });
  }

  await repo.createSettlement({
    groupId: group.id,
    from: id.Bilal,
    to: id.Ali,
    amountPaisa: 400_000,
    status: 'confirmed',
    note: 'Bank transfer settled',
    createdBy: leader.id,
    resolvedBy: leader.id,
    resolvedAt: new Date()
  });
  await repo.createSettlement({
    groupId: group.id,
    from: id.Hira,
    to: ownerMember.id,
    amountPaisa: 100_000,
    status: 'pending',
    note: 'Sent via Raast, please confirm',
    createdBy: leader.id
  });

  await repo.addActivity({
    groupId: group.id,
    userId: leader.id,
    action: 'group:created',
    message: `${ownerDisplay} created the Hunza & Skardu Expedition group with 4 members.`
  });
  await repo.addActivity({
    groupId: group.id,
    userId: leader.id,
    action: 'demo:seeded',
    message: 'Sample dataset of 7 expenses and 2 settlements loaded.'
  });

  return repo.getGroup(group.id);
}
