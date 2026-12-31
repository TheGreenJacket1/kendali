import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { OrgRole } from '../types/domain';

interface AccessRow { email: string; role: OrgRole; status: 'active' | 'invited' }

const field = { backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' };

export function AccessPanel({ client, organizationId }: { client: SupabaseClient; organizationId: string }) {
  const [rows, setRows] = useState<AccessRow[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<OrgRole>('Member');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await client.rpc('list_org_access', { p_org: organizationId });
    if (error) setNote(`Gagal memuat daftar akses: ${error.message}`);
    else setRows((data ?? []) as AccessRow[]);
  }, [client, organizationId]);

  useEffect(() => {
    setNote('');
    setRows([]);
    void load();
  }, [load]);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNote('');
    const target = email.trim().toLowerCase();
    const { data, error } = await client.rpc('set_org_access', { p_org: organizationId, p_email: target, p_role: role });
    if (error) setNote(error.message);
    else {
      setNote(data === 'active'
        ? `${target} sekarang punya akses sebagai ${role}.`
        : `Undangan dicatat. Minta ${target} mendaftar atau masuk dengan email itu. Email undangan tidak dikirim otomatis.`);
      setEmail('');
      await load();
    }
    setBusy(false);
  }

  async function handleRemove(target: string) {
    setBusy(true);
    setNote('');
    const { error } = await client.rpc('remove_org_access', { p_org: organizationId, p_email: target });
    if (error) setNote(error.message);
    else await load();
    setBusy(false);
  }

  return (
    <section className="mb-5 space-y-3 rounded-[14px] border p-4" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
      <h3 className="font-display text-lg font-bold">Akses akun</h3>
      <form onSubmit={handleInvite} className="flex flex-col gap-2 sm:flex-row">
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@anggota.com" aria-label="Email yang diundang" className="min-h-[44px] flex-1 rounded-[8px] border px-3" style={field} />
        <select value={role} onChange={(e) => setRole(e.target.value as OrgRole)} aria-label="Peran" className="min-h-[44px] rounded-[8px] border px-3" style={field}>
          <option value="Member">Member</option>
          <option value="Lead">Lead</option>
          <option value="Admin">Admin</option>
        </select>
        <button type="submit" disabled={busy} className="min-h-[44px] rounded-[8px] px-4 font-bold" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}>Undang</button>
      </form>
      {note && <p role="status" className="text-[14px] font-medium">{note}</p>}
      <ul className="space-y-1.5">
        {rows.map((row) => (
          <li key={`${row.status}-${row.email}`} className="flex items-center justify-between gap-3 text-[14px]">
            <span className="min-w-0 break-all">{row.email} · {row.role}{row.status === 'invited' ? ' · menunggu' : ''}</span>
            <button type="button" disabled={busy} onClick={() => void handleRemove(row.email)} className="flex-shrink-0 underline">Cabut</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
