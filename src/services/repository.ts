import type { SupabaseClient } from '@supabase/supabase-js';
import type { Activity, ActivityLog, Member, Organization, OrgRole, Task, TaskCategory, TaskLink, TaskPhase, WorkspaceData } from '../types/domain';

function asString(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

function asNullableString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function asNumber(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function asBoolean(v: unknown, fallback = false): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function asStringArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((item): item is string => typeof item === 'string') : [];
}

function asLinkArray(v: unknown): TaskLink[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item) => ({ label: asString(item.label), url: asString(item.url) }))
    .filter((item) => item.url.length > 0);
}

function asOrgRole(v: unknown): OrgRole {
  return v === 'Admin' || v === 'Lead' || v === 'Member' ? v : 'Member';
}

export async function fetchUserOrgRoles(
  client: SupabaseClient,
  userId: string,
): Promise<Record<string, OrgRole>> {
  if (!userId) return {};
  const { data, error } = await client
    .from('organization_members')
    .select('organization_id, role')
    .eq('user_id', userId);
  if (error) return {};
  const roles: Record<string, OrgRole> = {};
  for (const row of data ?? []) {
    const orgId = asString(row.organization_id);
    if (orgId) roles[orgId] = asOrgRole(row.role);
  }
  return roles;
}

export async function fetchWorkspaceFromSupabase(client: SupabaseClient): Promise<WorkspaceData> {
  const [orgsRes, membersRes, actsRes, amRes, tasksRes, logsRes] = await Promise.all([
    client.from('organizations').select('*').order('created_at', { ascending: true }),
    client.from('members').select('*').order('created_at', { ascending: true }),
    client.from('activities').select('*').order('created_at', { ascending: false }),
    client.from('activity_members').select('activity_id, member_id'),
    client.from('tasks').select('*').order('sort_order', { ascending: true }),
    client.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(200),
  ]);

  const firstErr = orgsRes.error || membersRes.error || actsRes.error || tasksRes.error || logsRes.error;
  if (firstErr) {
    throw new Error(firstErr.message);
  }

  const activityMemberMap = new Map<string, string[]>();
  if (!amRes.error && Array.isArray(amRes.data)) {
    for (const row of amRes.data) {
      const aid = asString(row.activity_id);
      const mid = asString(row.member_id);
      if (!aid || !mid) continue;
      const list = activityMemberMap.get(aid) ?? [];
      list.push(mid);
      activityMemberMap.set(aid, list);
    }
  }

  const organizations: Organization[] = (orgsRes.data ?? []).map((r) => ({
    id: asString(r.id),
    name: asString(r.name),
    code: asString(r.code),
    description: asString(r.description),
    createdAt: asString(r.created_at),
  }));

  const members: Member[] = (membersRes.data ?? []).map((r) => ({
    id: asString(r.id),
    organizationId: asString(r.organization_id),
    name: asString(r.name),
    role: asString(r.role, 'Anggota'),
    email: asString(r.email),
    phone: asString(r.phone),
    avatarColor: asString(r.avatar_color, '#52525B'),
    isActive: asBoolean(r.is_active, true),
    deletedAt: asNullableString(r.deleted_at),
    createdAt: asString(r.created_at),
  }));

  const activities: Activity[] = (actsRes.data ?? []).map((r) => {
    const id = asString(r.id);
    const joinIds = activityMemberMap.get(id);
    return {
      id,
      organizationId: asString(r.organization_id),
      name: asString(r.name),
      description: asString(r.description),
      startDate: asString(r.start_date),
      endDate: asString(r.end_date),
      memberIds: joinIds && joinIds.length > 0 ? joinIds : asStringArray(r.member_ids),
      isArchived: asBoolean(r.is_archived, false),
      deletedAt: asNullableString(r.deleted_at),
      createdAt: asString(r.created_at),
    };
  });

  const tasks: Task[] = (tasksRes.data ?? []).map((r) => ({
    id: asString(r.id),
    organizationId: asString(r.organization_id),
    activityId: asString(r.activity_id),
    title: asString(r.title),
    description: asString(r.description),
    category: asString(r.category, 'Lainnya') as TaskCategory,
    phase: asString(r.phase, 'Pra-acara') as TaskPhase,
    picId: asString(r.pic_id),
    startDate: asString(r.start_date),
    deadline: asString(r.deadline),
    priority: asString(r.priority, 'Sedang') as Task['priority'],
    status: asString(r.status, 'Belum dikerjakan') as Task['status'],
    reviewStatus: asString(r.review_status, 'Belum diajukan') as Task['reviewStatus'],
    revisionNotes: asString(r.revision_notes),
    referenceLinks: asLinkArray(r.reference_links),
    resultLinks: asLinkArray(r.result_links),
    progress: asNumber(r.progress, 0),
    sortOrder: asNumber(r.sort_order, 0),
    completedAt: asNullableString(r.completed_at),
    isArchived: asBoolean(r.is_archived, false),
    deletedAt: asNullableString(r.deleted_at),
    createdAt: asString(r.created_at),
    updatedAt: asString(r.updated_at),
  }));

  const logs: ActivityLog[] = (logsRes.data ?? []).map((r) => ({
    id: asString(r.id),
    organizationId: asString(r.organization_id),
    activityId: asNullableString(r.activity_id),
    taskId: asNullableString(r.task_id),
    actorName: asString(r.actor_name, 'Pengguna'),
    action: asString(r.action),
    details: asString(r.details),
    isArchived: asBoolean(r.is_archived, false),
    deletedAt: asNullableString(r.deleted_at),
    createdAt: asString(r.created_at),
  }));

  return {
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    organizations,
    members,
    activities,
    tasks,
    logs,
  };
}

