import { useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import type { Activity, Member, Task } from '../types/domain';
import { countTasksReferencingMember } from '../utils/permissions';
import { EmptyState } from './EmptyState';
import { HoldToConfirmButton } from './MotionPrimitives';

interface TrashViewProps {
  tasks: Task[];
  activities: Activity[];
  members: Member[];
  canManageWork?: boolean;
  onRestoreTask: (id: string) => void;
  onPurgeTask: (id: string) => void;
  onRestoreActivity: (id: string) => void;
  onPurgeActivity: (id: string) => void;
  onRestoreMember: (id: string) => void;
  onPurgeMember: (id: string) => void;
}

export function TrashView({
  tasks,
  activities,
  members,
  canManageWork = true,
  onRestoreTask,
  onPurgeTask,
  onRestoreActivity,
  onPurgeActivity,
  onRestoreMember,
  onPurgeMember,
}: TrashViewProps) {
  const [confirmAct, setConfirmAct] = useState<Activity | null>(null);
  const [confirmText, setConfirmText] = useState('');
  const [purgeError, setPurgeError] = useState('');

  const deletedTasks = tasks.filter((t) => t.deletedAt);
  const deletedActivities = activities.filter((a) => a.deletedAt);
  const deletedMembers = members.filter((m) => m.deletedAt);
  const total = deletedTasks.length + deletedActivities.length + deletedMembers.length;

  const relatedTaskCount = (activityId: string) => tasks.filter((t) => t.activityId === activityId).length;

  if (total === 0) {
    return (
      <EmptyState
        title="Tempat sampah kosong"
        description="Item yang Anda hapus akan muncul di sini terlebih dahulu dan dapat dipulihkan kapan saja."
      />
    );
  }

  return (
    <div className="space-y-6">
      {purgeError && (
        <div
          role="alert"
          className="rounded-[10px] border px-4 py-3 text-sm font-medium"
          style={{ color: 'var(--danger-fg)', backgroundColor: 'var(--danger-bg)', borderColor: 'var(--danger-border)' }}
        >
          {purgeError}
        </div>
      )}
      {!canManageWork && (
        <div
          className="rounded-[10px] border px-4 py-3 text-sm"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          Mode lihat saja: hanya Admin atau Lead yang dapat memulihkan atau menghapus permanen item di Sampah.
        </div>
      )}
      {deletedTasks.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="font-display text-base font-semibold">Tugas ({deletedTasks.length})</h2>
          <ul className="divide-y rounded-[10px] border" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
            {deletedTasks.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5" style={{ borderColor: 'var(--border-subtle)' }}>
                <span className="text-sm font-medium">{t.title}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!canManageWork}
                    onClick={() => onRestoreTask(t.id)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border px-3 text-[13px] font-medium disabled:opacity-40"
                    style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Pulihkan
                  </button>
                  <HoldToConfirmButton
                    label="Tahan untuk hapus"
                    holdingLabel="Lepas batal..."
                    disabled={!canManageWork}
                    durationMs={900}
                    onConfirm={() => onPurgeTask(t.id)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border px-3 text-[13px] font-medium disabled:opacity-40"
                    style={{ borderColor: 'var(--danger-border)', color: 'var(--danger-fg)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </HoldToConfirmButton>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {deletedActivities.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="font-display text-base font-semibold">Kegiatan ({deletedActivities.length})</h2>
          <ul className="divide-y rounded-[10px] border" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
            {deletedActivities.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5" style={{ borderColor: 'var(--border-subtle)' }}>
                <div>
                  <span className="text-sm font-medium">{a.name}</span>
                  <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                    {relatedTaskCount(a.id)} tugas terkait
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!canManageWork}
                    onClick={() => onRestoreActivity(a.id)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border px-3 text-[13px] font-medium disabled:opacity-40"
                    style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Pulihkan
                  </button>
                  <button
                    type="button"
                    disabled={!canManageWork}
                    onClick={() => {
                      setConfirmAct(a);
                      setConfirmText('');
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border px-3 text-[13px] font-medium disabled:opacity-40"
                    style={{ borderColor: 'var(--danger-border)', color: 'var(--danger-fg)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Hapus permanen
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {deletedMembers.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="font-display text-base font-semibold">Anggota ({deletedMembers.length})</h2>
          <ul className="divide-y rounded-[10px] border" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
            {deletedMembers.map((m) => {
              const refCount = countTasksReferencingMember(tasks, m.id);
              return (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div>
                    <span className="text-sm font-medium">{m.name}</span>
                    {refCount > 0 && (
                      <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                        Masih terhubung ke {refCount} tugas (termasuk selesai/arsip/sampah)
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={!canManageWork}
                      onClick={() => {
                        setPurgeError('');
                        onRestoreMember(m.id);
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border px-3 text-[13px] font-medium disabled:opacity-40"
                      style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Pulihkan
                    </button>
                    <button
                      type="button"
                      disabled={!canManageWork}
                      onClick={() => {
                        if (refCount > 0) {
                          setPurgeError(`Tidak dapat menghapus permanen ${m.name}: masih menjadi PIC pada ${refCount} tugas. Alihkan atau hapus permanen tugas terkait terlebih dahulu.`);
                          return;
                        }
                        setPurgeError('');
                        onPurgeMember(m.id);
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border px-3 text-[13px] font-medium disabled:opacity-40"
                      style={{ borderColor: 'var(--danger-border)', color: 'var(--danger-fg)' }}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Hapus permanen
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {confirmAct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="purge-title"
          onKeyDown={(e) => { if (e.key === 'Escape') setConfirmAct(null); }}
        >
          <div className="w-full max-w-md rounded-[12px] border p-5" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--danger-border)' }}>
            <h3 id="purge-title" className="font-display text-lg font-semibold">
              Hapus permanen kegiatan
            </h3>
            <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Tindakan ini akan menghapus <strong>{relatedTaskCount(confirmAct.id)} tugas</strong> di dalam kegiatan <strong>{confirmAct.name}</strong> dan tidak dapat dibatalkan. Ketik ulang nama kegiatan untuk melanjutkan.
            </p>
            <label htmlFor="confirm-purge-name" className="sr-only">
              Nama kegiatan untuk konfirmasi
            </label>
            <input
              id="confirm-purge-name"
              autoFocus
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              className="mt-3 min-h-[44px] w-full rounded-[6px] border px-3 py-2 text-sm"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAct(null)}
                className="min-h-[44px] rounded-[6px] border px-4 text-sm font-medium"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                Batal
              </button>
              <button
                type="button"
                disabled={confirmText !== confirmAct.name}
                onClick={() => {
                  onPurgeActivity(confirmAct.id);
                  setConfirmAct(null);
                }}
                className="min-h-[44px] rounded-[6px] px-4 text-sm font-semibold disabled:opacity-40"
                style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger-fg)', border: '1px solid var(--danger-border)' }}
              >
                Hapus permanen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
