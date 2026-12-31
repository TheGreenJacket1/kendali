import type { DeadlineAlert, Task } from '../types/domain';

const JAKARTA_TZ = 'Asia/Jakarta';

export function todayJakartaISO(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: JAKARTA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function diffDaysISO(fromISO: string, toISO: string): number {
  const [fy, fm, fd] = fromISO.split('-').map(Number);
  const [ty, tm, td] = toISO.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export function getDeadlineAlert(
  task: Pick<Task, 'deadline' | 'status' | 'isArchived' | 'deletedAt'>,
  referenceTodayISO: string = todayJakartaISO(),
): DeadlineAlert {
  if (task.status === 'Selesai') {
    return { level: 'done', label: 'Selesai', daysRemaining: 0 };
  }
  if (task.isArchived || task.deletedAt) {
    return { level: 'ok', label: 'Arsip', daysRemaining: 0 };
  }

  const days = diffDaysISO(referenceTodayISO, task.deadline);

  if (days < 0) {
    return {
      level: 'overdue',
      label: `TERLAMBAT ${Math.abs(days)}H`,
      daysRemaining: days,
    };
  }
  if (days === 0) {
    return { level: 'today', label: 'HARI INI', daysRemaining: 0 };
  }
  if (days <= 1) {
    return { level: 'h1', label: 'H-1', daysRemaining: days };
  }
  if (days <= 3) {
    return { level: 'h3', label: `H-${days}`, daysRemaining: days };
  }
  if (days <= 7) {
    return { level: 'h7', label: `H-${days}`, daysRemaining: days };
  }
  return { level: 'ok', label: `${days} hari lagi`, daysRemaining: days };
}

export function isActionableDeadline(alert: DeadlineAlert): boolean {
  return (
    alert.level === 'overdue' ||
    alert.level === 'today' ||
    alert.level === 'h1' ||
    alert.level === 'h3' ||
    alert.level === 'h7'
  );
}

export function formatShortDateID(iso: string): string {
  if (!iso) return '-';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}
