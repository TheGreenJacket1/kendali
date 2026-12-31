import { useEffect, useRef, useState } from 'react';
import { Building2, CheckSquare, Plus, RefreshCw, Search, X } from 'lucide-react';
import { useDialogFocus } from '../utils/useDialogFocus';

const SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function ScrambleText({ text, className }: { text: string; className?: string }) {
  const [display, setDisplay] = useState(text);

  useEffect(() => {
    if (prefersReducedMotion()) {
      setDisplay(text);
      return;
    }
    let frame = 0;
    const totalFrames = Math.min(18, Math.max(8, text.length));
    const id = window.setInterval(() => {
      frame += 1;
      const ratio = frame / totalFrames;
      const next = text
        .split('')
        .map((ch, idx) => {
          if (ch === ' ') return ' ';
          if (idx / Math.max(1, text.length) < ratio) return ch;
          return SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
        })
        .join('');
      setDisplay(next);
      if (frame >= totalFrames) {
        setDisplay(text);
        window.clearInterval(id);
      }
    }, 26);
    return () => window.clearInterval(id);
  }, [text]);

  return <span className={className}>{display}</span>;
}

export function RollingNumber({ value, suffix = '', className }: { value: number; suffix?: string; className?: string }) {
  const [shown, setShown] = useState(value);
  const prevRef = useRef(0);

  useEffect(() => {
    if (prefersReducedMotion()) {
      setShown(value);
      prevRef.current = value;
      return;
    }
    const start = prevRef.current;
    const diff = value - start;
    const duration = 480;
    const startTime = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setShown(Math.round(start + diff * eased));
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        prevRef.current = value;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return <span className={className}>{shown}{suffix}</span>;
}

interface SpotlightTiltCardProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  onClick?: () => void;
  type?: 'button' | 'div';
  disableTilt?: boolean;
}

export function SpotlightTiltCard({ children, className = '', style, onClick, type = 'div', disableTilt = false }: SpotlightTiltCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const pointerRef = useRef<{ x: number; y: number; t: number; timer: number | null }>({ x: 0, y: 0, t: 0, timer: null });

  function resetTilt(el: HTMLDivElement) {
    el.style.transform = '';
    if (pointerRef.current.timer !== null) {
      window.clearTimeout(pointerRef.current.timer);
      pointerRef.current.timer = null;
    }
  }

  function handleMove(e: React.PointerEvent<HTMLElement>) {
    if (prefersReducedMotion() || e.pointerType !== 'mouse') return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    el.style.setProperty('--spot-x', `${x}px`);
    el.style.setProperty('--spot-y', `${y}px`);
    if (!disableTilt) {
      const now = performance.now();
      const prev = pointerRef.current;
      const dt = prev.t > 0 ? Math.max(8, now - prev.t) : 16;
      const vx = prev.t > 0 ? (e.clientX - prev.x) / dt : 0;
      const vy = prev.t > 0 ? (e.clientY - prev.y) / dt : 0;
      prev.x = e.clientX;
      prev.y = e.clientY;
      prev.t = now;
      const clamp = (v: number, lim: number) => Math.max(-lim, Math.min(lim, v));
      const rx = clamp(-vy * 4.5, 7);
      const ry = clamp(vx * 4.5, 7);
      el.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      if (prev.timer !== null) window.clearTimeout(prev.timer);
      prev.timer = window.setTimeout(() => {
        if (ref.current) resetTilt(ref.current);
      }, 140);
    }
  }

  function handleLeave() {
    const el = ref.current;
    if (!el) return;
    pointerRef.current.t = 0;
    resetTilt(el);
    el.style.setProperty('--spot-x', '-999px');
    el.style.setProperty('--spot-y', '-999px');
  }

  if (type === 'button') {
    return (
      <button ref={ref as unknown as React.RefObject<HTMLButtonElement>} type="button" onClick={onClick} onPointerMove={handleMove} onPointerLeave={handleLeave} className={`spotlight-card tilt-card ${className}`} style={style}>
        {children}
      </button>
    );
  }

  return (
    <div ref={ref} onClick={onClick} onPointerMove={handleMove} onPointerLeave={handleLeave} className={`spotlight-card tilt-card ${className}`} style={style}>
      {children}
    </div>
  );
}

export function SkeletonDashboard() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Memuat data">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton-shimmer h-28 rounded-[12px] border" style={{ borderColor: 'var(--border-subtle)' }} />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="skeleton-shimmer h-72 rounded-[12px] border" style={{ borderColor: 'var(--border-subtle)' }} />
        <div className="skeleton-shimmer h-72 rounded-[12px] border" style={{ borderColor: 'var(--border-subtle)' }} />
      </div>
      <div className="skeleton-shimmer h-44 rounded-[12px] border" style={{ borderColor: 'var(--border-subtle)' }} />
    </div>
  );
}
interface SwipeableToastProps {
  label: string;
  hint?: string;
  variant?: 'default' | 'error';
  actionLabel?: string;
  onAction?: () => void;
  onDismiss: () => void;
}

