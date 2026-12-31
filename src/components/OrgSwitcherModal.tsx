import { useEffect, useRef, useState } from 'react';
import { Building2, CalendarRange, Check, ChevronDown, Plus, Trash2, X } from 'lucide-react';
import type { Activity, Organization } from '../types/domain';
import { clearDraft, loadDraft, saveDraft } from '../utils/drafts';
import { suggestOrgCode, validateOrgFields } from '../utils/errors';
import { useDialogFocus } from '../utils/useDialogFocus';

interface OrgSwitcherProps {
  organizations: Organization[];
  activeOrgId: string;
  activities: Activity[];
  activeActivityId: string;
  taskCountByActivity: Record<string, number>;
  onSelectOrg: (orgId: string) => void;
  onSelectActivity: (activityId: string) => void;
  onOpenAddOrg: () => void;
  onDeleteOrg?: (org: Organization) => void;
  canDeleteOrg?: (orgId: string) => boolean;
}

export function OrgSwitcher({
  organizations,
  activeOrgId,
  activities,
  activeActivityId,
  taskCountByActivity,
  onSelectOrg,
  onSelectActivity,
  onOpenAddOrg,
  onDeleteOrg,
  canDeleteOrg,
}: OrgSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Organization | null>(null);
  const [confirmName, setConfirmName] = useState('');
  const boxRef = useRef<HTMLDivElement>(null);
  const deleteRef = useDialogFocus(deleteTarget !== null);

  useEffect(() => {
    if (!open) return;
    function onOutside(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const activeOrg = organizations.find((o) => o.id === activeOrgId) ?? organizations[0];
  const activeAct = activities.find((a) => a.id === activeActivityId) ?? activities[0];
  const canConfirmDelete = deleteTarget !== null && confirmName.trim() === deleteTarget.name;

  return (
    <div ref={boxRef} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="flex min-h-[42px] max-w-[min(190px,100%)] items-center gap-2 rounded-[8px] border px-3 text-left transition-colors sm:max-w-[290px]"
        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: open ? 'var(--primary)' : 'var(--border-strong)', color: 'var(--text-primary)' }}
      >
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">
          {activeAct ? activeAct.name : activeOrg ? activeOrg.name : 'Pilih organisasi'}
        </span>
        <ChevronDown className={`h-4 w-4 flex-shrink-0 transition-transform duration-700 ${open ? 'rotate-180' : ''}`} style={{ color: 'var(--text-secondary)' }} aria-hidden="true" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Pilih organisasi dan kegiatan"
          className="kendali-origin-menu absolute left-0 top-[calc(100%+8px)] z-50 w-[min(92vw,340px)] overflow-hidden rounded-[12px] border"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', boxShadow: 'var(--shadow-popover)' }}
        >
          <div className="border-b p-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[12px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Organisasi / Kepanitiaan</span>
              <button
                type="button"
                onClick={() => { setOpen(false); onOpenAddOrg(); }}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-[6px] px-2.5 text-[12px] font-bold"
                style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />Baru
              </button>
            </div>
            <div className="max-h-36 space-y-1 overflow-y-auto">
              {organizations.map((org) => {
                const selected = org.id === activeOrg?.id;
                const allowDelete = Boolean(onDeleteOrg) && (!canDeleteOrg || canDeleteOrg(org.id));
                return (
                  <div
                    key={org.id}
                    className="flex min-h-[40px] items-center gap-1 rounded-[8px] pr-1 transition-colors"
                    style={selected ? { backgroundColor: 'var(--bg-surface-elevated)', color: 'var(--text-primary)' } : { color: 'var(--text-secondary)' }}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectOrg(org.id)}
                      className="flex min-h-[40px] min-w-0 flex-1 items-center justify-between rounded-[8px] px-2.5 text-left text-[13px] font-semibold"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Building2 className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
                        <span className="truncate">{org.name}</span>
                      </span>
                      {selected && <Check className="h-4 w-4 flex-shrink-0" aria-hidden="true" />}
                    </button>
                    {allowDelete && (
                      <button
                        type="button"
                        onClick={() => { setOpen(false); setConfirmName(''); setDeleteTarget(org); }}
                        aria-label={`Hapus organisasi ${org.name}`}
                        title={`Hapus ${org.name}`}
                        className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-[6px] transition-colors hover:bg-[var(--danger-bg)] hover:text-[var(--danger-fg)]"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="p-3">
            <p className="mb-2 text-[12px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Kegiatan Aktif</p>
            {activities.length === 0 ? (
              <p className="px-2 py-2 text-[13px]" style={{ color: 'var(--text-secondary)' }}>Belum ada kegiatan di organisasi ini.</p>
            ) : (
              <div className="max-h-48 space-y-1 overflow-y-auto">
                {activities.map((act) => {
                  const selected = act.id === activeAct?.id;
                  const count = taskCountByActivity[act.id] ?? 0;
                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => { onSelectActivity(act.id); setOpen(false); }}
                      className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-[8px] px-2.5 text-left text-[13px] font-semibold transition-colors"
                      style={selected ? { backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' } : { color: 'var(--text-primary)' }}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <CalendarRange className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
                        <span className="truncate">{act.name}</span>
                      </span>
                      <span className="font-mono-num flex-shrink-0 text-[12px] font-bold">{count}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {deleteTarget && onDeleteOrg && (
        <div
          className="kendali-fade-in fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
          onClick={() => { setDeleteTarget(null); setConfirmName(''); }}
        >
          <div
            ref={deleteRef}
            tabIndex={-1}
            onKeyDown={(e) => { if (e.key === 'Escape') { setDeleteTarget(null); setConfirmName(''); } }}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-org-title"
            onClick={(e) => e.stopPropagation()}
            className="kendali-spring-in w-full max-w-md rounded-[16px] border p-6"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--danger-border)', boxShadow: 'var(--shadow-popover)' }}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h2 id="delete-org-title" className="font-display text-lg font-bold" style={{ color: 'var(--danger-fg)' }}>Hapus Organisasi / Kepanitiaan</h2>
                <p className="mt-1 text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                  Tindakan ini menghapus permanen <strong style={{ color: 'var(--text-primary)' }}>{deleteTarget.name}</strong> beserta seluruh kegiatan, anggota, tugas, dan riwayat di dalamnya.
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setDeleteTarget(null); setConfirmName(''); }}
                aria-label="Tutup dialog hapus organisasi"
                className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[8px] border"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <label htmlFor="confirm-delete-org-name" className="block text-[13px] font-semibold">
              Ketik nama organisasi untuk konfirmasi:
            </label>
            <input
              id="confirm-delete-org-name"
              data-autofocus
              value={confirmName}
              onChange={(e) => setConfirmName(e.target.value)}
              placeholder={deleteTarget.name}
              className="mt-1.5 min-h-[44px] w-full rounded-[8px] border px-3 text-[14px]"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
            />
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => { setDeleteTarget(null); setConfirmName(''); }}
                className="min-h-[42px] rounded-[8px] border px-4 text-[13px] font-semibold"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!canConfirmDelete}
                onClick={() => {
                  const target = deleteTarget;
                  setDeleteTarget(null);
                  setConfirmName('');
                  onDeleteOrg(target);
                }}
                className="min-h-[42px] rounded-[8px] px-4 text-[13px] font-bold disabled:cursor-not-allowed disabled:opacity-45"
                style={{ backgroundColor: 'var(--danger-fg)', color: 'var(--bg-surface)' }}
              >
                Hapus Permanen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface AddOrgModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (org: Organization) => void;
}

export function AddOrgModal({ isOpen, onClose, onCreate }: AddOrgModalProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [codeTouched, setCodeTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<{ name?: string; code?: string }>({});
  const [draftRestored, setDraftRestored] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const dialogRef = useDialogFocus(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmClose(false);
    setErrors({});
    const saved = loadDraft<{ name: string; code: string; codeTouched: boolean; description: string }>('org:new');
    if (saved && (saved.name || saved.code || saved.description)) {
      setName(saved.name ?? '');
      setCode(saved.code ?? '');
      setCodeTouched(Boolean(saved.codeTouched));
      setDescription(saved.description ?? '');
      setDraftRestored(true);
    } else {
      setName('');
      setCode('');
      setCodeTouched(false);
      setDescription('');
      setDraftRestored(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    if (!name.trim() && !code.trim() && !description.trim()) {
      clearDraft('org:new');
      return;
    }
    const timer = window.setTimeout(() => {
      saveDraft('org:new', { name, code, codeTouched, description });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [isOpen, name, code, codeTouched, description]);

  if (!isOpen) return null;

  const isDirty = Boolean(name.trim() || code.trim() || description.trim());

  function requestClose() {
    if (isDirty) {
      setConfirmClose(true);
      return;
    }
    onClose();
  }

  function handleNameChange(value: string) {
    setName(value);
    if (!codeTouched) setCode(suggestOrgCode(value));
    if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const finalCode = code.trim() || suggestOrgCode(name);
    const nextErrors = validateOrgFields(name, finalCode);
    if (Object.keys(nextErrors).length > 0) { setErrors(nextErrors); return; }
    clearDraft('org:new');
    setDraftRestored(false);
    onCreate({ id: crypto.randomUUID(), name: name.trim(), code: finalCode.toUpperCase(), description: description.trim(), createdAt: new Date().toISOString() });
    onClose();
  }

  return (
    <div className="kendali-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]" onClick={requestClose}>
      <div ref={dialogRef} tabIndex={-1} onKeyDown={(e) => { if (e.key === 'Escape') requestClose(); }} role="dialog" aria-modal="true" aria-labelledby="add-org-title" onClick={(e) => e.stopPropagation()} className="kendali-spring-in w-full max-w-md rounded-[16px] border p-6" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', boxShadow: 'var(--shadow-popover)' }}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="add-org-title" className="font-display text-xl font-bold">Tambah Organisasi / Kepanitiaan</h2>
            <p className="mt-1 text-[14px]" style={{ color: 'var(--text-secondary)' }}>
              {draftRestored ? 'Draf sebelumnya dipulihkan otomatis.' : 'Pisahkan kegiatan dan anggota tiap kepanitiaan agar rapi.'}
            </p>
          </div>
          <button type="button" onClick={requestClose} aria-label="Tutup form organisasi" className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[8px] border" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {confirmClose && (
          <div role="alertdialog" className="mb-4 space-y-2 rounded-[10px] border p-3 text-xs" style={{ backgroundColor: 'var(--warning-bg)', borderColor: 'var(--warning-border)', color: 'var(--warning-fg)' }}>
            <p className="font-medium">Form organisasi belum disimpan. Simpan sebagai draf atau buang?</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setConfirmClose(false)} className="min-h-[34px] rounded-[6px] border px-2.5 font-semibold" style={{ borderColor: 'var(--warning-border)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}>Lanjut</button>
              <button type="button" onClick={() => { saveDraft('org:new', { name, code, codeTouched, description }); setConfirmClose(false); onClose(); }} className="min-h-[34px] rounded-[6px] px-2.5 font-semibold" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}>Simpan draf & tutup</button>
              <button type="button" onClick={() => { clearDraft('org:new'); setConfirmClose(false); onClose(); }} className="min-h-[34px] rounded-[6px] border px-2.5 font-semibold" style={{ borderColor: 'var(--danger-border)', backgroundColor: 'var(--bg-surface)', color: 'var(--danger-fg)' }}>Buang</button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="new-org-name" className="block text-[14px] font-semibold">Nama organisasi / kepanitiaan</label>
            <input id="new-org-name" data-autofocus value={name} onChange={(e) => handleNameChange(e.target.value)} placeholder="Contoh: Panitia Dies Natalis 2027" aria-invalid={Boolean(errors.name)} className="mt-1.5 min-h-[46px] w-full rounded-[8px] border px-3.5 text-[15px] font-medium" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: errors.name ? 'var(--danger-border)' : 'var(--border-strong)', color: 'var(--text-primary)' }} />
            {errors.name && <p role="alert" className="mt-1.5 text-[13px] font-medium" style={{ color: 'var(--danger-fg)' }}>{errors.name}</p>}
          </div>
          <div>
            <label htmlFor="new-org-code" className="block text-[14px] font-semibold">Kode singkat</label>
            <input id="new-org-code" value={code} onChange={(e) => { setCodeTouched(true); setCode(e.target.value.toUpperCase()); if (errors.code) setErrors((prev) => ({ ...prev, code: undefined })); }} placeholder="PDN27" maxLength={10} aria-invalid={Boolean(errors.code)} className="font-mono-num mt-1.5 min-h-[46px] w-full rounded-[8px] border px-3.5 text-[15px] font-semibold uppercase" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: errors.code ? 'var(--danger-border)' : 'var(--border-strong)', color: 'var(--text-primary)' }} />
            {errors.code ? (
              <p role="alert" className="mt-1.5 text-[13px] font-medium" style={{ color: 'var(--danger-fg)' }}>{errors.code}</p>
            ) : (
              <p className="mt-1 text-[13px]" style={{ color: 'var(--text-secondary)' }}>Otomatis terisi dari nama. Bisa diubah (2 sampai 10 huruf/angka).</p>
            )}
          </div>
          <div>
            <label htmlFor="new-org-desc" className="block text-[14px] font-semibold">Deskripsi singkat (opsional)</label>
            <textarea id="new-org-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Tujuan atau periode kepanitiaan" className="mt-1.5 w-full rounded-[8px] border px-3.5 py-2.5 text-[14px]" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }} />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" onClick={requestClose} className="min-h-[44px] rounded-[8px] border px-4 text-[14px] font-semibold" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}>Batal</button>
            <button type="submit" className="min-h-[44px] rounded-[8px] px-5 text-[14px] font-bold" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}>Simpan Organisasi</button>
          </div>
        </form>
      </div>
    </div>
  );
}
