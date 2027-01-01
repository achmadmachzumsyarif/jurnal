import { expect, test, type Page } from '@playwright/test'

const month = (page: Page, name: string) => expect(page.getByRole('heading', { name })).toBeVisible()

async function swipe(page: Page, from: number, to: number) {
  const cdp = await page.context().newCDPSession(page)
  const point = (x: number) => [{ x, y: 400 }]
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(from) })
  for (let i = 1; i <= 5; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(from + ((to - from) * i) / 5) })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-27T10:00:00+07:00'))
  await page.goto('/')
  await page.getByRole('button', { name: 'Kalender' }).tap()
  await month(page, 'Januari 2027')
})

test('tanggal kosong membuka Editor, tanggal terisi membuka Hari', async ({ page }, info) => {
  const day = page.getByRole('button', { name: /^Rabu, 20 Januari/ })
  await day.tap()
  await expect(page.getByLabel('Isi jurnal')).toBeFocused()
  await expect(page.getByLabel('Tanggal catatan')).toHaveValue('2027-01-20')
  await page.keyboard.type('Dari kalender')
  await page.goBack()
  await expect(day).toHaveAccessibleName(/ada catatan/)
  await expect(page.getByRole('button', { name: /^Rabu, 27 Januari/ })).toHaveAttribute('aria-current', 'date')
  await page.screenshot({ path: info.outputPath('kalender.png') })
  await day.tap()
  await expect(page.getByText('Dari kalender')).toBeVisible()
  await page.getByRole('button', { name: /^Hapus/ }).tap()
  await page.getByRole('button', { name: 'Kembali' }).tap()
  await expect(day).toHaveAccessibleName(/tulis catatan/)
})

test('tanggal dan bulan yang belum tiba tidak bisa dibuka', async ({ page }) => {
  await expect(page.getByRole('button', { name: /28 Januari/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Bulan berikutnya' })).toBeDisabled()
  await swipe(page, 300, 80)
  await month(page, 'Januari 2027')
  await page.goto('/#/kalender?bulan=2027-05')
  await month(page, 'Januari 2027')
})

test('pindah bulan lewat panah, geser, dan pilihan bulan', async ({ page }) => {
  await page.getByRole('button', { name: 'Bulan sebelumnya' }).tap()
  await month(page, 'Desember 2026')
  await swipe(page, 80, 300)
  await month(page, 'November 2026')
  await swipe(page, 300, 80)
  await month(page, 'Desember 2026')
  await page.getByLabel('Pilih bulan dan tahun').fill('2025-09')
  await month(page, 'September 2025')
  // Setelah membuka sebuah tanggal, kembali ke bulan yang sama.
  await page.getByRole('button', { name: /^Selasa, 9 September/ }).tap()
  await expect(page.getByLabel('Isi jurnal')).toBeFocused()
  await page.goBack()
  await month(page, 'September 2025')
  // Pindah bulan tidak menumpuk di riwayat.
  await page.goBack()
  await expect(page.getByText('Mulai dari satu kalimat')).toBeVisible()
})

test('ketukan pertama setelah jentikan cepat tetap berfungsi', async ({ page }) => {
  await swipe(page, 80, 300)
  await month(page, 'Desember 2026')
  await page.getByRole('button', { name: /^Selasa, 8 Desember/ }).tap()
  await expect(page.getByLabel('Tanggal catatan')).toHaveValue('2026-12-08')
})

test('bulan enam minggu muat tanpa melebar', async ({ page }, info) => {
  await page.goto('/#/kalender?bulan=2026-08')
  await month(page, 'Agustus 2026')
  await page.goto('/#/kalender?bulan=2026-09')
  await month(page, 'September 2026')
  expect(await page.evaluate(() => [...document.querySelectorAll('#root *')].every((e) => e.getBoundingClientRect().right <= innerWidth + 1))).toBe(true)
  await page.goto('/#/kalender?bulan=2026-08')
  const write = page.getByRole('button', { name: 'Tulis hari ini' })
  // Di layar pendek halaman bisa digulir sampai tombolnya bebas dari navigasi.
  await page.locator('main').evaluate((m) => m.scrollTo(0, m.scrollHeight))
  await page.screenshot({ path: info.outputPath('enam-minggu.png') })
  const nav = (await page.getByRole('navigation').boundingBox())!
  const box = (await write.boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(nav.y)
})

test('tombol Tulis dan navigasi tidak bertumpuk saat dibuka di tab Chrome', async ({ page }, info) => {
  const { width } = page.viewportSize()!
  // Bilah alamat Chrome memakan tinggi layar.
  for (const height of [727, 660]) {
    await page.setViewportSize({ width, height })
    for (const [value, name] of [['2026-08', 'Agustus 2026'], ['2026-12', 'Desember 2026']]) {
      await page.goto(`/#/kalender?bulan=${value}`)
      await month(page, name)
      const nav = (await page.getByRole('navigation').boundingBox())!
      const box = (await page.getByRole('button', { name: 'Tulis hari ini' }).boundingBox())!
      expect(box.y + box.height).toBeLessThanOrEqual(nav.y)
      await page.screenshot({ path: info.outputPath(`${height}-${value}.png`) })
    }
  }
})
