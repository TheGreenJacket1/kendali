import { describe, expect, it } from 'vitest';
import { createDemoWorkspace } from '../data/demo';
import { parseWorkspaceJSON } from '../services/storage';
import { generateShareToken, isShareExpired } from '../services/share';
import { getDeadlineAlert, isActionableDeadline } from '../utils/deadline';
import { clearDraft, loadDraft, saveDraft } from '../utils/drafts';
import {
  canEditTaskProgress,
  canManageOrg,
  canManageWork,
  countTasksReferencingMember,
  resolveCurrentRole,
} from '../utils/permissions';
import { sanitizeExternalUrl } from '../utils/security';
import { normalizeTaskRules, validateTaskInput } from '../utils/validation';

describe('Kalkulasi tenggat WIB', () => {
  it('menghasilkan alarm terlambat, hari ini, H-1, H-3, dan H-7 dengan benar', () => {
    const today = '2026-12-30';
    expect(getDeadlineAlert({ deadline: '2026-12-28', status: 'Dikerjakan', isArchived: false, deletedAt: null }, today).level).toBe('overdue');
    expect(getDeadlineAlert({ deadline: '2026-12-30', status: 'Dikerjakan', isArchived: false, deletedAt: null }, today).level).toBe('today');
    expect(getDeadlineAlert({ deadline: '2026-12-31', status: 'Dikerjakan', isArchived: false, deletedAt: null }, today).level).toBe('h1');
    expect(getDeadlineAlert({ deadline: '2027-01-02', status: 'Dikerjakan', isArchived: false, deletedAt: null }, today).level).toBe('h3');
    expect(getDeadlineAlert({ deadline: '2027-01-06', status: 'Dikerjakan', isArchived: false, deletedAt: null }, today).level).toBe('h7');
  });

  it('mematikan alarm tenggat untuk tugas berstatus Selesai', () => {
    const alert = getDeadlineAlert({ deadline: '2026-12-20', status: 'Selesai', isArchived: false, deletedAt: null }, '2026-12-30');
    expect(alert.level).toBe('done');
    expect(isActionableDeadline(alert)).toBe(false);
  });
});

describe('Validasi aturan tugas', () => {
  it('menolak deadline lebih awal dari tanggal mulai', () => {
    const err = validateTaskInput({
      title: 'Cek panggung',
      picId: 'm1',
      startDate: '2026-12-30',
      deadline: '2026-12-29',
      status: 'Dikerjakan',
      progress: 10,
      reviewStatus: 'Belum diajukan',
      revisionNotes: '',
    });
    expect(err).toContain('Deadline');
  });

  it('mewajibkan catatan revisi saat status Revisi atau Perlu revisi', () => {
    const err = validateTaskInput({
      title: 'Poster utama',
      picId: 'm1',
      startDate: '2026-12-28',
      deadline: '2026-12-30',
      status: 'Revisi',
      progress: 50,
      reviewStatus: 'Perlu revisi',
      revisionNotes: '   ',
    });
    expect(err).toContain('Catatan revisi');
  });

  it('memaksa progres 100% dan mengisi completedAt saat status Selesai', () => {
    const normalized = normalizeTaskRules({ status: 'Selesai', progress: 40, completedAt: null }, '2026-12-30T04:00:00Z');
    expect(normalized.progress).toBe(100);
    expect(normalized.completedAt).toBe('2026-12-30T04:00:00Z');
  });
});

describe('Cadangan JSON Kendali', () => {
  it('memulihkan data ekspor demo secara utuh', () => {
    const original = createDemoWorkspace();
    const restored = parseWorkspaceJSON(JSON.stringify(original));
    expect(restored.organizations.length).toBe(original.organizations.length);
    expect(restored.tasks.length).toBe(original.tasks.length);
    expect(restored.schemaVersion).toBe(2);
  });
});

describe('Tautan berbagi dan sanitasi URL', () => {
  it('membuat token berbagi 40 karakter hex yang unik', () => {
    const a = generateShareToken();
    const b = generateShareToken();
    expect(a).toMatch(/^[0-9a-f]{40}$/);
    expect(a).not.toBe(b);
  });

  it('mendeteksi status kedaluwarsa tautan berbagi', () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    const future = new Date(Date.now() + 60_000).toISOString();
    expect(isShareExpired({ isActive: true, expiresAt: past })).toBe(true);
    expect(isShareExpired({ isActive: true, expiresAt: future })).toBe(false);
    expect(isShareExpired({ isActive: false, expiresAt: past })).toBe(false);
    expect(isShareExpired({ isActive: true, expiresAt: null })).toBe(false);
  });

  it('menolak skema URL berbahaya seperti javascript:', () => {
    expect(sanitizeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeExternalUrl('data:text/html,hi')).toBeNull();
    expect(sanitizeExternalUrl('https://example.com/brief')).toBe('https://example.com/brief');
  });
});

describe('Hak akses RBAC dan referensi anggota', () => {
  it('memberi peran Admin di mode demo dan fail-closed null jika belum ada peran di mode auth', () => {
    expect(resolveCurrentRole('demo', 'org-1', {})).toBe('Admin');
    expect(resolveCurrentRole('auth', 'org-1', {})).toBeNull();
    expect(resolveCurrentRole('auth', 'org-1', { 'org-1': 'Lead' })).toBe('Lead');
  });

  it('membatasi hak kelola organisasi dan tugas sesuai peran', () => {
    expect(canManageOrg('Admin')).toBe(true);
    expect(canManageOrg('Lead')).toBe(false);
    expect(canManageWork('Lead')).toBe(true);
    expect(canManageWork('Member')).toBe(false);
    expect(canManageWork(null)).toBe(false);
  });

  it('mengizinkan Member memperbarui progres hanya pada tugas miliknya sendiri', () => {
    const members = [
      { id: 'm1', email: 'ani@org.id' },
      { id: 'm2', email: 'budi@org.id' },
    ];
    expect(canEditTaskProgress('Member', { picId: 'm1' }, members, 'ANI@org.id')).toBe(true);
    expect(canEditTaskProgress('Member', { picId: 'm2' }, members, 'ani@org.id')).toBe(false);
    expect(canEditTaskProgress('Lead', { picId: 'm2' }, members, 'lead@org.id')).toBe(true);
  });

  it('menghitung seluruh tugas yang mereferensikan seorang anggota', () => {
    const tasks = [{ picId: 'm1' }, { picId: 'm2' }, { picId: 'm1' }];
    expect(countTasksReferencingMember(tasks, 'm1')).toBe(2);
    expect(countTasksReferencingMember(tasks, 'm3')).toBe(0);
  });

  it('menyimpan, memuat, dan menghapus draf form lokal', () => {
    const key = 'test:task-draft';
    clearDraft(key);
    expect(loadDraft(key)).toBeNull();
    saveDraft(key, { title: 'Cetak banner', progress: 25 });
    expect(loadDraft<{ title: string; progress: number }>(key)).toEqual({ title: 'Cetak banner', progress: 25 });
    clearDraft(key);
    expect(loadDraft(key)).toBeNull();
  });
});
