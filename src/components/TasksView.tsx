import { useEffect, useMemo, useState } from 'react';
import { Check, Download, Plus, Search, Trash2, User, X } from 'lucide-react';
import type { Member, Task, TaskPriority, TaskStatus } from '../types/domain';
import { formatShortDateID, getDeadlineAlert } from '../utils/deadline';
import { downloadTextFile, tasksToCsv } from '../utils/formHelpers';
import { EMPTY_TASK_FILTERS, matchesTaskFilters, type TaskFilters } from '../utils/taskFilters';
import { TaskFilterBar } from './TaskFilterBar';
import { EmptyState } from './EmptyState';
import { DeadlineBadge, PriorityBadge, StatusBadge } from './StatusBadge';

interface TasksViewProps {
  tasks: Task[];
  members: Member[];
  currentUserEmail?: string;
  initialStatusFilter?: 'ALL' | TaskStatus;
  initialUrgentOnly?: boolean;
  onOpenTask: (task: Task) => void;
  onQuickComplete: (task: Task) => void;
  onCreateTask: () => void;
  onBulkTrash: (taskIds: string[]) => void;
  onBulkUpdate?: (taskIds: string[], patch: Partial<Pick<Task, 'status' | 'priority' | 'picId' | 'progress'>>) => void;
}

type GroupBy = 'none' | 'status' | 'phase' | 'category' | 'priority' | 'pic';

