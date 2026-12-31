import { useMemo, useState } from 'react';
import { Download, Search, X } from 'lucide-react';
import type { ActivityLog } from '../types/domain';
import { formatShortDateID } from '../utils/deadline';
import { csvCell, downloadTextFile } from '../utils/formHelpers';
import { EmptyState } from './EmptyState';

export function HistoryView({ logs }: { logs: ActivityLog[] }) {
  const [limit, setLimit] = useState<number>(10);
  const [query, setQuery] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');

  const activeLogs = useMemo(() => logs.filter((l) => !l.deletedAt && !l.isArchived), [logs]);
  const actionOptions = useMemo(() => Array.from(new Set(activeLogs.map((l) => l.action))).sort(), [activeLogs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeLogs
      .filter((l) => (actionFilter === 'ALL' ? true : l.action === actionFilter))
      .filter((l) =>
        q
          ? l.action.toLowerCase().includes(q) ||
            l.details.toLowerCase().includes(q) ||
            l.actorName.toLowerCase().includes(q)
          : true,
      );
  }, [activeLogs, actionFilter, query]);

  const sliced = limit === 0 ? filtered : filtered.slice(0, limit);

  function handleExportCsv() {
    const lines = [
      ['Waktu', 'Aksi', 'Detail', 'Oleh'].map(csvCell).join(','),
      ...filtered.map((l) => [l.createdAt, l.action, l.details, l.actorName].map(csvCell).join(',')),
    ];
    downloadTextFile('riwayat-kendali.csv', '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8;');
  }

  return (
    <div className="space-y-4">
      <div
        className="flex flex-col gap-3 rounded-[10px] border p-4 sm:flex-row sm:items-center sm:justify-between"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="kendali-search-expand relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" aria-hidden="true" style={{ color: 'var(--text-secondary)' }} />
          <label htmlFor="history-search" className="sr-only">Cari riwayat</label>
          <input
            id="history-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari aksi, detail, atau pelaku..."
            className="min-h-[40px] w-full rounded-full border pl-9 pr-9 text-xs"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Hapus pencarian riwayat"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1"
              style={{ color: 'var(--text-secondary)' }}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter jenis aksi"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="min-h-[38px] rounded-[6px] border px-2.5 text-xs font-medium"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
          >
            <option value="ALL">Semua aksi</option>
            {actionOptions.map((act) => (
              <option key={act} value={act}>{act}</option>
            ))}
          </select>

          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[6px] border px-3 text-xs font-semibold disabled:opacity-45"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            CSV
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          Menampilkan {sliced.length} dari {filtered.length} riwayat aktivitas.
        </p>
        <div className="flex gap-1.5">
          {([10, 50, 100, 0] as const).map((val) => (
            <button
              key={val}
              type="button"
              onClick={() => setLimit(val)}
              className="kendali-tab-pill min-h-[36px] rounded-[6px] border px-3 text-xs font-medium"
              style={
                limit === val
                  ? { backgroundColor: 'var(--primary)', color: 'var(--primary-fg)', borderColor: 'var(--primary)' }
                  : { borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }
              }
            >
              {val === 0 ? 'Semua' : val}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Belum ada riwayat yang cocok"
          description="Perubahan status, progres, dan aksi penting akan tercatat otomatis di sini."
        />
      ) : (
        <ul
          className="divide-y rounded-[10px] border"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          {sliced.map((log) => (
            <li key={log.id} className="px-5 py-3.5" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold">{log.action}</span>
                <span className="font-mono-num text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {formatShortDateID(log.createdAt)}
                </span>
              </div>
              <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                {log.details} ({log.actorName})
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
