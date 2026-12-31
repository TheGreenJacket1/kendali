import type { ReviewStatus, TaskStatus } from '../types/domain';

export interface TaskValidationInput {
  title: string;
  picId: string;
  startDate: string;
  deadline: string;
  status: TaskStatus;
  progress: number;
  reviewStatus: ReviewStatus;
  revisionNotes: string;
}

export function validateTaskInput(input: TaskValidationInput): string | null {
  if (!input.title.trim()) {
    return 'Judul tugas wajib diisi.';
  }
  if (!input.picId.trim()) {
    return 'Pilih penanggung jawab (PIC) dari anggota kegiatan.';
  }
  if (!input.startDate || !input.deadline) {
    return 'Tanggal mulai dan deadline wajib diisi.';
  }
  if (input.deadline < input.startDate) {
    return 'Deadline tidak boleh lebih awal dari tanggal mulai.';
  }
  if (Number.isNaN(input.progress) || input.progress < 0 || input.progress > 100) {
    return 'Progres harus berada di antara 0 sampai 100%.';
  }
  if (
    (input.status === 'Revisi' || input.reviewStatus === 'Perlu revisi') &&
    !input.revisionNotes.trim()
  ) {
    return 'Catatan revisi wajib diisi saat status Revisi atau Perlu revisi.';
  }
  return null;
}

export function normalizeTaskRules<
  T extends { status: TaskStatus; progress: number; completedAt: string | null },
>(task: T, nowISO: string = new Date().toISOString()): T {
  if (task.status === 'Selesai') {
    return {
      ...task,
      progress: 100,
      completedAt: task.completedAt ?? nowISO,
    };
  }
  return {
    ...task,
    completedAt: null,
  };
}
