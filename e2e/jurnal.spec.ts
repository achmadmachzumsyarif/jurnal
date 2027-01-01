import { chromium, expect, test, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'

const body = (page: Page) => page.getByLabel('Isi jurnal')
const saved = (page: Page) => expect(page.getByText('Tersimpan', { exact: true })).toBeVisible()

async function write(page: Page, text: string) {
  await page.getByRole('button', { name: /^Tulis/ }).tap()
  await expect(body(page)).toBeFocused()
  await page.keyboard.type(text)
  await saved(page)
}

test('tampilan kosong, lalu satu ketukan untuk menulis', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Mulai dari satu kalimat')).toBeVisible()
  // Fokus harus terjadi di dalam ketukan itu sendiri agar papan ketik Android muncul.
  const focused = await page.getByRole('button', { name: 'Tulis catatan pertama' }).evaluate((b) => {
    ;(b as HTMLElement).click()
    return document.activeElement?.getAttribute('aria-label')
  })
  expect(focused).toBe('Isi jurnal')
  await page.goBack()
  await expect(page.getByText('Mulai dari satu kalimat')).toBeVisible()
})

test('catatan tetap ada setelah aplikasi dimatikan paksa', async ({ baseURL }, info) => {
  const dir = info.outputPath('profil')
  const { viewport, hasTouch, isMobile, launchOptions } = info.project.use
  const open = () => chromium.launchPersistentContext(dir, { viewport, hasTouch, isMobile, ...launchOptions })
  const first = await open()
  const page = first.pages()[0]
  await page.goto(baseURL!)
  await write(page, 'Masih ada besok')
  execFileSync('pkill', ['-9', '-f', `user-data-dir=${dir}`])
  await first.close().catch(() => {})

  const second = await open()
  const again = second.pages()[0]
  await again.goto(baseURL!)
  await expect(again.getByText('Masih ada besok')).toBeVisible()
  await second.close()
})

test('pukul 00.30 masuk tanggal sebelumnya, jam tetap sebenarnya', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-28T00:30:00+07:00'))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Rabu, 27 Januari' })).toBeVisible()
  await write(page, 'Belum tidur')
  await page.getByRole('button', { name: 'Selesai' }).tap()
  await expect(page.getByRole('heading', { name: 'Rabu, 27 Januari 2027' })).toBeVisible()
  await expect(page.getByText('00.30')).toBeVisible()
})

test('tersimpan saat pindah ke latar belakang dan saat langsung keluar', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /^Tulis/ }).tap()
  await page.keyboard.type('Cepat')
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(page.getByText('Tersimpan', { exact: true })).toBeVisible({ timeout: 700 })
  await page.keyboard.type(' sekali')
  await page.goBack()
  await expect(page.getByText('Cepat sekali')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Cepat sekali')).toBeVisible()
})

