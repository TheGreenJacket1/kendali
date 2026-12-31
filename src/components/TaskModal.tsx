import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Redo2, RotateCcw, Search, Undo2, UserPlus, X } from 'lucide-react';
import type {
  Member,
  ReviewStatus,
  Task,
  TaskCategory,
  TaskPhase,
  TaskPriority,
  TaskStatus,
} from '../types/domain';
import { todayJakartaISO } from '../utils/deadline';
import { clearDraft, loadDraft, saveDraft } from '../utils/drafts';
import { useDialogFocus } from '../utils/useDialogFocus';
import { sanitizeExternalUrl } from '../utils/security';
import { normalizeTaskRules, validateTaskInput } from '../utils/validation';

interface TaskDraft {
  title: string;
  description: string;
  category: TaskCategory;
  phase: TaskPhase;
  priority: TaskPriority;
  picId: string;
  startDate: string;
  deadline: string;
  status: TaskStatus;
  progress: number;
  reviewStatus: ReviewStatus;
  revisionNotes: string;
  referenceUrl: string;
  resultUrl: string;
}

interface TaskModalProps {
  isOpen: boolean;
  initialTask: Task | null;
  latestUpdatedAt?: string;
  activityId: string;
  organizationId: string;
  members: Member[];
  titleSuggestions?: string[];
  roleSuggestions?: string[];
  onClose: () => void;
  onSave: (task: Task, keepOpenForAnother: boolean) => void;
  onAddMember?: (member: Member) => void;
  onDelete?: (task: Task) => void;
}

const CATEGORIES: TaskCategory[] = ['Desain', 'Publikasi', 'Dokumentasi', 'Administrasi', 'Lainnya'];
const PHASES: TaskPhase[] = ['Pra-acara', 'Hari-H', 'Pasca-acara'];
const PRIORITIES: TaskPriority[] = ['Rendah', 'Sedang', 'Tinggi', 'Mendesak'];
const STATUSES: TaskStatus[] = ['Belum dikerjakan', 'Dikerjakan', 'Revisi', 'Selesai'];
const REVIEWS: ReviewStatus[] = ['Belum diajukan', 'Menunggu review', 'Disetujui', 'Perlu revisi'];
const DEFAULT_ROLES = ['Ketua', 'Sekretaris', 'Bendahara', 'Divisi Acara', 'Divisi Media', 'Divisi Humas', 'Divisi Logistik'];

