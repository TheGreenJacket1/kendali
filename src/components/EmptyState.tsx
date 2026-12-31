interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <div
      className="flex flex-col items-center justify-center rounded-[10px] border border-dashed px-6 py-12 text-center"
      style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)' }}
    >
      <h3 className="font-display text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
        {title}
      </h3>
      <p className="mt-2 max-w-md text-sm" style={{ color: 'var(--text-secondary)' }}>
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 min-h-[44px] rounded-[6px] px-4 py-2 text-sm font-semibold transition-colors"
          style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
