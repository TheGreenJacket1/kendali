import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ChevronDown, Eye, EyeOff } from 'lucide-react';
import type { SupabaseConfig } from '../services/storage';
import { getSupabaseClient } from '../services/supabase';
import { friendlyAuthError, type FriendlyError, validateEmailField, validatePasswordField } from '../utils/errors';
import { bindMagneticButton, initAuthGateMotion } from '../utils/motion';
import { clearAuthFailures, getAuthLockRemainingMs, recordAuthFailure, sanitizePlainText } from '../utils/security';
import { AmbientBackground } from './AmbientBackground';
import { BrandLogo } from './BrandLogo';
import { ScrambleText, SpotlightTiltCard } from './MotionPrimitives';

interface AuthGateProps {
  supabaseConfig: SupabaseConfig;
  onEnterDemo: () => void;
  onAuthenticated: (email: string) => void;
}

type AuthMode = 'login' | 'register' | 'reset';

export function AuthGate({ supabaseConfig, onEnterDemo, onAuthenticated }: AuthGateProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const demoBtnRef = useRef<HTMLButtonElement>(null);
  const submitBtnRef = useRef<HTMLButtonElement>(null);

  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [message, setMessage] = useState('');
  const [errorInfo, setErrorInfo] = useState<FriendlyError | null>(null);
  const [loading, setLoading] = useState(false);

  const hasSupabase = Boolean(supabaseConfig.url && supabaseConfig.anonKey);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const cleanupMotion = initAuthGateMotion(el);
    const cleanupDemo = bindMagneticButton(demoBtnRef.current);
    const cleanupSubmit = bindMagneticButton(submitBtnRef.current);
    return () => { cleanupMotion(); cleanupDemo(); cleanupSubmit(); };
  }, []);

  function switchMode(next: AuthMode) {
    setMode(next);
    setErrorInfo(null);
    setMessage('');
    setFieldErrors({});
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorInfo(null);
    setMessage('');

    const cleanEmail = sanitizePlainText(email).trim().toLowerCase();
    const emailErr = validateEmailField(cleanEmail);
    const pwErr = mode === 'reset' ? '' : validatePasswordField(password, mode === 'register');
    if (emailErr || pwErr) {
      setFieldErrors({ email: emailErr || undefined, password: pwErr || undefined });
      return;
    }
    setFieldErrors({});

    const lockRemaining = getAuthLockRemainingMs();
    if (lockRemaining > 0) {
      const secs = Math.ceil(lockRemaining / 1000);
      setErrorInfo({
        title: 'Akses ditahan sementara',
        message: `Terlalu banyak percobaan gagal. Silakan tunggu ${secs} detik.`,
        hint: 'Gunakan Lupa sandi jika tidak yakin dengan kata sandi Anda, atau coba Mode Demo.',
        action: 'reset',
      });
      return;
    }

    const client = getSupabaseClient(supabaseConfig);
    if (!client) {
      setErrorInfo({
        title: 'Supabase belum terhubung',
        message: 'URL atau Anon Key proyek Supabase belum diatur.',
        hint: 'Klik Coba Mode Demo, lalu buka menu Pengaturan untuk memasukkan kunci Supabase Anda.',
        action: 'demo',
      });
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const { data, error: signErr } = await client.auth.signInWithPassword({ email: cleanEmail, password });
        if (signErr) { recordAuthFailure(); setErrorInfo(friendlyAuthError(signErr.message)); return; }
        clearAuthFailures();
        const { data: factors } = await client.auth.mfa.listFactors();
        const verifiedTotp = factors?.totp?.find((f) => f.status === 'verified');
        if (verifiedTotp) { setMfaFactorId(verifiedTotp.id); setPendingEmail(data.user?.email ?? cleanEmail); return; }
        onAuthenticated(data.user?.email ?? cleanEmail);
      } else if (mode === 'register') {
        const { error: regErr } = await client.auth.signUp({ email: cleanEmail, password });
        if (regErr) { setErrorInfo(friendlyAuthError(regErr.message)); return; }
        setMessage('Pendaftaran berhasil. Periksa kotak masuk (atau Spam) untuk tautan verifikasi email Anda.');
      } else {
        const { error: resetErr } = await client.auth.resetPasswordForEmail(cleanEmail, { redirectTo: window.location.origin + import.meta.env.BASE_URL });
        if (resetErr) { setErrorInfo(friendlyAuthError(resetErr.message)); return; }
        setMessage('Tautan reset kata sandi telah dikirim. Periksa email Anda dalam beberapa menit.');
      }
    } catch (err) {
      setErrorInfo(friendlyAuthError(err instanceof Error ? err.message : ''));
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyMfa(e: React.FormEvent) {
    e.preventDefault();
    if (!mfaFactorId) return;
    const client = getSupabaseClient(supabaseConfig);
    if (!client) return;
    if (mfaCode.trim().length !== 6) {
      setErrorInfo({
        title: 'Kode belum lengkap',
        message: 'Masukkan tepat 6 digit angka dari aplikasi autentikator.',
        hint: 'Contoh: 482910 tanpa spasi atau tanda hubung.',
      });
      return;
    }
    setErrorInfo(null);
    setLoading(true);
    try {
      const { data: challenge, error: chErr } = await client.auth.mfa.challenge({ factorId: mfaFactorId });
      if (chErr || !challenge) { setErrorInfo(friendlyAuthError(chErr?.message ?? '')); return; }
      const { error: vErr } = await client.auth.mfa.verify({ factorId: mfaFactorId, challengeId: challenge.id, code: mfaCode.trim() });
      if (vErr) { setErrorInfo(friendlyAuthError(vErr.message)); return; }
      onAuthenticated(pendingEmail);
    } catch (err) {
      setErrorInfo(friendlyAuthError(err instanceof Error ? err.message : ''));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div ref={rootRef} className="flex min-h-dvh w-full flex-col overflow-x-hidden" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}>
      <section className="animated-monochrome-gradient chamfer-edge relative flex min-h-[78dvh] items-center overflow-hidden px-5 py-10 md:px-10 md:py-14" style={{ color: 'var(--hero-text)' }}>
        <AmbientBackground variant="hero" />
        <div className="relative z-10 mx-auto flex max-w-[1160px] flex-col gap-8 lg:grid lg:grid-cols-12 lg:items-center lg:gap-12">
          <div className="space-y-6 lg:col-span-6">
            <div className="flex items-center gap-3">
              <BrandLogo size={36} />
              <span className="font-display text-2xl font-bold tracking-tight">Kendali</span>
              <span className="kendali-pulse-dot h-2.5 w-2.5 rounded-full" style={{ backgroundColor: 'var(--hero-text)' }} aria-hidden="true" />
            </div>

            <div className="space-y-3">
              <h1 className="font-display text-4xl font-bold leading-[1.08] tracking-[-0.02em] sm:text-5xl">
                <ScrambleText text="Pantau tugas tim" className="kendali-shimmer-text block" />
                <span className="block">tanpa ribet.</span>
              </h1>
              <p className="max-w-md text-[16px] font-medium leading-relaxed" style={{ color: 'var(--hero-muted)' }}>
                Satu ruang rapi untuk kepanitiaan, tenggat, revisi, dan progres anggota.
              </p>
            </div>

            <div className="relative hidden overflow-hidden rounded-[16px] border p-5 lg:block" style={{ borderColor: 'var(--hero-border)', backgroundColor: 'var(--hero-surface)' }}>
              <svg viewBox="0 0 360 150" className="h-[136px] w-full" aria-hidden="true">
                <circle cx="180" cy="75" r="56" fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="1.2" strokeDasharray="6 6" />
                <circle cx="180" cy="75" r="34" fill="none" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.4" />
                <rect x="44" y="42" width="84" height="36" rx="10" fill="none" stroke="currentColor" strokeOpacity="0.24" className="kendali-float-slow" />
                <rect x="232" y="72" width="84" height="36" rx="10" fill="none" stroke="currentColor" strokeOpacity="0.24" className="kendali-float-slow" />
                <circle cx="180" cy="75" r="6" fill="currentColor" className="kendali-pulse-dot" />
                <line x1="128" y1="60" x2="174" y2="75" stroke="currentColor" strokeOpacity="0.24" />
                <line x1="186" y1="75" x2="232" y2="90" stroke="currentColor" strokeOpacity="0.24" />
              </svg>
              <div className="mt-2 overflow-hidden border-t pt-2.5" style={{ borderColor: 'var(--hero-border)' }}>
                <div className="kendali-marquee-track gap-6 font-mono-num text-[12px] font-semibold uppercase tracking-widest" style={{ color: 'var(--hero-muted)' }}>
                  <span>TENGGAT WIB</span><span>•</span><span>CHECKLIST TIM</span><span>•</span><span>MODE DEMO INSTAN</span><span>•</span><span>MFA 2FA</span><span>•</span>
                  <span>TENGGAT WIB</span><span>•</span><span>CHECKLIST TIM</span><span>•</span><span>MODE DEMO INSTAN</span><span>•</span><span>MFA 2FA</span><span>•</span>
                </div>
              </div>
            </div>

            <details className="rounded-[12px] border px-4 py-3 text-[14px]" style={{ borderColor: 'var(--hero-border)', backgroundColor: 'var(--hero-surface)' }}>
              <summary className="flex cursor-pointer items-center justify-between font-semibold">
                <span>Ringkasan fitur & keamanan</span>
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </summary>
              <ul className="mt-3 space-y-1.5 text-[14px]" style={{ color: 'var(--hero-muted)' }}>
                <li>• Filter cepat Tugas Saya & tenggat mendesak.</li>
                <li>• Tombol Selesai sekali klik dengan fitur Urungkan.</li>
                <li>• Cadangan JSON, header CSP, serta dukungan 2FA TOTP.</li>
              </ul>
            </details>
          </div>

          <div className="lg:col-span-6">
            <SpotlightTiltCard disableTilt className="mx-auto w-full max-w-md rounded-[16px] border p-6 sm:p-8" style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-popover)' }}>
              {mfaFactorId ? (
                <form onSubmit={handleVerifyMfa} noValidate className="space-y-4">
                  <div>
                    <h2 className="font-display text-2xl font-bold">Verifikasi 2FA</h2>
                    <p className="mt-1 text-[14px]" style={{ color: 'var(--text-secondary)' }}>Masukkan 6 digit dari aplikasi autentikator Anda.</p>
                  </div>
                  <input value={mfaCode} onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" aria-label="Kode verifikasi 6 digit" placeholder="000000" className="font-mono-num min-h-[50px] w-full rounded-[8px] border px-4 text-center text-xl font-bold tracking-[0.25em]" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }} />
                  {errorInfo && (
                    <div role="alert" className="rounded-[10px] border p-3.5 text-[14px]" style={{ color: 'var(--danger-fg)', backgroundColor: 'var(--danger-bg)', borderColor: 'var(--danger-border)' }}>
                      <p className="font-bold">{errorInfo.title}</p>
                      <p className="mt-0.5">{errorInfo.message}</p>
                      <p className="mt-1 text-[13px] opacity-90">Solusi: {errorInfo.hint}</p>
                    </div>
                  )}
                  <button type="submit" disabled={loading} data-loading={loading} className="kendali-btn-progress min-h-[48px] w-full rounded-[8px] text-[15px] font-bold" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}>
                    {loading ? 'Memverifikasi...' : 'Lanjutkan'}
                  </button>
                  <button type="button" onClick={() => setMfaFactorId(null)} className="w-full py-1 text-[14px] font-medium underline" style={{ color: 'var(--text-secondary)' }}>Kembali ke login</button>
                </form>
              ) : (
                <div className="space-y-5">
                  <div>
                    <h2 className="font-display text-2xl font-bold">
                      {mode === 'login' ? 'Masuk ke Kendali' : mode === 'register' ? 'Buat akun baru' : 'Reset kata sandi'}
                    </h2>
                    <p className="mt-1 text-[14px]" style={{ color: 'var(--text-secondary)' }}>
                      {hasSupabase ? 'Gunakan akun Supabase Anda atau coba langsung di Mode Demo.' : 'Coba langsung dengan data lokal, tanpa perlu daftar.'}
                    </p>
                  </div>

                  <button ref={demoBtnRef} type="button" onClick={onEnterDemo} className="min-h-[48px] w-full rounded-[8px] border text-[15px] font-bold transition-colors" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)', borderColor: 'var(--primary)' }}>
                    Coba Mode Demo Instan
                  </button>

                  <div className="flex items-center gap-3 text-[12px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                    <span className="h-px flex-1" style={{ backgroundColor: 'var(--border-subtle)' }} />
                    <span>atau akun tim</span>
                    <span className="h-px flex-1" style={{ backgroundColor: 'var(--border-subtle)' }} />
                  </div>

                  <div className="grid grid-cols-3 gap-1 rounded-[8px] border p-1" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                    {(['login', 'register', 'reset'] as AuthMode[]).map((m) => (
                      <button key={m} type="button" aria-pressed={mode === m} onClick={() => switchMode(m)} className="min-h-[40px] rounded-[6px] text-[13px] font-bold transition-all" style={mode === m ? { backgroundColor: 'var(--bg-surface-elevated)', color: 'var(--text-primary)' } : { color: 'var(--text-secondary)' }}>
                        {m === 'login' ? 'Masuk' : m === 'register' ? 'Daftar' : 'Lupa sandi'}
                      </button>
                    ))}
                  </div>

                  <form onSubmit={handleSubmit} noValidate className="space-y-4">
                    <div>
                      <label htmlFor="auth-email" className="block text-[14px] font-semibold">Email</label>
                      <input id="auth-email" type="email" value={email} onChange={(e) => { setEmail(e.target.value); if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined })); }} placeholder="nama@organisasi.id" autoComplete="email" aria-invalid={Boolean(fieldErrors.email)} className="mt-1.5 min-h-[46px] w-full rounded-[8px] border px-3.5 text-[15px] font-medium" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: fieldErrors.email ? 'var(--danger-border)' : 'var(--border-strong)', color: 'var(--text-primary)' }} />
                      {fieldErrors.email && <p role="alert" className="mt-1.5 flex items-start gap-1.5 text-[13px] font-medium" style={{ color: 'var(--danger-fg)' }}><AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" /><span>{fieldErrors.email}</span></p>}
                    </div>

                    {mode !== 'reset' && (
                      <div>
                        <label htmlFor="auth-password" className="block text-[14px] font-semibold">Kata sandi</label>
                        <div className="relative mt-1.5">
                          <input id="auth-password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => { setPassword(e.target.value); if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined })); }} placeholder="Minimal 8 karakter" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} aria-invalid={Boolean(fieldErrors.password)} className="min-h-[46px] w-full rounded-[8px] border pl-3.5 pr-11 text-[15px] font-medium" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: fieldErrors.password ? 'var(--danger-border)' : 'var(--border-strong)', color: 'var(--text-primary)' }} />
                          <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'} className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[6px]" style={{ color: 'var(--text-secondary)' }}>
                            {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                          </button>
                        </div>
                        {fieldErrors.password && <p role="alert" className="mt-1.5 flex items-start gap-1.5 text-[13px] font-medium" style={{ color: 'var(--danger-fg)' }}><AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" /><span>{fieldErrors.password}</span></p>}
                      </div>
                    )}

                    {errorInfo && (
                      <div role="alert" className="kendali-spring-in rounded-[10px] border p-3.5 text-[14px]" style={{ color: 'var(--danger-fg)', backgroundColor: 'var(--danger-bg)', borderColor: 'var(--danger-border)' }}>
                        <p className="flex items-center gap-1.5 font-bold"><AlertCircle className="h-4 w-4 flex-shrink-0" aria-hidden="true" />{errorInfo.title}</p>
                        <p className="mt-1 leading-snug">{errorInfo.message}</p>
                        <p className="mt-1.5 text-[13px] font-medium opacity-95">Solusi: {errorInfo.hint}</p>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          {errorInfo.action === 'reset' && <button type="button" onClick={() => switchMode('reset')} className="rounded-[6px] border px-2.5 py-1 text-[12px] font-bold" style={{ borderColor: 'var(--danger-border)' }}>Reset kata sandi</button>}
                          {errorInfo.action === 'login' && <button type="button" onClick={() => switchMode('login')} className="rounded-[6px] border px-2.5 py-1 text-[12px] font-bold" style={{ borderColor: 'var(--danger-border)' }}>Ke tab Masuk</button>}
                          {errorInfo.action === 'demo' && <button type="button" onClick={onEnterDemo} className="rounded-[6px] border px-2.5 py-1 text-[12px] font-bold" style={{ borderColor: 'var(--danger-border)' }}>Masuk Mode Demo</button>}
                        </div>
                      </div>
                    )}

                    {message && (
                      <div role="status" className="kendali-spring-in rounded-[10px] border p-3.5 text-[14px] font-medium" style={{ color: 'var(--success-fg)', backgroundColor: 'var(--success-bg)', borderColor: 'var(--success-border)' }}>
                        {message}
                      </div>
                    )}

                    <button ref={submitBtnRef} type="submit" disabled={loading} data-loading={loading} className="kendali-btn-progress min-h-[48px] w-full rounded-[8px] border text-[15px] font-bold transition-colors" style={{ backgroundColor: 'var(--bg-surface-elevated)', color: 'var(--text-primary)', borderColor: 'var(--border-strong)' }}>
                      {loading ? 'Memproses...' : mode === 'login' ? 'Masuk' : mode === 'register' ? 'Daftar akun' : 'Kirim tautan reset'}
                    </button>
                  </form>
                </div>
              )}
            </SpotlightTiltCard>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-[1160px] flex-1 px-5 py-12 md:px-10 md:py-16">
        <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono-num text-[12px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-secondary)' }}>Alur Kerja</p>
            <h2 className="font-display mt-1 text-2xl font-bold tracking-tight md:text-3xl">Tiga langkah, semua terkendali.</h2>
          </div>
          <p className="max-w-sm text-[14px] font-medium" style={{ color: 'var(--text-secondary)' }}>Langsung buka, cek tenggat, dan selesaikan tugas tim tanpa menu berbelit.</p>
        </div>

        <div className="-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-2 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 md:pb-0">
          {[
            { num: '01', title: 'Kelompokkan Organisasi', desc: 'Pisahkan kepanitiaan, kegiatan, dan anggota dalam satu ruang rapi.' },
            { num: '02', title: 'Pantau Tenggat WIB', desc: 'Alarm otomatis H-7, H-3, H-1, hari ini, hingga tugas terlambat.' },
            { num: '03', title: 'Selesaikan Sekali Klik', desc: 'Tandai selesai cepat, lengkap dengan Urungkan jika salah tekan.' },
          ].map((step, i) => (
            <SpotlightTiltCard key={step.num} className="kendali-scroll-reveal min-w-[260px] flex-shrink-0 snap-start rounded-[14px] border p-5 md:min-w-0" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', animationDelay: `${i * 70}ms` }}>
              <div className="mb-4 flex h-24 items-center justify-between overflow-hidden rounded-[10px] border px-4" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                <span className="font-mono-num text-3xl font-bold">{step.num}</span>
                <svg viewBox="0 0 96 48" className="h-12 w-24" aria-hidden="true">
                  {i === 0 && (<><rect x="6" y="8" width="36" height="14" rx="4" fill="currentColor" fillOpacity="0.16" /><rect x="6" y="26" width="52" height="14" rx="4" fill="currentColor" fillOpacity="0.28" /><circle cx="78" cy="24" r="12" fill="none" stroke="currentColor" strokeOpacity="0.45" strokeWidth="2" /></>)}
                  {i === 1 && (<><line x1="8" y1="36" x2="88" y2="36" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" /><rect x="14" y="20" width="12" height="16" rx="2" fill="currentColor" fillOpacity="0.25" /><rect x="36" y="12" width="12" height="24" rx="2" fill="currentColor" fillOpacity="0.45" /><rect x="58" y="6" width="12" height="30" rx="2" fill="currentColor" fillOpacity="0.85" /></>)}
                  {i === 2 && (<><circle cx="48" cy="24" r="18" fill="none" stroke="currentColor" strokeOpacity="0.3" strokeWidth="2" strokeDasharray="4 4" /><path d="M39 24l6 6 12-12" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></>)}
                </svg>
              </div>
              <h3 className="font-display text-lg font-bold">{step.title}</h3>
              <p className="mt-1.5 text-[14px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{step.desc}</p>
            </SpotlightTiltCard>
          ))}
        </div>
      </section>

      <footer className="border-t px-5 py-6 md:px-10" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}>
        <div className="mx-auto flex max-w-[1160px] flex-col gap-2 text-[13px] font-medium sm:flex-row sm:items-center sm:justify-between" style={{ color: 'var(--text-secondary)' }}>
          <div className="flex items-center gap-2"><BrandLogo size={20} /><span className="font-bold" style={{ color: 'var(--text-primary)' }}>Kendali</span><span>• Pemantau Tugas Organisasi</span></div>
          <span>Mode Demo Lokal • Sinkronisasi Supabase • Dukungan 2FA TOTP</span>
        </div>
      </footer>
    </div>
  );
}