export function TaskModal({
  isOpen,
  initialTask,
  latestUpdatedAt,
  activityId,
  organizationId,
  members,
  titleSuggestions = [],
  roleSuggestions = [],
  onClose,
  onSave,
  onAddMember,
  onDelete,
}: TaskModalProps) {
  const today = todayJakartaISO();
  const draftKey = `task:${organizationId}:${activityId}`;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TaskCategory>('Administrasi');
  const [phase, setPhase] = useState<TaskPhase>('Pra-acara');
  const [priority, setPriority] = useState<TaskPriority>('Sedang');
  const [picId, setPicId] = useState('');
  const [picQuery, setPicQuery] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [deadline, setDeadline] = useState(today);
  const [status, setStatus] = useState<TaskStatus>('Belum dikerjakan');
  const [progress, setProgress] = useState(0);
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus>('Belum diajukan');
  const [revisionNotes, setRevisionNotes] = useState('');
  const [referenceUrl, setReferenceUrl] = useState('');
  const [resultUrl, setResultUrl] = useState('');
  const [error, setError] = useState('');
  const [draftRestored, setDraftRestored] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const dialogRef = useDialogFocus(isOpen);
  const [undoStack, setUndoStack] = useState<TaskDraft[]>([]);
  const [redoStack, setRedoStack] = useState<TaskDraft[]>([]);

  const [showQuickPic, setShowQuickPic] = useState(false);
  const [quickPicName, setQuickPicName] = useState('');
  const [quickPicRole, setQuickPicRole] = useState('');
  const [quickPicEmail, setQuickPicEmail] = useState('');
  const [quickPicError, setQuickPicError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setConfirmClose(false);
    setShowPreview(false);
    setUndoStack([]);
    setRedoStack([]);
    setShowQuickPic(false);
    setQuickPicError('');
    setPicQuery('');
    setError('');
    if (initialTask) {
      setDraftRestored(false);
      setTitle(initialTask.title);
      setDescription(initialTask.description);
      setCategory(initialTask.category);
      setPhase(initialTask.phase);
      setPriority(initialTask.priority);
      setPicId(initialTask.picId);
      setStartDate(initialTask.startDate);
      setDeadline(initialTask.deadline);
      setStatus(initialTask.status);
      setProgress(initialTask.progress);
      setReviewStatus(initialTask.reviewStatus);
      setRevisionNotes(initialTask.revisionNotes);
      setReferenceUrl(initialTask.referenceLinks[0]?.url ?? '');
      setResultUrl(initialTask.resultLinks[0]?.url ?? '');
    } else {
      const saved = loadDraft<TaskDraft>(draftKey);
      if (saved && (saved.title || saved.description || saved.referenceUrl || saved.resultUrl || saved.revisionNotes)) {
        setTitle(saved.title ?? '');
        setDescription(saved.description ?? '');
        setCategory(saved.category ?? 'Administrasi');
        setPhase(saved.phase ?? 'Pra-acara');
        setPriority(saved.priority ?? 'Sedang');
        setPicId(saved.picId || members[0]?.id || '');
        setStartDate(saved.startDate || today);
        setDeadline(saved.deadline || today);
        setStatus(saved.status ?? 'Belum dikerjakan');
        setProgress(typeof saved.progress === 'number' ? saved.progress : 0);
        setReviewStatus(saved.reviewStatus ?? 'Belum diajukan');
        setRevisionNotes(saved.revisionNotes ?? '');
        setReferenceUrl(saved.referenceUrl ?? '');
        setResultUrl(saved.resultUrl ?? '');
        setDraftRestored(true);
      } else {
        setDraftRestored(false);
        setTitle('');
        setDescription('');
        setCategory('Administrasi');
        setPhase('Pra-acara');
        setPriority('Sedang');
        setPicId(members[0]?.id ?? '');
        setStartDate(today);
        setDeadline(today);
        setStatus('Belum dikerjakan');
        setProgress(0);
        setReviewStatus('Belum diajukan');
        setRevisionNotes('');
        setReferenceUrl('');
        setResultUrl('');
      }
    }
  }, [isOpen, initialTask, draftKey, today]);

  const isDirty = useMemo(() => {
    if (initialTask) {
      return (
        title !== initialTask.title ||
        description !== initialTask.description ||
        category !== initialTask.category ||
        phase !== initialTask.phase ||
        priority !== initialTask.priority ||
        picId !== initialTask.picId ||
        startDate !== initialTask.startDate ||
        deadline !== initialTask.deadline ||
        status !== initialTask.status ||
        progress !== initialTask.progress ||
        reviewStatus !== initialTask.reviewStatus ||
        revisionNotes !== initialTask.revisionNotes ||
        referenceUrl !== (initialTask.referenceLinks[0]?.url ?? '') ||
        resultUrl !== (initialTask.resultLinks[0]?.url ?? '')
      );
    }
    return Boolean(
      title.trim() ||
      description.trim() ||
      revisionNotes.trim() ||
      referenceUrl.trim() ||
      resultUrl.trim() ||
      progress > 0,
    );
  }, [initialTask, title, description, category, phase, priority, picId, startDate, deadline, status, progress, reviewStatus, revisionNotes, referenceUrl, resultUrl]);

  useEffect(() => {
    if (!isOpen || initialTask) return;
    if (!title.trim() && !description.trim() && !revisionNotes.trim() && !referenceUrl.trim() && !resultUrl.trim() && progress === 0) {
      clearDraft(draftKey);
      return;
    }
    const timer = window.setTimeout(() => {
      saveDraft<TaskDraft>(draftKey, {
        title,
        description,
        category,
        phase,
        priority,
        picId,
        startDate,
        deadline,
        status,
        progress,
        reviewStatus,
        revisionNotes,
        referenceUrl,
        resultUrl,
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [isOpen, initialTask, draftKey, title, description, category, phase, priority, picId, startDate, deadline, status, progress, reviewStatus, revisionNotes, referenceUrl, resultUrl]);

  const requestClose = useCallback(() => {
    if (isDirty) {
      setConfirmClose(true);
      return;
    }
    onClose();
  }, [isDirty, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmClose) {
          setConfirmClose(false);
        } else {
          requestClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, confirmClose, requestClose]);

  const filteredMembers = useMemo(() => {
    const q = picQuery.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) => m.name.toLowerCase().includes(q) || m.role.toLowerCase().includes(q));
  }, [members, picQuery]);

  const mergedRoleSuggestions = useMemo(() => {
    const set = new Set([...DEFAULT_ROLES, ...roleSuggestions]);
    return Array.from(set);
  }, [roleSuggestions]);

  const inlineDateError = deadline && startDate && deadline < startDate ? 'Deadline tidak boleh lebih awal dari tanggal mulai.' : '';
  const needsRevisionNote = status === 'Revisi' || reviewStatus === 'Perlu revisi';
  const inlineRefError = referenceUrl.trim() && !sanitizeExternalUrl(referenceUrl.trim()) ? 'Gunakan awalan https:// atau http://' : '';
  const inlineResError = resultUrl.trim() && !sanitizeExternalUrl(resultUrl.trim()) ? 'Gunakan awalan https:// atau http://' : '';
  const duplicateTitleWarning = useMemo(() => {
    const clean = title.trim().toLowerCase();
    if (!clean) return '';
    if (initialTask && initialTask.title.trim().toLowerCase() === clean) return '';
    return titleSuggestions.some((s) => s.trim().toLowerCase() === clean)
      ? `Judul "${title.trim()}" sudah pernah dipakai di kegiatan ini.`
      : '';
  }, [title, initialTask, titleSuggestions]);
  const hasConflict = Boolean(initialTask && latestUpdatedAt && latestUpdatedAt !== initialTask.updatedAt);
  const currentSnapshot = useMemo<TaskDraft>(
    () => ({
      title, description, category, phase, priority, picId, startDate, deadline,
      status, progress, reviewStatus, revisionNotes, referenceUrl, resultUrl,
    }),
    [title, description, category, phase, priority, picId, startDate, deadline, status, progress, reviewStatus, revisionNotes, referenceUrl, resultUrl],
  );

  function applySnapshot(snap: TaskDraft) {
    setTitle(snap.title);
    setDescription(snap.description);
    setCategory(snap.category);
    setPhase(snap.phase);
    setPriority(snap.priority);
    setPicId(snap.picId);
    setStartDate(snap.startDate);
    setDeadline(snap.deadline);
    setStatus(snap.status);
    setProgress(snap.progress);
    setReviewStatus(snap.reviewStatus);
    setRevisionNotes(snap.revisionNotes);
    setReferenceUrl(snap.referenceUrl);
    setResultUrl(snap.resultUrl);
  }

  function pushUndoSnapshot(e: React.FocusEvent<HTMLFormElement>) {
    if (!e.target.matches('input,textarea,select')) return;
    setUndoStack((prev) => {
      const top = prev[prev.length - 1];
      return top && JSON.stringify(top) === JSON.stringify(currentSnapshot) ? prev : [...prev.slice(-19), currentSnapshot];
    });
  }

  function handleUndo() {
    const current = JSON.stringify(currentSnapshot);
    let index = undoStack.length - 1;
    while (index >= 0 && JSON.stringify(undoStack[index]) === current) index -= 1;
    if (index < 0) return;
    const prevSnap = undoStack[index];
    setRedoStack((r) => [...r.slice(-19), currentSnapshot]);
    setUndoStack(undoStack.slice(0, index));
    applySnapshot(prevSnap);
  }

  function handleRedo() {
    if (redoStack.length === 0) return;
    const nextSnap = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u.slice(-19), currentSnapshot]);
    setRedoStack((r) => r.slice(0, -1));
    applySnapshot(nextSnap);
  }

  if (!isOpen) return null;

  function resetNewTaskFields() {
    clearDraft(draftKey);
    setDraftRestored(false);
    setTitle('');
    setDescription('');
    setCategory('Administrasi');
    setPhase('Pra-acara');
    setPriority('Sedang');
    setPicId(members[0]?.id ?? '');
    setStartDate(today);
    setDeadline(today);
    setStatus('Belum dikerjakan');
    setProgress(0);
    setReviewStatus('Belum diajukan');
    setRevisionNotes('');
    setReferenceUrl('');
    setResultUrl('');
    setError('');
  }

  function handleQuickAddPic() {
    if (!onAddMember) return;
    if (!quickPicName.trim() || !quickPicRole.trim()) {
      setQuickPicError('Nama dan divisi/peran anggota wajib diisi.');
      return;
    }
    const newMember: Member = {
      id: crypto.randomUUID(),
      organizationId,
      name: quickPicName.trim(),
      role: quickPicRole.trim(),
      email: quickPicEmail.trim(),
      phone: '',
      avatarColor: '#3F3F46',
      isActive: true,
      deletedAt: null,
      createdAt: new Date().toISOString(),
    };
    onAddMember(newMember);
    setPicId(newMember.id);
    setPicQuery('');
    setQuickPicName('');
    setQuickPicRole('');
    setQuickPicEmail('');
    setQuickPicError('');
    setShowQuickPic(false);
    setError('');
  }

  function submit(keepOpen: boolean) {
    const err = validateTaskInput({
      title,
      picId,
      startDate,
      deadline,
      status,
      progress,
      reviewStatus,
      revisionNotes,
    });
    if (err) {
      setError(err);
      return;
    }

    const rawRef = referenceUrl.trim();
    const rawRes = resultUrl.trim();
    const safeRef = rawRef ? sanitizeExternalUrl(rawRef) : null;
    const safeRes = rawRes ? sanitizeExternalUrl(rawRes) : null;
    if (rawRef && !safeRef) {
      setError('Tautan brief / referensi harus diawali https:// atau http://.');
      return;
    }
    if (rawRes && !safeRes) {
      setError('Tautan hasil pekerjaan harus diawali https:// atau http://.');
      return;
    }

    const now = new Date().toISOString();
    const base: Task = {
      id: initialTask?.id ?? crypto.randomUUID(),
      organizationId,
      activityId,
      title: title.trim(),
      description: description.trim(),
      category,
      phase,
      priority,
      picId,
      startDate,
      deadline,
      status,
      progress: Number(progress),
      reviewStatus,
      revisionNotes: revisionNotes.trim(),
      referenceLinks: safeRef ? [{ label: 'Referensi', url: safeRef }] : [],
      resultLinks: safeRes ? [{ label: 'Hasil', url: safeRes }] : [],
      sortOrder: initialTask?.sortOrder ?? 999,
      completedAt: initialTask?.completedAt ?? null,
      isArchived: initialTask?.isArchived ?? false,
      deletedAt: initialTask?.deletedAt ?? null,
      createdAt: initialTask?.createdAt ?? now,
      updatedAt: now,
    };

    const normalized = normalizeTaskRules(base, now);
    if (!initialTask) {
      clearDraft(draftKey);
      setDraftRestored(false);
    }
    onSave(normalized, keepOpen);
    if (keepOpen) {
      setTitle('');
      setDescription('');
      setProgress(0);
      setStatus('Belum dikerjakan');
      setReviewStatus('Belum diajukan');
      setRevisionNotes('');
      setError('');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="kendali-spring-in flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-[14px] border sm:rounded-[14px]"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-popover)',
        }}
      >
        <div className="flex items-center justify-between gap-2 border-b px-5 py-4" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="min-w-0">
            <h2 id="task-modal-title" className="font-display text-base font-semibold uppercase tracking-wide">
              {initialTask ? 'Ubah Tugas' : 'Buat Tugas Baru'}
            </h2>
            {!initialTask && isDirty && (
              <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                {draftRestored ? 'Draf sebelumnya dipulihkan dan tersimpan otomatis.' : 'Perubahan disimpan otomatis sebagai draf.'}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              title="Urungkan perubahan form"
              aria-label="Urungkan perubahan form"
              className="flex h-9 w-9 items-center justify-center rounded-[6px] border disabled:opacity-35"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={redoStack.length === 0}
              onClick={handleRedo}
              title="Ulangi perubahan form"
              aria-label="Ulangi perubahan form"
              className="flex h-9 w-9 items-center justify-center rounded-[6px] border disabled:opacity-35"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              title="Pratinjau data sebelum simpan"
              className="inline-flex min-h-[38px] items-center gap-1 rounded-[6px] border px-2.5 text-xs font-medium"
              style={{ borderColor: showPreview ? 'var(--primary)' : 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Pratinjau</span>
            </button>
            {!initialTask && (isDirty || draftRestored) && (
              <button
                type="button"
                onClick={resetNewTaskFields}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-[6px] border px-2.5 text-xs font-medium"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Bersihkan</span>
              </button>
            )}
            <button
              type="button"
              onClick={requestClose}
              aria-label="Tutup modal tugas"
              className="flex h-11 w-11 items-center justify-center rounded-[6px] border"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {hasConflict && (
          <div role="alert" className="border-b px-5 py-2.5 text-xs font-medium" style={{ backgroundColor: 'var(--danger-bg)', borderColor: 'var(--danger-border)', color: 'var(--danger-fg)' }}>
            Konflik terdeteksi: tugas ini baru saja diperbarui di tempat lain saat form masih terbuka. Periksa ulang sebelum menyimpan.
          </div>
        )}

        {showPreview && (
          <div className="space-y-1.5 border-b px-5 py-3 text-xs" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
            <p className="font-semibold">Pratinjau sebelum simpan</p>
            <p><span style={{ color: 'var(--text-secondary)' }}>Judul:</span> {title.trim() || '(kosong)'}</p>
            <p><span style={{ color: 'var(--text-secondary)' }}>PIC:</span> {members.find((m) => m.id === picId)?.name ?? '(belum dipilih)'} · {category} · {phase}</p>
            <p><span style={{ color: 'var(--text-secondary)' }}>Jadwal:</span> {startDate} s.d. {deadline} · Prioritas {priority} · {status} ({progress}%)</p>
          </div>
        )}

        {confirmClose && (
          <div
            role="alertdialog"
            aria-label="Konfirmasi tutup form"
            className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3 text-sm"
            style={{ backgroundColor: 'var(--warning-bg)', borderColor: 'var(--warning-border)', color: 'var(--warning-fg)' }}
          >
            <span className="font-medium">
              {initialTask ? 'Perubahan belum disimpan. Tutup dan buang perubahan?' : 'Form belum dikirim. Ingin menyimpan sebagai draf atau membuang isian?'}
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setConfirmClose(false)}
                className="min-h-[38px] rounded-[6px] border px-3 text-xs font-semibold"
                style={{ borderColor: 'var(--warning-border)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
              >
                Lanjut mengedit
              </button>
              {!initialTask && (
                <button
                  type="button"
                  onClick={() => {
                    saveDraft<TaskDraft>(draftKey, {
                      title, description, category, phase, priority, picId, startDate, deadline,
                      status, progress, reviewStatus, revisionNotes, referenceUrl, resultUrl,
                    });
                    setConfirmClose(false);
                    onClose();
                  }}
                  className="min-h-[38px] rounded-[6px] px-3 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}
                >
                  Simpan draf & tutup
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (!initialTask) clearDraft(draftKey);
                  setConfirmClose(false);
                  onClose();
                }}
                className="min-h-[38px] rounded-[6px] border px-3 text-xs font-semibold"
                style={{ borderColor: 'var(--danger-border)', color: 'var(--danger-fg)', backgroundColor: 'var(--bg-surface)' }}
              >
                Buang & tutup
              </button>
            </div>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(false);
          }}
          onFocus={pushUndoSnapshot}
          onChange={() => setRedoStack([])}
          className="flex-1 space-y-4 overflow-y-auto px-5 py-4"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="t-title" className="block text-sm font-medium">
                Judul tugas
              </label>
              {title && (
                <button
                  type="button"
                  onClick={() => setTitle('')}
                  className="text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Hapus teks
                </button>
              )}
            </div>
            <input
              id="t-title"
              type="text"
              list="task-title-suggestions"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError('');
              }}
              placeholder="Contoh: Finalisasi rundown acara utama"
              className="mt-1 w-full rounded-[6px] border px-3 py-2 text-sm"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: duplicateTitleWarning ? 'var(--warning-border)' : 'var(--border-strong)', color: 'var(--text-primary)' }}
            />
            {duplicateTitleWarning && (
              <p role="status" className="mt-1 text-xs font-medium" style={{ color: 'var(--warning-fg)' }}>
                {duplicateTitleWarning}
              </p>
            )}
            {titleSuggestions.length > 0 && (
              <datalist id="task-title-suggestions">
                {titleSuggestions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            )}
          </div>

          <div>
            <label htmlFor="t-desc" className="block text-sm font-medium">
              Deskripsi dan instruksi
            </label>
            <textarea
              id="t-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-[6px] border px-3 py-2 text-sm"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="t-cat" className="block text-xs font-medium">
                Kategori
              </label>
              <select
                id="t-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as TaskCategory)}
                className="mt-1 w-full rounded-[6px] border px-2.5 py-2 text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="t-phase" className="block text-xs font-medium">
                Fase
              </label>
              <select
                id="t-phase"
                value={phase}
                onChange={(e) => setPhase(e.target.value as TaskPhase)}
                className="mt-1 w-full rounded-[6px] border px-2.5 py-2 text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                {PHASES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="t-prio" className="block text-xs font-medium">
                Prioritas
              </label>
              <select
                id="t-prio"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="mt-1 w-full rounded-[6px] border px-2.5 py-2 text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-3 rounded-[10px] border p-3.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="t-pic" className="block text-xs font-semibold">
                PIC (Penanggung Jawab)
              </label>
              {onAddMember && (
                <button
                  type="button"
                  onClick={() => setShowQuickPic((v) => !v)}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-[6px] border px-2.5 text-xs font-semibold"
                  style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)', backgroundColor: 'var(--bg-surface)' }}
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  {showQuickPic ? 'Tutup form anggota' : 'Tambah PIC baru di sini'}
                </button>
              )}
            </div>

            {members.length > 4 && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2" style={{ color: 'var(--text-secondary)' }} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Cari anggota PIC"
                  value={picQuery}
                  onChange={(e) => setPicQuery(e.target.value)}
                  placeholder="Cari nama atau divisi PIC..."
                  className="w-full rounded-[6px] border py-1.5 pl-8 pr-3 text-xs"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              </div>
            )}

            <select
              id="t-pic"
              value={picId}
              onChange={(e) => setPicId(e.target.value)}
              className="w-full rounded-[6px] border px-2.5 py-2 text-sm"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
            >
              <option value="">{members.length === 0 ? 'Belum ada anggota, tambah di tombol atas' : 'Pilih anggota'}</option>
              {filteredMembers.map((m) => (
                <option key={m.id} value={m.id}>{m.name} ({m.role})</option>
              ))}
            </select>

            {showQuickPic && onAddMember && (
              <div className="space-y-2.5 rounded-[8px] border p-3" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}>
                <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Anggota baru langsung dipilih sebagai PIC tanpa menghilangkan ketikan tugas Anda.
                </p>
                <div className="grid gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    aria-label="Nama anggota baru"
                    value={quickPicName}
                    onChange={(e) => { setQuickPicName(e.target.value); if (quickPicError) setQuickPicError(''); }}
                    placeholder="Nama anggota"
                    className="rounded-[6px] border px-2.5 py-1.5 text-sm"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="text"
                    list="quick-pic-role-suggestions"
                    aria-label="Divisi atau peran anggota baru"
                    value={quickPicRole}
                    onChange={(e) => { setQuickPicRole(e.target.value); if (quickPicError) setQuickPicError(''); }}
                    placeholder="Divisi / peran"
                    className="rounded-[6px] border px-2.5 py-1.5 text-sm"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="email"
                    aria-label="Email anggota baru (opsional)"
                    value={quickPicEmail}
                    onChange={(e) => setQuickPicEmail(e.target.value)}
                    placeholder="Email (opsional)"
                    className="rounded-[6px] border px-2.5 py-1.5 text-sm"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                  />
                </div>
                <datalist id="quick-pic-role-suggestions">
                  {mergedRoleSuggestions.map((r) => (
                    <option key={r} value={r} />
                  ))}
                </datalist>
                {quickPicError && (
                  <p role="alert" className="text-xs font-medium" style={{ color: 'var(--danger-fg)' }}>
                    {quickPicError}
                  </p>
                )}
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleQuickAddPic}
                    className="min-h-[38px] rounded-[6px] px-3.5 text-xs font-semibold"
                    style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}
                  >
                    Simpan & pilih PIC
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="t-start" className="block text-xs font-medium">
                Tanggal mulai
              </label>
              <input
                id="t-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 w-full rounded-[6px] border px-2.5 py-2 text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              />
            </div>
            <div>
              <label htmlFor="t-dead" className="block text-xs font-medium">
                Deadline (WIB)
              </label>
              <input
                id="t-dead"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="mt-1 w-full rounded-[6px] border px-2.5 py-2 text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: inlineDateError ? 'var(--danger-border)' : 'var(--border-strong)', color: 'var(--text-primary)' }}
              />
              {inlineDateError && (
                <p role="alert" className="mt-1 text-xs font-medium" style={{ color: 'var(--danger-fg)' }}>
                  {inlineDateError}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="t-status" className="block text-xs font-medium">
                Status tugas
              </label>
              <select
                id="t-status"
                value={status}
                onChange={(e) => {
                  const next = e.target.value as TaskStatus;
                  setStatus(next);
                  if (next === 'Selesai') setProgress(100);
                  if (next === 'Belum dikerjakan') setProgress(0);
                }}
                className="mt-1 w-full rounded-[6px] border px-2.5 py-2 text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="t-review" className="block text-xs font-medium">
                Status review
              </label>
              <select
                id="t-review"
                value={reviewStatus}
                onChange={(e) => setReviewStatus(e.target.value as ReviewStatus)}
                className="mt-1 w-full rounded-[6px] border px-2.5 py-2 text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                {REVIEWS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="t-prog" className="flex justify-between text-xs font-medium">
              <span>Progres pengerjaan</span>
              <span className="font-mono-num">{progress}%</span>
            </label>
            <input
              id="t-prog"
              type="range"
              min={0}
              max={100}
              step={5}
              value={progress}
              onChange={(e) => setProgress(Number(e.target.value))}
              className="mt-2 w-full"
            />
          </div>

          {needsRevisionNote && (
            <div>
              <label htmlFor="t-revnotes" className="block text-xs font-semibold" style={{ color: 'var(--warning-fg)' }}>
                Catatan revisi (wajib diisi)
              </label>
              <textarea
                id="t-revnotes"
                rows={2}
                value={revisionNotes}
                onChange={(e) => setRevisionNotes(e.target.value)}
                placeholder="Tuliskan bagian yang perlu diperbaiki"
                className="mt-1 w-full rounded-[6px] border px-3 py-2 text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--warning-border)', color: 'var(--text-primary)' }}
              />
            </div>
          )}

          {!needsRevisionNote && revisionNotes && (
            <div>
              <label htmlFor="t-revnotes" className="block text-xs font-medium">
                Catatan revisi (opsional)
              </label>
              <textarea
                id="t-revnotes"
                rows={2}
                value={revisionNotes}
                onChange={(e) => setRevisionNotes(e.target.value)}
                className="mt-1 w-full rounded-[6px] border px-3 py-2 text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              />
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="t-ref" className="block text-xs font-medium">
                Tautan brief / referensi
              </label>
              <input
                id="t-ref"
                type="url"
                value={referenceUrl}
                onChange={(e) => setReferenceUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1 w-full rounded-[6px] border px-3 py-2 text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: inlineRefError ? 'var(--danger-border)' : 'var(--border-strong)', color: 'var(--text-primary)' }}
              />
              {inlineRefError && <p className="mt-1 text-xs" style={{ color: 'var(--danger-fg)' }}>{inlineRefError}</p>}
            </div>
            <div>
              <label htmlFor="t-res" className="block text-xs font-medium">
                Tautan hasil pekerjaan
              </label>
              <input
                id="t-res"
                type="url"
                value={resultUrl}
                onChange={(e) => setResultUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1 w-full rounded-[6px] border px-3 py-2 text-sm"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: inlineResError ? 'var(--danger-border)' : 'var(--border-strong)', color: 'var(--text-primary)' }}
              />
              {inlineResError && <p className="mt-1 text-xs" style={{ color: 'var(--danger-fg)' }}>{inlineResError}</p>}
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-[6px] border px-3 py-2 text-sm"
              style={{ color: 'var(--danger-fg)', backgroundColor: 'var(--danger-bg)', borderColor: 'var(--danger-border)' }}
            >
              {error}
            </p>
          )}
        </form>

        <div
          className="safe-bottom-pad flex flex-wrap items-center justify-between gap-2 border-t px-5 py-3"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            {initialTask && onDelete && (
              <button
                type="button"
                onClick={() => {
                  onDelete(initialTask);
                  onClose();
                }}
                className="min-h-[44px] rounded-[6px] border px-3 text-sm font-medium"
                style={{ color: 'var(--danger-fg)', borderColor: 'var(--danger-border)' }}
              >
                Pindahkan ke sampah
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {!initialTask && (
              <button
                type="button"
                onClick={() => submit(true)}
                className="min-h-[44px] rounded-[6px] border px-3 text-sm font-medium"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                Simpan & tambah lagi
              </button>
            )}
            <button
              type="button"
              onClick={() => submit(false)}
              className="min-h-[44px] rounded-[6px] px-4 text-sm font-semibold"
              style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}
            >
              {initialTask ? 'Simpan perubahan' : 'Buat tugas'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
