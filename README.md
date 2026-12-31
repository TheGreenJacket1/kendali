# Kendali

Kendali adalah aplikasi web pemantau tugas kepanitiaan dan organisasi lintas kegiatan.

## Fitur

- **Multi-organisasi & kegiatan**: kelompokkan kepanitiaan, kegiatan, dan anggota dalam ruang kerja terpisah melalui pemilih cepat di header atau tombol **+ Organisasi**.
- **Pemantauan tugas & tenggat WIB**: alarm otomatis untuk status Terlambat, Hari Ini, H-1, H-3, dan H-7.
- **Filter cepat & aksi sekali klik**: filter **Tugas Saya**, filter **Mendesak**, tombol **Selesai** sekali klik lengkap dengan notifikasi **Urungkan (Undo)** yang dapat digeser untuk ditutup.
- **Tautan berbagi tanpa login & hak akses**: bagikan kegiatan via tautan baca atau edit progres (bisa dibatasi per anggota) lengkap dengan pembatasan peran `Admin`, `Lead`, dan `Member` di antarmuka maupun database.
- **Ringkasan & visualisasi**: kartu angka interaktif, grafik distribusi status, beban tugas per anggota, serta daftar tugas yang perlu perhatian segera.
- **Riwayat, Sampah & cadangan data**: pencatatan aktivitas, pemulihan item terhapus sementara, serta ekspor/impor data dalam format JSON.
- **Mode Demo & Supabase**: bisa dicoba langsung di browser tanpa server atau dihubungkan ke Supabase Auth (mendukung 2FA TOTP) dan Row Level Security (RLS).
- **Antarmuka adaptif**: tema gelap dan terang, sidebar yang dapat diciutkan, navigasi bawah dan panel geser untuk ponsel, serta animasi yang menghormati pengaturan `prefers-reduced-motion`.

## Cara Menggunakan

1. Pasang dependensi:

```bash
npm install
```

2. Jalankan aplikasi di lokal:

```bash
npm run dev
```

3. Buka alamat lokal yang ditampilkan di terminal.
   - **Mode Demo**: klik **Coba Mode Demo Instan** pada halaman awal untuk mencoba seluruh fitur secara offline dengan data contoh di browser.
   - **Mode Supabase (opsional)**: salin `.env.example` menjadi `.env`, isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`, lalu jalankan migrasi SQL pada folder `supabase/migrations/` di proyek Supabase Anda.

4. Periksa tipe data dan jalankan pengujian (opsional):

```bash
npm run typecheck
npm test
```

## Kredit

- [React](https://react.dev/)
- [Vite](https://vite.dev/)
- [Tailwind CSS](https://tailwindcss.com/)
- [GSAP & ScrollTrigger](https://gsap.com/)
- [Supabase](https://supabase.com/)
- [Recharts](https://recharts.org/)
- [Lucide Icons](https://lucide.dev/)
- [Google Fonts](https://fonts.google.com/) (Space Grotesk, Plus Jakarta Sans, IBM Plex Mono)
