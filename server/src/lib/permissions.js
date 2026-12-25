/**
 * Role-Aware Access Control (RBAC) in one central place.
 *
 * OWNER  : full control over group, settings, deletion, archiving, all member roles, expenses, settlements, activity
 * ADMIN  : manage group settings, add/remove/update MEMBER & VIEWER roles, manage any expense/settlement, clear activity
 * MEMBER : create expenses, edit/delete/restore own expenses, propose settlements from self, resolve settlements to self
 * VIEWER : read-only access
 */
export const ROLES = ['OWNER', 'ADMIN', 'MEMBER', 'VIEWER'];

export function findMember(group, userId) {
  if (!group || !userId) return null;
  return group.members.find(m => m.userId && m.userId === userId) || null;
}

export function can(me, action, resource = {}, userId = null) {
  if (!me) return false;
  const role = me.role;
  const isOwner = role === 'OWNER';
  const isAdmin = role === 'ADMIN';
  const isPrivileged = isOwner || isAdmin;

  switch (action) {
    case 'group:read':
      return true;
    case 'group:update':
    case 'group:archive':
    case 'activity:clear':
      return isPrivileged;
    case 'group:delete':
      return isOwner;
    case 'members:manage': {
      if (!isPrivileged) return false;
      // Only OWNER can modify an OWNER or assign OWNER/ADMIN roles
      if (isAdmin && (resource.targetRole === 'OWNER' || resource.newRole === 'OWNER' || resource.newRole === 'ADMIN')) {
        return false;
      }
      return true;
    }
    case 'expense:create':
      return isPrivileged || role === 'MEMBER';
    case 'expense:modify':
      return isPrivileged || (role === 'MEMBER' && !!userId && resource.createdBy === userId);
    case 'settlement:propose':
      return isPrivileged || (role === 'MEMBER' && resource.fromMember === me.id);
    case 'settlement:resolve':
      return isPrivileged || (role === 'MEMBER' && resource.toMember === me.id);
    default:
      return false;
  }
}
