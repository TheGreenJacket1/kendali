import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2, CalendarRange, CheckSquare, ChevronDown, Command, History, LayoutDashboard,
  Menu, Moon, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings, Share2, Sun, Trash2, Users, X,
} from 'lucide-react';
import { AccessPanel } from './components/AccessPanel';
import { ActivitiesView } from './components/ActivitiesView';
import { NewPasswordScreen } from './components/NewPasswordScreen';
import { AuthGate } from './components/AuthGate';
import { AmbientBackground } from './components/AmbientBackground';
import { BrandLogo } from './components/BrandLogo';
import { CommandPalette } from './components/CommandPalette';
import { DashboardView } from './components/DashboardView';
import { HistoryView } from './components/HistoryView';
import { MembersView } from './components/MembersView';
import {
  BottomSheet, FloatingActionMenu, PullToRefresh, ScrambleText, SkeletonDashboard, SwipeableToast,
} from './components/MotionPrimitives';
import { AddOrgModal, OrgSwitcher } from './components/OrgSwitcherModal';
import { SettingsView } from './components/SettingsView';
import { ShareModal } from './components/ShareModal';
import { SharedActivityView } from './components/SharedActivityView';
import { TaskModal } from './components/TaskModal';
import { TasksView } from './components/TasksView';
import { TrashView } from './components/TrashView';
import {
  deleteOrganizationRemote, fetchUserOrgRoles, fetchWorkspaceFromSupabase, insertLogRemote, insertOrganizationRemote,
  purgeActivityRemote, purgeMemberRemote, purgeTaskRemote,
  syncActivityMembersRemote, upsertActivityRemote, upsertMemberRemote, upsertTaskRemote,
} from './services/repository';
import {
  clearDemoWorkspace, exportWorkspaceJSON, loadDemoWorkspace, loadSupabaseConfig,
  loadThemeMode, parseWorkspaceJSON, saveDemoWorkspace, saveSupabaseConfig, saveThemeMode,
  type SupabaseConfig,
} from './services/storage';
import { getSupabaseClient } from './services/supabase';
import type { Activity, AppTab, Member, Organization, OrgRole, Task, TaskStatus, ThemeMode, WorkspaceData } from './types/domain';
import { getDeadlineAlert, isActionableDeadline } from './utils/deadline';
import { suggestOrgCode, validateOrgFields } from './utils/errors';
import type { CsvTaskPreviewRow } from './utils/formHelpers';
import { animateViewTransition } from './utils/motion';
import { canManageWork, resolveCurrentRole } from './utils/permissions';
import { revertById } from './utils/rollback';

