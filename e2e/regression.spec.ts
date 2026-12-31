import { test, expect } from '@playwright/test'

test.describe('Regresi alur organisasi, kegiatan, anggota, tugas, dan impor CSV', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Coba Mode Demo Instan' }).click()
    await expect(page.getByRole('heading', { name: 'Ringkasan' })).toBeVisible()
  })

  test('membuat organisasi baru mengarahkan ke tab Anggota lalu bisa menambah anggota dan tugas', async ({ page }) => {
    await page.getByRole('button', { name: '+ Organisasi' }).click()
    const orgDialog = page.getByRole('dialog', { name: 'Tambah Organisasi / Kepanitiaan' })
    await expect(orgDialog).toBeVisible()

    await orgDialog.getByRole('textbox', { name: 'Nama organisasi / kepanitiaan' }).fill('Panitia Uji E2E')
    await orgDialog.getByRole('button', { name: 'Simpan Organisasi' }).click()
    await expect(orgDialog).toBeHidden()
    await expect(page.getByRole('heading', { name: 'Tambah Anggota Organisasi' })).toBeVisible()

    await page.locator('#m-name').fill('Rian Pratama')
    await page.locator('#m-role').fill('Koordinator Acara')
    await page.locator('#m-phone').fill('081234567890')
    await expect(page.locator('#m-phone')).toHaveValue('0812-3456-7890')
    await page.getByRole('button', { name: 'Tambah anggota' }).click()
    await expect(page.getByRole('heading', { name: 'Rian Pratama' })).toBeVisible()

    await page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('button', { name: 'Kegiatan' }).click()
    await page.locator('#act-name').fill('Seminar Uji 2027')
    await page.getByRole('button', { name: 'Simpan kegiatan' }).click()
    await expect(page.getByRole('heading', { name: 'Seminar Uji 2027' })).toBeVisible()

    await page.getByRole('button', { name: 'Buat tugas baru' }).click()
    await page.locator('#t-title').fill('Poster Seminar Uji')
    await page.locator('#t-pic').selectOption({ label: 'Rian Pratama (Koordinator Acara)' })
    await page.getByRole('button', { name: 'Buat tugas', exact: true }).click()

    await page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('button', { name: 'Tugas' }).click()
    await expect(page.getByRole('button', { name: 'Poster Seminar Uji', exact: true })).toBeVisible()
  })

  test('impor CSV tugas menampilkan pratinjau validasi, duplikat, dan berhasil mengimpor baris valid', async ({ page }) => {
    await page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('button', { name: 'Pengaturan' }).click()

    const csvPayload = [
      'Judul,Kategori,Fase,Prioritas,PIC,Mulai,Deadline,Status,Progres (%),Status Review,Catatan Revisi',
      'Tugas Baru CSV,Desain,Pra-acara,Tinggi,[DEMO] Koordinator Desain,2026-12-30,2027-01-05,Dikerjakan,40,Menunggu review,',
      '[DEMO] Finalisasi poster utama dan banner panggung,Desain,Pra-acara,Mendesak,[DEMO] Koordinator Desain,2026-12-24,2026-12-30,Revisi,80,Perlu revisi,Catatan lama',
      ',Desain,Pra-acara,Sedang,[DEMO] Koordinator Desain,2026-12-30,2027-01-05,Belum dikerjakan,0,Belum diajukan,',
    ].join('\n')

    const csvInput = page.locator('input[type="file"][accept=".csv,text/csv"]')
    await csvInput.setInputFiles({
      name: 'uji-tugas.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csvPayload, 'utf-8'),
    })

    await expect(page.getByText(/Pratinjau Impor CSV: 1 siap impor, 1 duplikat, 1 error/)).toBeVisible()
    await page.getByRole('button', { name: 'Impor 1 tugas valid' }).click()
    await expect(page.getByText('1 tugas valid berhasil diimpor.')).toBeVisible()

    await page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('button', { name: 'Tugas' }).click()
    await expect(page.getByRole('button', { name: 'Tugas Baru CSV', exact: true })).toBeVisible()
  })
})
