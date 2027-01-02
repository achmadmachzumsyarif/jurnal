import { expect, test, type Page } from '@playwright/test'

const titles = (page: Page) => page.locator('.list .row-title').allTextContents()

const seed = (page: Page, count: number) =>
  page.evaluate(async (n) => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open('jurnal'); r.onsuccess = () => ok(r.result) })
    const c = new OffscreenCanvas(240, 240)
    c.getContext('2d')!.fillRect(0, 0, 240, 240)
    const blob = await c.convertToBlob({ type: 'image/jpeg' })
    const tx = db.transaction(['entries', 'photos'], 'readwrite')
    const put = (id: string, entryDate: string, minute: number) => {
      const at = new Date(Date.UTC(2026, 11, 22, 3, minute)).toISOString()
      tx.objectStore('entries').put({ id, entryDate, title: id, body: `isi ${id}`, source: 'editor', tags: [], createdAt: at, updatedAt: at, deletedAt: null })
    }
    for (let i = 1; i <= n; i++) put(`Catatan ${i}`, '2026-12-22', i)
    put('Kemarin', '2026-12-21', 0)
    tx.objectStore('photos').put({ id: 'p', entryId: 'Catatan 1', blob, thumb: blob, createdAt: '2026-12-22T03:00:00.000Z' })
    await new Promise((ok) => (tx.oncomplete = ok))
    db.close()
  }, count)

/** Tahan, seret, lalu lepas dengan sentuhan sungguhan. */
async function drag(page: Page, from: string, to: number | string, { hold = 500, before = async () => {} } = {}) {
  const cdp = await page.context().newCDPSession(page)
  const center = async (name: string) => {
    const b = (await page.getByText(name, { exact: true }).boundingBox())!
    return { x: b.x + 20, y: b.y + b.height / 2 }
  }
  const a = await center(from)
  const y = typeof to === 'number' ? a.y + to : (await center(to)).y + ((await center(to)).y > a.y ? 30 : -30)
  const send = (type: string, touchPoints: object[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints } as never)
  await send('touchStart', [a])
  await page.waitForTimeout(hold)
  for (let i = 1; i <= 8; i++) await send('touchMove', [{ x: a.x, y: a.y + ((y - a.y) * i) / 8 }])
  await before()
  await send('touchEnd', [])
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-01T21:40:00+07:00'))
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

test('tahan dan seret mengubah urutan catatan di tanggal yang sama', async ({ page }, info) => {
  await seed(page, 3)
  await page.reload()
  await expect.poll(() => titles(page)).toEqual(['Catatan 3', 'Catatan 2', 'Catatan 1', 'Kemarin'])
  await drag(page, 'Catatan 1', 'Catatan 3', { before: async () => void (await page.screenshot({ path: info.outputPath('seret.png') })) })
  await expect.poll(() => titles(page)).toEqual(['Catatan 1', 'Catatan 3', 'Catatan 2', 'Kemarin'])
  await page.screenshot({ path: info.outputPath('hasil.png') })
  expect(await page.evaluate(() => location.hash)).toMatch(/^(#\/)?$/)
  // Tidak bisa keluar dari tanggalnya.
  await drag(page, 'Catatan 3', 400)
  await expect.poll(() => titles(page)).toEqual(['Catatan 1', 'Catatan 2', 'Catatan 3', 'Kemarin'])
  await page.waitForTimeout(300)
  await page.reload()
  await expect.poll(() => titles(page)).toEqual(['Catatan 1', 'Catatan 2', 'Catatan 3', 'Kemarin'])
  // Ketukan biasa tetap membuka halaman tanggalnya, dengan urutan yang sama.
  await page.getByText('Catatan 2', { exact: true }).tap()
  await expect(page.locator('.day-page:not([inert]) .entry h2')).toHaveText(['Catatan 1', 'Catatan 2', 'Catatan 3'])
})

test('menggulir biasa tidak mengurutkan, dan seretan di tepi layar ikut menggulir', async ({ page }) => {
  await seed(page, 14)
  await page.reload()
  await expect(page.getByText('Catatan 14', { exact: true })).toBeVisible()
  const top = () => page.locator('.page').evaluate((e) => e.scrollTop)
  await drag(page, 'Catatan 11', -250, { hold: 30 })
  await expect.poll(top).toBeGreaterThan(100)
  expect((await titles(page)).slice(0, 2)).toEqual(['Catatan 14', 'Catatan 13'])
  await page.locator('.page').evaluate((e) => e.scrollTo(0, 0))
  await page.waitForTimeout(300)
  const bottom = page.viewportSize()!.height - 40
  const y = (await page.getByText('Catatan 14', { exact: true }).boundingBox())!.y
  await drag(page, 'Catatan 14', bottom - y, { before: () => page.waitForTimeout(3500) })
  await expect.poll(async () => (await titles(page)).indexOf('Catatan 14')).toBe(13)
})

test('urutan yang gagal disimpan kembali seperti semula dengan pesan', async ({ page }) => {
  await seed(page, 2)
  await page.reload()
  await expect(page.getByText('Catatan 2', { exact: true })).toBeVisible()
  await page.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('penuh', 'QuotaExceededError') } })
  await drag(page, 'Catatan 1', 'Catatan 2')
  await expect(page.getByText('Urutan gagal disimpan')).toBeVisible()
  expect(await titles(page)).toEqual(['Catatan 2', 'Catatan 1', 'Kemarin'])
})
