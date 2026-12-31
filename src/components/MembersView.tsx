import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, Pencil, Plus, RotateCcw, Trash2, Upload, UserMinus, UserPlus, X } from 'lucide-react';
import type { Activity, Member, Task } from '../types/domain';
import { clearDraft, loadDraft, saveDraft } from '../utils/drafts';
import {
  downloadTextFile,
  findDuplicateMemberMessage,
  isValidEmailOptional,
  maskPhoneID,
  membersToCsv,
  parseBulkMemberLines,
} from '../utils/formHelpers';
import { countTasksReferencingMember } from '../utils/permissions';
import { EmptyState } from './EmptyState';
import { RollingNumber } from './MotionPrimitives';

const DEFAULT_ROLE_SUGGESTIONS = ['Ketua', 'Sekretaris', 'Bendahara', 'Divisi Acara', 'Divisi Media', 'Divisi Humas', 'Divisi Logistik'];

interface MembersViewProps {
  organizationId: string;
  members: Member[];
  tasks: Task[];
  activeActivity?: Activity | null;
  activities?: Activity[];
  canManageWork?: boolean;
  onAddMember: (member: Member) => void;
  onBulkAddMembers?: (members: Member[]) => void;
  onUpdateMember?: (member: Member) => void;
  onTrashMember: (member: Member) => void;
  onUpdateActivityMembers?: (activityId: string, memberIds: string[]) => void;
  onCopyMembers?: (sourceActivityId: string, targetActivityId: string) => void;
}