export function TasksView({
  tasks,
  members,
  currentUserEmail = '',
  initialStatusFilter = 'ALL',
  initialUrgentOnly = false,
  onOpenTask,
  onQuickComplete,
  onCreateTask,
  onBulkTrash,
  onBulkUpdate,
}: TasksViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TaskStatus>(initialStatusFilter);
  const [filters, setFilters] = useState<TaskFilters>({
    ...EMPTY_TASK_FILTERS,
    deadline: initialUrgentOnly ? 'urgent' : 'ALL',
  });
  const [mineOnly, setMineOnly] = useState(false);
  const [groupBy, setGroupBy] = useState<GroupBy>('none');
  const [compact, setCompact] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState<'' | TaskStatus>('');
  const [bulkPriority, setBulkPriority] = useState<'' | TaskPriority>('');
  const [bulkPicId, setBulkPicId] = useState('');

  useEffect(() => { setStatusFilter(initialStatusFilter); }, [initialStatusFilter]);
  useEffect(() => { setFilters((f) => ({ ...f, deadline: initialUrgentOnly ? 'urgent' : 'ALL' })); }, [initialUrgentOnly]);

  const myMemberIds = useMemo(() => {
    const clean = currentUserEmail.trim().toLowerCase();
    if (!clean) return new Set<string>();
    return new Set(members.filter((m) => m.email.trim().toLowerCase() === clean).map((m) => m.id));
  }, [members, currentUserEmail]);

  const memberMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members) map.set(m.id, m.name);
    return map;
  }, [members]);

  const memberName = (id: string) => memberMap.get(id) ?? 'Tanpa PIC';

  const visibleTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks
      .filter((t) => !t.deletedAt && !t.isArchived)
      .filter((t) => (statusFilter === 'ALL' ? true : t.status === statusFilter))
      .filter((t) => matchesTaskFilters(t, getDeadlineAlert(t), filters))
      .filter((t) => (mineOnly ? myMemberIds.has(t.picId) : true))
      .filter((t) =>
        q
          ? t.title.toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q) ||
            (memberMap.get(t.picId) ?? 'Tanpa PIC').toLowerCase().includes(q)
          : true,
      )
      .sort((a, b) => a.sortOrder - b.sortOrder || a.deadline.localeCompare(b.deadline));
  }, [tasks, search, statusFilter, filters, mineOnly, myMemberIds, memberMap]);

  const picOptions = useMemo(() => {
    const ids = new Set(tasks.filter((t) => !t.deletedAt && !t.isArchived).map((t) => t.picId));
    return Array.from(ids, (id) => ({ id, name: memberMap.get(id) ?? 'Tanpa PIC' })).sort((a, b) => a.name.localeCompare(b.name));
  }, [tasks, memberMap]);

  const grouped = useMemo(() => {
    if (groupBy === 'none') return [{ label: 'Semua tugas aktif', items: visibleTasks }];
    const map = new Map<string, Task[]>();
    for (const t of visibleTasks) {
      const key =
        groupBy === 'pic'
          ? (memberMap.get(t.picId) ?? 'Tanpa PIC')
          : groupBy === 'status'
            ? t.status
            : groupBy === 'phase'
              ? t.phase
              : groupBy === 'category'
                ? t.category
                : t.priority;
      const list = map.get(key) ?? [];
      list.push(t);
      map.set(key, list);
    }
    return Array.from(map.entries()).map(([label, items]) => ({ label, items }));
  }, [visibleTasks, groupBy, memberMap]);

  const activeSelection = useMemo(() => selectedIds.filter((id) => visibleTasks.some((t) => t.id === id)), [selectedIds, visibleTasks]);
  const allSelected = visibleTasks.length > 0 && activeSelection.length === visibleTasks.length;

  function toggleSelect(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleSelectAll() {
    setSelectedIds(allSelected ? [] : visibleTasks.map((t) => t.id));
  }

  const rowPad = compact ? 'py-2' : 'py-3.5';

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-[10px] border p-4 md:flex-row md:items-center md:justify-between" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
        <div className="kendali-search-expand relative max-w-md flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" aria-hidden="true" style={{ color: 'var(--text-secondary)' }} />
          <label htmlFor="tasks-search" className="sr-only">Cari judul tugas, kategori, atau PIC</label>
          <input
            id="tasks-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari tugas, kategori, atau PIC..."
            className="min-h-[44px] w-full rounded-full border pl-9 pr-10 text-sm transition-colors duration-700"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Hapus pencarian"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1"
              style={{ color: 'var(--text-secondary)' }}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {myMemberIds.size > 0 && (
            <button
              type="button"
              aria-pressed={mineOnly}
              onClick={() => {
                setMineOnly((v) => !v);
                setFilters((f) => ({ ...f, picId: 'ALL' }));
              }}
              className="kendali-toggle-squash inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border px-3 text-[13px] font-medium"
              style={
                mineOnly
                  ? { backgroundColor: 'var(--primary)', borderColor: 'var(--primary)', color: 'var(--primary-fg)' }
                  : { borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }
              }
            >
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              Tugas Saya
            </button>
          )}

          <label htmlFor="tasks-status-filter" className="sr-only">Filter status</label>
          <select
            id="tasks-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TaskStatus)}
            className="min-h-[44px] rounded-[6px] border px-3 text-sm"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
          >
            <option value="ALL">Semua status</option>
            <option value="Belum dikerjakan">Belum dikerjakan</option>
            <option value="Dikerjakan">Dikerjakan</option>
            <option value="Revisi">Revisi</option>
            <option value="Selesai">Selesai</option>
          </select>

          <label htmlFor="tasks-group" className="sr-only">Kelompokkan tugas</label>
          <select
            id="tasks-group"
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value as GroupBy)}
            className="min-h-[44px] rounded-[6px] border px-3 text-sm"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
          >
            <option value="none">Tanpa grup</option>
            <option value="status">Grup: Status</option>
            <option value="phase">Grup: Fase</option>
            <option value="category">Grup: Kategori</option>
            <option value="priority">Grup: Prioritas</option>
            <option value="pic">Grup: PIC</option>
          </select>

          <button
            type="button"
            onClick={() => setCompact((v) => !v)}
            className="hidden min-h-[44px] rounded-[6px] border px-3 text-[13px] font-medium md:inline-flex md:items-center"
            style={{ borderColor: compact ? 'var(--primary)' : 'var(--border-strong)', color: 'var(--text-primary)' }}
          >
            {compact ? 'Normal' : 'Rapat'}
          </button>

          <button
            type="button"
            disabled={visibleTasks.length === 0}
            onClick={() => downloadTextFile('tugas-kendali.csv', tasksToCsv(visibleTasks, memberMap), 'text/csv;charset=utf-8;')}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border px-3 text-[13px] font-medium disabled:opacity-45"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
            title="Ekspor tugas ke CSV (Excel)"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">CSV</span>
          </button>

          <button
            type="button"
            onClick={onCreateTask}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] px-4 text-sm font-semibold"
            style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Buat tugas
          </button>
        </div>
      </div>

      <TaskFilterBar
        filters={filters}
        picOptions={picOptions}
        onChange={(next) => {
          setFilters(next);
          if (next.picId !== 'ALL') setMineOnly(false);
        }}
      />

      {activeSelection.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border px-4 py-3" style={{ backgroundColor: 'var(--bg-surface-elevated)', borderColor: 'var(--border-strong)' }}>
          <span className="text-sm font-medium">{activeSelection.length} tugas dipilih</span>
          <div className="flex flex-wrap items-center gap-2">
            {onBulkUpdate && (
              <>
                <select
                  aria-label="Ubah status massal"
                  value={bulkStatus}
                  onChange={(e) => setBulkStatus(e.target.value as '' | TaskStatus)}
                  className="min-h-[38px] rounded-[6px] border px-2.5 text-xs font-medium"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                >
                  <option value="">Status...</option>
                  <option value="Belum dikerjakan">Belum dikerjakan</option>
                  <option value="Dikerjakan">Dikerjakan</option>
                  <option value="Revisi">Revisi</option>
                  <option value="Selesai">Selesai</option>
                </select>
                <select
                  aria-label="Ubah prioritas massal"
                  value={bulkPriority}
                  onChange={(e) => setBulkPriority(e.target.value as '' | TaskPriority)}
                  className="min-h-[38px] rounded-[6px] border px-2.5 text-xs font-medium"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                >
                  <option value="">Prioritas...</option>
                  <option value="Rendah">Rendah</option>
                  <option value="Sedang">Sedang</option>
                  <option value="Tinggi">Tinggi</option>
                  <option value="Mendesak">Mendesak</option>
                </select>
                <select
                  aria-label="Ubah PIC massal"
                  value={bulkPicId}
                  onChange={(e) => setBulkPicId(e.target.value)}
                  className="min-h-[38px] rounded-[6px] border px-2.5 text-xs font-medium"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                >
                  <option value="">PIC...</option>
                  {members.filter((m) => !m.deletedAt && m.isActive).map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!bulkStatus && !bulkPriority && !bulkPicId}
                  onClick={() => {
                    const patch: Partial<Pick<Task, 'status' | 'priority' | 'picId' | 'progress'>> = {};
                    if (bulkStatus) {
                      patch.status = bulkStatus;
                      if (bulkStatus === 'Selesai') patch.progress = 100;
                      if (bulkStatus === 'Belum dikerjakan') patch.progress = 0;
                    }
                    if (bulkPriority) patch.priority = bulkPriority;
                    if (bulkPicId) patch.picId = bulkPicId;
                    onBulkUpdate(activeSelection, patch);
                    setBulkStatus('');
                    setBulkPriority('');
                    setBulkPicId('');
                    setSelectedIds([]);
                  }}
                  className="min-h-[38px] rounded-[6px] px-3 text-xs font-semibold disabled:opacity-45"
                  style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}
                >
                  Terapkan
                </button>
              </>
            )}
            <button type="button" onClick={() => setSelectedIds([])} className="min-h-[38px] rounded-[6px] border px-3 text-[13px] font-medium" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}>
              Batal
            </button>
            <button
              type="button"
              onClick={() => { onBulkTrash(activeSelection); setSelectedIds([]); }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[6px] border px-3 text-[13px] font-semibold"
              style={{ color: 'var(--danger-fg)', borderColor: 'var(--danger-border)', backgroundColor: 'var(--danger-bg)' }}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Hapus
            </button>
          </div>
        </div>
      )}

      {visibleTasks.length === 0 ? (
        <EmptyState
          title="Tidak ada tugas yang cocok"
          description="Coba longgarkan filter atau tambahkan tugas baru."
          actionLabel="Buat tugas"
          onAction={onCreateTask}
        />
      ) : (
        <div className="space-y-5">
          {grouped.map((group) => (
            <section key={group.label} className="space-y-2.5">
              {groupBy !== 'none' && (
                <h2 className="font-display text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {group.label} ({group.items.length})
                </h2>
              )}

              <div className="hidden overflow-x-auto rounded-[10px] border md:block" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b text-[13px]" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                      <th className="w-10 px-4 py-3">
                        <input type="checkbox" aria-label="Pilih semua tugas" checked={allSelected} onChange={toggleSelectAll} />
                      </th>
                      <th className="px-3 py-3 font-medium">Tugas</th>
                      <th className="px-3 py-3 font-medium">PIC</th>
                      <th className="px-3 py-3 font-medium">Prioritas</th>
                      <th className="px-3 py-3 font-medium">Status</th>
                      <th className="px-3 py-3 font-medium">Progres</th>
                      <th className="px-3 py-3 font-medium">Tenggat (WIB)</th>
                      <th className="px-4 py-3 font-medium">Aksi cepat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                    {group.items.map((task) => {
                      const alert = getDeadlineAlert(task);
                      return (
                        <tr key={task.id} className="transition-colors hover:bg-white/[0.03]">
                          <td className={`px-4 ${rowPad}`}>
                            <input type="checkbox" aria-label={`Pilih ${task.title}`} checked={selectedIds.includes(task.id)} onChange={() => toggleSelect(task.id)} />
                          </td>
                          <td className={`max-w-[280px] px-3 ${rowPad}`}>
                            <button type="button" onClick={() => onOpenTask(task)} className="w-full text-left text-sm font-semibold hover:underline" style={{ color: 'var(--text-primary)' }}>
                              {task.title}
                            </button>
                            <p className="mt-0.5 text-[13px]" style={{ color: 'var(--text-secondary)' }}>{task.category} · {task.phase}</p>
                          </td>
                          <td className={`px-3 text-[13px] ${rowPad}`} style={{ color: 'var(--text-secondary)' }}>{memberName(task.picId)}</td>
                          <td className={`px-3 ${rowPad}`}><PriorityBadge priority={task.priority} /></td>
                          <td className={`px-3 ${rowPad}`}><StatusBadge status={task.status} /></td>
                          <td className={`font-mono-num px-3 text-[13px] ${rowPad}`}>{task.progress}%</td>
                          <td className={`px-3 ${rowPad}`}>
                            <div className="flex flex-col items-start gap-1">
                              <DeadlineBadge alert={alert} />
                              <span className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>{formatShortDateID(task.deadline)}</span>
                            </div>
                          </td>
                          <td className={`px-4 ${rowPad}`}>
                            {task.status !== 'Selesai' ? (
                              <button
                                type="button"
                                onClick={() => onQuickComplete(task)}
                                aria-label={`Tandai selesai: ${task.title}`}
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-[6px] border px-2.5 text-[12px] font-medium"
                                style={{ borderColor: 'var(--success-border)', color: 'var(--success-fg)', backgroundColor: 'var(--success-bg)' }}
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                Selesai
                              </button>
                            ) : (
                              <span className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>Tuntas</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid gap-3 md:hidden">
                {group.items.map((task) => {
                  const alert = getDeadlineAlert(task);
                  return (
                    <article key={task.id} className="flex flex-col gap-2.5 rounded-[10px] border p-4" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                      <label className="flex min-h-[44px] items-center gap-2.5 text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                        <input type="checkbox" className="h-5 w-5" aria-label={`Pilih ${task.title}`} checked={selectedIds.includes(task.id)} onChange={() => toggleSelect(task.id)} />
                        Pilih
                      </label>
                      <button type="button" onClick={() => onOpenTask(task)} className="flex w-full flex-col gap-1.5 text-left">
                        <div className="flex items-start justify-between gap-2">
                          <span className="min-w-0 flex-1 text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>{task.title}</span>
                          <span className="font-mono-num flex-shrink-0 text-[13px]" style={{ color: 'var(--text-secondary)' }}>{task.progress}%</span>
                        </div>
                        <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>{memberName(task.picId)} · {task.category} · {task.phase}</p>
                      </button>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={task.status} />
                          <PriorityBadge priority={task.priority} />
                          <DeadlineBadge alert={alert} />
                        </div>
                        {task.status !== 'Selesai' && (
                          <button
                            type="button"
                            onClick={() => onQuickComplete(task)}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-[6px] border px-3 text-[13px] font-semibold"
                            style={{ borderColor: 'var(--success-border)', color: 'var(--success-fg)', backgroundColor: 'var(--success-bg)' }}
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Selesai
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
