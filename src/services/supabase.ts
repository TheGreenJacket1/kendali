import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseConfig } from './storage';

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

export function getSupabaseClient(config: SupabaseConfig): SupabaseClient | null {
  if (!config.url || !config.anonKey) return null;
  if (!config.url.startsWith('https://')) return null;

  const key = `${config.url}::${config.anonKey}`;
  if (cachedClient && cachedKey === key) return cachedClient;

  cachedClient = createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  cachedKey = key;
  return cachedClient;
}

export async function testSupabaseConnection(
  config: SupabaseConfig,
): Promise<{ ok: boolean; message: string }> {
  if (!config.url.startsWith('https://')) {
    return { ok: false, message: 'Project URL harus diawali https://.' };
  }
  if (!config.anonKey.trim()) {
    return { ok: false, message: 'Anon public API key wajib diisi.' };
  }

  try {
    const client = getSupabaseClient(config);
    if (!client) return { ok: false, message: 'Klien Supabase tidak dapat dibuat.' };
    const { error } = await client.auth.getSession();
    if (error) {
      return { ok: false, message: 'Gagal terhubung ke layanan autentikasi Supabase.' };
    }
    return { ok: true, message: 'Koneksi Supabase siap digunakan.' };
  } catch {
    return { ok: false, message: 'Tidak dapat menjangkau server Supabase. Periksa URL dan koneksi.' };
  }
}
