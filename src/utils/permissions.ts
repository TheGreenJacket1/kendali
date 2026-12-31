import type { Member, OrgRole, Task } from '../types/domain';

export function resolveCurrentRole(
  sessionMode: 'gate' | 'demo' | 'auth',
  activeOrgId: string,
  orgRoles: Record<string, OrgRole>,
): OrgRole | null {
  if (sessionMode === 'demo') return 'Admin';
  if (sessionMode !== 'auth' || !activeOrgId) return null;
  return orgRoles[activeOrgId] ?? null;
}

export function canManageOrg(role: OrgRole | null): boolean {
  return role === 'Admin';
}

export function canManageWork(role: OrgRole | null): boolean {
  return role === 'Admin' || role === 'Lead';
}

export function canEditTaskProgress(
  role: OrgRole | null,
  task: Pick<Task, 'picId'>,
  members: Pick<Member, 'id' | 'email'>[],
  userEmail: string,
): boolean {
  if (canManageWork(role)) return true;
  if (role !== 'Member' || !userEmail.trim()) return false;
  const normalized = userEmail.trim().toLowerCase();
  const pic = members.find((m) => m.id === task.picId);
  return Boolean(pic?.email && pic.email.trim().toLowerCase() === normalized);
}

export function countTasksReferencingMember(tasks: Pick<Task, 'picId'>[], memberId: string): number {
  return tasks.filter((t) => t.picId === memberId).length;
}
