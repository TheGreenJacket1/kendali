import { EMPTY_TASK_FILTERS, type TaskFilters } from '../utils/taskFilters';

interface TaskFilterBarProps {
  filters: TaskFilters;
  picOptions: { id: string; name: string }[];
  onChange: (next: TaskFilters) => void;
}

const PRIORITIES = ['Mendesak', 'Tinggi', 'Sedang', 'Rendah'];
const CATEGORIES = ['Desain', 'Publikasi', 'Dokumentasi', 'Administrasi', 'Lainnya'];
const PHASES = ['Pra-acara', 'Hari-H', 'Pasca-acara'];

export function TaskFilterBar({ filters, picOptions, onChange }: TaskFilterBarProps) {
  const toOptions = (values: string[]) => values.map((v) => ({ value: v, label: v }));
  const fields: { key: keyof TaskFilters; label: string; all: string; options: { value: string; label: string }[] }[] = [
    { key: 'picId', label: 'Filter PIC', all: 'Semua PIC', options: picOptions.map((p) => ({ value: p.id, label: p.name })) },
    { key: 'priority', label: 'Filter prioritas', all: 'Semua prioritas', options: toOptions(PRIORITIES) },
    { key: 'category', label: 'Filter kategori', all: 'Semua kategori', options: toOptions(CATEGORIES) },
    { key: 'phase', label: 'Filter fase', all: 'Semua fase', options: toOptions(PHASES) },
    {
      key: 'deadline',
      label: 'Filter tenggat',
      all: 'Semua tenggat',
      options: [
        { value: 'overdue', label: 'Terlambat' },
        { value: 'week', label: '7 hari ke depan' },
        { value: 'urgent', label: 'Terlambat + 7 hari' },
      ],
    },
  ];
  const active = fields.some((f) => filters[f.key] !== 'ALL');

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
      {fields.map((field) => (
        <select
          key={field.key}
          aria-label={field.label}
          value={filters[field.key]}
          onChange={(e) => onChange({ ...filters, [field.key]: e.target.value })}
          className="min-h-[44px] w-full min-w-0 rounded-[8px] border px-2.5 text-[13px]"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: filters[field.key] === 'ALL' ? 'var(--border-strong)' : 'var(--primary)',
            color: 'var(--text-primary)',
          }}
        >
          <option value="ALL">{field.all}</option>
          {field.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ))}
      {active && (
        <button
          type="button"
          onClick={() => onChange(EMPTY_TASK_FILTERS)}
          className="min-h-[44px] rounded-[8px] border px-3 text-[13px] font-semibold"
          style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
        >
          Reset filter
        </button>
      )}
    </div>
  );
}
