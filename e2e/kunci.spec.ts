import { expect, test, type Page } from '@playwright/test'

const PASS = 'sandi-jurnal-1'
const BACKUP = 'sandi-cadangan'
const at = (page: Page, time: string) => page.clock.setFixedTime(new Date(`2027-01-27T${time}:00+07:00`))

/** Semua isi IndexedDB sebagai teks, termasuk berkas foto. */
const rawText = (page: Page) =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open('jurnal'); r.onsuccess = () => ok(r.result) })
    const out: string[] = []
    const visit = async (v: unknown): Promise<void> => {
      if (v instanceof Blob) out.push(new TextDecoder('latin1').decode(await v.arrayBuffer()))
      else if (v instanceof Uint8Array) out.push(new TextDecoder('latin1').decode(v))
      else if (v && typeof v === 'object') for (const x of Object.values(v)) await visit(x)
      else out.push(String(v))
    }
    for (const name of db.objectStoreNames)
      await visit(await new Promise((ok) => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => ok(r.result) }))
    db.close()
    return out.join('\n')
  })

const write = async (page: Page, text: string) => {
  await page.goto('/#/')
  await page.getByRole('button', { name: /^Tulis/ }).tap()
  await page.getByLabel('Isi jurnal').fill(text)
}
const unlock = async (page: Page, password = PASS) => {
  await page.getByLabel('Kata sandi').fill(password)
  await page.getByRole('button', { name: 'Buka jurnal' }).tap()
}
const locked = (page: Page) => expect(page.getByRole('heading', { name: 'Jurnal terkunci' })).toBeVisible()

async function setup(page: Page) {
  await page.goto('/#/kunci')
  const fields = page.getByLabel('Kata sandi jurnal')
  await fields.fill(PASS)
  await page.getByLabel('Ketik sekali lagi').fill(PASS)
  await page.getByLabel(/Saya mengerti/).check()
  const saved = page.getByLabel(/File cadangan baru/)
  if (await saved.count()) await saved.check()
  await page.getByRole('button', { name: 'Aktifkan kunci' }).tap()
  await expect(page.getByRole('heading', { name: 'Kunci aktif' })).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  await at(page, '10:00')
  await page.goto('/')
})

