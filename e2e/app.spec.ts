import { test, expect } from '@playwright/test'

test.describe('Aplikasi Monitoring Tugas Organisasi (Kendali)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Coba Mode Demo Instan' }).click()
    await expect(page.getByRole('heading', { name: 'Ringkasan' })).toBeVisible()
  })

  test('menampilkan identitas Kendali, mode demo, dan ringkasan dashboard', async ({ page }) => {
    await expect(page.getByText('Kendali').first()).toBeVisible()
    await expect(page.getByText('DEMO', { exact: true })).toBeVisible()
    await expect(page.getByText('[DEMO] Seminar Nasional Teknologi').first()).toBeVisible()
  })

  test('dapat beralih ke tab Tugas, memfilter pencarian, dan menghapus pencarian', async ({ page }) => {
    await page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('button', { name: 'Tugas' }).click()
    const searchInput = page.getByPlaceholder('Cari tugas, kategori, atau PIC...')
    await expect(searchInput).toBeVisible()

    await searchInput.fill('poster')
    await expect(page.getByRole('button', { name: '[DEMO] Finalisasi poster utama dan banner panggung', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: '[DEMO] Pengiriman surat undangan pembicara', exact: true })).not.toBeVisible()

    await page.getByRole('button', { name: 'Hapus pencarian' }).click()
    await expect(page.getByRole('button', { name: '[DEMO] Pengiriman surat undangan pembicara', exact: true })).toBeVisible()
  })

  test('dapat membuka modal ubah tugas, melihat pratinjau, dan menutup modal', async ({ page }) => {
    await page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('button', { name: 'Tugas' }).click()
    await page.getByRole('button', { name: '[DEMO] Finalisasi poster utama dan banner panggung', exact: true }).click()

    await expect(page.getByRole('heading', { name: 'Ubah Tugas' })).toBeVisible()
    await page.getByRole('button', { name: 'Pratinjau' }).click()
    await expect(page.getByText('Pratinjau sebelum simpan')).toBeVisible()
    await page.getByRole('button', { name: 'Tutup modal tugas' }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
  })

  test('dapat membuka Pengaturan, melihat opsi cadangan JSON dan impor CSV', async ({ page }) => {
    await page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('button', { name: 'Pengaturan' }).click()
    await expect(page.getByRole('heading', { name: 'Cadangan & Pemulihan Data' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Ekspor cadangan JSON' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Pulihkan dari JSON' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Impor Tugas CSV' })).toBeVisible()
  })
})