export function SwipeableToast({ label, hint, variant = 'default', actionLabel, onAction, onDismiss }: SwipeableToastProps) {
  const [exiting, setExiting] = useState(false);
  const [offsetX, setOffsetX] = useState(0);
  const startXRef = useRef<number | null>(null);

  function closeWithExit() {
    setExiting(true);
    window.setTimeout(onDismiss, prefersReducedMotion() ? 0 : 700);
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    startXRef.current = e.clientX;
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (startXRef.current === null) return;
    setOffsetX(e.clientX - startXRef.current);
  }

  function handlePointerUp() {
    if (Math.abs(offsetX) > 72) closeWithExit();
    else setOffsetX(0);
    startXRef.current = null;
  }

  const isError = variant === 'error';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`fixed bottom-20 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 touch-pan-y items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-sm font-medium lg:bottom-6 ${exiting ? 'kendali-toast-exit' : 'kendali-spring-in'}`}
      style={{
        backgroundColor: isError ? 'var(--danger-bg)' : 'var(--bg-surface-elevated)',
        borderColor: isError ? 'var(--danger-border)' : 'var(--border-strong)',
        color: isError ? 'var(--danger-fg)' : 'var(--text-primary)',
        boxShadow: 'var(--shadow-popover)',
        transform: `translate(calc(-50% + ${offsetX}px), 0)`,
        transition: startXRef.current === null ? 'transform 620ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 540ms ease' : 'none',
      }}
    >
      <div className="min-w-0">
        <p className="text-[14px] font-bold leading-snug">{label}</p>
        {hint && <p className="mt-0.5 text-[13px] leading-relaxed opacity-95">{hint}</p>}
      </div>
      <div className="flex flex-shrink-0 items-center gap-1.5">
        {actionLabel && onAction && (
          <button type="button" onClick={() => { onAction(); closeWithExit(); }} className="min-h-[36px] rounded-[6px] px-3 text-[12px] font-bold" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}>
            {actionLabel}
          </button>
        )}
        <button type="button" onClick={closeWithExit} aria-label="Tutup notifikasi" className="flex h-8 w-8 items-center justify-center rounded-[6px] hover:opacity-80">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

