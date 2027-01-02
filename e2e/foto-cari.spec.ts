import { expect, test, type Page } from '@playwright/test'

const PASS = 'sandi-uji-coba'

/** Gambar JPEG sungguhan dengan warna tertentu. */
async function picture(page: Page, color: string, width = 3000, height = 2000) {
  const data = await page.evaluate(
    async ([c, w, h]) => {
      const canvas = new OffscreenCanvas(w as number, h as number)
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = c as string
      ctx.fillRect(0, 0, w as number, h as number)
      return [...new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg' })).arrayBuffer())]
    },
    [color, width, height],
  )
  return { name: `${color}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(data) }
}

const fits = async (page: Page) =>
  expect(
    await page.evaluate(() => [...document.querySelectorAll('#root *')].filter((e) => !e.closest('.strip, [inert]')).every((e) => e.getBoundingClientRect().right <= innerWidth + 1)),
  ).toBe(true)

const photoButtons = (page: Page) => page.getByRole('button', { name: /^Buka foto/ })

/** Isi database langsung, untuk data dalam jumlah besar. */
const seed = (page: Page, count: number, withPhotos: boolean) =>
  page.evaluate(
    async ([n, photos]) => {
      const db = await new Promise<IDBDatabase>((ok) => {
        const r = indexedDB.open('jurnal')
        r.onsuccess = () => ok(r.result)
      })
      const blobs: Blob[] = []
      for (let i = 0; photos && i < (n as number); i++) {
        const c = new OffscreenCanvas(240, 240)
        const g = c.getContext('2d')!
        g.fillStyle = `hsl(${i * 12} 60% 50%)`
        g.fillRect(0, 0, 240, 240)
        blobs.push(await c.convertToBlob({ type: 'image/jpeg' }))
      }
      const tx = db.transaction(['entries', 'photos'], 'readwrite')
      for (let i = 0; i < (n as number); i++) {
        const day = new Date(Date.UTC(2027, 0, 31 - i)).toISOString()
        tx.objectStore('entries').put({
          id: `e${i}`, entryDate: day.slice(0, 10), title: `Catatan ${i}`, body: `${'isi panjang '.repeat(60)} kata${i}`,
          source: 'editor', tags: i % 10 ? [] : ['sepuluh'], createdAt: day, updatedAt: day, deletedAt: null,
        })
        if (photos) tx.objectStore('photos').put({ id: `p${i}`, entryId: `e${i}`, blob: blobs[i], thumb: blobs[i], createdAt: day })
      }
      await new Promise((ok) => (tx.oncomplete = ok))
      db.close()
    },
    [count, withPhotos],
  )

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-31T10:00:00+07:00'))
  await page.goto('/')
})

test('foto: tambah, tampil di Kalender, pindah tanggal, sampul, hapus, cadangkan', async ({ page, browser }, info) => {
  const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) })
  await page.getByRole('button', { name: /^Tulis/ }).tap()
  await page.keyboard.type('Hari berfoto')
  await page.getByLabel('Tambah foto').setInputFiles([await picture(page, 'teal'), await picture(page, 'orange', 1000, 2400)])
  await expect(photoButtons(page)).toHaveCount(2)
  await page.getByRole('button', { name: 'Tambah tag' }).tap()
  await page.keyboard.type('Jalan Pagi')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Hapus tag jalan-pagi' })).toBeVisible()
  await page.getByLabel('Isi jurnal').tap()
  await expect(page.getByText('Tersimpan', { exact: true })).toBeVisible()
  await fits(page)
  await shot('editor')

  // Ukuran tersimpan: paling panjang 1600, thumbnail 240 persegi.
  const sizes = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open('jurnal'); r.onsuccess = () => ok(r.result) })
    const all = await new Promise<{ blob: Blob; thumb: Blob }[]>((ok) => { const r = db.transaction('photos').objectStore('photos').getAll(); r.onsuccess = () => ok(r.result) })
    db.close()
    const size = async (b: Blob) => { const i = await createImageBitmap(b); return [i.width, i.height] }
    return Promise.all(all.flatMap((p) => [size(p.blob), size(p.thumb)]))
  })
  expect(sizes.sort()).toEqual([[1600, 1067], [240, 240], [240, 240], [667, 1600]].sort())

  // Langsung muncul di tanggal yang benar, lalu ikut pindah.
  await page.goBack()
  await page.getByRole('button', { name: 'Kalender' }).tap()
  const day = (n: number) => page.getByRole('button', { name: new RegExp(`, ${n} Januari, `) })
  await expect(day(31)).toHaveAccessibleName(/2 foto/)
  await day(31).tap()
  await expect(page.getByText('#jalan-pagi')).toBeVisible()
  await page.getByRole('button', { name: 'Ubah Hari berfoto' }).tap()
  await page.getByLabel('Tanggal catatan').fill('2027-01-20')
  await page.getByRole('button', { name: 'Selesai' }).tap()
  await expect(page.getByRole('heading', { name: 'Rabu, 20 Januari 2027' })).toBeVisible()

  // Sampul
  await expect(page.getByRole('button', { name: 'Sampul tanggal ini' })).toBeDisabled()
  await page.getByRole('button', { name: 'Lihat foto 2' }).tap()
  await page.getByRole('button', { name: 'Jadikan sampul' }).tap()
  await expect(page.getByRole('button', { name: 'Sampul tanggal ini' })).toBeVisible()
  await fits(page)
  await shot('hari')
  await page.goto('/#/kalender')
  await expect(day(20)).toHaveAccessibleName(/2 foto/)
  await expect(day(31)).toHaveAccessibleName(/tulis catatan/)

  // Cadangkan lalu pulihkan di HP kosong.
  await page.goto('/#/cadangkan')
  await page.getByLabel('Kata sandi cadangan').fill(PASS)
  await page.getByLabel('Ketik sekali lagi').fill(PASS)
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Buat cadangan' }).tap()
  const path = info.outputPath('cadangan.txt')
  await (await downloading).saveAs(path)
  const { viewport, hasTouch, isMobile, timezoneId, baseURL } = info.project.use
  const fresh = await browser.newContext({ viewport, hasTouch, isMobile, timezoneId, baseURL })
  const phone = await fresh.newPage()
  await phone.clock.setFixedTime(new Date('2027-01-31T10:00:00+07:00'))
  await phone.goto('/#/pulihkan')
  await phone.getByLabel('File cadangan').setInputFiles(path)
  await phone.getByLabel('Kata sandi cadangan').fill(PASS)
  await phone.getByRole('button', { name: 'Buka cadangan' }).tap()
  await phone.getByRole('button', { name: 'Pulihkan sekarang' }).tap()
  await expect(phone.getByText('2 foto ditambahkan.')).toBeVisible()
  await phone.goto('/#/hari/2027-01-20')
  await expect(phone.getByRole('button', { name: 'Lihat foto 2' })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => phone.locator('.day-photo > button img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(600)
  await fresh.close()

  // Hapus foto, urungkan
  await page.goto('/#/hari/2027-01-20')
  await page.getByRole('button', { name: 'Ubah Hari berfoto' }).tap()
  await photoButtons(page).first().tap()
  await page.getByRole('button', { name: 'Hapus foto' }).tap()
  await expect(photoButtons(page)).toHaveCount(1)
  await page.getByRole('button', { name: 'Urungkan' }).tap()
  await expect(photoButtons(page)).toHaveCount(2)
})

test('catatan hanya berisi foto, dan file yang bukan gambar', async ({ page }) => {
  await page.getByRole('button', { name: /^Tulis/ }).tap()
  await page.getByLabel('Tambah foto').setInputFiles([{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('rusak') }, await picture(page, 'teal')])
  await expect(photoButtons(page)).toHaveCount(1)
  await expect(page.getByText('Satu foto tidak bisa dibaca')).toBeVisible()
  await page.goBack()
  await page.reload()
  await expect(page.locator('.row-title')).toHaveText('Foto')
  await expect(page.locator('.row-photo')).toBeVisible()
})

test('papan ketik terbuka masih menyisakan ruang menulis', async ({ page }, info) => {
  await page.setViewportSize({ width: info.project.use.viewport!.width, height: 400 })
  await page.getByRole('button', { name: /^Tulis/ }).tap()
  expect((await page.getByLabel('Isi jurnal').boundingBox())!.height).toBeGreaterThan(110)
  await expect(page.locator('.add-photo')).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: info.outputPath('papan-ketik.png') })
})

test('geser di Hari berpindah tanggal, tidak melewati hari ini', async ({ page }) => {
  await page.goto('/#/hari/2027-01-30')
  await expect(page.getByRole('heading', { name: 'Sabtu, 30 Januari 2027' })).toBeVisible()
  const cdp = await page.context().newCDPSession(page)
  const swipe = async (from: number, to: number) => {
    const at = (x: number) => [{ x, y: 500 }]
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(from) })
    for (let i = 1; i <= 5; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(from + ((to - from) * i) / 5) })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  await swipe(300, 80)
  await expect(page.getByRole('heading', { name: 'Minggu, 31 Januari 2027' })).toBeVisible()
  await swipe(300, 80)
  await expect(page.getByRole('heading', { name: 'Minggu, 31 Januari 2027' })).toBeVisible()
  await swipe(80, 300)
  await expect(page.getByRole('heading', { name: 'Sabtu, 30 Januari 2027' })).toBeVisible()
})

test('halaman Hari mengikuti jari dan tetangganya ikut masuk', async ({ page }, info) => {
  await seed(page, 6, true)
  await page.goto('/#/hari/2027-01-29')
  const title = page.getByRole('heading', { name: 'Jumat, 29 Januari 2027' })
  await expect(title).toBeVisible()
  const { width } = page.viewportSize()!
  const shift = () => page.locator('.day-track').evaluate((e) => Math.round(new DOMMatrix(getComputedStyle(e).transform).e))
  const cdp = await page.context().newCDPSession(page)
  const send = (type: string, x?: number, y = 500) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] } as never)
  await send('touchStart', 300)
  for (const x of [280, 240, 200, 150]) await send('touchMove', x)
  expect(await shift()).toBe(-150)
  const next = page.locator('.day-page', { hasText: 'Sabtu, 30 Januari 2027' })
  expect(Math.round((await next.boundingBox())!.x)).toBe(width - 150)
  await expect.poll(() => next.locator('.day-photo img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(240)
  await page.screenshot({ path: info.outputPath('geser.png') })
  // Ditarik balik: tetap di tanggal yang sama.
  for (const x of [200, 250, 290]) await send('touchMove', x)
  await send('touchEnd')
  await expect.poll(shift).toBe(0)
  await expect(title).toBeVisible()

  // Selama meluncur tidak pernah kosong: foto tetangga yang sudah terpasang dipakai terus.
  await next.locator('.day-photo img').evaluate((i) => i.setAttribute('data-sama', '1'))
  await send('touchStart', 300)
  for (const x of [250, 200, 120]) await send('touchMove', x)
  await send('touchEnd')
  await expect(page.getByRole('heading', { name: 'Sabtu, 30 Januari 2027' })).toBeInViewport({ ratio: 1 })
  await expect.poll(shift).toBe(0)
  await expect(page.locator('.day-page:not([inert]) .day-photo img[data-sama]')).toBeVisible()
  await expect(page.locator('.day-page:not([inert])')).toHaveCount(1)
  // Dua geseran beruntun tidak ada yang hilang.
  for (let i = 0; i < 2; i++) {
    await send('touchStart', 80)
    for (const x of [130, 200, 280]) await send('touchMove', x)
    await send('touchEnd')
  }
  await expect(page.getByRole('heading', { name: 'Kamis, 28 Januari 2027' })).toBeInViewport({ ratio: 1 })
  // Menggulir ke bawah tidak menggeser halaman.
  await send('touchStart', 200, 600)
  for (const y of [560, 500, 420]) await send('touchMove', 215, y)
  expect(await shift()).toBe(0)
  await send('touchEnd')
})

test('bulan dengan 31 foto tampil cepat', async ({ page }, info) => {
  await seed(page, 62, true)
  await page.goto('/#/kalender?bulan=2026-12')
  const loaded = () => page.locator('.day.photo img').evaluateAll((l) => l.filter((i) => (i as HTMLImageElement).naturalWidth > 0).length)
  await expect.poll(loaded).toBe(31)
  const ms = await page.evaluate(async () => {
    const start = performance.now()
    document.querySelector<HTMLElement>('[aria-label="Bulan berikutnya"]')!.click()
    const ready = () => document.querySelector('h1')!.textContent!.startsWith('Januari') && [...document.querySelectorAll<HTMLImageElement>('.day.photo img')].filter((i) => i.naturalWidth).length === 31
    while (!ready()) await new Promise(requestAnimationFrame)
    return performance.now() - start
  })
  console.log(`pindah ke bulan 31 foto: ${Math.round(ms)} ms`)
  expect(ms).toBeLessThan(1000)
  await page.screenshot({ path: info.outputPath('kalender.png') })
})

test('mencari di 1.000 catatan terasa langsung, hasilnya diingat', async ({ page }, info) => {
  await seed(page, 1000, false)
  await page.reload()
  await page.getByRole('button', { name: 'Cari' }).tap()
  await expect(page.getByText('Ketik kata, atau pilih filter.')).toBeVisible()
  await expect(page.getByRole('button', { name: '#sepuluh' })).toBeVisible()
  const ms = await page.evaluate(async () => {
    const input = document.querySelector<HTMLInputElement>('input[type=search]')!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'kata777')
    const start = performance.now()
    input.dispatchEvent(new Event('input', { bubbles: true }))
    while (!document.querySelector('[role=status]')!.textContent!.startsWith('1 catatan')) await new Promise(requestAnimationFrame)
    return performance.now() - start
  })
  console.log(`cari di 1.000 catatan: ${Math.round(ms)} ms`)
  expect(ms).toBeLessThan(300)
  await expect(page.locator('.row-body')).toContainText('kata777')
  await page.getByText('Catatan 777').tap()
  await page.goBack()
  await expect(page.getByLabel('Kata kunci')).toHaveValue('kata777')
  await page.getByLabel('Kata kunci').fill('')
  await page.getByRole('button', { name: '#sepuluh' }).tap()
  await expect(page.getByText('100 catatan')).toBeVisible()
  await fits(page)
  await page.screenshot({ path: info.outputPath('cari.png') })
  await page.getByRole('button', { name: 'Ada foto' }).tap()
  await expect(page.getByText(/Tidak ada yang cocok/)).toBeVisible()
})
