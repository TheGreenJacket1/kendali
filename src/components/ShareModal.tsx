import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Link2, ShieldOff, X } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  buildShareUrl,
  createActivityShare,
  isShareExpired,
  listActivityShares,
  revokeActivityShare,
  type ActivityShareRow,
  type SharePermission,
} from '../services/share';
import type { Member } from '../types/domain';
import { useDialogFocus } from '../utils/useDialogFocus';

interface ShareModalProps {
  isOpen: boolean;
  client: SupabaseClient | null;
  activityId: string;
  activityName: string;
  organizationId: string;
  members: Member[];
  onClose: () => void;
}

export function ShareModal({
  isOpen,
  client,
  activityId,
  activityName,
  organizationId,
  members,
  onClose,
}: ShareModalProps) {
  const [permission, setPermission] = useState<SharePermission>('edit');
  const [expiresDays, setExpiresDays] = useState<number | null>(30);
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [shares, setShares] = useState<ActivityShareRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [manualCopyUrl, setManualCopyUrl] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const dialogRef = useDialogFocus(isOpen);

  const loadShares = useCallback(async () => {
    if (!client || !activityId) return;
    setLoading(true);
    setError('');
    try {
      const rows = await listActivityShares(client, activityId);
      setShares(rows);
    } catch (err) {
      setError(err instanceof Error ? `Gagal memuat tautan: ${err.message}` : 'Gagal memuat tautan.');
    } finally {
      setLoading(false);
    }
  }, [client, activityId]);

  useEffect(() => {
    if (!isOpen) return;
    setManualCopyUrl('');
    void loadShares();
  }, [isOpen, loadShares]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const memberName = (id: string | null) =>
    id ? members.find((m) => m.id === id)?.name ?? 'Anggota' : null;

  async function tryCopy(rowId: string, url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setManualCopyUrl('');
      setCopiedId(rowId);
      window.setTimeout(() => setCopiedId((c) => (c === rowId ? null : c)), 2500);
    } catch {
      setManualCopyUrl(url);
    }
  }

  async function handleCreate() {
    if (!client) {
      setError('Fitur tautan berbagi membutuhkan koneksi Supabase.');
      return;
    }
    setCreating(true);
    setError('');
    try {
      const row = await createActivityShare(
        client,
        activityId,
        organizationId,
        permission,
        expiresDays,
        selectedMemberId || null,
      );
      setShares((prev) => [row, ...prev]);
      await tryCopy(row.id, buildShareUrl(row.token));
    } catch (err) {
      setError(err instanceof Error ? `Gagal membuat tautan: ${err.message}` : 'Gagal membuat tautan.');
    } finally {
      setCreating(false);
    }
  }

  async function handleCopy(row: ActivityShareRow) {
    await tryCopy(row.id, buildShareUrl(row.token));
  }

  async function handleRevoke(shareId: string) {
    if (!client) return;
    try {
      await revokeActivityShare(client, shareId);
      setShares((prev) => prev.map((s) => (s.id === shareId ? { ...s, isActive: false } : s)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menonaktifkan tautan.');
    }
  }

  return (
    <div
      className="kendali-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="kendali-spring-in max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-[16px] border p-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-popover)',
        }}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="share-modal-title" className="font-display text-xl font-bold">
              Bagikan Kegiatan
            </h2>
            <p className="mt-1 text-[14px]" style={{ color: 'var(--text-secondary)' }}>
              {activityName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog berbagi"
            className="flex h-10 w-10 items-center justify-center rounded-[8px] border"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div
          className="space-y-4 rounded-[12px] border p-4"
          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="share-perm" className="block text-[13px] font-bold">
                Izin tautan
              </label>
              <select
                id="share-perm"
                value={permission}
                onChange={(e) => setPermission(e.target.value as SharePermission)}
                className="mt-1.5 min-h-[42px] w-full rounded-[8px] border px-3 text-[14px] font-semibold"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="edit">Bisa ubah progres</option>
                <option value="view">Hanya lihat</option>
              </select>
            </div>
            <div>
              <label htmlFor="share-expiry" className="block text-[13px] font-bold">
                Masa berlaku
              </label>
              <select
                id="share-expiry"
                value={expiresDays ?? 'none'}
                onChange={(e) => setExpiresDays(e.target.value === 'none' ? null : Number(e.target.value))}
                className="mt-1.5 min-h-[42px] w-full rounded-[8px] border px-3 text-[14px] font-semibold"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="7">7 hari</option>
                <option value="30">30 hari</option>
                <option value="none">Tanpa batas</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="share-member" className="block text-[13px] font-bold">
              Batasi akses ubah ke anggota tertentu
            </label>
            <select
              id="share-member"
              value={selectedMemberId}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="mt-1.5 min-h-[42px] w-full rounded-[8px] border px-3 text-[14px] font-semibold"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="">Semua tugas kegiatan (tautan tim)</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  Khusus {m.name} ({m.role})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={creating}
            data-loading={creating}
            onClick={() => void handleCreate()}
            className="kendali-btn-progress inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[8px] text-[14px] font-bold disabled:opacity-50"
            style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}
          >
            <Link2 className="h-4 w-4" aria-hidden="true" />
            {creating ? 'Membuat tautan...' : 'Buat & Salin Tautan'}
          </button>
          <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
            Penerima tidak perlu login. Jika dibatasi ke satu anggota, mereka tetap bisa melihat seluruh progres kegiatan tetapi hanya bisa mengubah tugas miliknya sendiri.
          </p>
        </div>

        {manualCopyUrl && (
          <div className="mt-4 space-y-1.5">
            <label htmlFor="share-manual-url" className="block text-[12px] font-bold">
              Salin tautan secara manual
            </label>
            <input
              id="share-manual-url"
              readOnly
              value={manualCopyUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="font-mono-num min-h-[40px] w-full rounded-[8px] border px-3 text-[12px]"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-[10px] border px-3.5 py-2.5 text-[13px] font-medium"
            style={{
              color: 'var(--danger-fg)',
              backgroundColor: 'var(--danger-bg)',
              borderColor: 'var(--danger-border)',
            }}
          >
            {error}
          </div>
        )}

        <div className="mt-5">
          <p
            className="mb-2 text-[13px] font-bold uppercase tracking-wider"
            style={{ color: 'var(--text-secondary)' }}
          >
            Tautan Aktif & Riwayat
          </p>
          {loading ? (
            <p className="py-4 text-center text-[14px]" style={{ color: 'var(--text-secondary)' }}>
              Memuat daftar tautan...
            </p>
          ) : shares.length === 0 ? (
            <p className="py-4 text-center text-[14px]" style={{ color: 'var(--text-secondary)' }}>
              Belum ada tautan dibuat untuk kegiatan ini.
            </p>
          ) : (
            <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
              {shares.map((s) => {
                const expired = isShareExpired(s);
                const usable = s.isActive && !expired;
                const scopedName = memberName(s.memberId);
                return (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-[10px] border p-3"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                      opacity: usable ? 1 : 0.6,
                    }}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-bold">
                        {s.permission === 'edit' ? 'Bisa ubah' : 'Hanya lihat'}
                        {scopedName ? ` · ${scopedName}` : ' · Semua tugas'}
                        {!s.isActive && ' (Nonaktif)'}
                        {expired && ' (Kedaluwarsa)'}
                      </p>
                      <p
                        className="font-mono-num truncate text-[12px]"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {s.expiresAt
                          ? `Berlaku s/d ${new Date(s.expiresAt).toLocaleDateString('id-ID')}`
                          : 'Tanpa batas waktu'}
                      </p>
                    </div>
                    {usable && (
                      <div className="flex flex-shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopy(s)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-[6px] border px-2.5 text-[12px] font-bold"
                          style={{ borderColor: 'var(--border-strong)' }}
                        >
                          {copiedId === s.id ? (
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {copiedId === s.id ? 'Tersalin' : 'Salin'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRevoke(s.id)}
                          aria-label="Nonaktifkan tautan"
                          className="flex h-[36px] w-[36px] items-center justify-center rounded-[6px] border"
                          style={{ borderColor: 'var(--danger-border)', color: 'var(--danger-fg)' }}
                        >
                          <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