interface BottomSheetProps {
  isOpen: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

export function BottomSheet({ isOpen, title, onClose, children }: BottomSheetProps) {
  const [rendered, setRendered] = useState(isOpen);
  const [closing, setClosing] = useState(false);
  const [dragY, setDragY] = useState(0);
  const startYRef = useRef<number | null>(null);

  useEffect(() => {
    if (isOpen) {
      setRendered(true); setClosing(false); setDragY(0);
    } else if (rendered) {
      setClosing(true);
      const t = window.setTimeout(() => { setRendered(false); setClosing(false); }, prefersReducedMotion() ? 0 : 680);
      return () => window.clearTimeout(t);
    }
  }, [isOpen, rendered]);

  const dialogRef = useDialogFocus(rendered);

  if (!rendered) return null;

  return (
    <div className={`fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-[2px] lg:hidden ${closing ? 'kendali-fade-out' : 'kendali-fade-in'}`} onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`safe-bottom-pad w-full rounded-t-[20px] border-t px-4 pb-5 pt-2.5 ${closing ? 'kendali-sheet-exit' : 'kendali-sheet-enter'}`}
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', transform: dragY > 0 ? `translateY(${dragY}px)` : undefined }}
      >
        <div
          onPointerDown={(e) => { startYRef.current = e.clientY; }}
          onPointerMove={(e) => { if (startYRef.current !== null) setDragY(Math.max(0, e.clientY - startYRef.current)); }}
          onPointerUp={() => { if (dragY > 88) onClose(); else setDragY(0); startYRef.current = null; }}
          onPointerCancel={() => { setDragY(0); startYRef.current = null; }}
          className="mx-auto mb-3 flex w-full cursor-grab flex-col items-center py-1 touch-none"
        >
          <span className="h-1.5 w-12 rounded-full" style={{ backgroundColor: 'var(--border-strong)' }} />
        </div>
        <div className="mb-3 flex items-center justify-between">
          <p className="font-display text-base font-bold">{title}</p>
          <button type="button" onClick={onClose} aria-label="Tutup panel" className="flex h-9 w-9 items-center justify-center rounded-[8px] border" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

interface FloatingActionMenuProps {
  onCreateTask: () => void;
  onCreateOrg: () => void;
  onRefresh: () => void;
  onSearch: () => void;
  refreshing?: boolean;
}

export function FloatingActionMenu({ onCreateTask, onCreateOrg, onRefresh, onSearch, refreshing = false }: FloatingActionMenuProps) {
  const [open, setOpen] = useState(false);

  const actions = [
    { label: 'Tambah Tugas', icon: CheckSquare, onClick: onCreateTask },
    { label: 'Tambah Organisasi', icon: Building2, onClick: onCreateOrg },
    { label: 'Cari Cepat', icon: Search, onClick: onSearch },
    { label: 'Segarkan Data', icon: RefreshCw, onClick: onRefresh, spin: refreshing },
  ];

  return (
    <div className="fixed bottom-20 right-4 z-30 flex flex-col items-end gap-2 lg:bottom-6 lg:right-6">
      {open && (
        <div className="flex flex-col items-end gap-2">
          {actions.map(({ label, icon: Icon, onClick, spin }, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => { setOpen(false); onClick(); }}
              className="kendali-stagger-item flex min-h-[42px] items-center gap-2.5 rounded-full border px-4 text-[13px] font-bold shadow-lg transition-transform hover:scale-[1.03]"
              style={{ backgroundColor: 'var(--bg-surface-elevated)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)', animationDelay: `${idx * 45}ms` }}
            >
              <span>{label}</span>
              <Icon className={`h-4 w-4 ${spin ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? 'Tutup menu cepat' : 'Buka menu aksi cepat'}
        className="flex items-center justify-center rounded-full border shadow-xl transition-transform duration-700"
        style={{ height: '52px', width: '52px', backgroundColor: 'var(--primary)', color: 'var(--primary-fg)', borderColor: 'var(--border-strong)', transform: open ? 'rotate(45deg) scale(1.06)' : 'rotate(0deg) scale(1)', transitionTimingFunction: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }}
      >
        <Plus className="h-6 w-6" aria-hidden="true" />
      </button>
    </div>
  );
}

interface PullToRefreshProps {
  onRefresh: () => Promise<void> | void;
  children: React.ReactNode;
}

export function PullToRefresh({ onRefresh, children }: PullToRefreshProps) {
  const [pullY, setPullY] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startYRef = useRef<number | null>(null);

  return (
    <div
      onTouchStart={(e) => { if (window.scrollY <= 2) startYRef.current = e.touches[0].clientY; }}
      onTouchMove={(e) => {
        if (startYRef.current === null || refreshing) return;
        const dy = e.touches[0].clientY - startYRef.current;
        if (dy > 0 && window.scrollY <= 2) setPullY(Math.min(82, dy * 0.48));
      }}
      onTouchEnd={async () => {
        if (pullY >= 56 && !refreshing) {
          setRefreshing(true); setPullY(44);
          try { await onRefresh(); } finally { window.setTimeout(() => { setRefreshing(false); setPullY(0); }, 350); }
        } else { setPullY(0); }
        startYRef.current = null;
      }}
    >
      {(pullY > 6 || refreshing) && (
        <div className="flex items-center justify-center overflow-hidden text-[13px] font-semibold" style={{ height: `${pullY}px`, color: 'var(--text-secondary)', transition: startYRef.current === null ? 'height 650ms ease' : 'none' }}>
          <RefreshCw className={`mr-2 h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{refreshing ? 'Menyegarkan data...' : pullY >= 56 ? 'Lepas untuk segarkan' : 'Tarik ke bawah untuk segarkan'}</span>
        </div>
      )}
      {children}
    </div>
  );
}

interface HoldToConfirmButtonProps {
  label: string;
  holdingLabel?: string;
  durationMs?: number;
  disabled?: boolean;
  onConfirm: () => void;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}

export function HoldToConfirmButton({
  label,
  holdingLabel = 'Tahan...',
  durationMs = 1400,
  disabled = false,
  onConfirm,
  className = '',
  style,
  children,
}: HoldToConfirmButtonProps) {
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<number | null>(null);

  function cancelHold() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setHolding(false);
  }

  function startHold() {
    if (disabled || holding) return;
    setHolding(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setHolding(false);
      onConfirm();
    }, durationMs);
  }

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) startHold();
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') cancelHold();
      }}
      title={`Tahan ${Math.round(durationMs / 100) / 10} detik untuk konfirmasi`}
      className={`kendali-btn-smooth relative overflow-hidden select-none ${className}`}
      style={style}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 bg-current opacity-20"
        style={{
          width: holding ? '100%' : '0%',
          transition: holding ? `width ${durationMs}ms linear` : 'width 260ms ease',
        }}
      />
      <span className="relative z-10 inline-flex items-center gap-1.5">
        {children}
        <span>{holding ? holdingLabel : label}</span>
      </span>
    </button>
  );
}
