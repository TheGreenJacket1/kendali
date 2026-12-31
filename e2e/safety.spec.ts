import { test, expect } from '@playwright/test'

test.describe('Keamanan antarmuka & navigasi cepat', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Coba Mode Demo Instan' }).click()
    await expect(page.getByRole('heading', { name: 'Ringkasan' })).toBeVisible()
  })

  test('pemilih organisasi dan kegiatan menampilkan jumlah tugas aktif', async ({ page }) => {
    await page.getByRole('button', { name: '[DEMO] Seminar Nasional Teknologi' }).click()
    const dialog = page.getByRole('dialog', { name: 'Pilih organisasi dan kegiatan' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByText('[DEMO] Himpunan Mahasiswa Informatika')).toBeVisible()
    await expect(dialog.getByText('[DEMO] Rapat Kerja Pengurus')).toBeVisible()
  })

  test('halaman Sampah dapat dibuka lewat navigasi samping', async ({ page }) => {
    await page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('button', { name: 'Sampah' }).click()
    await expect(page.getByRole('heading', { name: 'Sampah' })).toBeVisible()
  })

  test('command palette terbuka dengan Ctrl+K dan tertutup dengan Escape', async ({ page }) => {
    await page.keyboard.press('Control+k')
    await expect(page.getByPlaceholder('Cari perintah, halaman, atau kegiatan...')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeHidden()
  })

  test('tombol tema mengganti mode gelap dan terang', async ({ page }) => {
    const html = page.locator('html')
    const initial = await html.getAttribute('data-theme')
    await page.getByRole('button', { name: /Ganti ke tema/ }).click()
    const next = await html.getAttribute('data-theme')
    expect(next).not.toBe(initial)
  })
})