test('wajib cadangan baru, lalu isi tidak terbaca di penyimpanan', async ({ page }, info) => {
  await write(page, 'RAHASIA pertama')
  await page.getByLabel('Tambah foto').setInputFiles('public/ikon-512.png')
  await expect(page.getByRole('button', { name: 'Buka foto 1' })).toBeVisible()
  await expect(page.getByText('Tersimpan', { exact: true })).toBeVisible()
  await page.goBack()
  expect(await rawText(page)).toMatch(/RAHASIA[\s\S]*JFIF/)
  await page.getByRole('button', { name: 'Pengaturan' }).tap()
  await page.getByRole('button', { name: /^Kunci aplikasi/ }).tap()
  await expect(page.getByRole('button', { name: 'Aktifkan kunci' })).toHaveCount(0)
  await at(page, '10:05')
  await page.getByRole('button', { name: 'Buat cadangan baru' }).tap()
  await page.getByLabel('Kata sandi cadangan').fill(BACKUP)
  await page.getByLabel('Ketik sekali lagi').fill(BACKUP)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Buat cadangan' }).tap()
  await download
  await page.getByRole('button', { name: 'Selesai' }).tap()
  await expect(page.getByRole('button', { name: 'Aktifkan kunci' })).toBeDisabled()
  await page.screenshot({ path: info.outputPath('pasang.png'), fullPage: true })
  await setup(page)
  await page.screenshot({ path: info.outputPath('kelola.png') })
  expect(await rawText(page)).not.toMatch(/RAHASIA|JFIF|editor/)

  // Cadangan dari jurnal terkunci bisa dipulihkan seperti biasa, di HP tanpa kunci.
  await page.goto('/#/cadangkan')
  await page.getByLabel('Kata sandi cadangan').fill(BACKUP)
  await page.getByLabel('Ketik sekali lagi').fill(BACKUP)
  const second = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Buat cadangan' }).tap()
  const path = info.outputPath('cadangan.txt')
  await (await second).saveAs(path)

  await page.reload()
  await locked(page)
  await page.screenshot({ path: info.outputPath('kunci.png') })
  await expect(page.getByText('RAHASIA')).toHaveCount(0)
  await unlock(page, 'sandi-jurnal-2')
  await expect(page.getByRole('alert')).toContainText('Kata sandi salah')
  await unlock(page)
  await page.goto('/#/')
  await expect(page.getByText('RAHASIA pertama')).toBeVisible()
  await expect.poll(() => page.locator('.row-photo').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(240)

  const { viewport, hasTouch, isMobile, timezoneId, baseURL } = info.project.use
  const other = await (await page.context().browser()!.newContext({ viewport, hasTouch, isMobile, timezoneId, baseURL })).newPage()
  await other.goto('/#/pulihkan')
  await other.getByLabel('File cadangan').setInputFiles(path)
  await other.getByLabel('Kata sandi cadangan').fill(BACKUP)
  await other.getByRole('button', { name: 'Buka cadangan' }).tap()
  await other.getByRole('button', { name: 'Pulihkan sekarang' }).tap()
  await expect(other.getByText('1 foto ditambahkan.')).toBeVisible()
  await other.context().close()
})

test('terkunci otomatis setelah 5 menit tanpa kehilangan tulisan', async ({ page }) => {
  await setup(page)
  await write(page, 'belum sempat tersimpan')
  await page.clock.setFixedTime(new Date('2027-01-27T10:04:00+07:00'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByLabel('Isi jurnal')).toBeVisible()
  await page.getByLabel('Isi jurnal').fill('tulisan terakhir sebelum terkunci')
  await at(page, '10:10')
  // Tanpa pemicu lain: pemeriksaan berkala yang mengunci.
  await expect(page.getByRole('heading', { name: 'Jurnal terkunci' })).toBeVisible({ timeout: 8000 })
  await page.waitForLoadState()
  await locked(page)
  await unlock(page)
  // Kembali ke catatan yang sama.
  await expect(page.getByLabel('Isi jurnal')).toHaveValue('tulisan terakhir sebelum terkunci')

  await page.goto('/#/lembar?bagian=malam')
  await page.getByLabel('Apa yang paling terasa').fill('cerita terakhir')
  await page.getByLabel('Tugas untuk besok').fill('belum ditekan Tambah')
  await at(page, '10:20')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await locked(page)
  await page.waitForTimeout(500)
  await unlock(page)
  await expect(page.getByLabel('Apa yang paling terasa')).toHaveValue('cerita terakhir')
  await expect(page.getByRole('button', { name: /belum ditekan Tambah/ })).toBeVisible()
  expect(await rawText(page)).not.toMatch(/terakhir|ditekan/)
})

test('ganti kata sandi, kunci sekarang, lalu matikan', async ({ page }) => {
  await setup(page)
  await write(page, 'isi tetap ada')
  await expect(page.getByText('Tersimpan', { exact: true })).toBeVisible()
  await page.goto('/#/kunci')
  const change = page.getByRole('form', { name: 'Ganti kata sandi' })
  const fill = async (old: string) => {
    await change.getByLabel('Kata sandi sekarang').fill(old)
    await change.getByLabel('Kata sandi baru').fill('sandi-pengganti')
    await change.getByLabel('Ketik sekali lagi').fill('sandi-pengganti')
    await change.getByRole('button', { name: 'Ganti kata sandi' }).tap()
  }
  await fill('salah-salah')
  await expect(change.getByRole('alert')).toContainText('Kata sandi salah')
  await fill(PASS)
  await expect(page.getByText('Kata sandi diganti')).toBeVisible()
  await page.getByRole('button', { name: 'Kunci sekarang' }).tap()
  await locked(page)
  await page.waitForTimeout(500)
  await unlock(page)
  await expect(page.getByRole('alert')).toContainText('Kata sandi salah')
  await unlock(page, 'sandi-pengganti')
  const off = page.getByRole('form', { name: 'Matikan kunci' })
  await off.getByLabel('Kata sandi jurnal').fill('sandi-pengganti')
  await off.getByRole('button', { name: 'Matikan kunci' }).tap()
  await expect(page.getByText('Kunci dimatikan')).toBeVisible()
  await page.goto('/#/')
  await page.reload()
  await expect(page.getByText('isi tetap ada')).toBeVisible()
})

test('kunci tidak bisa dipasang saat jurnal terbuka di tab lain', async ({ page }) => {
  const second = await page.context().newPage()
  await second.goto('/')
  await expect(second.getByRole('heading', { level: 1 })).toBeVisible()
  await page.goto('/#/kunci')
  await page.getByLabel('Kata sandi jurnal').fill(PASS)
  await page.getByLabel('Ketik sekali lagi').fill(PASS)
  await page.getByLabel(/Saya mengerti/).check()
  await page.getByRole('button', { name: 'Aktifkan kunci' }).tap()
  await expect(page.getByRole('alert').last()).toContainText('terbuka di tempat lain')
})
