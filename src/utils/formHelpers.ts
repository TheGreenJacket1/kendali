import type {
  Activity,
  Member,
  ReviewStatus,
  Task,
  TaskCategory,
  TaskPhase,
  TaskPriority,
  TaskStatus,
} from '../types/domain';

export function maskPhoneID(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 14);
  if (digits.length <= 4) return digits;
  if (digits.length <= 8) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  if (digits.length <= 12) return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8, 12)}-${digits.slice(12)}`;
}

export function isValidEmailOptional(email: string): boolean {
  const clean = email.trim();
  if (!clean) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

export function findDuplicateTaskTitle(tasks: Task[], title: string, excludeId?: string): Task | undefined {
  const needle = title.trim().toLowerCase();
  if (!needle) return undefined;
  return tasks.find((t) => !t.deletedAt && t.id !== excludeId && t.title.trim().toLowerCase() === needle);
}

export function findDuplicateActivityName(activities: Activity[], name: string, excludeId?: string): Activity | undefined {
  const needle = name.trim().toLowerCase();
  if (!needle) return undefined;
  return activities.find((a) => !a.deletedAt && a.id !== excludeId && a.name.trim().toLowerCase() === needle);
}

export function findDuplicateMemberMessage(members: Member[], name: string, email: string, excludeId?: string): string {
  const n = name.trim().toLowerCase();
  const em = email.trim().toLowerCase();
  if (n && members.some((m) => !m.deletedAt && m.id !== excludeId && m.name.trim().toLowerCase() === n)) {
    return `Anggota bernama "${name.trim()}" sudah ada di organisasi ini.`;
  }
  if (em && members.some((m) => !m.deletedAt && m.id !== excludeId && m.email && m.email.trim().toLowerCase() === em)) {
    return `Email "${email.trim()}" sudah dipakai anggota lain.`;
  }
  return '';
}

export function csvCell(value: string | number | boolean | null | undefined): string {
  const raw = String(value ?? '');
  const text = /^[=+@\t\r]|^-(?!\d)/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function tasksToCsv(tasks: Task[], memberNameMap: Map<string, string>): string {
  const headers = ['Judul', 'Kategori', 'Fase', 'Prioritas', 'PIC', 'Mulai', 'Deadline', 'Status', 'Progres (%)', 'Status Review', 'Catatan Revisi'];
  const rows = tasks.map((t) => [
    t.title,
    t.category,
    t.phase,
    t.priority,
    memberNameMap.get(t.picId) ?? '',
    t.startDate,
    t.deadline,
    t.status,
    t.progress,
    t.reviewStatus,
    t.revisionNotes,
  ]);
  return '\uFEFF' + [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}

export function membersToCsv(members: Member[]): string {
  const headers = ['Nama', 'Peran/Divisi', 'Email', 'No. HP'];
  const rows = members.map((m) => [m.name, m.role, m.email, m.phone]);
  return '\uFEFF' + [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export interface ParsedBulkMember {
  name: string;
  role: string;
  email: string;
  phone: string;
}

export function parseBulkMemberLines(raw: string): ParsedBulkMember[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const delimiter = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
      const parts = line.split(delimiter).map((p) => p.trim());
      return {
        name: parts[0] ?? '',
        role: parts[1] || 'Anggota',
        email: parts[2] ?? '',
        phone: parts[3] ? maskPhoneID(parts[3]) : '',
      };
    })
    .filter((m) => m.name.length > 0);
}

export interface CsvTaskPreviewRow {
  rowNumber: number;
  title: string;
  category: TaskCategory;
  phase: TaskPhase;
  priority: TaskPriority;
  picName: string;
  picId: string;
  startDate: string;
  deadline: string;
  status: TaskStatus;
  progress: number;
  reviewStatus: ReviewStatus;
  revisionNotes: string;
  isDuplicate: boolean;
  error: string;
}

export interface CsvTaskImportResult {
  rows: CsvTaskPreviewRow[];
  validCount: number;
  duplicateCount: number;
  errorCount: number;
}

const VALID_CATEGORIES: TaskCategory[] = ['Desain', 'Publikasi', 'Dokumentasi', 'Administrasi', 'Lainnya'];
const VALID_PHASES: TaskPhase[] = ['Pra-acara', 'Hari-H', 'Pasca-acara'];
const VALID_PRIORITIES: TaskPriority[] = ['Rendah', 'Sedang', 'Tinggi', 'Mendesak'];
const VALID_STATUSES: TaskStatus[] = ['Belum dikerjakan', 'Dikerjakan', 'Revisi', 'Selesai'];
const VALID_REVIEWS: ReviewStatus[] = ['Belum diajukan', 'Menunggu review', 'Disetujui', 'Perlu revisi'];

function matchEnum<T extends string>(raw: string | undefined, list: T[], fallback: T): T {
  const clean = (raw ?? '').trim().toLowerCase();
  return list.find((v) => v.toLowerCase() === clean) ?? fallback;
}

function isIsoDate(val: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(val);
}

export function parseCsvRows(raw: string): string[][] {
  const text = raw.replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = firstLine.includes('\t') ? '\t' : firstLine.includes(';') ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

export function parseTasksCsvImport(
  raw: string,
  existingTasks: Task[],
  members: Member[],
  fallbackDate: string,
): CsvTaskImportResult {
  const grid = parseCsvRows(raw);
  if (grid.length === 0) {
    return { rows: [], validCount: 0, duplicateCount: 0, errorCount: 0 };
  }
  const firstLower = (grid[0][0] ?? '').toLowerCase();
  const startIdx = firstLower.includes('judul') || firstLower.includes('title') ? 1 : 0;
  const activeMembers = members.filter((m) => !m.deletedAt);
  const existingTitles = new Set(existingTasks.filter((t) => !t.deletedAt).map((t) => t.title.trim().toLowerCase()));
  const seenInCsv = new Set<string>();

  const rows: CsvTaskPreviewRow[] = [];
  for (let i = startIdx; i < grid.length; i += 1) {
    const cols = grid[i];
    const title = (cols[0] ?? '').trim();
    const category = matchEnum(cols[1], VALID_CATEGORIES, 'Administrasi');
    const phase = matchEnum(cols[2], VALID_PHASES, 'Pra-acara');
    const priority = matchEnum(cols[3], VALID_PRIORITIES, 'Sedang');
    const picName = (cols[4] ?? '').trim();
    const matchedMember = picName
      ? activeMembers.find((m) => m.name.trim().toLowerCase() === picName.toLowerCase())
      : activeMembers[0];
    const startRaw = (cols[5] ?? '').trim();
    const deadRaw = (cols[6] ?? '').trim();
    const startDate = startRaw || fallbackDate;
    const deadline = deadRaw || startDate;
    const status = matchEnum(cols[7], VALID_STATUSES, 'Belum dikerjakan');
    const rawProgress = Number((cols[8] ?? '').replace(/[^\d.-]/g, ''));
    const progress =
      status === 'Selesai'
        ? 100
        : status === 'Belum dikerjakan'
          ? 0
          : Number.isFinite(rawProgress)
            ? Math.max(0, Math.min(100, Math.round(rawProgress)))
            : 0;
    const reviewStatus = matchEnum(cols[9], VALID_REVIEWS, 'Belum diajukan');
    const revisionNotes = (cols[10] ?? '').trim();

    let error = '';
    if (!title) error = 'Judul wajib diisi.';
    else if (!isIsoDate(startDate) || !isIsoDate(deadline)) error = 'Format tanggal harus YYYY-MM-DD.';
    else if (deadline < startDate) error = 'Deadline lebih awal dari tanggal mulai.';
    else if ((status === 'Revisi' || reviewStatus === 'Perlu revisi') && !revisionNotes) error = 'Catatan revisi wajib diisi.';

    const titleKey = title.toLowerCase();
    const isDuplicate = Boolean(title) && (existingTitles.has(titleKey) || seenInCsv.has(titleKey));
    if (titleKey) seenInCsv.add(titleKey);

    rows.push({
      rowNumber: i + 1,
      title,
      category,
      phase,
      priority,
      picName: matchedMember?.name ?? picName,
      picId: matchedMember?.id ?? '',
      startDate,
      deadline,
      status,
      progress,
      reviewStatus,
      revisionNotes,
      isDuplicate,
      error,
    });
  }

  return {
    rows,
    validCount: rows.filter((r) => !r.error && !r.isDuplicate).length,
    duplicateCount: rows.filter((r) => !r.error && r.isDuplicate).length,
    errorCount: rows.filter((r) => Boolean(r.error)).length,
  };
}
