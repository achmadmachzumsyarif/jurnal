import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const PASS = 'sandi-uji-coba'

async function write(page: Page, text: string) {
  await page.getByRole('button', { name: /^Tulis/ }).tap()
  await expect(page.getByLabel('Isi jurnal')).toBeFocused()
  await page.keyboard.type(text)
  await page.getByText('Tersimpan', { exact: true }).waitFor()
  await page.goBack()
  await expect(page.getByText(text)).toBeVisible()
}

const dump = (page: Page) =>
  page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('jurnal')
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const all = req.result.transaction('entries').objectStore('entries').getAll()
          all.onsuccess = () => (req.result.close(), resolve(all.result))
        }
      }),
  )

async function makeBackup(page: Page) {
  await page.goto('/#/cadangkan')
  await page.getByLabel('Kata sandi cadangan').fill(PASS)
  await page.getByLabel('Ketik sekali lagi').fill(PASS)
  await page.getByRole('button', { name: 'Buat cadangan' }).tap()
}

async function openFile(page: Page, path: string, password = PASS) {
  await page.getByLabel('File cadangan').setInputFiles(path)
  await page.getByLabel('Kata sandi cadangan').fill(password)
  await page.getByRole('button', { name: 'Buka cadangan' }).tap()
}

test('terbuka tanpa internet dan tetap bisa menulis', async ({ page, context }) => {
  await page.goto('/#/pengaturan')
  await expect(page.getByText('Siap dipakai tanpa internet')).toBeVisible()
  await context.setOffline(true)
  await page.goto('/')
  await page.reload()
  await write(page, 'Di mode pesawat')
  await page.reload()
  await expect(page.getByText('Di mode pesawat')).toBeVisible()
  await expect.poll(() => page.evaluate(() => [...document.fonts].some((f) => f.status === 'loaded'))).toBe(true)
  await page.close()
  const again = await context.newPage()
  await again.goto('/')
  await expect(again.getByText('Di mode pesawat')).toBeVisible()
})

test('manifest dan ikon bisa dipasang', async ({ page }) => {
  await page.goto('/')
  const cdp = await page.context().newCDPSession(page)
  const { errors, url } = await cdp.send('Page.getAppManifest')
  expect(url).toContain('manifest.webmanifest')
  expect(errors).toEqual([])
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors')
  // Konteks tes Playwright selalu dianggap mode samaran.
  expect(installabilityErrors.map((e) => e.errorId).filter((id) => id !== 'in-incognito')).toEqual([])
})

test('cadangkan, hapus semua data, lalu pulihkan: isinya sama', async ({ page, browser }, info) => {
  await page.goto('/')
  await write(page, 'Catatan rahasia pertama')
  await write(page, 'Catatan kedua')
  const before = await dump(page)
  const downloading = page.waitForEvent('download')
  await makeBackup(page)
  const download = await downloading
  expect(download.suggestedFilename()).toMatch(/^jurnal-cadangan-\d{4}-\d\d-\d\d\.txt$/)
  const path = info.outputPath('cadangan.txt')
  await download.saveAs(path)
  expect(readFileSync(path, 'latin1')).not.toContain('rahasia')
  await expect(page.getByText('Cadangan siap')).toBeVisible()
  await page.screenshot({ path: info.outputPath('siap.png') })

  // Konteks baru = HP yang datanya kosong.
  const { viewport, hasTouch, isMobile, timezoneId, baseURL } = info.project.use
  const fresh = await browser.newContext({ viewport, hasTouch, isMobile, timezoneId, baseURL })
  const phone = await fresh.newPage()
  await phone.goto('/')
  await phone.getByRole('button', { name: 'Pulihkan dari cadangan' }).tap()
  await openFile(phone, path, 'kata-sandi-salah')
  await expect(phone.getByRole('alert')).toHaveText('Kata sandi salah. Coba lagi.')
  await phone.screenshot({ path: info.outputPath('salah.png') })
  await phone.getByLabel('Kata sandi cadangan').fill(PASS)
  await phone.getByRole('button', { name: 'Buka cadangan' }).tap()
  await expect(phone.getByText('Periksa dulu isinya')).toBeVisible()
  await phone.screenshot({ path: info.outputPath('periksa.png') })
  expect(await dump(phone)).toEqual([])
  await phone.getByRole('button', { name: 'Pulihkan sekarang' }).tap()
  await expect(phone.getByText('2 catatan ditambahkan, 0 diperbarui, 0 tidak berubah.')).toBeVisible()
  expect(await dump(phone)).toEqual(before)
  await phone.getByRole('button', { name: 'Ke Beranda' }).tap()
  await expect(phone.getByText('Catatan rahasia pertama')).toBeVisible()
  await fresh.close()
})

test('membuka menu Bagikan dan mencatat tanggal cadangan', async ({ page }, info) => {
  await page.addInitScript(() => {
    navigator.canShare = () => true
    navigator.share = async (data) => void ((window as unknown as { dibagikan: string }).dibagikan = data!.files![0].name)
  })
  await page.goto('/#/pengaturan')
  await expect(page.getByText('Belum pernah dicadangkan.')).toBeVisible()
  await makeBackup(page)
  await expect(page.getByText(/File sudah diserahkan/)).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { dibagikan: string }).dibagikan)).toMatch(/^jurnal-cadangan-/)
  await page.goto('/#/pengaturan')
  await expect(page.getByText(/^Terakhir .*20\d\d\./)).toBeVisible()
  await page.screenshot({ path: info.outputPath('pengaturan.png') })
  const panel = (await page.locator('.panel').boundingBox())!
  const restore = (await page.getByRole('button', { name: 'Pulihkan' }).boundingBox())!
  expect(restore.x + restore.width).toBeLessThan(panel.x + panel.width)
})

test('pesan jelas untuk kata sandi pendek, tidak sama, dan file salah', async ({ page }, info) => {
  await page.goto('/#/cadangkan')
  await page.getByLabel('Kata sandi cadangan').fill('pendek')
  await page.getByRole('button', { name: 'Buat cadangan' }).tap()
  await expect(page.getByRole('alert')).toContainText('minimal 8')
  await page.getByLabel('Kata sandi cadangan').fill(PASS)
  await page.getByLabel('Ketik sekali lagi').fill('lain-lagi')
  await page.getByRole('button', { name: 'Buat cadangan' }).tap()
  await expect(page.getByRole('alert')).toContainText('belum sama')
  await page.screenshot({ path: info.outputPath('sandi.png') })
  await page.goto('/#/pulihkan')
  await page.getByLabel('File cadangan').setInputFiles({ name: 'foto.txt', mimeType: 'text/plain', buffer: Buffer.from('bukan cadangan') })
  await expect(page.getByRole('alert')).toContainText('bukan file cadangan')
  await page.getByLabel('File cadangan').setInputFiles({ name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('JURNALBK\x02' + 'x'.repeat(200)) })
  await expect(page.getByRole('alert')).toContainText('rusak')
})

test('pengingat cadangan muncul dan bisa ditutup', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-01T10:00:00+07:00'))
  await page.goto('/')
  await write(page, 'Lama sekali')
  await page.clock.setFixedTime(new Date('2027-01-20T10:00:00+07:00'))
  await page.reload()
  await expect(page.getByText('Jurnal belum pernah dicadangkan.')).toBeVisible()
  await page.getByRole('button', { name: 'Tutup pengingat' }).tap()
  await expect(page.getByText('Jurnal belum pernah dicadangkan.')).toBeHidden()
})