export function MembersView({
  organizationId,
  members,
  tasks,
  activeActivity = null,
  activities = [],
  canManageWork = true,
  onAddMember,
  onBulkAddMembers,
  onUpdateMember,
  onTrashMember,
  onUpdateActivityMembers,
  onCopyMembers,
}: MembersViewProps) {
  const draftKey = `member:${organizationId}`;
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [draftRestored, setDraftRestored] = useState(false);
  const [scope, setScope] = useState<'activity' | 'org'>(activeActivity ? 'activity' : 'org');
  const [copySourceId, setCopySourceId] = useState('');
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');

  const activeMembers = useMemo(() => members.filter((m) => !m.deletedAt), [members]);
  const assignedIds = useMemo(() => new Set(activeActivity?.memberIds ?? []), [activeActivity]);
  const otherActivities = useMemo(
    () => activities.filter((a) => !a.deletedAt && a.id !== activeActivity?.id),
    [activities, activeActivity],
  );

  const displayedMembers = useMemo(() => {
    if (scope === 'activity' && activeActivity) {
      if (assignedIds.size === 0) return [];
      return activeMembers.filter((m) => assignedIds.has(m.id));
    }
    return activeMembers;
  }, [scope, activeActivity, assignedIds, activeMembers]);

  useEffect(() => {
    const saved = loadDraft<{ name: string; role: string; email: string; phone?: string }>(draftKey);
    if (saved && (saved.name || saved.role || saved.email || saved.phone)) {
      setName(saved.name ?? '');
      setRole(saved.role ?? '');
      setEmail(saved.email ?? '');
      setPhone(saved.phone ?? '');
      setDraftRestored(true);
    }
  }, [draftKey]);

  useEffect(() => {
    if (!name.trim() && !role.trim() && !email.trim() && !phone.trim()) {
      clearDraft(draftKey);
      return;
    }
    const timer = window.setTimeout(() => {
      saveDraft(draftKey, { name, role, email, phone });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [draftKey, name, role, email, phone]);

  const roleSuggestions = useMemo(() => {
    const set = new Set([...DEFAULT_ROLE_SUGGESTIONS, ...activeMembers.map((m) => m.role)]);
    return Array.from(set);
  }, [activeMembers]);

  const duplicateWarning = useMemo(
    () => findDuplicateMemberMessage(activeMembers, name, email),
    [activeMembers, name, email],
  );
  const emailError = email.trim() && !isValidEmailOptional(email) ? 'Format email tidak valid.' : '';
  const editEmailError = editEmail.trim() && !isValidEmailOptional(editEmail) ? 'Format email tidak valid.' : '';
  const bulkRows = useMemo(() => parseBulkMemberLines(bulkText), [bulkText]);
  const bulkPreview = useMemo(
    () => bulkRows.filter((row, index) => isValidEmailOptional(row.email)
      && !findDuplicateMemberMessage(activeMembers, row.name, row.email)
      && bulkRows.findIndex((other) => other.name.toLowerCase() === row.name.toLowerCase()) === index),
    [bulkRows, activeMembers],
  );
  const bulkSkipped = bulkRows.length - bulkPreview.length;

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !role.trim()) {
      setError('Nama anggota dan peran/jabatan wajib diisi.');
      return;
    }
    if (!isValidEmailOptional(email)) {
      setError('Format email tidak valid.');
      return;
    }
    setError('');
    clearDraft(draftKey);
    setDraftRestored(false);
    const newId = crypto.randomUUID();
    onAddMember({
      id: newId,
      organizationId,
      name: name.trim(),
      role: role.trim(),
      email: email.trim(),
      phone: phone.trim(),
      avatarColor: '#3F3F46',
      isActive: true,
      deletedAt: null,
      createdAt: new Date().toISOString(),
    });
    if (activeActivity && onUpdateActivityMembers) {
      onUpdateActivityMembers(activeActivity.id, Array.from(new Set([...(activeActivity.memberIds ?? []), newId])));
    }
    setName('');
    setRole('');
    setEmail('');
    setPhone('');
  }

  function handleBulkImport() {
    if (bulkPreview.length === 0) return;
    const now = new Date().toISOString();
    const created: Member[] = bulkPreview.map((item) => ({
      id: crypto.randomUUID(),
      organizationId,
      name: item.name,
      role: item.role,
      email: item.email,
      phone: item.phone,
      avatarColor: '#3F3F46',
      isActive: true,
      deletedAt: null,
      createdAt: now,
    }));
    if (onBulkAddMembers) {
      onBulkAddMembers(created);
    } else {
      for (const m of created) onAddMember(m);
    }
    if (activeActivity && onUpdateActivityMembers) {
      onUpdateActivityMembers(
        activeActivity.id,
        Array.from(new Set([...(activeActivity.memberIds ?? []), ...created.map((m) => m.id)])),
      );
    }
    setBulkText('');
    setShowBulkPaste(false);
  }

  function startEdit(member: Member) {
    setEditingId(member.id);
    setEditName(member.name);
    setEditRole(member.role);
    setEditEmail(member.email);
    setEditPhone(member.phone);
    setError('');
  }

  function saveEdit(member: Member) {
    if (!editName.trim() || !editRole.trim()) {
      setError('Nama dan peran anggota wajib diisi saat mengedit.');
      return;
    }
    if (!isValidEmailOptional(editEmail)) {
      setError('Format email tidak valid.');
      return;
    }
    setError('');
    if (onUpdateMember) {
      onUpdateMember({
        ...member,
        name: editName.trim(),
        role: editRole.trim(),
        email: editEmail.trim(),
        phone: editPhone.trim(),
      });
    }
    setEditingId(null);
  }

  function toggleMemberInActivity(memberId: string) {
    if (!activeActivity || !onUpdateActivityMembers) return;
    const next = new Set(activeActivity.memberIds ?? []);
    if (next.has(memberId)) next.delete(memberId);
    else next.add(memberId);
    onUpdateActivityMembers(activeActivity.id, Array.from(next));
  }

  function handleDelete(member: Member) {
    if (!canManageWork) {
      setError('Hanya Admin atau Lead yang dapat menghapus anggota.');
      return;
    }
    const referencedCount = countTasksReferencingMember(tasks, member.id);
    if (referencedCount > 0) {
      setError(`Tidak dapat menghapus ${member.name}: masih menjadi PIC pada ${referencedCount} tugas (aktif, selesai, atau arsip). Alihkan atau hapus tugas terkait terlebih dahulu.`);
      return;
    }
    setError('');
    onTrashMember(member);
  }

  return (
    <div className="space-y-6">
      {activeActivity && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border p-3"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="inline-flex rounded-[8px] border p-1" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}>
            <button
              type="button"
              onClick={() => setScope('activity')}
              className="kendali-tab-pill kendali-toggle-squash min-h-[36px] rounded-[6px] px-3 text-xs font-semibold"
              style={scope === 'activity' ? { backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' } : { color: 'var(--text-secondary)' }}
            >
              Panitia: {activeActivity.name} ({assignedIds.size})
            </button>
            <button
              type="button"
              onClick={() => setScope('org')}
              className="kendali-tab-pill kendali-toggle-squash min-h-[36px] rounded-[6px] px-3 text-xs font-semibold"
              style={scope === 'org' ? { backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' } : { color: 'var(--text-secondary)' }}
            >
              Semua Anggota Organisasi ({activeMembers.length})
            </button>
          </div>

          {canManageWork && otherActivities.length > 0 && onCopyMembers && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Pilih kegiatan sumber untuk salin panitia"
                value={copySourceId}
                onChange={(e) => setCopySourceId(e.target.value)}
                className="min-h-[36px] rounded-[6px] border px-2.5 text-xs font-medium"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                <option value="">Salin panitia dari...</option>
                {otherActivities.map((act) => (
                  <option key={act.id} value={act.id}>
                    {act.name} ({act.memberIds?.length ?? 0} anggota)
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!copySourceId}
                onClick={() => {
                  if (!copySourceId) return;
                  onCopyMembers(copySourceId, activeActivity.id);
                  setCopySourceId('');
                  setScope('activity');
                }}
                className="kendali-btn-smooth inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] border px-3 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)', backgroundColor: 'var(--bg-canvas)' }}
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Salin
              </button>
            </div>
          )}
        </div>
      )}

      <form
        onSubmit={handleAdd}
        className="rounded-[10px] border p-5"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold uppercase tracking-wide">
              {activeActivity ? `Tambah Anggota (${activeActivity.name})` : 'Tambah Anggota Organisasi'}
            </h2>
            {draftRestored && (
              <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                Draf anggota dipulihkan otomatis.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(name || role || email || phone) && (
              <button
                type="button"
                onClick={() => {
                  clearDraft(draftKey);
                  setDraftRestored(false);
                  setName('');
                  setRole('');
                  setEmail('');
                  setPhone('');
                  setError('');
                }}
                className="kendali-btn-smooth inline-flex min-h-[34px] items-center gap-1 rounded-[6px] border px-2.5 text-xs font-medium"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Bersihkan draf
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowBulkPaste((v) => !v)}
              className="kendali-btn-smooth inline-flex min-h-[34px] items-center gap-1 rounded-[6px] border px-2.5 text-xs font-semibold"
              style={{ borderColor: showBulkPaste ? 'var(--primary)' : 'var(--border-strong)', color: 'var(--text-primary)' }}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {showBulkPaste ? 'Tutup input massal' : 'Tempel massal'}
            </button>
            <button
              type="button"
              disabled={activeMembers.length === 0}
              onClick={() => downloadTextFile('anggota-kendali.csv', membersToCsv(activeMembers), 'text/csv;charset=utf-8;')}
              className="kendali-btn-smooth inline-flex min-h-[34px] items-center gap-1 rounded-[6px] border px-2.5 text-xs font-semibold disabled:opacity-45"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              CSV
            </button>
          </div>
        </div>
        {showBulkPaste && (
          <div className="mt-4 space-y-2.5 rounded-[8px] border p-3.5" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}>
            <label htmlFor="bulk-members-paste" className="block text-xs font-semibold">
              Tempel daftar anggota (1 baris per orang: Nama, Divisi, Email, No. HP)
            </label>
            <textarea
              id="bulk-members-paste"
              rows={4}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={'Budi Santoso, Divisi Acara, budi@mail.com, 081234567890\nSiti Aminah, Divisi Media'}
              className="w-full rounded-[6px] border px-3 py-2 text-xs"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
            />
            {bulkSkipped > 0 && (
              <p role="status" className="text-xs font-medium" style={{ color: 'var(--warning-fg)' }}>
                {bulkSkipped} baris dilewati karena duplikat atau email tidak valid.
              </p>
            )}
            {bulkPreview.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Pratinjau: {bulkPreview.length} anggota siap ditambahkan
                </p>
                <div className="max-h-36 overflow-y-auto rounded-[6px] border text-xs" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}>
                  <table className="w-full text-left">
                    <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                      {bulkPreview.map((item, idx) => (
                        <tr key={`${item.name}-${idx}`}>
                          <td className="px-2.5 py-1.5 font-medium">{item.name}</td>
                          <td className="px-2.5 py-1.5" style={{ color: 'var(--text-secondary)' }}>{item.role}</td>
                          <td className="px-2.5 py-1.5" style={{ color: 'var(--text-secondary)' }}>{item.email || '-'}</td>
                          <td className="px-2.5 py-1.5 font-mono-num" style={{ color: 'var(--text-secondary)' }}>{item.phone || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleBulkImport}
                    className="min-h-[38px] rounded-[6px] px-4 text-xs font-semibold"
                    style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}
                  >
                    Tambahkan {bulkPreview.length} anggota
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="m-name" className="block text-xs font-medium">
              Nama lengkap / panggilan
            </label>
            <input
              id="m-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama anggota"
              className="mt-1 w-full rounded-[6px] border px-3 py-2 text-sm"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
            />
          </div>
          <div>
            <label htmlFor="m-role" className="block text-xs font-medium">
              Peran / divisi
            </label>
            <input
              id="m-role"
              list="member-role-suggestions"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Contoh: Divisi Media"
              className="mt-1 w-full rounded-[6px] border px-3 py-2 text-sm"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
            />
            <datalist id="member-role-suggestions">
              {roleSuggestions.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </div>
          <div>
            <label htmlFor="m-email" className="block text-xs font-medium">
              Email (opsional)
            </label>
            <input
              id="m-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="anggota@organisasi.id"
              className="mt-1 w-full rounded-[6px] border px-3 py-2 text-sm"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: emailError ? 'var(--danger-border)' : 'var(--border-strong)', color: 'var(--text-primary)' }}
            />
            {emailError && (
              <p role="alert" className="mt-1 text-xs font-medium" style={{ color: 'var(--danger-fg)' }}>
                {emailError}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="m-phone" className="block text-xs font-medium">
              No. HP / WhatsApp (opsional)
            </label>
            <input
              id="m-phone"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(maskPhoneID(e.target.value))}
              placeholder="0812-3456-7890"
              className="font-mono-num mt-1 w-full rounded-[6px] border px-3 py-2 text-sm"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
            />
          </div>
        </div>
        {duplicateWarning && (
          <p role="status" className="mt-3 text-xs font-medium" style={{ color: 'var(--warning-fg)' }}>
            {duplicateWarning}
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          {error ? (
            <p role="alert" className="text-xs" style={{ color: 'var(--danger-fg)' }}>
              {error}
            </p>
          ) : (
            <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Anggota baru otomatis masuk ke pool organisasi{activeActivity ? ` dan panitia ${activeActivity.name}` : ''}.
            </span>
          )}
          <button
            type="submit"
            className="kendali-btn-smooth inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] px-4 text-sm font-semibold"
            style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah anggota
          </button>
        </div>
      </form>

      {displayedMembers.length === 0 ? (
        <EmptyState
          title={scope === 'activity' && activeActivity ? `Belum ada panitia di ${activeActivity.name}` : 'Belum ada anggota'}
          description={
            scope === 'activity' && activeActivity
              ? 'Tambahkan anggota baru, pilih dari tab Semua Anggota Organisasi, atau salin susunan panitia dari kegiatan lain.'
              : 'Tambahkan anggota atau staf divisi agar dapat dipilih sebagai PIC tugas.'
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {displayedMembers.map((member, idx) => {
            const activeCount = tasks.filter(
              (t) => t.picId === member.id && !t.deletedAt && !t.isArchived && t.status !== 'Selesai' && (!activeActivity || scope === 'org' || t.activityId === activeActivity.id),
            ).length;
            const doneCount = tasks.filter(
              (t) => t.picId === member.id && !t.deletedAt && !t.isArchived && t.status === 'Selesai' && (!activeActivity || scope === 'org' || t.activityId === activeActivity.id),
            ).length;
            const initials = member.name.replace('[DEMO] ', '').slice(0, 2).toUpperCase();
            const isAssigned = assignedIds.has(member.id);
            const isEditing = editingId === member.id;

            return (
              <div
                key={member.id}
                className="kendali-stagger-item kendali-layout-card min-w-0 rounded-[10px] border p-4"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  animationDelay: `${Math.min(idx * 45, 270)}ms`,
                }}
              >
                {isEditing ? (
                  <div className="space-y-2.5">
                    <input
                      aria-label="Edit nama anggota"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="Nama anggota"
                      className="w-full rounded-[6px] border px-2.5 py-1.5 text-sm font-medium"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                    />
                    <input
                      aria-label="Edit peran anggota"
                      list="member-role-suggestions"
                      value={editRole}
                      onChange={(e) => setEditRole(e.target.value)}
                      placeholder="Peran / divisi"
                      className="w-full rounded-[6px] border px-2.5 py-1.5 text-xs"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        aria-label="Edit email anggota"
                        type="email"
                        value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                        placeholder="Email"
                        className="w-full rounded-[6px] border px-2.5 py-1.5 text-xs"
                        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: editEmailError ? 'var(--danger-border)' : 'var(--border-strong)', color: 'var(--text-primary)' }}
                      />
                      <input
                        aria-label="Edit nomor HP anggota"
                        type="tel"
                        inputMode="tel"
                        value={editPhone}
                        onChange={(e) => setEditPhone(maskPhoneID(e.target.value))}
                        placeholder="0812-3456-7890"
                        className="font-mono-num w-full rounded-[6px] border px-2.5 py-1.5 text-xs"
                        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                      />
                    </div>
                    {editEmailError && (
                      <p role="alert" className="text-xs font-medium" style={{ color: 'var(--danger-fg)' }}>
                        {editEmailError}
                      </p>
                    )}
                    <div className="flex items-center justify-end gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="kendali-btn-smooth inline-flex min-h-[34px] items-center gap-1 rounded-[6px] border px-2.5 text-xs font-medium"
                        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(member)}
                        className="kendali-btn-smooth inline-flex min-h-[34px] items-center gap-1 rounded-[6px] px-3 text-xs font-semibold"
                        style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Simpan
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 gap-3">
                      <div
                        className="font-mono-num flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[6px] text-xs font-semibold text-white"
                        style={{ backgroundColor: member.avatarColor }}
                        aria-hidden="true"
                      >
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold">{member.name}</h3>
                        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                          {member.role}
                        </p>
                        <p className="font-mono-num mt-1.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                          <RollingNumber value={activeCount} /> aktif · <RollingNumber value={doneCount} /> selesai
                        </p>
                      </div>
                    </div>
                    {canManageWork && (
                      <div className="flex flex-shrink-0 items-center gap-1">
                        {activeActivity && onUpdateActivityMembers && (
                          <button
                            type="button"
                            onClick={() => toggleMemberInActivity(member.id)}
                            aria-label={isAssigned ? `Keluarkan ${member.name} dari panitia` : `Masukkan ${member.name} ke panitia`}
                            title={isAssigned ? 'Keluarkan dari panitia kegiatan ini' : 'Masukkan ke panitia kegiatan ini'}
                            className="kendali-toggle-squash flex h-9 w-9 items-center justify-center rounded-[6px] border"
                            style={
                              isAssigned
                                ? { borderColor: 'var(--primary)', color: 'var(--primary)', backgroundColor: 'var(--bg-canvas)' }
                                : { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                            }
                          >
                            {isAssigned ? <UserMinus className="h-3.5 w-3.5" aria-hidden="true" /> : <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />}
                          </button>
                        )}
                        {onUpdateMember && (
                          <button
                            type="button"
                            onClick={() => startEdit(member)}
                            aria-label={`Edit ${member.name}`}
                            title={`Edit ${member.name}`}
                            className="kendali-btn-smooth flex h-9 w-9 items-center justify-center rounded-[6px] border"
                            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(member)}
                          aria-label={`Hapus ${member.name}`}
                          title={`Hapus ${member.name}`}
                          className="kendali-btn-smooth flex h-9 w-9 items-center justify-center rounded-[6px] border"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--danger-fg)' }}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
