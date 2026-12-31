import type { DeadlineAlert, ReviewStatus, TaskPriority, TaskStatus } from '../types/domain';

type Tone = 'neutral' | 'danger' | 'warning' | 'success' | 'info';

function toneStyle(tone: Tone): React.CSSProperties {
  switch (tone) {
    case 'danger':
      return {
        color: 'var(--danger-fg)',
        backgroundColor: 'var(--danger-bg)',
        borderColor: 'var(--danger-border)',
      };
    case 'warning':
      return {
        color: 'var(--warning-fg)',
        backgroundColor: 'var(--warning-bg)',
        borderColor: 'var(--warning-border)',
      };
    case 'success':
      return {
        color: 'var(--success-fg)',
        backgroundColor: 'var(--success-bg)',
        borderColor: 'var(--success-border)',
      };
    case 'info':
      return {
        color: 'var(--info-fg)',
        backgroundColor: 'var(--info-bg)',
        borderColor: 'var(--info-border)',
      };
    default:
      return {
        color: 'var(--text-secondary)',
        backgroundColor: 'var(--bg-surface-elevated)',
        borderColor: 'var(--border-subtle)',
      };
  }
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  const tone: Tone =
    status === 'Selesai'
      ? 'success'
      : status === 'Revisi'
        ? 'danger'
        : status === 'Dikerjakan'
          ? 'info'
          : 'neutral';

  return (
    <span
      className="inline-flex items-center rounded-[4px] border px-2 py-0.5 text-xs font-medium whitespace-nowrap"
      style={toneStyle(tone)}
    >
      {status}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const tone: Tone =
    priority === 'Mendesak'
      ? 'danger'
      : priority === 'Tinggi'
        ? 'warning'
        : priority === 'Sedang'
          ? 'info'
          : 'neutral';

  return (
    <span
      className="inline-flex items-center rounded-[4px] border px-2 py-0.5 text-xs font-medium whitespace-nowrap"
      style={toneStyle(tone)}
    >
      {priority}
    </span>
  );
}

export function ReviewBadge({ status }: { status: ReviewStatus }) {
  const tone: Tone =
    status === 'Disetujui'
      ? 'success'
      : status === 'Perlu revisi'
        ? 'danger'
        : status === 'Menunggu review'
          ? 'warning'
          : 'neutral';

  return (
    <span
      className="inline-flex items-center rounded-[4px] border px-2 py-0.5 text-xs font-medium whitespace-nowrap"
      style={toneStyle(tone)}
    >
      {status}
    </span>
  );
}

export function DeadlineBadge({ alert }: { alert: DeadlineAlert }) {
  const tone: Tone =
    alert.level === 'overdue'
      ? 'danger'
      : alert.level === 'today' || alert.level === 'h1' || alert.level === 'h3'
        ? 'warning'
        : alert.level === 'h7'
          ? 'info'
          : alert.level === 'done'
            ? 'success'
            : 'neutral';

  return (
    <span
      className="font-mono-num inline-flex items-center rounded-[4px] border px-2 py-0.5 text-[11px] font-semibold tracking-tight whitespace-nowrap"
      style={toneStyle(tone)}
    >
      {alert.label}
    </span>
  );
}