export async function upsertTaskRemote(client: SupabaseClient, task: Task): Promise<void> {
  if (!task.picId.trim()) {
    throw new Error('PIC wajib dipilih sebelum menyimpan tugas ke server.');
  }
  const { error } = await client.from('tasks').upsert({
    id: task.id,
    organization_id: task.organizationId,
    activity_id: task.activityId,
    title: task.title,
    description: task.description,
    category: task.category,
    phase: task.phase,
    pic_id: task.picId,
    start_date: task.startDate,
    deadline: task.deadline,
    priority: task.priority,
    status: task.status,
    review_status: task.reviewStatus,
    revision_notes: task.revisionNotes,
    reference_links: task.referenceLinks,
    result_links: task.resultLinks,
    progress: task.progress,
    sort_order: task.sortOrder,
    completed_at: task.completedAt,
    is_archived: task.isArchived,
    deleted_at: task.deletedAt,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

export async function upsertActivityRemote(client: SupabaseClient, activity: Activity): Promise<void> {
  const { error } = await client.from('activities').upsert({
    id: activity.id,
    organization_id: activity.organizationId,
    name: activity.name,
    description: activity.description,
    start_date: activity.startDate,
    end_date: activity.endDate,
    is_archived: activity.isArchived,
    deleted_at: activity.deletedAt,
  });
  if (error) throw new Error(error.message);
}

export async function upsertMemberRemote(client: SupabaseClient, member: Member): Promise<void> {
  const { error } = await client.from('members').upsert({
    id: member.id,
    organization_id: member.organizationId,
    name: member.name,
    role: member.role,
    email: member.email,
    phone: member.phone,
    avatar_color: member.avatarColor,
    is_active: member.isActive,
    deleted_at: member.deletedAt,
  });
  if (error) throw new Error(error.message);
}

export async function insertLogRemote(client: SupabaseClient, log: ActivityLog): Promise<void> {
  const { error } = await client.from('activity_logs').insert({
    id: log.id,
    organization_id: log.organizationId,
    activity_id: log.activityId,
    task_id: log.taskId,
    actor_name: log.actorName,
    action: log.action,
    details: log.details,
  });
  if (error) throw new Error(error.message);
}

async function deleteRow(client: SupabaseClient, table: string, id: string): Promise<void> {
  const { data, error } = await client.from(table).delete().eq('id', id).select('id');
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) throw new Error('Data tidak terhapus di server. Periksa hak akses Anda.');
}

export async function purgeTaskRemote(client: SupabaseClient, id: string): Promise<void> {
  await deleteRow(client, 'tasks', id);
}

export async function purgeActivityRemote(client: SupabaseClient, id: string): Promise<void> {
  await deleteRow(client, 'activities', id);
}

export async function purgeMemberRemote(client: SupabaseClient, id: string): Promise<void> {
  await deleteRow(client, 'members', id);
}

export async function insertOrganizationRemote(client: SupabaseClient, org: Organization): Promise<void> {
  const { error } = await client.from('organizations').insert({
    id: org.id,
    name: org.name,
    code: org.code,
    description: org.description,
  });
  if (error) throw new Error(error.message);
}

export async function deleteOrganizationRemote(client: SupabaseClient, id: string): Promise<void> {
  await deleteRow(client, 'organizations', id);
}

export async function syncActivityMembersRemote(
  client: SupabaseClient,
  activityId: string,
  memberIds: string[],
): Promise<void> {
  const { data, error } = await client.from('activity_members').select('member_id').eq('activity_id', activityId);
  if (error) throw new Error(error.message);
  const current = (data ?? []).map((row) => asString(row.member_id));
  const wanted = Array.from(new Set(memberIds.filter(Boolean)));
  const added = wanted.filter((id) => !current.includes(id));
  const removed = current.filter((id) => !wanted.includes(id));
  if (added.length > 0) {
    const rows = added.map((memberId) => ({ activity_id: activityId, member_id: memberId }));
    const { error: insError } = await client.from('activity_members').insert(rows);
    if (insError) throw new Error(insError.message);
  }
  if (removed.length > 0) {
    const { error: delError } = await client.from('activity_members').delete().eq('activity_id', activityId).in('member_id', removed);
    if (delError) throw new Error(delError.message);
  }
}
