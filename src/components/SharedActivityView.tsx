import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, Lock, RefreshCw, Search } from 'lucide-react';
import {
  fetchSharedActivity,
  updateSharedTaskProgress,
  type ShareEditableStatus,
  type SharedActivityPayload,
  type SharedTask,
} from '../services/share';
import type { SupabaseConfig } from '../services/storage';
import { getSupabaseClient } from '../services/supabase';
import type { TaskPriority, TaskStatus } from '../types/domain';
import { formatShortDateID, getDeadlineAlert } from '../utils/deadline';
import { EMPTY_TASK_FILTERS, matchesTaskFilters, type TaskFilters } from '../utils/taskFilters';
import { TaskFilterBar } from './TaskFilterBar';
import { BrandLogo } from './BrandLogo';
import { DeadlineBadge, PriorityBadge, StatusBadge } from './StatusBadge';

interface SharedActivityViewProps {
  token: string;
  supabaseConfig: SupabaseConfig;
}

interface TaskDraft {
  status: ShareEditableStatus;
  progress: number;
}

const EDITABLE_STATUSES: ShareEditableStatus[] = ['Belum dikerjakan', 'Dikerjakan', 'Selesai'];

function clampProgressForStatus(status: ShareEditableStatus, progress: number): number {
  if (status === 'Selesai') return 100;
  if (status === 'Belum dikerjakan') return 0;
  return Math.max(0, Math.min(95, Math.round(progress)));
}

