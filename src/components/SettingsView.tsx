import { useRef, useState } from 'react';
import type { SupabaseConfig } from '../services/storage';
import { getSupabaseClient, testSupabaseConnection } from '../services/supabase';
import type { Member, Task, ThemeMode } from '../types/domain';
import { todayJakartaISO } from '../utils/deadline';
import { type CsvTaskImportResult, type CsvTaskPreviewRow, parseTasksCsvImport } from '../utils/formHelpers';
import { validateJsonBackupFile } from '../utils/security';

interface SettingsViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  supabaseConfig: SupabaseConfig;
  onSaveSupabaseConfig: (cfg: SupabaseConfig) => void;
  onExportJSON: () => void;
  onImportJSON: (text: string) => void;
  onImportTasksCsv?: (rows: CsvTaskPreviewRow[]) => void;
  existingTasks?: Task[];
  members?: Member[];
  canImportCsv?: boolean;
  onResetDemo: () => void;
  isDemoMode: boolean;
  onSignOut: () => void;
}

export function SettingsView({
  theme,
  onToggleTheme,
  supabaseConfig,
  onSaveSupabaseConfig,
  onExportJSON,
  onImportJSON,
  onImportTasksCsv,
  existingTasks = [],
  members = [],
  canImportCsv = false,
  onResetDemo,
  isDemoMode,
  onSignOut,
}: SettingsViewProps) {
  const [url, setUrl] = useState(supabaseConfig.url);
  const [anonKey, setAnonKey] = useState(supabaseConfig.anonKey);
  const [statusMsg, setStatusMsg] = useState('');
  const [statusError, setStatusError] = useState('');
  const [csvPreview, setCsvPreview] = useState<CsvTaskImportResult | null>(null);
  const [csvMessage, setCsvMessage] = useState('');
  const [csvError, setCsvError] = useState('');
  const [mfaSecret, setMfaSecret] = useState('');
  const [mfaFactorId, setMfaFactorId] = useState('');
  const [mfaVerifyCode, setMfaVerifyCode] = useState('');
  const [mfaMessage, setMfaMessage] = useState('');
  const [mfaError, setMfaError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const csvFileRef = useRef<HTMLInputElement>(null);

  async function handleTest() {
    setStatusMsg('');
    setStatusError('');
    const result = await testSupabaseConnection({ url: url.trim(), anonKey: anonKey.trim() });
    if (result.ok) setStatusMsg(result.message);
    else setStatusError(result.message);
  }

  function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    onSaveSupabaseConfig({ url: url.trim(), anonKey: anonKey.trim() });
    setStatusMsg('Pengaturan server disimpan di browser ini.');
    setStatusError('');
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const validation = validateJsonBackupFile(file);
    if (!validation.ok) {
      setStatusMsg('');
      setStatusError(validation.message);
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        onImportJSON(String(reader.result ?? ''));
        setStatusMsg('Cadangan JSON berhasil dipulihkan.');
        setStatusError('');
      } catch {
        setStatusError('File JSON tidak valid atau struktur tidak sesuai.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function handleCsvFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvMessage('');
    setCsvError('');
    if (file.size > 5 * 1024 * 1024) {
      setCsvError('Ukuran file CSV melebihi batas 5 MB.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const result = parseTasksCsvImport(String(reader.result ?? ''), existingTasks, members, todayJakartaISO());
        if (result.rows.length === 0) {
          setCsvPreview(null);
          setCsvError('File CSV kosong atau tidak memiliki baris tugas.');
          return;
        }
        setCsvPreview(result);
      } catch {
        setCsvPreview(null);
        setCsvError('Gagal membaca struktur file CSV.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function handleConfirmCsvImport() {
    if (!csvPreview || !onImportTasksCsv) return;
    const validRows = csvPreview.rows.filter((r) => !r.error && !r.isDuplicate);
    if (validRows.length === 0) {
      setCsvError('Tidak ada baris baru yang valid untuk diimpor.');
      return;
    }
    onImportTasksCsv(validRows);
    setCsvMessage(`${validRows.length} tugas valid berhasil diimpor.`);
    setCsvError('');
    setCsvPreview(null);
  }

  async function handleEnrollMfa() {
    setMfaMessage('');
    setMfaError('');
    const client = getSupabaseClient(supabaseConfig);
    if (!client || isDemoMode) {
      setMfaError('Verifikasi kode HP hanya aktif saat masuk menggunakan akun Supabase.');
      return;
    }
    const { data, error } = await client.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Kendali Authenticator' });
    if (error || !data) {
      setMfaError('Gagal memulai pendaftaran kode keamanan. Pastikan sesi login masih aktif.');
      return;
    }
    setMfaFactorId(data.id);
    setMfaSecret(data.totp.secret);
    setMfaMessage('Salin kode rahasia di bawah ke aplikasi autentikator di HP, lalu masukkan 6 digit angka yang muncul.');
  }

  async function handleConfirmMfa(e: React.FormEvent) {
    e.preventDefault();
    setMfaMessage('');
    setMfaError('');
    const client = getSupabaseClient(supabaseConfig);
    if (!client || !mfaFactorId) return;
    const code = mfaVerifyCode.replace(/\D/g, '').slice(0, 6);
    if (code.length !== 6) {
      setMfaError('Masukkan 6 digit angka.');
      return;
    }
    const { error } = await client.auth.mfa.challengeAndVerify({ factorId: mfaFactorId, code });
    if (error) {
      setMfaError('Kode tidak cocok. Coba periksa waktu di HP lalu masukkan kode terbaru.');
      return;
    }
    setMfaSecret('');
    setMfaFactorId('');
    setMfaVerifyCode('');
    setMfaMessage('Keamanan dua langkah berhasil diaktifkan untuk akun ini.');
  }

  return (
    <div className="max-w-3xl space-y-6">
      <section className="rounded-[10px] border p-5 sm:p-6" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
        <h2 className="font-display text-lg font-semibold">Tampilan & Akun</h2>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium">Tema layar</p>
            <p className="mt-0.5 text-[13px]" style={{ color: 'var(--text-secondary)' }}>
              Saat ini memakai {theme === 'dark' ? 'Tema Gelap' : 'Tema Terang'}.
            </p>
          </div>
          <button type="button" onClick={onToggleTheme} className="min-h-[44px] rounded-[6px] border px-4 text-sm font-medium" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}>
            Ganti ke {theme === 'dark' ? 'Tema Terang' : 'Tema Gelap'}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
          <div>
            <p className="text-sm font-medium">{isDemoMode ? 'Mode Demo Lokal aktif' : 'Sesi akun tersambung'}</p>
            <p className="mt-0.5 max-w-[60ch] text-[13px]" style={{ color: 'var(--text-secondary)' }}>
              {isDemoMode ? 'Seluruh data uji coba disimpan di browser ini tanpa dikirim ke server.' : 'Data organisasi disinkronkan dengan server Supabase yang terhubung.'}
            </p>
          </div>
          <button type="button" onClick={onSignOut} className="min-h-[44px] rounded-[6px] border px-4 text-sm font-medium" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}>
            {isDemoMode ? 'Kembali ke Halaman Masuk' : 'Keluar akun'}
          </button>
        </div>
      </section>

      <section className="rounded-[10px] border p-5 sm:p-6" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
        <h2 className="font-display text-lg font-semibold">Keamanan Dua Langkah (Kode 6 Digit HP)</h2>
        <p className="mt-1.5 max-w-[65ch] text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Tambahkan permintaan kode 6 digit dari aplikasi autentikator (seperti Google Authenticator) setiap kali masuk agar akun lebih aman jika kata sandi bocor.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={handleEnrollMfa} disabled={isDemoMode} className="min-h-[44px] rounded-[6px] border px-4 text-sm font-medium disabled:opacity-50" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}>
            Aktifkan Verifikasi 2 Langkah
          </button>
        </div>
        {mfaSecret && (
          <form onSubmit={handleConfirmMfa} className="mt-4 space-y-3 rounded-[8px] border p-4" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}>
            <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>Kunci penyiapan:</p>
            <p className="font-mono-num break-all text-sm font-semibold">{mfaSecret}</p>
            <div>
              <label htmlFor="mfa-enroll-code" className="block text-sm font-medium">Kode 6 digit</label>
              <input id="mfa-enroll-code" type="text" inputMode="numeric" maxLength={6} value={mfaVerifyCode} onChange={(e) => setMfaVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="123456" className="font-mono-num mt-1.5 min-h-[44px] w-44 rounded-[6px] border px-3 py-2 text-sm" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }} />
            </div>
            <button type="submit" className="min-h-[44px] rounded-[6px] px-4 text-sm font-semibold" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}>
              Konfirmasi & Aktifkan
            </button>
          </form>
        )}
        {mfaMessage && <p role="status" className="mt-3 text-sm" style={{ color: 'var(--success-fg)' }}>{mfaMessage}</p>}
        {mfaError && <p role="alert" className="mt-3 text-sm" style={{ color: 'var(--danger-fg)' }}>{mfaError}</p>}
      </section>

      <section className="rounded-[10px] border p-5 sm:p-6" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
        <h2 className="font-display text-lg font-semibold">Cadangan & Pemulihan Data</h2>
        <p className="mt-1.5 max-w-[65ch] text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Simpan salinan data organisasi ke file JSON secara berkala. Paket Supabase gratis tidak membuat cadangan otomatis dan dapat menjeda proyek setelah 7 hari tanpa aktivitas. Batas ukuran impor: 5 MB.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={onExportJSON} className="min-h-[44px] rounded-[6px] px-4 text-sm font-semibold" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}>
            Ekspor cadangan JSON
          </button>
          <button type="button" disabled={!isDemoMode} onClick={() => fileRef.current?.click()} className="min-h-[44px] rounded-[6px] border px-4 text-sm font-medium disabled:opacity-50" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}>
            Pulihkan dari JSON
          </button>
          <button type="button" disabled={!canImportCsv || !onImportTasksCsv} onClick={() => csvFileRef.current?.click()} className="min-h-[44px] rounded-[6px] border px-4 text-sm font-medium disabled:opacity-50" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}>
            Impor Tugas CSV
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={handleFileChange} />
          <input ref={csvFileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleCsvFileChange} />
          {isDemoMode && (
            <button type="button" onClick={onResetDemo} className="min-h-[44px] rounded-[6px] border px-4 text-sm font-medium" style={{ borderColor: 'var(--danger-border)', color: 'var(--danger-fg)' }}>
              Reset data demo
            </button>
          )}
        </div>
        {csvPreview && (
          <div className="mt-4 space-y-3 rounded-[8px] border p-4" style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-canvas)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <p className="font-semibold">
                Pratinjau Impor CSV: {csvPreview.validCount} siap impor, {csvPreview.duplicateCount} duplikat, {csvPreview.errorCount} error
              </p>
              <button type="button" onClick={() => setCsvPreview(null)} className="min-h-[36px] rounded-[6px] border px-3 text-xs font-medium" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                Batal
              </button>
            </div>
            <div className="max-h-48 overflow-auto rounded-[6px] border text-xs" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}>
              <table className="w-full min-w-[520px] text-left">
                <thead>
                  <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                    <th className="px-2.5 py-2">Baris</th>
                    <th className="px-2.5 py-2">Judul</th>
                    <th className="px-2.5 py-2">PIC</th>
                    <th className="px-2.5 py-2">Deadline</th>
                    <th className="px-2.5 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {csvPreview.rows.map((r) => (
                    <tr key={r.rowNumber}>
                      <td className="font-mono-num px-2.5 py-1.5">{r.rowNumber}</td>
                      <td className="px-2.5 py-1.5 font-medium">{r.title || '(kosong)'}</td>
                      <td className="px-2.5 py-1.5" style={{ color: 'var(--text-secondary)' }}>{r.picName || '-'}</td>
                      <td className="font-mono-num px-2.5 py-1.5" style={{ color: 'var(--text-secondary)' }}>{r.deadline}</td>
                      <td className="px-2.5 py-1.5">
                        {r.error ? (
                          <span style={{ color: 'var(--danger-fg)' }}>{r.error}</span>
                        ) : r.isDuplicate ? (
                          <span style={{ color: 'var(--warning-fg)' }}>Duplikat (dilewati)</span>
                        ) : (
                          <span style={{ color: 'var(--success-fg)' }}>Valid</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={csvPreview.validCount === 0}
                onClick={handleConfirmCsvImport}
                className="min-h-[44px] rounded-[6px] px-4 text-sm font-semibold disabled:opacity-45"
                style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}
              >
                Impor {csvPreview.validCount} tugas valid
              </button>
            </div>
          </div>
        )}
        {csvMessage && <p role="status" className="mt-3 text-sm" style={{ color: 'var(--success-fg)' }}>{csvMessage}</p>}
        {csvError && <p role="alert" className="mt-3 text-sm" style={{ color: 'var(--danger-fg)' }}>{csvError}</p>}
        {!isDemoMode && (
          <p className="mt-3 text-[13px]" style={{ color: 'var(--text-secondary)' }}>
            Pemulihan dari JSON hanya tersedia di Mode Demo karena belum mengirim data ke server.
          </p>
        )}
      </section>

      <form onSubmit={handleSaveConfig} className="rounded-[10px] border p-5 sm:p-6" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
        <h2 className="font-display text-lg font-semibold">Koneksi Server Supabase (Untuk Admin)</h2>
        <p className="mt-1.5 max-w-[65ch] text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Isi alamat proyek dan kunci publik (anon/publishable key) dari dashboard Supabase. Jangan pernah memasukkan kunci rahasia server di halaman ini.
        </p>
        <div className="mt-4 space-y-3.5">
          <div>
            <label htmlFor="sb-url" className="block text-sm font-medium">Alamat proyek (Project URL)</label>
            <input id="sb-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://your-project.supabase.co" className="mt-1.5 min-h-[44px] w-full rounded-[6px] border px-3 py-2 text-sm" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }} />
          </div>
          <div>
            <label htmlFor="sb-key" className="block text-sm font-medium">Kunci publik (Anon public key)</label>
            <input id="sb-key" type="password" value={anonKey} onChange={(e) => setAnonKey(e.target.value)} placeholder="eyJhbGciOiJIUzI1NiIs..." className="mt-1.5 min-h-[44px] w-full rounded-[6px] border px-3 py-2 text-sm" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }} />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={handleTest} className="min-h-[44px] rounded-[6px] border px-4 text-sm font-medium" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}>
            Uji koneksi
          </button>
          <button type="submit" className="min-h-[44px] rounded-[6px] px-4 text-sm font-semibold" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-fg)' }}>
            Simpan pengaturan
          </button>
        </div>
        {statusMsg && <p role="status" className="mt-3 text-sm" style={{ color: 'var(--success-fg)' }}>{statusMsg}</p>}
        {statusError && <p role="alert" className="mt-3 text-sm" style={{ color: 'var(--danger-fg)' }}>{statusError}</p>}
      </form>
    </div>
  );
}
