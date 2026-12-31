import type { SupabaseClient } from '@supabase/supabase-js';
import type { TaskStatus } from '../types/domain';

export type SharePermission = 'view' | 'edit';
export type ShareEditableStatus = Exclude<TaskStatus, 'Revisi'>;

export interface ActivityShareRow {
  id: string;
  activityId: string;
  organizationId: string;
  memberId: string | null;
  token: string;
  permission: SharePermission;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface SharedMember {
  id: string;
  name: string;
  role: string;
}

export interface SharedTask {
  id: string;
  title: string;
  description: string;
  category: string;
  phase: string;
  priority: string;
  picId: string;
  startDate: string;
  deadline: string;
  status: TaskStatus;
  progress: number;
  revisionNotes: string;
  completedAt: string | null;
  updatedAt: string;
  canEdit: boolean;
}

export interface SharedActivityPayload {
  ok: true;
  permission: SharePermission;
  expiresAt: string | null;
  memberId: string | null;
  activity: {
    id: string;
    name: string;
    description: string;
    startDate: string;
    endDate: string;
  };
  members: SharedMember[];
  tasks: SharedTask[];
}

export function generateShareToken(): string {
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function buildShareUrl(token: string): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('share', token);
  return url.toString();
}

export function isShareExpired(share: Pick<ActivityShareRow, 'isActive' | 'expiresAt'>): boolean {
  if (!share.isActive) return false;
  if (!share.expiresAt) return false;
  return new Date(share.expiresAt).getTime() <= Date.now();
}

export async function listActivityShares(client: SupabaseClient, activityId: string): Promise<ActivityShareRow[]> {
  const { data, error } = await client
    .from('activity_shares')
    .select('*')
    .eq('activity_id', activityId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({
    id: String(r.id),
    activityId: String(r.activity_id),
    organizationId: String(r.organization_id),
    memberId: typeof r.member_id === 'string' ? r.member_id : null,
    token: String(r.token),
    permission: r.permission === 'edit' ? 'edit' : 'view',
    expiresAt: typeof r.expires_at === 'string' ? r.expires_at : null,
    isActive: Boolean(r.is_active),
    createdAt: String(r.created_at),
  }));
}

export async function createActivityShare(
  client: SupabaseClient,
  activityId: string,
  organizationId: string,
  permission: SharePermission,
  expiresDays: number | null,
  memberId: string | null = null,
): Promise<ActivityShareRow> {
  const token = generateShareToken();
  const expiresAt = expiresDays ? new Date(Date.now() + expiresDays * 86400000).toISOString() : null;
  const { data, error } = await client
    .from('activity_shares')
    .insert({
      activity_id: activityId,
      organization_id: organizationId,
      member_id: memberId || null,
      token,
      permission,
      expires_at: expiresAt,
      is_active: true,
    })
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message ?? 'Gagal membuat tautan berbagi.');
  return {
    id: String(data.id),
    activityId: String(data.activity_id),
    organizationId: String(data.organization_id),
    memberId: typeof data.member_id === 'string' ? data.member_id : null,
    token: String(data.token),
    permission: data.permission === 'edit' ? 'edit' : 'view',
    expiresAt: typeof data.expires_at === 'string' ? data.expires_at : null,
    isActive: Boolean(data.is_active),
    createdAt: String(data.created_at),
  };
}

export async function revokeActivityShare(client: SupabaseClient, shareId: string): Promise<void> {
  const { error } = await client.from('activity_shares').update({ is_active: false }).eq('id', shareId);
  if (error) throw new Error(error.message);
}

export async function fetchSharedActivity(client: SupabaseClient, token: string): Promise<SharedActivityPayload> {
  const { data, error } = await client.rpc('get_shared_activity', { p_token: token });
  if (error) throw new Error(error.message);
  if (!data || !data.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'Tautan tidak dapat diakses.');
  }
  const raw = data as Partial<SharedActivityPayload> & { tasks?: Partial<SharedTask>[] };
  const permission: SharePermission = raw.permission === 'edit' ? 'edit' : 'view';
  const memberId = typeof raw.memberId === 'string' ? raw.memberId : null;
  return {
    ok: true,
    permission,
    expiresAt: typeof raw.expiresAt === 'string' ? raw.expiresAt : null,
    memberId,
    activity: {
      id: String(raw.activity?.id ?? ''),
      name: String(raw.activity?.name ?? 'Kegiatan'),
      description: String(raw.activity?.description ?? ''),
      startDate: String(raw.activity?.startDate ?? ''),
      endDate: String(raw.activity?.endDate ?? ''),
    },
    members: Array.isArray(raw.members) ? raw.members : [],
    tasks: Array.isArray(raw.tasks)
      ? raw.tasks.map((t) => ({
          id: String(t.id ?? ''),
          title: String(t.title ?? ''),
          description: String(t.description ?? ''),
          category: String(t.category ?? 'Lainnya'),
          phase: String(t.phase ?? 'Pra-acara'),
          priority: String(t.priority ?? 'Sedang'),
          picId: String(t.picId ?? ''),
          startDate: String(t.startDate ?? ''),
          deadline: String(t.deadline ?? ''),
          status: (t.status ?? 'Belum dikerjakan') as TaskStatus,
          progress: typeof t.progress === 'number' && Number.isFinite(t.progress) ? t.progress : 0,
          revisionNotes: String(t.revisionNotes ?? ''),
          completedAt: typeof t.completedAt === 'string' ? t.completedAt : null,
          updatedAt: String(t.updatedAt ?? ''),
          canEdit:
            typeof t.canEdit === 'boolean'
              ? t.canEdit
              : permission === 'edit' && (!memberId || t.picId === memberId),
        }))
      : [],
  };
}

export async function updateSharedTaskProgress(
  client: SupabaseClient,
  token: string,
  taskId: string,
  status: ShareEditableStatus,
  progress: number,
  expectedUpdatedAt: string,
): Promise<{
  status?: TaskStatus;
  progress?: number;
  completedAt?: string | null;
  updatedAt?: string;
}> {
  const { data, error } = await client.rpc('update_shared_task_progress', {
    p_token: token,
    p_task_id: taskId,
    p_status: status,
    p_progress: progress,
    p_expected_updated_at: expectedUpdatedAt,
  });
  if (error) throw new Error(error.message);
  if (!data || !data.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'Gagal menyimpan progres.');
  }
  return {
    status: typeof data.status === 'string' ? (data.status as TaskStatus) : undefined,
    progress: typeof data.progress === 'number' ? data.progress : undefined,
    completedAt: typeof data.completedAt === 'string' || data.completedAt === null ? data.completedAt : undefined,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
  };
}