interface NavItem {
  id: AppTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_GROUPS: { key: 'kerja' | 'kelola' | 'sistem'; label: string; items: NavItem[] }[] = [
  { key: 'kerja', label: 'Kerja', items: [{ id: 'dashboard', label: 'Ringkasan', icon: LayoutDashboard }, { id: 'tasks', label: 'Tugas', icon: CheckSquare }] },
  { key: 'kelola', label: 'Kelola', items: [{ id: 'activities', label: 'Kegiatan', icon: CalendarRange }, { id: 'members', label: 'Anggota', icon: Users }] },
  { key: 'sistem', label: 'Sistem', items: [{ id: 'history', label: 'Riwayat', icon: History }, { id: 'trash', label: 'Sampah', icon: Trash2 }, { id: 'settings', label: 'Pengaturan', icon: Settings }] },
];

const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

// Dibaca sebelum klien Supabase dibuat, karena klien menghapus hash setelah memprosesnya.
const AUTH_HASH = new URLSearchParams(window.location.hash.slice(1));
const LINK_ERROR = AUTH_HASH.get('error_code') ? 'Tautan email tidak valid atau sudah kedaluwarsa. Minta tautan baru.' : '';

export default function App() {
  const [recovery, setRecovery] = useState(() => AUTH_HASH.get('type') === 'recovery' || Boolean(LINK_ERROR));
  const viewRef = useRef<HTMLDivElement>(null);
  const syncQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const [theme, setTheme] = useState<ThemeMode>(() => loadThemeMode());
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig>(() => loadSupabaseConfig());
  const [sessionMode, setSessionMode] = useState<'gate' | 'demo' | 'auth'>('gate');
  const [checkingSession, setCheckingSession] = useState(true);
  const [remoteLoading, setRemoteLoading] = useState(false);
  const [userEmail, setUserEmail] = useState('');
  const [orgRoles, setOrgRoles] = useState<Record<string, OrgRole>>({});
  const [syncError, setSyncError] = useState('');
  const [workspace, setWorkspace] = useState<WorkspaceData>(() => loadDemoWorkspace());
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [taskPresetStatus, setTaskPresetStatus] = useState<'ALL' | TaskStatus>('ALL');
  const [taskPresetUrgent, setTaskPresetUrgent] = useState(false);
  const [activeOrgId, setActiveOrgId] = useState<string>(() => workspace.organizations[0]?.id ?? '');
  const [activeActivityId, setActiveActivityId] = useState<string>(() => workspace.activities.find((a) => !a.deletedAt && !a.isArchived)?.id ?? '');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ kerja: true, kelola: true, sistem: true });
  const [newOrgName, setNewOrgName] = useState('');
  const [firstOrgError, setFirstOrgError] = useState('');
  const [addOrgOpen, setAddOrgOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareToken] = useState<string>(() => new URLSearchParams(window.location.search).get('share')?.trim() ?? '');
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [toast, setToast] = useState<{ label: string; hint?: string; variant?: 'default' | 'error'; actionLabel?: string; onAction?: () => void } | null>(null);

  const showToast = useCallback((next: { label: string; hint?: string; variant?: 'default' | 'error'; actionLabel?: string; onAction?: () => void }) => {
    setToast(next);
    window.setTimeout(() => { setToast((curr) => (curr?.label === next.label ? null : curr)); }, 8000);
  }, []);

  const loadRemoteWorkspace = useCallback(async (cfg: SupabaseConfig, userId?: string) => {
    const client = getSupabaseClient(cfg);
    if (!client) return;
    setSyncError('');
    setRemoteLoading(true);
    try {
      const resolvedUserId = userId ?? (await client.auth.getUser()).data.user?.id ?? '';
      const claim = await client.rpc('claim_org_invites');
      if (claim.error) console.warn('claim_org_invites:', claim.error.message);
      const [remote, roles] = await Promise.all([
        fetchWorkspaceFromSupabase(client),
        resolvedUserId ? fetchUserOrgRoles(client, resolvedUserId) : Promise.resolve({}),
      ]);
      setWorkspace(remote);
      setOrgRoles(roles);
      setActiveOrgId((curr) => (remote.organizations.some((o) => o.id === curr) ? curr : remote.organizations[0]?.id ?? ''));
      setActiveActivityId((curr) => (remote.activities.some((a) => a.id === curr && !a.deletedAt && !a.isArchived) ? curr : remote.activities.find((a) => !a.deletedAt && !a.isArchived)?.id ?? ''));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Koneksi ke Supabase terputus.';
      setSyncError(`Gagal memuat data: ${msg}`);
      showToast({ label: 'Gagal memuat data', hint: 'Periksa koneksi internet atau konfigurasi Supabase di Pengaturan.', variant: 'error' });
    } finally {
      setRemoteLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    async function restoreSession() {
      const client = getSupabaseClient(supabaseConfig);
      if (!client) { if (active) setCheckingSession(false); return; }
      try {
        const { data } = await client.auth.getSession();
        if (active && data.session?.user) {
          setUserEmail(data.session.user.email ?? '');
          setSessionMode('auth');
          await loadRemoteWorkspace(supabaseConfig, data.session.user.id);
        }
      } finally { if (active) setCheckingSession(false); }
    }
    restoreSession();
    return () => { active = false; };
  }, [supabaseConfig, loadRemoteWorkspace]);

  useEffect(() => {
    const client = getSupabaseClient(supabaseConfig);
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((event) => { if (event === 'PASSWORD_RECOVERY') setRecovery(true); });
    return () => data.subscription.unsubscribe();
  }, [supabaseConfig]);

  useEffect(() => { document.documentElement.setAttribute('data-theme', theme); saveThemeMode(theme); }, [theme]);
  useEffect(() => { if (sessionMode === 'demo') saveDemoWorkspace(workspace); }, [workspace, sessionMode]);
  useEffect(() => { if (sessionMode !== 'gate') animateViewTransition(viewRef.current); }, [activeTab, sessionMode]);

  useEffect(() => {
    if (sessionMode === 'gate') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setCmdOpen((v) => !v); }
      if (e.key === 'Escape') { setMobileMoreOpen(false); setAddOrgOpen(false); }
      if (e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement || (e.target instanceof HTMLElement && e.target.isContentEditable))) {
        e.preventDefault();
        if (activeActivityId) { setEditingTask(null); setTaskModalOpen(true); } else setActiveTab('activities');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sessionMode, activeActivityId]);

  const syncRemote = useCallback((
    fn: (client: NonNullable<ReturnType<typeof getSupabaseClient>>) => Promise<void>,
    onRollback?: () => void,
  ): Promise<boolean> => {
    if (sessionMode !== 'auth') return Promise.resolve(true);
    const run = syncQueueRef.current.then(async () => {
      const client = getSupabaseClient(supabaseConfig);
      try {
        if (!client) throw new Error('Konfigurasi Supabase tidak tersedia.');
        await fn(client);
        return true;
      } catch (err) {
        onRollback?.();
        const msg = err instanceof Error ? err.message : 'Gagal menyimpan perubahan ke server.';
        setSyncError(`Sinkronisasi gagal: ${msg}`);
        showToast({ label: 'Perubahan belum tersimpan ke server', hint: onRollback ? 'Perubahan dikembalikan ke kondisi sebelumnya.' : 'Cek koneksi internet Anda lalu muat ulang.', variant: 'error' });
        return false;
      }
    });
    syncQueueRef.current = run;
    return run;
  }, [sessionMode, supabaseConfig, showToast]);
  const currentRole = useMemo(() => resolveCurrentRole(sessionMode, activeOrgId, orgRoles), [sessionMode, activeOrgId, orgRoles]);
  const canManage = useMemo(() => canManageWork(currentRole), [currentRole]);
  const orgActivities = useMemo(() => workspace.activities.filter((a) => a.organizationId === activeOrgId), [workspace.activities, activeOrgId]);
  const selectableActivities = useMemo(() => orgActivities.filter((a) => !a.deletedAt && !a.isArchived), [orgActivities]);
  const currentActivity = useMemo(() => selectableActivities.find((a) => a.id === activeActivityId) ?? selectableActivities[0] ?? null, [selectableActivities, activeActivityId]);
  const orgMembers = useMemo(() => workspace.members.filter((m) => m.organizationId === activeOrgId), [workspace.members, activeOrgId]);
  const currentActivityTasks = useMemo(() => workspace.tasks.filter((t) => t.activityId === currentActivity?.id), [workspace.tasks, currentActivity]);
  const urgentCount = useMemo(() => currentActivityTasks.filter((t) => !t.deletedAt && !t.isArchived && isActionableDeadline(getDeadlineAlert(t))).length, [currentActivityTasks]);
  const taskCountByActivity = useMemo(() => {
    const map: Record<string, number> = {};
    workspace.tasks.forEach((t) => { if (!t.deletedAt && !t.isArchived) map[t.activityId] = (map[t.activityId] ?? 0) + 1; });
    return map;
  }, [workspace.tasks]);

  function rollbackFor(key: 'organizations' | 'activities' | 'members' | 'tasks', ids: string[]) {
    const before: { id: string }[] = workspace[key];
    return () => setWorkspace((prev) => ({ ...prev, [key]: revertById<{ id: string }>(prev[key], before, ids) }));
  }

  function addLog(action: string, details: string, taskId: string | null = null) {
    const actorName = sessionMode === 'demo' ? '[DEMO] Pengguna Lokal' : userEmail || 'Pengguna';
    const logEntry = { id: crypto.randomUUID(), organizationId: activeOrgId, activityId: currentActivity?.id ?? null, taskId, actorName, action, details, isArchived: false, deletedAt: null, createdAt: new Date().toISOString() };
    setWorkspace((prev) => ({ ...prev, logs: [logEntry, ...prev.logs] }));
    void syncRemote((client) => insertLogRemote(client, logEntry));
  }

  function handleCreateOrganization(org: Organization) {
    setWorkspace((prev) => ({ ...prev, organizations: [org, ...prev.organizations] }));
    if (sessionMode === 'auth') {
      setOrgRoles((prev) => ({ ...prev, [org.id]: 'Admin' }));
    }
    setActiveOrgId(org.id);
    setActiveActivityId('');
    setActiveTab('members');
    void syncRemote((client) => insertOrganizationRemote(client, org), () => {
      setWorkspace((prev) => ({ ...prev, organizations: prev.organizations.filter((o) => o.id !== org.id) }));
      setActiveOrgId(activeOrgId);
      setActiveActivityId(activeActivityId);
    });
    showToast({ label: `Organisasi "${org.name}" dibuat`, hint: 'Lanjut tambahkan anggota tim atau PIC terlebih dahulu di halaman Anggota.' });
  }

  function openNewTask() {
    if (!currentActivity) { setActiveTab('activities'); return; }
    setEditingTask(null);
    setTaskModalOpen(true);
  }

  function handleDeleteOrganization(org: Organization) {
    const prevSnapshot = workspace;
    const prevRoles = orgRoles;
    const nextOrgs = workspace.organizations.filter((o) => o.id !== org.id);
    const nextActivities = workspace.activities.filter((a) => a.organizationId !== org.id);
    const nextMembers = workspace.members.filter((m) => m.organizationId !== org.id);
    const nextTasks = workspace.tasks.filter((t) => t.organizationId !== org.id);
    const nextLogs = workspace.logs.filter((l) => l.organizationId !== org.id);
    const nextOrgId = activeOrgId === org.id ? (nextOrgs[0]?.id ?? '') : activeOrgId;
    const nextActId = activeOrgId === org.id
      ? (nextActivities.find((a) => a.organizationId === nextOrgId && !a.deletedAt && !a.isArchived)?.id ?? '')
      : activeActivityId;
    setWorkspace({ ...prevSnapshot, organizations: nextOrgs, activities: nextActivities, members: nextMembers, tasks: nextTasks, logs: nextLogs });
    setOrgRoles((prev) => {
      const copy = { ...prev };
      delete copy[org.id];
      return copy;
    });
    setActiveOrgId(nextOrgId);
    setActiveActivityId(nextActId);
    void syncRemote(
      (client) => deleteOrganizationRemote(client, org.id),
      () => {
        setWorkspace(prevSnapshot);
        setOrgRoles(prevRoles);
        setActiveOrgId(activeOrgId);
        setActiveActivityId(activeActivityId);
      },
    );
    showToast({ label: `Organisasi "${org.name}" dihapus.` });
  }

  function handleCreateFirstOrg(e: React.FormEvent) {
    e.preventDefault();
    const code = suggestOrgCode(newOrgName);
    const errs = validateOrgFields(newOrgName, code);
    if (errs.name) { setFirstOrgError(errs.name); return; }
    setFirstOrgError('');
    handleCreateOrganization({ id: crypto.randomUUID(), name: newOrgName.trim(), code, description: '', createdAt: new Date().toISOString() });
    setNewOrgName('');
  }

  function handleSaveTask(task: Task, keepOpen: boolean) {
    const exists = workspace.tasks.some((t) => t.id === task.id);
    setWorkspace((prev) => ({ ...prev, tasks: exists ? prev.tasks.map((t) => (t.id === task.id ? task : t)) : [task, ...prev.tasks] }));
    void syncRemote((client) => upsertTaskRemote(client, task), rollbackFor('tasks', [task.id]));
    addLog(exists ? 'Ubah tugas' : 'Buat tugas', `${task.title} (${task.status}, ${task.progress}%)`, task.id);
    if (!keepOpen) { setTaskModalOpen(false); setEditingTask(null); }
  }

  function handleQuickComplete(task: Task) {
    const prevSnapshot = { ...task };
    handleSaveTask({ ...task, status: 'Selesai', progress: 100, completedAt: new Date().toISOString(), updatedAt: new Date().toISOString() }, false);
    showToast({
      label: `"${task.title}" selesai.`,
      actionLabel: 'Urungkan',
      onAction: () => {
        setWorkspace((prev) => ({ ...prev, tasks: prev.tasks.map((t) => (t.id === prevSnapshot.id ? prevSnapshot : t)) }));
        void syncRemote((client) => upsertTaskRemote(client, prevSnapshot), () => setWorkspace((prev) => ({ ...prev, tasks: prev.tasks.map((t) => (t.id === task.id ? { ...t, status: 'Selesai', progress: 100 } : t)) })));
      },
    });
  }

  function handleTrashTasks(ids: string[]) {
    const now = new Date().toISOString();
    const idSet = new Set(ids);
    const affected = workspace.tasks.filter((t) => idSet.has(t.id)).map((t) => ({ ...t, deletedAt: now }));
    setWorkspace((prev) => ({ ...prev, tasks: prev.tasks.map((t) => (idSet.has(t.id) ? { ...t, deletedAt: now } : t)) }));
    affected.forEach((t) => { void syncRemote((client) => upsertTaskRemote(client, t), rollbackFor('tasks', [t.id])); });
    addLog('Hapus sementara tugas', `${ids.length} tugas dipindahkan ke Sampah.`);
    showToast({
      label: `${ids.length} tugas dihapus.`,
      actionLabel: 'Urungkan',
      onAction: () => {
        setWorkspace((prev) => ({ ...prev, tasks: prev.tasks.map((t) => (idSet.has(t.id) ? { ...t, deletedAt: null } : t)) }));
        affected.forEach((t) => { void syncRemote((client) => upsertTaskRemote(client, { ...t, deletedAt: null })); });
      },
    });
  }

  function handleBulkUpdateTasks(ids: string[], patch: Partial<Pick<Task, 'status' | 'priority' | 'picId' | 'progress'>>) {
    const now = new Date().toISOString();
    const idSet = new Set(ids);
    const prevSnapshot = workspace.tasks.filter((t) => idSet.has(t.id)).map((t) => ({ ...t }));
    const updatedTasks = prevSnapshot.map((t) => {
      const merged = { ...t, ...patch, updatedAt: now };
      if (patch.status === 'Selesai') merged.completedAt = t.completedAt ?? now;
      else if (patch.status) merged.completedAt = null;
      return merged;
    });
    const updatedMap = new Map(updatedTasks.map((t) => [t.id, t]));
    setWorkspace((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => updatedMap.get(t.id) ?? t),
    }));
    updatedTasks.forEach((t) => { void syncRemote((client) => upsertTaskRemote(client, t), rollbackFor('tasks', [t.id])); });
    addLog('Ubah massal tugas', `${ids.length} tugas diperbarui.`);
    showToast({
      label: `${ids.length} tugas diperbarui.`,
      actionLabel: 'Urungkan',
      onAction: () => {
        const prevMap = new Map(prevSnapshot.map((t) => [t.id, t]));
        setWorkspace((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => prevMap.get(t.id) ?? t),
        }));
        prevSnapshot.forEach((t) => { void syncRemote((client) => upsertTaskRemote(client, t)); });
      },
    });
  }

  function handleImportTasksCsv(rows: CsvTaskPreviewRow[]) {
    if (!currentActivity || !activeOrgId || rows.length === 0) return;
    const now = new Date().toISOString();
    const created: Task[] = rows.map((r, idx) => ({
      id: crypto.randomUUID(),
      organizationId: activeOrgId,
      activityId: currentActivity.id,
      title: r.title,
      description: '',
      category: r.category,
      phase: r.phase,
      priority: r.priority,
      picId: r.picId,
      startDate: r.startDate,
      deadline: r.deadline,
      status: r.status,
      progress: r.progress,
      reviewStatus: r.reviewStatus,
      revisionNotes: r.revisionNotes,
      referenceLinks: [],
      resultLinks: [],
      sortOrder: 900 + idx,
      completedAt: r.status === 'Selesai' ? now : null,
      isArchived: false,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    }));
    const undo = rollbackFor('tasks', created.map((t) => t.id));
    setWorkspace((prev) => ({ ...prev, tasks: [...created, ...prev.tasks] }));
    void syncRemote(async (client) => {
      for (const t of created) await upsertTaskRemote(client, t);
    }, undo);
    addLog('Impor CSV tugas', `${created.length} tugas diimpor ke "${currentActivity.name}".`);
    showToast({ label: `${created.length} tugas berhasil diimpor dari CSV.` });
  }

  function handleSaveActivity(activity: Activity) {
    const exists = workspace.activities.some((a) => a.id === activity.id);
    setWorkspace((prev) => ({
      ...prev,
      activities: exists
        ? prev.activities.map((a) => (a.id === activity.id ? activity : a))
        : [activity, ...prev.activities],
    }));
    if (!exists) setActiveActivityId(activity.id);
    void syncRemote((client) => upsertActivityRemote(client, activity), rollbackFor('activities', [activity.id]));
    addLog(exists ? 'Ubah kegiatan' : 'Tambah kegiatan', activity.name);
    showToast({ label: exists ? `Kegiatan "${activity.name}" diperbarui.` : `Kegiatan "${activity.name}" ditambahkan.` });
  }

  function handleToggleArchiveActivity(activity: Activity) {
    const next = { ...activity, isArchived: !activity.isArchived };
    setWorkspace((prev) => ({ ...prev, activities: prev.activities.map((a) => (a.id === activity.id ? next : a)) }));
    void syncRemote((client) => upsertActivityRemote(client, next), rollbackFor('activities', [activity.id]));
    addLog(activity.isArchived ? 'Buka arsip' : 'Arsipkan', activity.name);
  }

  function handleTrashActivity(activity: Activity) {
    const next = { ...activity, deletedAt: new Date().toISOString() };
    setWorkspace((prev) => ({ ...prev, activities: prev.activities.map((a) => (a.id === activity.id ? next : a)) }));
    void syncRemote((client) => upsertActivityRemote(client, next), rollbackFor('activities', [activity.id]));
    addLog('Hapus kegiatan', activity.name);
    showToast({
      label: `"${activity.name}" dihapus.`,
      actionLabel: 'Urungkan',
      onAction: () => {
        const restored = { ...activity, deletedAt: null };
        setWorkspace((prev) => ({ ...prev, activities: prev.activities.map((a) => (a.id === activity.id ? restored : a)) }));
        void syncRemote((client) => upsertActivityRemote(client, restored));
      },
    });
  }

  function handleAddMember(member: Member) {
    setWorkspace((prev) => ({ ...prev, members: [...prev.members, member] }));
    void syncRemote((client) => upsertMemberRemote(client, member), rollbackFor('members', [member.id]));
    addLog('Tambah anggota', member.name);
    showToast({ label: `Anggota "${member.name}" ditambahkan.` });
  }

  function handleBulkAddMembers(newMembers: Member[]) {
    if (newMembers.length === 0) return;
    setWorkspace((prev) => ({ ...prev, members: [...prev.members, ...newMembers] }));
    newMembers.forEach((m) => { void syncRemote((client) => upsertMemberRemote(client, m), rollbackFor('members', [m.id])); });
    addLog('Tambah anggota massal', `${newMembers.length} anggota ditambahkan.`);
    showToast({ label: `${newMembers.length} anggota berhasil ditambahkan.` });
  }

  function handleUpdateMember(member: Member) {
    const prevSnapshot = workspace.members;
    setWorkspace((prev) => ({
      ...prev,
      members: prev.members.map((m) => (m.id === member.id ? member : m)),
    }));
    void syncRemote(
      (client) => upsertMemberRemote(client, member),
      () => setWorkspace((prev) => ({ ...prev, members: prevSnapshot })),
    );
    addLog('Ubah anggota', `${member.name} (${member.role})`);
    showToast({ label: `Anggota "${member.name}" diperbarui.` });
  }

  function handleUpdateActivityMembers(activityId: string, memberIds: string[]) {
    const uniqueIds = Array.from(new Set(memberIds.filter(Boolean)));
    const prevActivities = workspace.activities;
    setWorkspace((prev) => ({
      ...prev,
      activities: prev.activities.map((a) => (a.id === activityId ? { ...a, memberIds: uniqueIds } : a)),
    }));
    void syncRemote(
      (client) => syncActivityMembersRemote(client, activityId, uniqueIds),
      () => setWorkspace((prev) => ({ ...prev, activities: prevActivities })),
    );
  }

  function handleCopyMembers(sourceActivityId: string, targetActivityId: string) {
    const source = workspace.activities.find((a) => a.id === sourceActivityId);
    const target = workspace.activities.find((a) => a.id === targetActivityId);
    if (!source || !target) return;
    const beforeSet = new Set(target.memberIds ?? []);
    const merged = Array.from(new Set([...(target.memberIds ?? []), ...(source.memberIds ?? [])]));
    const addedCount = merged.length - beforeSet.size;
    handleUpdateActivityMembers(targetActivityId, merged);
    addLog('Salin panitia', `${addedCount} anggota disalin dari "${source.name}" ke "${target.name}".`, null);
    showToast({
      label: addedCount > 0 ? `${addedCount} panitia disalin ke "${target.name}".` : `Semua panitia dari "${source.name}" sudah ada.`,
    });
  }

  function handleTrashMember(member: Member) {
    const next = { ...member, deletedAt: new Date().toISOString() };
    setWorkspace((prev) => ({ ...prev, members: prev.members.map((m) => (m.id === member.id ? next : m)) }));
    void syncRemote((client) => upsertMemberRemote(client, next), rollbackFor('members', [member.id]));
    addLog('Hapus anggota', member.name);
    showToast({
      label: `"${member.name}" dihapus.`,
      actionLabel: 'Urungkan',
      onAction: () => {
        const restored = { ...member, deletedAt: null };
        setWorkspace((prev) => ({ ...prev, members: prev.members.map((m) => (m.id === member.id ? restored : m)) }));
        void syncRemote((client) => upsertMemberRemote(client, restored));
      },
    });
  }

  async function handleRefresh() {
    if (sessionMode === 'auth') {
      await syncQueueRef.current;
      await loadRemoteWorkspace(supabaseConfig);
      showToast({ label: 'Data disegarkan dari Supabase.' });
    } else {
      showToast({ label: 'Data lokal sudah paling baru.' });
    }
  }

  async function handleSignOut() {
    if (sessionMode === 'auth') { const client = getSupabaseClient(supabaseConfig); await client?.auth.signOut(); }
    setUserEmail(''); setOrgRoles({}); setSyncError(''); setShareOpen(false); setSessionMode('gate');
  }
  if (shareToken) {
    return <SharedActivityView token={shareToken} supabaseConfig={supabaseConfig} />;
  }

  const recoveryClient = recovery ? getSupabaseClient(supabaseConfig) : null;
  if (recoveryClient) {
    return (
      <NewPasswordScreen
        client={recoveryClient}
        linkError={LINK_ERROR}
        onDone={() => {
          window.history.replaceState(null, '', window.location.pathname);
          setRecovery(false);
          setUserEmail('');
          setOrgRoles({});
          setSessionMode('gate');
        }}
      />
    );
  }

  if (checkingSession) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-secondary)' }}>
        <BrandLogo size={32} />
        <p className="text-[15px] font-medium">Memeriksa sesi...</p>
      </div>
    );
  }

  if (sessionMode === 'gate') {
    return (
      <AuthGate
        supabaseConfig={supabaseConfig}
        onEnterDemo={() => {
          const demo = loadDemoWorkspace();
          setWorkspace(demo);
          setActiveOrgId(demo.organizations[0]?.id ?? '');
          setActiveActivityId(demo.activities.find((a) => !a.deletedAt && !a.isArchived)?.id ?? '');
          setSessionMode('demo');
        }}
        onAuthenticated={(email) => {
          setUserEmail(email);
          setSessionMode('auth');
          void loadRemoteWorkspace(supabaseConfig);
        }}
      />
    );
  }

  const trashCount =
    workspace.tasks.filter((t) => t.organizationId === activeOrgId && t.deletedAt).length +
    workspace.activities.filter((a) => a.organizationId === activeOrgId && a.deletedAt).length +
    workspace.members.filter((m) => m.organizationId === activeOrgId && m.deletedAt).length;
  const pageTitle = ALL_NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Ringkasan';
  const hasOrg = Boolean(activeOrgId);

  return (
    <div className="relative flex min-h-dvh flex-col" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}>
      <AmbientBackground variant="app" />
      <header className="sticky-header-glass sticky top-0 z-30 border-b px-4 py-3 md:px-6" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandLogo size={26} className="flex-shrink-0" />
            <span className="font-display sr-only text-lg font-bold tracking-tight sm:not-sr-only">Kendali</span>
            {sessionMode === 'demo' && (
              <span className="font-mono-num hidden rounded-[6px] border px-2 py-0.5 text-[12px] font-bold sm:inline" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}>DEMO</span>
            )}
            <OrgSwitcher
              organizations={workspace.organizations}
              activeOrgId={activeOrgId}
              activities={selectableActivities}
              activeActivityId={currentActivity?.id ?? ''}
              taskCountByActivity={taskCountByActivity}
              onSelectOrg={(orgId) => {
                setActiveOrgId(orgId);
                const firstAct = workspace.activities.find((a) => a.organizationId === orgId && !a.deletedAt && !a.isArchived);
                setActiveActivityId(firstAct?.id ?? '');
              }}
              onSelectActivity={(id) => setActiveActivityId(id)}
              onOpenAddOrg={() => setAddOrgOpen(true)}
              onDeleteOrg={handleDeleteOrganization}
              canDeleteOrg={(orgId) => sessionMode === 'demo' || orgRoles[orgId] === 'Admin'}
            />
          </div>
          <div className="flex flex-shrink-0 items-center gap-2">
            <button type="button" onClick={() => setCmdOpen(true)} aria-label="Cari cepat" className="flex h-11 w-11 items-center justify-center rounded-[8px] border sm:w-auto sm:gap-1.5 sm:rounded-full sm:px-3.5" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)', backgroundColor: 'var(--bg-canvas)' }}>
              <Search className="h-4 w-4 sm:hidden" aria-hidden="true" />
              <Command className="hidden h-4 w-4 sm:block" aria-hidden="true" />
              <span className="hidden text-[13px] font-semibold sm:inline">Cari... Ctrl+K</span>
            </button>
            {sessionMode === 'auth' && currentActivity && canManage && (<button type="button" onClick={() => setShareOpen(true)} aria-label="Bagikan kegiatan" className="inline-flex h-11 items-center gap-1.5 rounded-[8px] border px-3 text-[13px] font-bold" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)', backgroundColor: 'var(--bg-canvas)' }}><Share2 className="h-4 w-4" aria-hidden="true" /><span className="hidden md:inline">Bagikan</span></button>)}
            <button type="button" onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))} aria-label={`Ganti ke tema ${theme === 'dark' ? 'terang' : 'gelap'}`} className="kendali-toggle-squash flex h-11 w-11 items-center justify-center rounded-[8px] border" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}>
              {theme === 'dark' ? <Sun key="sun" className="kendali-morph-swap h-4 w-4" aria-hidden="true" /> : <Moon key="moon" className="kendali-morph-swap h-4 w-4" aria-hidden="true" />}
            </button>
            <button type="button" onClick={() => { if (!currentActivity) { setActiveTab('activities'); return; } setEditingTask(null); setTaskModalOpen(true); }} aria-label="Buat tugas baru" className="kendali-btn-smooth kendali-toggle-squash inline-flex h-11 items-center gap-1.5 rounded-[8px] px-3.5 text-[14px] font-bold" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Buat tugas</span>
            </button>
          </div>
        </div>
      </header>

      <div className="relative z-10 mx-auto flex w-full max-w-[1440px] flex-1">
        <aside className={`hidden flex-shrink-0 border-r px-3 py-4 transition-[width] duration-700 ease-out lg:block ${sidebarCollapsed ? 'w-[76px]' : 'w-64'}`} style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="mb-3 flex items-center justify-between gap-2">
            {!sidebarCollapsed && (
              <button type="button" onClick={() => setAddOrgOpen(true)} className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-[8px] border px-2.5 text-[13px] font-bold transition-colors hover:border-[var(--primary)]" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)', backgroundColor: 'var(--bg-surface)' }}>
                <Building2 className="h-4 w-4" aria-hidden="true" />
                <span>+ Organisasi</span>
              </button>
            )}
            <button type="button" onClick={() => setSidebarCollapsed((v) => !v)} aria-label={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'} className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[8px] border" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
              {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" aria-hidden="true" /> : <PanelLeftClose className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
          <nav aria-label="Navigasi utama" className="space-y-4">
            {NAV_GROUPS.map((group) => {
              const isOpen = sidebarCollapsed || openGroups[group.key];
              return (
                <div key={group.key} className="space-y-1">
                  {!sidebarCollapsed && (
                    <button type="button" onClick={() => setOpenGroups((p) => ({ ...p, [group.key]: !p[group.key] }))} className="flex w-full items-center justify-between px-2.5 py-1.5 text-[12px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                      <span>{group.label}</span>
                      <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? '' : '-rotate-90'}`} aria-hidden="true" />
                    </button>
                  )}
                  {isOpen && (
                    <div className="space-y-1">
                      {group.items.map(({ id, label, icon: Icon }) => {
                        const active = activeTab === id;
                        return (
                          <button key={id} type="button" title={sidebarCollapsed ? label : undefined} onClick={() => { if (id === 'tasks') { setTaskPresetStatus('ALL'); setTaskPresetUrgent(false); } setActiveTab(id); }} aria-current={active ? 'page' : undefined} className={`kendali-tab-pill kendali-toggle-squash flex min-h-[46px] w-full items-center rounded-[8px] text-[15px] font-semibold transition-all duration-700 ${sidebarCollapsed ? 'justify-center px-0' : 'justify-between px-3'}`} style={active ? { backgroundColor: 'var(--primary)', color: 'var(--primary-fg)', transform: 'translateX(3px)' } : { color: 'var(--text-secondary)' }}>
                            <span className="flex items-center gap-3"><Icon className="h-[18px] w-[18px]" aria-hidden="true" />{!sidebarCollapsed && label}</span>
                            {!sidebarCollapsed && id === 'dashboard' && urgentCount > 0 && <span className="font-mono-num text-[12px] font-bold">{urgentCount}</span>}
                            {!sidebarCollapsed && id === 'trash' && trashCount > 0 && <span className="font-mono-num text-[12px] font-bold">{trashCount}</span>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </aside>

        <main className="mobile-safe-content min-w-0 flex-1 px-4 py-6 md:px-8 md:py-7">
          <PullToRefresh onRefresh={handleRefresh}>
            {syncError && (
              <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border px-4 py-3 text-[14px] font-medium" style={{ color: 'var(--danger-fg)', backgroundColor: 'var(--danger-bg)', borderColor: 'var(--danger-border)' }}>
                <span>{syncError}</span>
                <button type="button" onClick={() => void handleRefresh()} className="rounded-[6px] border px-3 py-1 text-[12px] font-bold" style={{ borderColor: 'var(--danger-border)' }}>Coba lagi</button>
              </div>
            )}

            {!hasOrg ? (
              <form onSubmit={handleCreateFirstOrg} noValidate className="mx-auto max-w-md space-y-4 rounded-[14px] border p-6" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                <h1 className="font-display text-2xl font-bold">Buat Organisasi Pertama</h1>
                <p className="text-[15px]" style={{ color: 'var(--text-secondary)' }}>Beri nama organisasi atau kepanitiaan untuk mulai memantau tugas.</p>
                <div>
                  <label htmlFor="first-org-name" className="block text-[14px] font-semibold">Nama organisasi</label>
                  <input id="first-org-name" value={newOrgName} onChange={(e) => { setNewOrgName(e.target.value); if (firstOrgError) setFirstOrgError(''); }} placeholder="Panitia Seminar 2027" className="mt-1.5 min-h-[46px] w-full rounded-[8px] border px-3.5 text-[15px] font-medium" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: firstOrgError ? 'var(--danger-border)' : 'var(--border-strong)', color: 'var(--text-primary)' }} />
                  {firstOrgError && <p role="alert" className="mt-1.5 text-[13px] font-medium" style={{ color: 'var(--danger-fg)' }}>{firstOrgError}</p>}
                </div>
                <button type="submit" className="min-h-[46px] w-full rounded-[8px] text-[15px] font-bold" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}>Buat & Lanjutkan</button>
              </form>
            ) : (
              <>
                <div className="mb-6">
                  <h1 className="font-display text-2xl font-bold tracking-[-0.015em] md:text-3xl"><ScrambleText text={pageTitle} /></h1>
                  {currentActivity && <p className="mt-1 text-[15px] font-medium" style={{ color: 'var(--text-secondary)' }}>{currentActivity.name}</p>}
                </div>
                <div ref={viewRef}>
                  {remoteLoading ? (
                    <SkeletonDashboard />
                  ) : (
                    <>
                      {activeTab === 'dashboard' && <DashboardView activity={currentActivity} tasks={currentActivityTasks} members={orgMembers} onOpenTask={(t) => { setEditingTask(t); setTaskModalOpen(true); }} onCreateTask={openNewTask} onGoTasks={(s = 'ALL', u = false) => { setTaskPresetStatus(s); setTaskPresetUrgent(u); setActiveTab('tasks'); }} />}
                      {activeTab === 'tasks' && <TasksView tasks={currentActivityTasks} members={orgMembers} currentUserEmail={userEmail} initialStatusFilter={taskPresetStatus} initialUrgentOnly={taskPresetUrgent} onOpenTask={(t) => { setEditingTask(t); setTaskModalOpen(true); }} onQuickComplete={handleQuickComplete} onCreateTask={openNewTask} onBulkTrash={handleTrashTasks} onBulkUpdate={handleBulkUpdateTasks} />}
                      {activeTab === 'activities' && <ActivitiesView organizationId={activeOrgId} activities={orgActivities} tasks={workspace.tasks} activeActivityId={currentActivity?.id ?? null} onSelectActivity={(id) => { setActiveActivityId(id); setActiveTab('dashboard'); }} onSaveActivity={handleSaveActivity} onToggleArchive={handleToggleArchiveActivity} onTrashActivity={handleTrashActivity} canManageWork={canManage} onCopyMembers={handleCopyMembers} />}
                      {activeTab === 'members' && sessionMode === 'auth' && currentRole === 'Admin' && activeOrgId && getSupabaseClient(supabaseConfig) && <AccessPanel client={getSupabaseClient(supabaseConfig)!} organizationId={activeOrgId} />}
              {activeTab === 'members' && <MembersView organizationId={activeOrgId} members={orgMembers} tasks={workspace.tasks} activeActivity={currentActivity} activities={orgActivities} canManageWork={canManage} onAddMember={handleAddMember} onBulkAddMembers={handleBulkAddMembers} onUpdateMember={handleUpdateMember} onTrashMember={handleTrashMember} onUpdateActivityMembers={handleUpdateActivityMembers} onCopyMembers={handleCopyMembers} />}
                      {activeTab === 'history' && <HistoryView logs={workspace.logs.filter((l) => l.organizationId === activeOrgId)} />}
                      {activeTab === 'trash' && (
                        <TrashView
                          tasks={workspace.tasks.filter((t) => t.organizationId === activeOrgId)} activities={orgActivities} members={orgMembers} canManageWork={canManage}
                          onRestoreTask={(id) => { const f = workspace.tasks.find((t) => t.id === id); setWorkspace((p) => ({ ...p, tasks: p.tasks.map((t) => (t.id === id ? { ...t, deletedAt: null } : t)) })); if (f) void syncRemote((c) => upsertTaskRemote(c, { ...f, deletedAt: null }), rollbackFor('tasks', [id])); }}
                          onPurgeTask={(id) => { setWorkspace((p) => ({ ...p, tasks: p.tasks.filter((t) => t.id !== id) })); void syncRemote((c) => purgeTaskRemote(c, id), rollbackFor('tasks', [id])); }}
                          onRestoreActivity={(id) => { const f = workspace.activities.find((a) => a.id === id); setWorkspace((p) => ({ ...p, activities: p.activities.map((a) => (a.id === id ? { ...a, deletedAt: null } : a)) })); if (f) void syncRemote((c) => upsertActivityRemote(c, { ...f, deletedAt: null }), rollbackFor('activities', [id])); }}
                          onPurgeActivity={(id) => { const undoActivity = rollbackFor('activities', [id]); const undoTasks = rollbackFor('tasks', workspace.tasks.filter((t) => t.activityId === id).map((t) => t.id)); setWorkspace((p) => ({ ...p, activities: p.activities.filter((a) => a.id !== id), tasks: p.tasks.filter((t) => t.activityId !== id) })); void syncRemote((c) => purgeActivityRemote(c, id), () => { undoActivity(); undoTasks(); }); }}
                          onRestoreMember={(id) => { const f = workspace.members.find((m) => m.id === id); setWorkspace((p) => ({ ...p, members: p.members.map((m) => (m.id === id ? { ...m, deletedAt: null } : m)) })); if (f) void syncRemote((c) => upsertMemberRemote(c, { ...f, deletedAt: null }), rollbackFor('members', [id])); }}
                          onPurgeMember={(id) => { setWorkspace((p) => ({ ...p, members: p.members.filter((m) => m.id !== id) })); void syncRemote((c) => purgeMemberRemote(c, id), rollbackFor('members', [id])); }}
                        />
                      )}
                      {activeTab === 'settings' && (
                        <SettingsView
                          theme={theme} onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                          supabaseConfig={supabaseConfig} onSaveSupabaseConfig={(cfg) => { saveSupabaseConfig(cfg); setSupabaseConfig(cfg); }}
                          onExportJSON={() => exportWorkspaceJSON(workspace)}
                          onImportJSON={(text) => { const p = parseWorkspaceJSON(text); setWorkspace(p); setActiveOrgId(p.organizations[0]?.id ?? ''); setActiveActivityId(p.activities.find((a) => !a.deletedAt && !a.isArchived)?.id ?? ''); }}
                          onImportTasksCsv={handleImportTasksCsv}
                          existingTasks={currentActivityTasks}
                          members={orgMembers}
                          canImportCsv={Boolean(currentActivity && canManage)}
                          onResetDemo={() => { const f = clearDemoWorkspace(); setWorkspace(f); setActiveOrgId(f.organizations[0]?.id ?? ''); setActiveActivityId(f.activities.find((a) => !a.deletedAt && !a.isArchived)?.id ?? ''); }}
                          isDemoMode={sessionMode === 'demo'} onSignOut={handleSignOut}
                        />
                      )}
                    </>
                  )}
                </div>
              </>
            )}
          </PullToRefresh>
        </main>
      </div>

      <nav aria-label="Navigasi bawah ponsel" className="safe-bottom-pad sticky-header-glass fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t lg:hidden" style={{ borderColor: 'var(--border-subtle)' }}>
        {ALL_NAV_ITEMS.slice(0, 4).map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button key={id} type="button" onClick={() => { if (id === 'tasks') { setTaskPresetStatus('ALL'); setTaskPresetUrgent(false); } setActiveTab(id); setMobileMoreOpen(false); }} aria-current={active ? 'page' : undefined} className="flex min-h-[58px] flex-col items-center justify-center gap-0.5 text-[12px] font-semibold" style={{ color: active ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
              <Icon className="h-[18px] w-[18px]" aria-hidden="true" /><span>{label}</span>
            </button>
          );
        })}
        <button type="button" onClick={() => setMobileMoreOpen((v) => !v)} aria-expanded={mobileMoreOpen} className="flex min-h-[58px] flex-col items-center justify-center gap-0.5 text-[12px] font-semibold" style={{ color: mobileMoreOpen || activeTab === 'history' || activeTab === 'trash' || activeTab === 'settings' ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
          {mobileMoreOpen ? <X className="h-[18px] w-[18px]" aria-hidden="true" /> : <Menu className="h-[18px] w-[18px]" aria-hidden="true" />}<span>Lainnya</span>
        </button>
      </nav>

      <BottomSheet isOpen={mobileMoreOpen} title="Sistem & Organisasi" onClose={() => setMobileMoreOpen(false)}>
        <div className="space-y-2">
          <button type="button" onClick={() => { setMobileMoreOpen(false); setAddOrgOpen(true); }} className="flex min-h-[48px] w-full items-center gap-2.5 rounded-[10px] border px-4 text-[15px] font-bold" style={{ borderColor: 'var(--primary)', backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}>
            <Building2 className="h-4 w-4" aria-hidden="true" />
            <span>Tambah Organisasi / Kepanitiaan</span>
          </button>
          {ALL_NAV_ITEMS.slice(4).map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" onClick={() => { setActiveTab(id); setMobileMoreOpen(false); }} className="flex min-h-[48px] w-full items-center justify-between rounded-[10px] border px-4 text-[15px] font-semibold" style={{ borderColor: activeTab === id ? 'var(--primary)' : 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}>
              <span className="flex items-center gap-2.5"><Icon className="h-4 w-4" aria-hidden="true" />{label}</span>
              {id === 'trash' && trashCount > 0 && <span className="font-mono-num text-[12px] font-bold">{trashCount}</span>}
            </button>
          ))}
        </div>
      </BottomSheet>

      <FloatingActionMenu
        onCreateTask={() => { if (!currentActivity) { setActiveTab('activities'); return; } setEditingTask(null); setTaskModalOpen(true); }}
        onCreateOrg={() => setAddOrgOpen(true)}
        onSearch={() => setCmdOpen(true)}
        onRefresh={() => { void handleRefresh(); }}
        refreshing={remoteLoading}
      />

      {toast && (
        <SwipeableToast label={toast.label} hint={toast.hint} variant={toast.variant} actionLabel={toast.actionLabel} onAction={toast.onAction} onDismiss={() => setToast(null)} />
      )}

      <AddOrgModal isOpen={addOrgOpen} onClose={() => setAddOrgOpen(false)} onCreate={handleCreateOrganization} />
      {sessionMode === 'auth' && currentActivity && canManage && (
        <ShareModal
          isOpen={shareOpen}
          client={getSupabaseClient(supabaseConfig)}
          activityId={currentActivity.id}
          activityName={currentActivity.name}
          organizationId={activeOrgId}
          members={orgMembers.filter((m) => !m.deletedAt && m.isActive)}
          onClose={() => setShareOpen(false)}
        />
      )}

      {currentActivity && (
        <TaskModal
          isOpen={taskModalOpen}
          initialTask={editingTask}
          latestUpdatedAt={workspace.tasks.find((t) => t.id === editingTask?.id)?.updatedAt}
          activityId={currentActivity.id}
          organizationId={activeOrgId}
          members={orgMembers.filter((m) => !m.deletedAt && m.isActive)}
          titleSuggestions={Array.from(new Set(workspace.tasks.filter((t) => t.organizationId === activeOrgId && !t.deletedAt).map((t) => t.title)))}
          roleSuggestions={Array.from(new Set(orgMembers.filter((m) => !m.deletedAt).map((m) => m.role)))}
          onClose={() => { setTaskModalOpen(false); setEditingTask(null); }}
          onSave={handleSaveTask}
          onAddMember={handleAddMember}
          onDelete={(t) => handleTrashTasks([t.id])}
        />
      )}

      {cmdOpen && <CommandPalette isOpen activities={orgActivities} onClose={() => setCmdOpen(false)} onNavigate={setActiveTab} onSelectActivity={(id) => { setActiveActivityId(id); setActiveTab('dashboard'); }} onCreateTask={openNewTask} onExportJSON={() => exportWorkspaceJSON(workspace)} onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))} />}
    </div>
  );
}
