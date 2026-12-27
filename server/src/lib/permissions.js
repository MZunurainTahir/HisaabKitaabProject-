/**
 * Role-aware access control in ONE place (easy to explain in the viva and to unit-test).
 *
 *  leader : everything inside the trip
 *  member : read, add expenses, edit/delete only the expenses they created,
 *           propose payments from themselves, confirm payments made to them
 *  viewer : read only
 */
export const ROLES = ['leader', 'member', 'viewer'];

export function findMember(trip, userId) {
  return trip.members.find(m => m.userId && m.userId === userId) || null;
}

/**
 * @param me       the caller's member entry (or null when they are not in the trip)
 * @param action   see the switch below
 * @param resource { createdBy } for expenses, { fromMember, toMember } for settlements
 */
export function can(me, action, resource = {}, userId = null) {
  if (!me) return false;
  const leader = me.role === 'leader';
  switch (action) {
    case 'trip:read':
      return true;
    case 'trip:update':
    case 'trip:delete':
    case 'members:manage':
    case 'activity:clear':
    case 'trip:reset':
      return leader;
    case 'expense:create':
      return leader || me.role === 'member';
    case 'expense:modify': // edit, delete, restore
      return leader || (me.role === 'member' && !!userId && resource.createdBy === userId);
    case 'settlement:propose':
      return leader || (me.role === 'member' && resource.fromMember === me.id);
    case 'settlement:resolve': // confirm or reject
      return leader || (me.role !== 'viewer' && resource.toMember === me.id);
    default:
      return false;
  }
}
