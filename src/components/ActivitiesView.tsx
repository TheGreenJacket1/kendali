import { useEffect, useMemo, useState } from 'react';
import { Archive, ArchiveRestore, Check, Copy, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import type { Activity, Task } from '../types/domain';
import { formatShortDateID, todayJakartaISO } from '../utils/deadline';
import { clearDraft, loadDraft, saveDraft } from '../utils/drafts';
import { findDuplicateActivityName } from '../utils/formHelpers';
import { EmptyState } from './EmptyState';
import { RollingNumber } from './MotionPrimitives';

interface ActivitiesViewProps {
  organizationId: string;
  activities: Activity[];
  tasks: Task[];
  activeActivityId: string | null;
  onSelectActivity: (id: string) => void;
  onSaveActivity: (activity: Activity) => void;
  onToggleArchive: (activity: Activity) => void;
  onTrashActivity: (activity: Activity) => void;
  onCopyMembers?: (sourceActivityId: string, targetActivityId: string) => void;
  canManageWork?: boolean;
}

export function ActivitiesView({
  organizationId,
  activities,
  tasks,
  activeActivityId,
  onSelectActivity,
  onSaveActivity,
  onToggleArchive,
  onTrashActivity,
  onCopyMembers,
  canManageWork = true,
}: ActivitiesViewProps) {
  const today = todayJakartaISO();
  const draftKey = `activity:${organizationId}`;
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [error, setError] = useState('');
  const [draftRestored, setDraftRestored] = useState(false);
  const [copyOpenFor, setCopyOpenFor] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editStart, setEditStart] = useState(today);
  const [editEnd, setEditEnd] = useState(today);
  const [editError, setEditError] = useState('');

  useEffect(() => {
    const saved = loadDraft<{ name: string; description: string; startDate: string; endDate: string }>(draftKey);
    if (saved && (saved.name || saved.description)) {
      setName(saved.name ?? '');
      setDescription(saved.description ?? '');
      setStartDate(saved.startDate || today);
      setEndDate(saved.endDate || today);
      setDraftRestored(true);
    }
  }, [draftKey, today]);

  useEffect(() => {
    if (!name.trim() && !description.trim()) {
      clearDraft(draftKey);
      return;
    }
    const timer = window.setTimeout(() => {
      saveDraft(draftKey, { name, description, startDate, endDate });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [draftKey, name, description, startDate, endDate]);

  const visible = useMemo(() => activities.filter((a) => !a.deletedAt), [activities]);
  const inlineDateError = endDate && startDate && endDate < startDate ? 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.' : '';
  const dupActivity = useMemo(() => findDuplicateActivityName(visible, name), [visible, name]);
  const editDupActivity = useMemo(() => (editingId ? findDuplicateActivityName(visible, editName, editingId) : undefined), [visible, editName, editingId]);
  const editDateError = editEnd && editStart && editEnd < editStart ? 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.' : '';

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Nama kegiatan wajib diisi.');
      return;
    }
    if (!startDate || !endDate) {
      setError('Tanggal mulai dan target selesai wajib diisi.');
      return;
    }
    if (endDate < startDate) {
      setError('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
      return;
    }
    setError('');
    clearDraft(draftKey);
    setDraftRestored(false);
    onSaveActivity({
      id: crypto.randomUUID(),
      organizationId,
      name: name.trim(),
      description: description.trim(),
      startDate,
      endDate,
      memberIds: [],
      isArchived: false,
      deletedAt: null,
      createdAt: new Date().toISOString(),
    });
    setName('');
    setDescription('');
  }

  function startEdit(act: Activity) {
    setEditingId(act.id);
    setEditName(act.name);
    setEditDesc(act.description);
    setEditStart(act.startDate);
    setEditEnd(act.endDate);
    setEditError('');
  }

  function saveEdit(act: Activity) {
    if (!editName.trim()) {
      setEditError('Nama kegiatan wajib diisi.');
      return;
    }
    if (!editStart || !editEnd) {
      setEditError('Tanggal mulai dan selesai wajib diisi.');
      return;
    }
    if (editEnd < editStart) {
      setEditError('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
      return;
    }
    onSaveActivity({
      ...act,
      name: editName.trim(),
      description: editDesc.trim(),
      startDate: editStart,
      endDate: editEnd,
    });
    setEditingId(null);
    setEditError('');
  }

  return (
    <div className="space-y-6">
      {canManageWork && (<form
        onSubmit={handleAdd}
        className="rounded-[10px] border p-5"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold uppercase tracking-wide">
              Tambah Kegiatan Baru
            </h2>
            {draftRestored && (
              <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                Draf kegiatan dipulihkan otomatis.
              </p>
            )}
          </div>
          {(name || description) && (
            <button
              type="button"
              onClick={() => {
                clearDraft(draftKey);
                setDraftRestored(false);
                setName('');
                setDescription('');
                setError('');
              }}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-[6px] border px-2.5 text-xs font-medium"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Bersihkan draf
            </button>
          )}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <div className="flex items-center justify-between">
              <label htmlFor="act-name" className="block text-xs font-medium">
                Nama kegiatan
              </label>
              {name && (
                <button type="button" onClick={() => setName('')} className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Hapus
                </button>
              )}
            </div>
            <input
              id="act-name"
              value={name}
              onChange={(e) => { setName(e.target.value); if (error) setError(''); }}
              placeholder="Contoh: Dies Natalis 2027"
              className="mt-1 w-full rounded-[6px] border px-3 py-2 text-sm"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: dupActivity ? 'var(--warning-border)' : 'var(--border-strong)', color: 'var(--text-primary)' }}
            />
            {dupActivity && (
              <p role="status" className="mt-1 text-xs font-medium" style={{ color: 'var(--warning-fg)' }}>
                Kegiatan bernama "{dupActivity.name}" sudah ada.
              </p>
            )}
          </div>
          <div>
            <label htmlFor="act-start" className="block text-xs font-medium">
              Tanggal mulai
            </label>
            <input
              id="act-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 w-full rounded-[6px] border px-3 py-2 text-sm"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
            />
          </div>
          <div>
            <label htmlFor="act-end" className="block text-xs font-medium">
              Tanggal target selesai
            </label>
            <input
              id="act-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="mt-1 w-full rounded-[6px] border px-3 py-2 text-sm"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: inlineDateError ? 'var(--danger-border)' : 'var(--border-strong)', color: 'var(--text-primary)' }}
            />
            {inlineDateError && (
              <p role="alert" className="mt-1 text-xs font-medium" style={{ color: 'var(--danger-fg)' }}>
                {inlineDateError}
              </p>
            )}
          </div>
        </div>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <div className="flex items-center justify-between">
              <label htmlFor="act-desc" className="block text-xs font-medium">
                Deskripsi singkat (opsional)
              </label>
              {description && (
                <button type="button" onClick={() => setDescription('')} className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Hapus
                </button>
              )}
            </div>
            <input
              id="act-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-[6px] border px-3 py-2 text-sm"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
            />
          </div>
          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[6px] px-4 text-sm font-semibold"
            style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Simpan kegiatan
          </button>
        </div>
        {error && (
          <p role="alert" className="mt-3 text-xs" style={{ color: 'var(--danger-fg)' }}>
            {error}
          </p>
        )}
      </form>)}

      {visible.length === 0 ? (
        <EmptyState
          title="Belum ada kegiatan"
          description="Tambahkan kegiatan pertama organisasi untuk mulai membagi tugas."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visible.map((act, idx) => {
            const count = tasks.filter((t) => t.activityId === act.id && !t.deletedAt && !t.isArchived).length;
            const memberCount = act.memberIds?.length ?? 0;
            const isSelected = act.id === activeActivityId;
            const otherSources = visible.filter((other) => other.id !== act.id && (other.memberIds?.length ?? 0) > 0);
            const showCopy = copyOpenFor === act.id;
            const isEditing = editingId === act.id;
            return (
              <article
                key={act.id}
                className="kendali-stagger-item kendali-layout-card flex flex-col justify-between gap-4 rounded-[10px] border p-5"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: isSelected ? 'var(--primary)' : 'var(--border-subtle)',
                  animationDelay: `${Math.min(idx * 55, 280)}ms`,
                }}
              >
                {isEditing ? (
                  <div className="space-y-3">
                    <div>
                      <label htmlFor={`edit-name-${act.id}`} className="block text-xs font-medium">Nama kegiatan</label>
                      <input
                        id={`edit-name-${act.id}`}
                        value={editName}
                        onChange={(e) => { setEditName(e.target.value); if (editError) setEditError(''); }}
                        className="mt-1 w-full rounded-[6px] border px-2.5 py-1.5 text-sm font-semibold"
                        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: editDupActivity ? 'var(--warning-border)' : 'var(--border-strong)', color: 'var(--text-primary)' }}
                      />
                      {editDupActivity && (
                        <p role="status" className="mt-1 text-xs" style={{ color: 'var(--warning-fg)' }}>
                          Nama "{editDupActivity.name}" sudah dipakai kegiatan lain.
                        </p>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor={`edit-start-${act.id}`} className="block text-xs font-medium">Mulai</label>
                        <input
                          id={`edit-start-${act.id}`}
                          type="date"
                          value={editStart}
                          onChange={(e) => setEditStart(e.target.value)}
                          className="mt-1 w-full rounded-[6px] border px-2 py-1.5 text-xs"
                          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                        />
                      </div>
                      <div>
                        <label htmlFor={`edit-end-${act.id}`} className="block text-xs font-medium">Selesai</label>
                        <input
                          id={`edit-end-${act.id}`}
                          type="date"
                          value={editEnd}
                          onChange={(e) => setEditEnd(e.target.value)}
                          className="mt-1 w-full rounded-[6px] border px-2 py-1.5 text-xs"
                          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: editDateError ? 'var(--danger-border)' : 'var(--border-strong)', color: 'var(--text-primary)' }}
                        />
                      </div>
                    </div>
                    {editDateError && <p role="alert" className="text-xs" style={{ color: 'var(--danger-fg)' }}>{editDateError}</p>}
                    <div>
                      <label htmlFor={`edit-desc-${act.id}`} className="block text-xs font-medium">Deskripsi</label>
                      <input
                        id={`edit-desc-${act.id}`}
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        className="mt-1 w-full rounded-[6px] border px-2.5 py-1.5 text-xs"
                        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                      />
                    </div>
                    {editError && <p role="alert" className="text-xs" style={{ color: 'var(--danger-fg)' }}>{editError}</p>}
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-[6px] border px-3 text-xs font-medium"
                        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(act)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-[6px] px-3 text-xs font-semibold"
                        style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Simpan
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="font-display text-base font-semibold">{act.name}</h3>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="font-mono-num rounded-[4px] border px-2 py-0.5 text-[11px]"
                            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                          >
                            <RollingNumber value={memberCount} /> PANITIA
                          </span>
                          <span
                            className="font-mono-num rounded-[4px] border px-2 py-0.5 text-[11px]"
                            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
                          >
                            {act.isArchived ? 'ARSIP' : (<><RollingNumber value={count} /> TUGAS</>)}
                          </span>
                        </div>
                      </div>
                      <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {formatShortDateID(act.startDate)} s.d. {formatShortDateID(act.endDate)}
                      </p>
                      {act.description && (
                        <p className="mt-2 text-sm" style={{ color: 'var(--text-secondary)' }}>
                          {act.description}
                        </p>
                      )}
                      {showCopy && onCopyMembers && otherSources.length > 0 && (
                        <div
                          className="kendali-origin-menu mt-3 space-y-2 rounded-[8px] border p-3"
                          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                        >
                          <p className="text-xs font-semibold">Salin susunan panitia dari:</p>
                          <div className="flex flex-wrap gap-1.5">
                            {otherSources.map((src) => (
                              <button
                                key={src.id}
                                type="button"
                                onClick={() => {
                                  onCopyMembers(src.id, act.id);
                                  setCopyOpenFor(null);
                                }}
                                className="kendali-btn-smooth min-h-[34px] rounded-[6px] border px-2.5 text-xs font-medium"
                                style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                              >
                                {src.name} ({src.memberIds?.length ?? 0})
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {!act.isArchived && (
                        <button
                          type="button"
                          onClick={() => onSelectActivity(act.id)}
                          className="kendali-btn-smooth kendali-toggle-squash min-h-[40px] rounded-[6px] px-3 text-xs font-semibold"
                          style={
                            isSelected
                              ? { backgroundColor: 'var(--bg-surface-elevated)', color: 'var(--text-primary)' }
                              : { backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }
                          }
                        >
                          {isSelected ? 'Sedang dipilih' : 'Pilih kegiatan'}
                        </button>
                      )}
                      {canManageWork && (<>
                      <button
                        type="button"
                        onClick={() => startEdit(act)}
                        className="kendali-btn-smooth inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] border px-3 text-xs font-medium"
                        style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </button>
                      {!act.isArchived && onCopyMembers && otherSources.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setCopyOpenFor(showCopy ? null : act.id)}
                          className="kendali-btn-smooth inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] border px-3 text-xs font-medium"
                          style={{ borderColor: showCopy ? 'var(--primary)' : 'var(--border-strong)', color: 'var(--text-primary)' }}
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Salin panitia
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleArchive(act)}
                        className="kendali-btn-smooth inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] border px-3 text-xs font-medium"
                        style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                      >
                        {act.isArchived ? <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" /> : <Archive className="h-3.5 w-3.5" aria-hidden="true" />}
                        {act.isArchived ? 'Buka arsip' : 'Arsipkan'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onTrashActivity(act)}
                        className="kendali-btn-smooth inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] border px-3 text-xs font-medium"
                        style={{ borderColor: 'var(--danger-border)', color: 'var(--danger-fg)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Sampah
                      </button>
                      </>)}
                    </div>
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
