import { createDemoWorkspace } from '../data/demo';
import type { ThemeMode, WorkspaceData } from '../types/domain';

const WORKSPACE_STORAGE_KEY = 'kendali_demo_workspace_v2';
const THEME_STORAGE_KEY = 'kendali_theme_mode';
const SUPABASE_CONFIG_KEY = 'kendali_supabase_config';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export function loadDemoWorkspace(): WorkspaceData {
  try {
    const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) {
      const seed = createDemoWorkspace();
      saveDemoWorkspace(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<WorkspaceData>;
    if (!Array.isArray(parsed.organizations) || !Array.isArray(parsed.tasks)) {
      throw new Error('Struktur penyimpanan lokal tidak valid.');
    }
    return {
      schemaVersion: parsed.schemaVersion ?? 2,
      exportedAt: parsed.exportedAt ?? new Date().toISOString(),
      organizations: parsed.organizations,
      members: parsed.members ?? [],
      activities: parsed.activities ?? [],
      tasks: parsed.tasks,
      logs: parsed.logs ?? [],
    };
  } catch {
    const fallback = createDemoWorkspace();
    saveDemoWorkspace(fallback);
    return fallback;
  }
}

export function saveDemoWorkspace(data: WorkspaceData): void {
  try {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(data));
  } catch {
    return;
  }
}

export function clearDemoWorkspace(): WorkspaceData {
  const fresh = createDemoWorkspace();
  saveDemoWorkspace(fresh);
  return fresh;
}

export function loadThemeMode(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveThemeMode(mode: ThemeMode): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    return;
  }
}

export function loadSupabaseConfig(): SupabaseConfig {
  try {
    const raw = localStorage.getItem(SUPABASE_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SupabaseConfig>;
      if (parsed.url && parsed.anonKey) {
        return { url: parsed.url.trim(), anonKey: parsed.anonKey.trim() };
      }
    }
  } catch {
    return {
      url: (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '',
      anonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '',
    };
  }
  return {
    url: (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '',
    anonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '',
  };
}

export function saveSupabaseConfig(config: SupabaseConfig): void {
  localStorage.setItem(SUPABASE_CONFIG_KEY, JSON.stringify(config));
}

export function exportWorkspaceJSON(data: WorkspaceData): void {
  const payload: WorkspaceData = {
    ...data,
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kendali-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseWorkspaceJSON(text: string): WorkspaceData {
  const parsed = JSON.parse(text) as Partial<WorkspaceData>;
  if (
    !Array.isArray(parsed.organizations) ||
    !Array.isArray(parsed.members) ||
    !Array.isArray(parsed.activities) ||
    !Array.isArray(parsed.tasks) ||
    !Array.isArray(parsed.logs)
  ) {
    throw new Error('File JSON cadangan tidak memiliki struktur Kendali yang lengkap.');
  }
  return {
    schemaVersion: parsed.schemaVersion ?? 2,
    exportedAt: parsed.exportedAt ?? new Date().toISOString(),
    organizations: parsed.organizations,
    members: parsed.members,
    activities: parsed.activities,
    tasks: parsed.tasks,
    logs: parsed.logs,
  };
}
