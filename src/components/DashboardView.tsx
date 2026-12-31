import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Activity, Member, Task, TaskStatus } from '../types/domain';
import { formatShortDateID, getDeadlineAlert, isActionableDeadline } from '../utils/deadline';
import { EmptyState } from './EmptyState';
import { RollingNumber, SpotlightTiltCard } from './MotionPrimitives';
import { DeadlineBadge, StatusBadge } from './StatusBadge';

interface DashboardViewProps {
  activity: Activity | null;
  tasks: Task[];
  members: Member[];
  onOpenTask: (task: Task) => void;
  onCreateTask: () => void;
  onGoTasks: (presetStatus?: 'ALL' | TaskStatus, presetUrgentOnly?: boolean) => void;
}

export function DashboardView({ activity, tasks, members, onOpenTask, onCreateTask, onGoTasks }: DashboardViewProps) {
  const activeTasks = tasks.filter((t) => !t.deletedAt && !t.isArchived);
  const doneCount = activeTasks.filter((t) => t.status === 'Selesai').length;
  const revisionCount = activeTasks.filter((t) => t.status === 'Revisi' || t.reviewStatus === 'Perlu revisi').length;
  const avgProgress = activeTasks.length ? Math.round(activeTasks.reduce((sum, t) => sum + t.progress, 0) / activeTasks.length) : 0;

  const urgentTasks = activeTasks
    .filter((t) => isActionableDeadline(getDeadlineAlert(t)))
    .sort((a, b) => a.deadline.localeCompare(b.deadline));

  const statusData = [
    { name: 'Belum dikerjakan', value: activeTasks.filter((t) => t.status === 'Belum dikerjakan').length, fill: '#71717A' },
    { name: 'Dikerjakan', value: activeTasks.filter((t) => t.status === 'Dikerjakan').length, fill: '#3B82F6' },
    { name: 'Revisi', value: activeTasks.filter((t) => t.status === 'Revisi').length, fill: '#F59E0B' },
    { name: 'Selesai', value: doneCount, fill: '#22C55E' },
  ];

  const memberMap = new Map(members.map((m) => [m.id, m.name]));
  const workloadMap = new Map<string, number>();
  activeTasks.forEach((t) => {
    const label = memberMap.get(t.picId) ?? 'Belum ditugaskan';
    workloadMap.set(label, (workloadMap.get(label) ?? 0) + 1);
  });
  const workloadData = Array.from(workloadMap.entries()).map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total);

  const animateChart = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  if (!activity) {
    return <EmptyState title="Belum ada kegiatan dipilih" description="Buat atau pilih kegiatan aktif agar ringkasan tugas tampil." actionLabel="Buat kegiatan" onAction={onCreateTask} />;
  }

  const kpis: { label: string; value: number; suffix?: string; onClick: () => void; accent?: string }[] = [
    { label: 'Total Tugas', value: activeTasks.length, onClick: () => onGoTasks('ALL', false) },
    { label: 'Rata-rata Progres', value: avgProgress, suffix: '%', onClick: () => onGoTasks('ALL', false) },
    { label: 'Perlu Revisi', value: revisionCount, onClick: () => onGoTasks('Revisi', false), accent: revisionCount > 0 ? 'var(--warning-fg)' : undefined },
    { label: 'Mendesak / Terlambat', value: urgentTasks.length, onClick: () => onGoTasks('ALL', true), accent: urgentTasks.length > 0 ? 'var(--danger-fg)' : undefined },
  ];

  return (
    <div className="space-y-6">
      <section aria-label="Ringkasan angka" className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
        {kpis.map((item, idx) => (
          <SpotlightTiltCard key={item.label} type="button" onClick={item.onClick} className="kendali-stagger-item min-w-[205px] flex-shrink-0 snap-start rounded-[12px] border p-5 text-left transition-colors hover:border-[var(--primary)] sm:min-w-0" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', animationDelay: `${idx * 55}ms` }}>
            <p className="text-[13px] font-semibold" style={{ color: 'var(--text-secondary)' }}>{item.label}</p>
            <p className="font-mono-num mt-2 text-3xl font-bold tracking-tight" style={{ color: item.accent ?? 'var(--text-primary)' }}>
              <RollingNumber value={item.value} suffix={item.suffix} />
            </p>
            <p className="mt-2 text-[12px] font-semibold" style={{ color: 'var(--text-secondary)' }}>Lihat daftar →</p>
          </SpotlightTiltCard>
        ))}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <SpotlightTiltCard disableTilt className="kendali-scroll-reveal rounded-[12px] border p-5" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
          <h2 className="font-display text-lg font-bold">Distribusi Status</h2>
          {activeTasks.length === 0 ? (
            <p className="py-12 text-center text-[15px]" style={{ color: 'var(--text-secondary)' }}>Belum ada tugas aktif.</p>
          ) : (
            <div className="mt-4 h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie isAnimationActive={animateChart} data={statusData.filter((d) => d.value > 0)} dataKey="value" nameKey="name" innerRadius={56} outerRadius={86} paddingAngle={3}>
                    {statusData.filter((d) => d.value > 0).map((entry) => <Cell key={entry.name} fill={entry.fill} />)}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: 'var(--bg-surface-elevated)', borderColor: 'var(--border-strong)', borderRadius: 8, color: 'var(--text-primary)', fontSize: 13 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-3 text-[13px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
            {statusData.map((s) => (
              <span key={s.name} className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.fill }} aria-hidden="true" />
                {s.name}: <span className="font-mono-num" style={{ color: 'var(--text-primary)' }}>{s.value}</span>
              </span>
            ))}
          </div>
        </SpotlightTiltCard>

        <SpotlightTiltCard disableTilt className="kendali-scroll-reveal rounded-[12px] border p-5" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
          <h2 className="font-display text-lg font-bold">Beban Tugas per Anggota</h2>
          {workloadData.length === 0 ? (
            <p className="py-12 text-center text-[15px]" style={{ color: 'var(--text-secondary)' }}>Belum ada pembagian tugas.</p>
          ) : (
            <div className="mt-4 h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={workloadData} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <XAxis type="number" allowDecimals={false} tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
                  <YAxis type="category" dataKey="name" width={116} tick={{ fill: 'var(--text-primary)', fontSize: 13, fontWeight: 600 }} />
                  <Tooltip contentStyle={{ backgroundColor: 'var(--bg-surface-elevated)', borderColor: 'var(--border-strong)', borderRadius: 8, color: 'var(--text-primary)', fontSize: 13 }} />
                  <Bar isAnimationActive={animateChart} dataKey="total" fill="var(--primary)" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SpotlightTiltCard>
      </div>

      <section className="space-y-3" aria-label="Tugas mendesak">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold">Perlu Perhatian Segera</h2>
          <button type="button" onClick={() => onGoTasks('ALL', true)} className="text-[13px] font-bold underline" style={{ color: 'var(--text-secondary)' }}>Lihat semua</button>
        </div>
        {urgentTasks.length === 0 ? (
          <div className="rounded-[12px] border p-6 text-center text-[15px] font-medium" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
            Tidak ada tugas mendesak atau terlambat saat ini.
          </div>
        ) : (
          <div className="space-y-3 pb-2">
            {urgentTasks.slice(0, 6).map((task, idx) => (
              <button key={task.id} type="button" onClick={() => onOpenTask(task)} className="stack-card-item kendali-scroll-reveal flex w-full flex-col gap-2.5 rounded-[12px] border p-4 text-left shadow-md transition-colors hover:border-[var(--primary)] sm:flex-row sm:items-center sm:justify-between" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', ['--stack-offset' as string]: `${idx * 10}px` }}>
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-bold">{task.title}</p>
                  <p className="mt-1 text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {memberMap.get(task.picId) ?? 'Tanpa PIC'} • Tenggat {formatShortDateID(task.deadline)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={task.status} />
                  <DeadlineBadge alert={getDeadlineAlert(task)} />
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
