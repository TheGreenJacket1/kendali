import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { Activity, AppTab } from '../types/domain';
import { useDialogFocus } from '../utils/useDialogFocus';

interface CommandPaletteProps {
  isOpen: boolean;
  activities: Activity[];
  onClose: () => void;
  onNavigate: (tab: AppTab) => void;
  onSelectActivity: (activityId: string) => void;
  onCreateTask: () => void;
  onExportJSON: () => void;
  onToggleTheme: () => void;
}

interface CommandItem {
  id: string;
  group: string;
  label: string;
  action: () => void;
}

export function CommandPalette({
  isOpen,
  activities,
  onClose,
  onNavigate,
  onSelectActivity,
  onCreateTask,
  onExportJSON,
  onToggleTheme,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const dialogRef = useDialogFocus(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const commands: CommandItem[] = [
    { id: 'new-task', group: 'Aksi Cepat', label: 'Buat tugas baru (N)', action: onCreateTask },
    { id: 'export', group: 'Aksi Cepat', label: 'Ekspor cadangan JSON', action: onExportJSON },
    { id: 'theme', group: 'Aksi Cepat', label: 'Ganti tema gelap / terang', action: onToggleTheme },
    { id: 'nav-dash', group: 'Navigasi', label: 'Buka Ringkasan', action: () => onNavigate('dashboard') },
    { id: 'nav-tasks', group: 'Navigasi', label: 'Buka Daftar Tugas', action: () => onNavigate('tasks') },
    { id: 'nav-act', group: 'Navigasi', label: 'Buka Kegiatan', action: () => onNavigate('activities') },
    { id: 'nav-mem', group: 'Navigasi', label: 'Buka Anggota', action: () => onNavigate('members') },
    { id: 'nav-hist', group: 'Navigasi', label: 'Buka Riwayat', action: () => onNavigate('history') },
    { id: 'nav-trash', group: 'Navigasi', label: 'Buka Tempat Sampah', action: () => onNavigate('trash') },
    { id: 'nav-set', group: 'Navigasi', label: 'Buka Pengaturan', action: () => onNavigate('settings') },
    ...activities
      .filter((a) => !a.deletedAt && !a.isArchived)
      .map((a) => ({
        id: `act-${a.id}`,
        group: 'Ganti Kegiatan',
        label: a.name,
        action: () => onSelectActivity(a.id),
      })),
  ];

  const q = query.trim().toLowerCase();
  const filtered = q ? commands.filter((c) => c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q)) : commands;

  return (
    <div
      className="kendali-fade-in fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-20"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="kendali-spring-in w-full max-w-lg overflow-hidden rounded-[12px] border"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-popover)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b px-4 py-3" style={{ borderColor: 'var(--border-subtle)' }}>
          <Search className="h-4 w-4 flex-shrink-0" aria-hidden="true" style={{ color: 'var(--text-secondary)' }} />
          <label htmlFor="cmd-search" className="sr-only">
            Cari perintah atau kegiatan
          </label>
          <input
            id="cmd-search"
            data-autofocus
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || !filtered[0]) return;
              e.preventDefault();
              filtered[0].action();
              onClose();
            }}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari perintah, halaman, atau kegiatan..."
            className="w-full bg-transparent text-sm outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup command palette"
            className="flex h-8 w-8 items-center justify-center rounded-[4px]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <ul className="max-h-72 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
              Tidak ada perintah yang cocok.
            </li>
          ) : (
            filtered.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    item.action();
                    onClose();
                  }}
                  className="flex min-h-[44px] w-full items-center justify-between rounded-[6px] px-3 py-2 text-left text-sm transition-colors hover:opacity-90"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <span>{item.label}</span>
                  <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    {item.group}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