export function SharedActivityView({ token, supabaseConfig }: SharedActivityViewProps) {
  const client = useMemo(() => getSupabaseClient(supabaseConfig), [supabaseConfig]);
  const [payload, setPayload] = useState<SharedActivityPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TaskStatus>('ALL');
  const [onlyMine, setOnlyMine] = useState(false);
  const [filters, setFilters] = useState<TaskFilters>(EMPTY_TASK_FILTERS);
  const [drafts, setDrafts] = useState<Record<string, TaskDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    if (!client) {
      setError('Konfigurasi server belum tersedia di perangkat ini.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const next = await fetchSharedActivity(client, token);
      setPayload(next);
      setOnlyMine(Boolean(next.memberId));
      const initialDrafts: Record<string, TaskDraft> = {};
      for (const task of next.tasks) {
        const editableStatus: ShareEditableStatus =
          task.status === 'Selesai'
            ? 'Selesai'
            : task.status === 'Dikerjakan' || task.status === 'Revisi'
              ? 'Dikerjakan'
              : 'Belum dikerjakan';
        initialDrafts[task.id] = {
          status: editableStatus,
          progress: clampProgressForStatus(editableStatus, task.progress),
        };
      }
      setDrafts(initialDrafts);
      setRowError({});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tautan tidak dapat diakses.');
    } finally {
      setLoading(false);
    }
  }, [client, token]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const memberMap = useMemo(() => {
    const map = new Map<string, { name: string; role: string }>();
    for (const m of payload?.members ?? []) {
      map.set(m.id, { name: m.name, role: m.role });
    }
    return map;
  }, [payload]);

  const visibleTasks = useMemo(() => {
    const list = payload?.tasks ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (onlyMine && payload?.memberId && t.picId !== payload.memberId) return false;
      const alert = getDeadlineAlert({ deadline: t.deadline, status: t.status, isArchived: false, deletedAt: null });
      if (!matchesTaskFilters(t, alert, filters)) return false;
      if (!q) return true;
      const picName = memberMap.get(t.picId)?.name ?? '';
      return (
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        picName.toLowerCase().includes(q)
      );
    });
  }, [payload, search, statusFilter, onlyMine, filters, memberMap]);

  const picOptions = useMemo(() => {
    const ids = new Set((payload?.tasks ?? []).map((t) => t.picId));
    return Array.from(ids, (id) => ({ id, name: memberMap.get(id)?.name ?? 'Tanpa PIC' })).sort((a, b) => a.name.localeCompare(b.name));
  }, [payload, memberMap]);

  const stats = useMemo(() => {
    const tasks = payload?.tasks ?? [];
    const done = tasks.filter((t) => t.status === 'Selesai').length;
    const avg = tasks.length
      ? Math.round(tasks.reduce((sum, t) => sum + t.progress, 0) / tasks.length)
      : 0;
    return { total: tasks.length, done, avg };
  }, [payload]);

  async function handleSave(task: SharedTask) {
    if (!client) return;
    const draft = drafts[task.id];
    if (!draft) return;
    const normalizedProgress = clampProgressForStatus(draft.status, draft.progress);
    setSavingId(task.id);
    setRowError((prev) => ({ ...prev, [task.id]: '' }));
    try {
      const updated = await updateSharedTaskProgress(
        client,
        token,
        task.id,
        draft.status,
        normalizedProgress,
        task.updatedAt,
      );
      if (updated.updatedAt) {
        setPayload((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            tasks: prev.tasks.map((item) =>
              item.id === task.id
                ? {
                    ...item,
                    status: updated.status ?? draft.status,
                    progress: updated.progress ?? normalizedProgress,
                    completedAt:
                      updated.completedAt !== undefined ? updated.completedAt : item.completedAt,
                    updatedAt: updated.updatedAt ?? item.updatedAt,
                  }
                : item,
            ),
          };
        });
      } else {
        await loadData();
      }
      setSavedId(task.id);
      window.setTimeout(() => setSavedId((curr) => (curr === task.id ? null : curr)), 2200);
    } catch (err) {
      setRowError((prev) => ({
        ...prev,
        [task.id]: err instanceof Error ? err.message : 'Gagal menyimpan progres.',
      }));
    } finally {
      setSavingId(null);
    }
  }

  const scopedMember = payload?.memberId ? memberMap.get(payload.memberId) : null;

  return (
    <div
      className="min-h-dvh w-full px-4 py-6 md:px-8"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      <div className="mx-auto max-w-4xl space-y-6">
        <header
          className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border px-5 py-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5">
            <BrandLogo size={26} />
            <span className="font-display text-lg font-bold tracking-tight">Kendali</span>
            <span
              className="rounded-[6px] border px-2 py-0.5 text-[12px] font-semibold"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
            >
              Akses Tautan
            </span>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border px-3 text-[13px] font-semibold disabled:opacity-50"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Muat ulang
          </button>
        </header>

        {loading && (
          <div
            role="status"
            className="rounded-[12px] border p-8 text-center text-[15px]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            Memuat progres kegiatan...
          </div>
        )}

        {!loading && error && (
          <div
            role="alert"
            className="space-y-3 rounded-[12px] border p-6"
            style={{
              backgroundColor: 'var(--danger-bg)',
              borderColor: 'var(--danger-border)',
              color: 'var(--danger-fg)',
            }}
          >
            <div className="flex items-center gap-2 font-bold">
              <AlertCircle className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
              <span>Tautan tidak dapat dibuka</span>
            </div>
            <p className="text-[14px]">{error}</p>
            <button
              type="button"
              onClick={() => void loadData()}
              className="min-h-[40px] rounded-[8px] border px-4 text-[13px] font-bold"
              style={{ borderColor: 'var(--danger-border)' }}
            >
              Coba lagi
            </button>
          </div>
        )}

        {!loading && !error && payload && (
          <>
            <section
              className="space-y-3 rounded-[14px] border p-5 sm:p-6"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight">
                    {payload.activity.name}
                  </h1>
                  <p className="mt-1 text-[14px]" style={{ color: 'var(--text-secondary)' }}>
                    {formatShortDateID(payload.activity.startDate)} s.d.{' '}
                    {formatShortDateID(payload.activity.endDate)}
                  </p>
                  {payload.activity.description && (
                    <p className="mt-2 text-[14px]" style={{ color: 'var(--text-secondary)' }}>
                      {payload.activity.description}
                    </p>
                  )}
                </div>
                <span
                  className="inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-[12px] font-bold"
                  style={
                    payload.permission === 'edit'
                      ? {
                          color: 'var(--info-fg)',
                          backgroundColor: 'var(--info-bg)',
                          borderColor: 'var(--info-border)',
                        }
                      : {
                          color: 'var(--text-secondary)',
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-strong)',
                        }
                  }
                >
                  {payload.permission === 'view' && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                  {payload.permission === 'edit'
                    ? scopedMember
                      ? `Bisa ubah tugas ${scopedMember.name}`
                      : 'Bisa ubah progres'
                    : 'Hanya lihat'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-2">
                <div
                  className="rounded-[10px] border p-3.5"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                >
                  <p className="text-[12px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Total Tugas
                  </p>
                  <p className="font-mono-num mt-1 text-2xl font-bold">{stats.total}</p>
                </div>
                <div
                  className="rounded-[10px] border p-3.5"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                >
                  <p className="text-[12px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Selesai
                  </p>
                  <p className="font-mono-num mt-1 text-2xl font-bold">{stats.done}</p>
                </div>
                <div
                  className="rounded-[10px] border p-3.5"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                >
                  <p className="text-[12px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Rata-rata
                  </p>
                  <p className="font-mono-num mt-1 text-2xl font-bold">{stats.avg}%</p>
                </div>
              </div>
              {payload.expiresAt && (
                <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                  Tautan ini berlaku sampai {formatShortDateID(payload.expiresAt)}. Jangan bagikan ke pihak di luar kepanitiaan.
                </p>
              )}
            </section>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 sm:max-w-sm">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                  aria-hidden="true"
                  style={{ color: 'var(--text-secondary)' }}
                />
                <label htmlFor="shared-search" className="sr-only">
                  Cari tugas atau PIC
                </label>
                <input
                  id="shared-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari tugas atau nama PIC..."
                  className="min-h-[44px] w-full rounded-[8px] border pl-9 pr-3 text-[14px]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {payload.memberId && (
                  <button
                    type="button"
                    aria-pressed={onlyMine}
                    onClick={() => {
                      setOnlyMine((v) => !v);
                      setFilters((f) => ({ ...f, picId: 'ALL' }));
                    }}
                    className="min-h-[44px] rounded-[8px] border px-3 text-[13px] font-semibold"
                    style={
                      onlyMine
                        ? {
                            backgroundColor: 'var(--primary)',
                            color: 'var(--primary-fg)',
                            borderColor: 'var(--primary)',
                          }
                        : { borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }
                    }
                  >
                    Tugas Saya
                  </button>
                )}
                <label htmlFor="shared-status" className="sr-only">
                  Filter status
                </label>
                <select
                  id="shared-status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TaskStatus)}
                  className="min-h-[44px] rounded-[8px] border px-3 text-[14px]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value="ALL">Semua status</option>
                  <option value="Belum dikerjakan">Belum dikerjakan</option>
                  <option value="Dikerjakan">Dikerjakan</option>
                  <option value="Revisi">Revisi</option>
                  <option value="Selesai">Selesai</option>
                </select>
              </div>
            </div>

            <TaskFilterBar
              filters={filters}
              picOptions={picOptions}
              onChange={(next) => {
                setFilters(next);
                if (next.picId !== 'ALL') setOnlyMine(false);
              }}
            />

            {visibleTasks.length === 0 ? (
              <div
                className="rounded-[12px] border p-8 text-center text-[15px]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                Tidak ada tugas yang cocok dengan filter saat ini.
              </div>
            ) : (
              <div className="space-y-3">
                {visibleTasks.map((task) => {
                  const pic = memberMap.get(task.picId);
                  const alert = getDeadlineAlert({
                    deadline: task.deadline,
                    status: task.status,
                    isArchived: false,
                    deletedAt: null,
                  });
                  const draft = drafts[task.id] ?? {
                    status: task.status === 'Selesai' ? 'Selesai' : 'Dikerjakan',
                    progress: task.progress,
                  };
                  const isDirty =
                    draft.status !== (task.status === 'Revisi' ? 'Dikerjakan' : task.status) ||
                    clampProgressForStatus(draft.status, draft.progress) !== task.progress;

                  return (
                    <article
                      key={task.id}
                      className="space-y-3 rounded-[12px] border p-4 sm:p-5"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: task.canEdit ? 'var(--border-strong)' : 'var(--border-subtle)',
                      }}
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 break-words sm:flex-1">
                          <h2 className="text-[16px] font-bold">{task.title}</h2>
                          <p className="mt-1 text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                            PIC: {pic?.name ?? 'Tanpa PIC'} | {task.category} | {task.phase} | Tenggat{' '}
                            {formatShortDateID(task.deadline)}
                          </p>
                          {task.description && (
                            <p className="mt-2 text-[14px]" style={{ color: 'var(--text-secondary)' }}>
                              {task.description}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={task.status} />
                          <PriorityBadge priority={task.priority as TaskPriority} />
                          <DeadlineBadge alert={alert} />
                        </div>
                      </div>

                      {task.revisionNotes && (
                        <div
                          className="rounded-[8px] border px-3 py-2 text-[13px]"
                          style={{
                            backgroundColor: 'var(--warning-bg)',
                            borderColor: 'var(--warning-border)',
                            color: 'var(--warning-fg)',
                          }}
                        >
                          <span className="font-bold">Catatan revisi: </span>
                          {task.revisionNotes}
                        </div>
                      )}

                      {task.canEdit ? (
                        <div
                          className="space-y-3 rounded-[10px] border p-3.5"
                          style={{
                            backgroundColor: 'var(--bg-canvas)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
                            <div className="sm:col-span-4">
                              <label
                                htmlFor={`share-status-${task.id}`}
                                className="block text-[12px] font-bold"
                              >
                                Status
                              </label>
                              <select
                                id={`share-status-${task.id}`}
                                value={draft.status}
                                onChange={(e) => {
                                  const nextStatus = e.target.value as ShareEditableStatus;
                                  setDrafts((prev) => ({
                                    ...prev,
                                    [task.id]: {
                                      status: nextStatus,
                                      progress: clampProgressForStatus(
                                        nextStatus,
                                        prev[task.id]?.progress ?? task.progress,
                                      ),
                                    },
                                  }));
                                }}
                                className="mt-1 min-h-[42px] w-full rounded-[8px] border px-2.5 text-[14px] font-medium"
                                style={{
                                  backgroundColor: 'var(--bg-surface)',
                                  borderColor: 'var(--border-strong)',
                                  color: 'var(--text-primary)',
                                }}
                              >
                                {EDITABLE_STATUSES.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="sm:col-span-5">
                              <label
                                htmlFor={`share-prog-${task.id}`}
                                className="flex justify-between text-[12px] font-bold"
                              >
                                <span>Progres</span>
                                <span className="font-mono-num">
                                  {clampProgressForStatus(draft.status, draft.progress)}%
                                </span>
                              </label>
                              <input
                                id={`share-prog-${task.id}`}
                                type="range"
                                min={0}
                                max={draft.status === 'Selesai' ? 100 : draft.status === 'Belum dikerjakan' ? 0 : 95}
                                step={5}
                                disabled={draft.status !== 'Dikerjakan'}
                                value={clampProgressForStatus(draft.status, draft.progress)}
                                onChange={(e) =>
                                  setDrafts((prev) => ({
                                    ...prev,
                                    [task.id]: {
                                      ...draft,
                                      progress: Number(e.target.value),
                                    },
                                  }))
                                }
                                className="mt-2.5 w-full"
                              />
                            </div>

                            <div className="sm:col-span-3">
                              <button
                                type="button"
                                disabled={savingId === task.id || (!isDirty && savedId !== task.id)}
                                onClick={() => void handleSave(task)}
                                data-loading={savingId === task.id}
                                className="kendali-btn-progress inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-[8px] px-3 text-[13px] font-bold disabled:opacity-50"
                                style={{
                                  backgroundColor: 'var(--primary)',
                                  color: 'var(--primary-fg)',
                                }}
                              >
                                {savedId === task.id ? (
                                  <>
                                    <Check className="h-4 w-4" aria-hidden="true" />
                                    Tersimpan
                                  </>
                                ) : savingId === task.id ? (
                                  'Menyimpan...'
                                ) : (
                                  'Simpan'
                                )}
                              </button>
                            </div>
                          </div>

                          {rowError[task.id] && (
                            <p
                              role="alert"
                              className="text-[13px] font-medium"
                              style={{ color: 'var(--danger-fg)' }}
                            >
                              {rowError[task.id]}
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="font-mono-num text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                          Progres: {task.progress}%
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
