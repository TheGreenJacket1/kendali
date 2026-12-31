export type TaskCategory = 'Desain' | 'Publikasi' | 'Dokumentasi' | 'Administrasi' | 'Lainnya';
export type TaskPhase = 'Pra-acara' | 'Hari-H' | 'Pasca-acara';
export type TaskPriority = 'Rendah' | 'Sedang' | 'Tinggi' | 'Mendesak';
export type TaskStatus = 'Belum dikerjakan' | 'Dikerjakan' | 'Revisi' | 'Selesai';
export type ReviewStatus = 'Belum diajukan' | 'Menunggu review' | 'Disetujui' | 'Perlu revisi';
export type OrgRole = 'Admin' | 'Lead' | 'Member';
export type AppTab = 'dashboard' | 'tasks' | 'activities' | 'members' | 'history' | 'trash' | 'settings';
export type ThemeMode = 'dark' | 'light';

export interface Organization {
  id: string;
  name: string;
  code: string;
  description: string;
  createdAt: string;
}

export interface Member {
  id: string;
  organizationId: string;
  name: string;
  role: string;
  email: string;
  phone: string;
  avatarColor: string;
  isActive: boolean;
  deletedAt: string | null;
  createdAt: string;
}

export interface Activity {
  id: string;
  organizationId: string;
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  memberIds: string[];
  isArchived: boolean;
  deletedAt: string | null;
  createdAt: string;
}

export interface TaskLink {
  label: string;
  url: string;
}

export interface Task {
  id: string;
  organizationId: string;
  activityId: string;
  title: string;
  description: string;
  category: TaskCategory;
  phase: TaskPhase;
  priority: TaskPriority;
  picId: string;
  startDate: string;
  deadline: string;
  status: TaskStatus;
  progress: number;
  reviewStatus: ReviewStatus;
  revisionNotes: string;
  referenceLinks: TaskLink[];
  resultLinks: TaskLink[];
  sortOrder: number;
  completedAt: string | null;
  isArchived: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLog {
  id: string;
  organizationId: string;
  activityId: string | null;
  taskId: string | null;
  actorName: string;
  action: string;
  details: string;
  isArchived: boolean;
  deletedAt: string | null;
  createdAt: string;
}

export interface WorkspaceData {
  schemaVersion: number;
  exportedAt: string;
  organizations: Organization[];
  members: Member[];
  activities: Activity[];
  tasks: Task[];
  logs: ActivityLog[];
}

export interface DeadlineAlert {
  level: 'overdue' | 'today' | 'h1' | 'h3' | 'h7' | 'ok' | 'done';
  label: string;
  daysRemaining: number;
}
