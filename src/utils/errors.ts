export interface FriendlyError {
  title: string;
  message: string;
  hint: string;
  action?: 'reset' | 'demo' | 'retry' | 'login';
}

export function friendlyAuthError(raw: string): FriendlyError {
  const lower = raw.toLowerCase();
  if (lower.includes('invalid login credentials') || lower.includes('invalid credentials')) {
    return {
      title: 'Email atau kata sandi salah',
      message: 'Kombinasi email dan kata sandi belum cocok dengan akun terdaftar.',
      hint: 'Periksa ejaan email dan tombol Caps Lock, pilih Lupa sandi, atau coba Mode Demo.',
      action: 'reset',
    };
  }
  if (lower.includes('email not confirmed')) {
    return {
      title: 'Email belum diverifikasi',
      message: 'Akun sudah dibuat, tetapi tautan konfirmasi di email belum diklik.',
      hint: 'Buka kotak masuk (cek juga Spam/Promosi), klik tautan verifikasi, lalu masuk lagi.',
      action: 'login',
    };
  }
  if (lower.includes('user already registered') || lower.includes('already exists')) {
    return {
      title: 'Email sudah terdaftar',
      message: 'Alamat email ini sudah memiliki akun di Kendali.',
      hint: 'Beralih ke tab Masuk menggunakan kata sandi Anda, atau gunakan Lupa sandi.',
      action: 'login',
    };
  }
  if (lower.includes('password should be at least') || lower.includes('weak password')) {
    return {
      title: 'Kata sandi terlalu lemah',
      message: 'Kata sandi belum memenuhi syarat keamanan minimal.',
      hint: 'Gunakan minimal 8 karakter dengan kombinasi huruf besar, huruf kecil, dan angka.',
    };
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return {
      title: 'Terlalu banyak percobaan',
      message: 'Permintaan dibatasi sementara demi keamanan akun Anda.',
      hint: 'Tunggu 1 sampai 2 menit sebelum mencoba lagi, atau gunakan Mode Demo.',
      action: 'demo',
    };
  }
  if (lower.includes('failed to fetch') || lower.includes('network') || lower.includes('timeout')) {
    return {
      title: 'Koneksi jaringan bermasalah',
      message: 'Perangkat tidak dapat menghubungi server saat ini.',
      hint: 'Pastikan internet aktif dan konfigurasi Supabase benar, lalu tekan coba lagi.',
      action: 'retry',
    };
  }
  if (lower.includes('totp') || lower.includes('invalid mfa') || lower.includes('verification code')) {
    return {
      title: 'Kode verifikasi tidak valid',
      message: 'Kode 6 digit yang dimasukkan salah atau sudah kedaluwarsa.',
      hint: 'Pastikan jam perangkat sinkron otomatis, lalu masukkan kode terbaru.',
    };
  }
  return {
    title: 'Gagal memproses permintaan',
    message: raw || 'Terjadi kendala tak terduga saat memproses data.',
    hint: 'Periksa kembali isian Anda dan koneksi internet, lalu coba lagi.',
    action: 'retry',
  };
}

export function validateEmailField(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return 'Email wajib diisi. Contoh: nama@organisasi.id';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return 'Format email belum valid. Pastikan ada "@" dan domain seperti .com atau .id.';
  }
  return '';
}

export function validatePasswordField(value: string, isRegister: boolean): string {
  if (!value) return 'Kata sandi wajib diisi.';
  if (isRegister && value.length < 8) {
    return 'Minimal 8 karakter agar akun aman. Tambahkan huruf dan angka.';
  }
  return '';
}

export function validateOrgFields(name: string, code: string): { name?: string; code?: string } {
  const errors: { name?: string; code?: string } = {};
  const trimmedName = name.trim();
  if (trimmedName.length < 2) {
    errors.name = 'Nama organisasi minimal 2 karakter. Contoh: Panitia Seminar 2027.';
  } else if (trimmedName.length > 60) {
    errors.name = 'Nama organisasi maksimal 60 karakter agar rapi di header.';
  }
  const trimmedCode = code.trim();
  if (trimmedCode && !/^[A-Za-z0-9-]{2,10}$/.test(trimmedCode)) {
    errors.code = 'Kode hanya boleh huruf, angka, atau tanda hubung (2 sampai 10 karakter).';
  }
  return errors;
}

export function suggestOrgCode(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return words.map((w) => w[0]).join('').replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase() || 'ORG';
  }
  return name.replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase() || 'ORG';
}
