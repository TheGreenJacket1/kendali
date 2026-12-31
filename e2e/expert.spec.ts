import { test, expect } from '@playwright/test'

test.describe('Alur lanjutan & responsif mobile', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Coba Mode Demo Instan' }).click()
    await expect(page.getByRole('heading', { name: 'Ringkasan' })).toBeVisible()
  })

  test('modal buat tugas baru terbuka lewat tombol Buat tugas dan tertutup dengan Escape', async ({ page }) => {
    await page.getByRole('button', { name: 'Buat tugas baru' }).click()
    await expect(page.getByRole('heading', { name: 'Buat Tugas Baru' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('heading', { name: 'Buat Tugas Baru' })).toBeHidden()
  })

  test('pengelompokan tugas berdasarkan kategori tersedia dan memisahkan grup', async ({ page }) => {
    await page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('button', { name: 'Tugas' }).click()
    const groupSelect = page.locator('#tasks-group')
    await expect(groupSelect).toBeVisible()
    await groupSelect.selectOption('category')
    await expect(page.getByRole('heading', { name: /Administrasi \(/ })).toBeVisible()
  })

  test('riwayat aktivitas memiliki pencarian, filter aksi, batas tampil, dan ekspor CSV', async ({ page }) => {
    await page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('button', { name: 'Riwayat' }).click()
    await expect(page.getByPlaceholder('Cari aksi, detail, atau pelaku...')).toBeVisible()
    await expect(page.getByRole('button', { name: '10', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: '100', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'CSV' })).toBeVisible()
  })

  test.describe('viewport mobile 360px', () => {
    test.use({ viewport: { width: 360, height: 640 } })

    test('navigasi bawah tampil dan tidak ada horizontal overflow', async ({ page }) => {
      const bottomNav = page.getByRole('navigation', { name: 'Navigasi bawah ponsel' })
      await expect(bottomNav).toBeVisible()
      await expect(bottomNav.getByRole('button', { name: 'Ringkasan' })).toBeVisible()
      await expect(bottomNav.getByRole('button', { name: 'Tugas' })).toBeVisible()

      const overflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth - document.documentElement.clientWidth
      })
      expect(overflow).toBeLessThanOrEqual(1)
    })

    test('daftar tugas mobile menampilkan kartu tugas tanpa tabel lebar', async ({ page }) => {
      const bottomNav = page.getByRole('navigation', { name: 'Navigasi bawah ponsel' })
      await bottomNav.getByRole('button', { name: 'Tugas' }).click()
      await expect(page.getByPlaceholder('Cari tugas, kategori, atau PIC...')).toBeVisible()
      const overflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth - document.documentElement.clientWidth
      })
      expect(overflow).toBeLessThanOrEqual(1)
    })
  })
})