test('ubah isi, judul, dan tanggal', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-27T10:00:00+07:00'))
  await page.goto('/')
  await write(page, 'Awal')
  await page.reload()
  await expect(body(page)).toHaveValue('Awal')
  await page.keyboard.type(' dan akhir')
  await page.getByLabel('Judul').fill('Judulku')
  const date = page.getByLabel('Tanggal catatan')
  await expect(date).toHaveAttribute('max', '2027-01-27')
  await date.fill('2027-01-20')
  await page.getByRole('button', { name: 'Selesai' }).tap()
  await expect(page.getByRole('heading', { name: 'Rabu, 20 Januari 2027' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Judulku' })).toBeVisible()
  await expect(page.getByText('Awal dan akhir')).toBeVisible()
})

test('hapus, urungkan, lalu pulihkan dari Sampah', async ({ page }) => {
  await page.goto('/')
  await write(page, 'Untuk dihapus')
  await page.getByRole('button', { name: 'Selesai' }).tap()
  const remove = page.getByRole('button', { name: 'Hapus Untuk dihapus' })
  await remove.tap()
  await expect(remove).toBeHidden()
  await page.getByRole('button', { name: 'Urungkan' }).tap()
  await remove.tap()
  await page.getByRole('button', { name: 'Kembali' }).tap()
  await expect(page.getByText('Mulai dari satu kalimat')).toBeVisible()
  await page.getByRole('button', { name: 'Pengaturan' }).tap()
  await page.getByRole('button', { name: 'Sampah' }).tap()
  await expect(page.getByText('Sisa 30 hari')).toBeVisible()
  await page.getByRole('button', { name: 'Pulihkan Untuk dihapus' }).tap()
  await expect(page.getByText('Sampah kosong.')).toBeVisible()
  await page.goto('/')
  await expect(page.getByText('Untuk dihapus')).toBeVisible()
})

test('lewat 30 hari terhapus permanen saat aplikasi dibuka', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-01T10:00:00+07:00'))
  await page.goto('/')
  await write(page, 'Kedaluwarsa')
  await page.getByRole('button', { name: 'Selesai' }).tap()
  await page.getByRole('button', { name: 'Hapus Kedaluwarsa' }).tap()
  await expect(page.getByText('Dipindah ke Sampah')).toBeVisible()
  await page.clock.setFixedTime(new Date('2027-02-01T10:00:00+07:00'))
  await page.goto('/#/sampah')
  await page.reload()
  await expect(page.getByText('Sampah kosong.')).toBeVisible()
})

test('gagal simpan selalu terlihat dan bisa dicoba lagi', async ({ page }) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      if ((window as unknown as { gagal: boolean }).gagal) throw new DOMException('penuh', 'QuotaExceededError')
      return put.apply(this, args)
    }
  })
  const fail = (on: boolean) => page.evaluate((v) => void ((window as unknown as { gagal: boolean }).gagal = v), on)
  await page.goto('/')
  await fail(true)
  await page.getByRole('button', { name: /^Tulis/ }).tap()
  await page.keyboard.type('Jangan hilang')
  await expect(page.getByText('Gagal disimpan')).toBeVisible()
  await page.goBack()
  await expect(page.getByText('Catatan gagal disimpan')).toBeVisible()
  await fail(false)
  await page.getByRole('button', { name: 'Coba lagi' }).tap()
  await expect(page.getByText('Jangan hilang')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Jangan hilang')).toBeVisible()
})

test('tata letak muat di layar, tanpa permintaan ke luar', async ({ page, baseURL }, info) => {
  const outside: string[] = []
  page.on('request', (r) => !r.url().startsWith(baseURL!) && !r.url().startsWith('data:') && outside.push(r.url()))
  const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) })
  const fits = async () =>
    expect(await page.evaluate(() => [...document.querySelectorAll('#root *')].every((e) => e.getBoundingClientRect().right <= innerWidth + 1))).toBe(true)
  await page.clock.setFixedTime(new Date('2027-01-02T10:00:00+07:00'))
  await page.goto('/')
  await fits()
  await shot('kosong')
  for (const t of ['Naik kereta pagi\nDapat kursi dekat jendela. Hujan turun begitu kereta jalan.', 'Katapanjang'.repeat(12)]) {
    await write(page, t)
    await page.goBack()
  }
  await page.clock.setFixedTime(new Date('2026-12-30T16:15:00+07:00'))
  await page.reload()
  await write(page, 'Hari yang biasa saja, dan ternyata itu enak.')
  await page.clock.setFixedTime(new Date('2027-01-02T10:00:00+07:00'))
  await shot('editor')
  await fits()
  await page.goto('/#/')
  await page.reload()
  await expect(page.getByText('Desember 2026')).toBeVisible()
  await fits()
  await shot('beranda')
  await page.getByText('Naik kereta pagi').tap()
  await expect(page.getByRole('button', { name: 'Tulis lagi' })).toBeVisible()
  await fits()
  await shot('hari')
  await page.getByRole('button', { name: /^Hapus Naik/ }).tap()
  await expect(page.getByText('Dipindah ke Sampah')).toBeVisible()
  await shot('hapus')
  await page.goto('/#/sampah')
  await fits()
  await shot('sampah')
  expect(outside).toEqual([])
})
