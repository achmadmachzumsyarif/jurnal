import { expect, test, type Page } from '@playwright/test'

const PAGES = ['/', '/kalender', '/cari', '/pengaturan', '/sampah', '/cadangkan', '/pulihkan', '/atur-lembar', '/rekap', '/kunci', '/lembar?bagian=pagi', '/lembar?bagian=malam', '/hari/2027-01-30', '/tulis/e1']

const seed = (page: Page) =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open('jurnal'); r.onsuccess = () => ok(r.result) })
    const tx = db.transaction(['entries', 'habitList'], 'readwrite')
    for (let i = 0; i < 120; i++) {
      const day = new Date(Date.UTC(2027, 0, 31 - i)).toISOString()
      tx.objectStore('entries').put({ id: `e${i}`, entryDate: day.slice(0, 10), title: `Catatan ${i}`, body: 'isi', source: 'editor', tags: ['tag'], createdAt: day, updatedAt: day, deletedAt: null })
    }
    tx.objectStore('habitList').put({ id: 'h', name: 'Membaca', order: 0, active: true })
    await new Promise((ok) => (tx.oncomplete = ok))
    db.close()
  })
const nav = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name }).tap()
const hash = (page: Page) => page.evaluate(() => location.hash)
const scrollTop = (page: Page) => page.locator('.page').evaluate((e) => e.scrollTop)

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-31T10:00:00+07:00'))
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await seed(page)
  await page.reload()
})

test('tombol kembali dari tab mana pun menuju Beranda', async ({ page }) => {
  const start = await page.evaluate(() => history.length)
  for (const tab of ['Kalender', 'Lembar', 'Cari', 'Pengaturan', 'Kalender']) await nav(page, tab)
  await page.goBack()
  expect(await hash(page)).toMatch(/^(#\/)?$/)
  await nav(page, 'Cari')
  await nav(page, 'Beranda')
  await expect(page.getByText('Tulis tentang')).toBeVisible()
  expect(await page.evaluate(() => history.length)).toBe(start + 1)
})

test('kembali dari catatan menemukan posisi gulir yang sama', async ({ page }) => {
  const more = page.getByRole('button', { name: 'Tampilkan lebih banyak' })
  await more.scrollIntoViewIfNeeded()
  await more.tap()
  await page.getByText('Catatan 80', { exact: true }).evaluate((e) => e.scrollIntoView({ block: 'center' }))
  const before = await scrollTop(page)
  expect(before).toBeGreaterThan(3000)
  await page.getByText('Catatan 80', { exact: true }).tap()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('November')
  await page.goBack()
  await expect.poll(() => scrollTop(page)).toBe(before)

  await nav(page, 'Cari')
  await page.getByRole('button', { name: '#tag' }).tap()
  await page.getByText('Catatan 25', { exact: true }).evaluate((e) => e.scrollIntoView({ block: 'center' }))
  const found = await scrollTop(page)
  await page.getByText('Catatan 25', { exact: true }).tap()
  await page.goBack()
  await expect.poll(() => scrollTop(page)).toBe(found)
})

test('setiap halaman: satu judul, tombol bernama, area sentuh cukup, tidak melebar', async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(`/#${path}`)
    await expect(page.locator('h1:not([inert] h1)'), path).toHaveCount(1)
    await page.waitForTimeout(150)
    const bad = await page.evaluate(() => {
      const out: string[] = []
      for (const e of document.querySelectorAll<HTMLElement>('#root button, #root input, #root textarea')) {
        const r = e.getBoundingClientRect()
        if (!r.width || e.closest('label, [inert]')) continue
        const name = e.getAttribute('aria-label') || e.textContent || (e as HTMLInputElement).labels?.[0]?.textContent || ''
        if (!name.trim()) out.push(`tanpa nama: ${e.outerHTML.slice(0, 80)}`)
        if (r.width < 43.5 || r.height < 43.5) out.push(`kecil: ${name} ${r.width}x${r.height}`)
        if (r.right > innerWidth + 1 && !e.closest('.strip')) out.push(`melebar: ${name}`)
      }
      return out
    })
    expect(bad, path).toEqual([])
  }
})

test('papan ketik terbuka: navigasi menyingkir dan isian terlihat', async ({ page }) => {
  const { width } = page.viewportSize()!
  for (const [path, label] of [['/cari', 'Kata kunci'], ['/atur-lembar', 'Kebiasaan baru'], ['/cadangkan', 'Ketik sekali lagi'], ['/lembar?bagian=malam', 'Tugas untuk besok']]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto(`/#${path}`)
    const field = page.getByLabel(label)
    await field.tap()
    await page.setViewportSize({ width, height: 400 })
    await expect(page.getByRole('navigation')).toBeHidden()
    await field.scrollIntoViewIfNeeded()
    await expect(field).toBeInViewport({ ratio: 1 })
    await expect(field).toBeFocused()
  }
})

test('pindah halaman memindahkan fokus ke judul, tanpa mengganggu kolom isi', async ({ page }) => {
  await nav(page, 'Kalender')
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  // Dibuka langsung, fokusnya dianggap dari papan ketik; judul tetap tanpa bingkai.
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await expect(page.locator('.month-field')).toHaveCSS('outline-style', 'none')
  await nav(page, 'Beranda')
  await page.getByRole('button', { name: /^Tulis tentang/ }).tap()
  await expect(page.getByLabel('Isi jurnal')).toBeFocused()
})
