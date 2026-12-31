import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { validatePasswordField } from '../utils/errors';

const field = { backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' };
const inputClass = 'min-h-[46px] w-full rounded-[8px] border px-3.5 text-[15px]';

interface Props { client: SupabaseClient; linkError: string; onDone: () => void }

export function NewPasswordScreen({ client, linkError, onDone }: Props) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [code, setCode] = useState('');
  const [needsCode, setNeedsCode] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save() {
    const invalid = validatePasswordField(password, true);
    if (invalid) return setError(invalid);
    if (password !== confirm) return setError('Konfirmasi kata sandi tidak sama.');

    const { data: factors } = await client.auth.mfa.listFactors();
    const totp = factors?.totp?.find((f) => f.status === 'verified');
    if (totp) {
      if (code.length !== 6) {
        setNeedsCode(true);
        return setError('Akun ini memakai 2FA. Masukkan 6 digit kode autentikator.');
      }
      const { error: mfaError } = await client.auth.mfa.challengeAndVerify({ factorId: totp.id, code });
      if (mfaError) return setError(mfaError.message);
    }

    const { error: updateError } = await client.auth.updateUser({ password });
    if (updateError) return setError(updateError.message);
    await client.auth.signOut();
    setDone(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await save();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan kata sandi.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center p-5" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}>
      <div className="w-full max-w-md space-y-4 rounded-[16px] border p-6" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
        <h1 className="font-display text-2xl font-bold">Kata sandi baru</h1>
        {linkError || done ? (
          <>
            <p role="status">{done ? 'Kata sandi berhasil diganti. Silakan masuk kembali.' : linkError}</p>
            <button type="button" onClick={onDone} className="min-h-[46px] w-full rounded-[8px] font-bold" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}>Ke halaman masuk</button>
          </>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-3">
            <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Kata sandi baru" aria-label="Kata sandi baru" className={inputClass} style={field} />
            <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Ulangi kata sandi" aria-label="Ulangi kata sandi" className={inputClass} style={field} />
            {needsCode && <input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="Kode 2FA" aria-label="Kode 2FA" className={inputClass} style={field} />}
            {error && <p role="alert" style={{ color: 'var(--danger-fg)' }}>{error}</p>}
            <button type="submit" disabled={busy} className="min-h-[46px] w-full rounded-[8px] font-bold" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}>{busy ? 'Menyimpan...' : 'Simpan kata sandi'}</button>
          </form>
        )}
      </div>
    </div>
  );
}
