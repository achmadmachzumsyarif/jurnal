import { expect, test, type Page } from '@playwright/test'

const at = (page: Page, time: string) => page.clock.setFixedTime(new Date(`2027-01-${time}:00+07:00`))
const fits = async (page: Page) =>
  expect(
    await page.evaluate(() => [...document.querySelectorAll('#root *')].filter((e) => !e.closest('.strip')).every((e) => e.getBoundingClientRect().right <= innerWidth + 1)),
  ).toBe(true)
const nav = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name }).tap()

test.beforeEach(async ({ page }) => {
  await at(page, '27T10:00')
  await page.goto('/')
})

test('Pagi: Isi kepala jadi tugas, pilih waktu, selesai, dan tawaran besoknya', async ({ page }, info) => {
  await nav(page, 'Lembar')
  await expect(page.getByRole('button', { name: 'Pagi' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Tambah catatan' }).tap()
  for (const t of ['Ide kado', 'Beli lampu', 'Balas email', 'Pinjam tenda', 'Cetak foto', 'Resep soto']) {
    await page.keyboard.type(t)
    await page.keyboard.press('Enter')
  }
  await page.getByRole('button', { name: 'Selesai' }).tap()
  await page.getByRole('button', { name: 'Jadikan tugas: Balas email' }).tap()
  await expect(page.getByRole('button', { name: 'Balas email, sudah jadi tugas' })).toBeVisible()
  await page.getByRole('button', { name: /^Waktu Balas email/ }).tap()
  await page.screenshot({ path: info.outputPath('waktu.png') })
  await page.getByRole('button', { name: 'Setelah sarapan' }).tap()
  await expect(page.getByRole('button', { name: 'Waktu Balas email: Setelah sarapan' })).toBeVisible()
  // Tulisan yang belum ditekan Tambah tetap tersimpan.
  await page.getByRole('button', { name: 'Tambah tugas' }).tap()
  await page.keyboard.type('Kirim paket')
  await page.getByRole('button', { name: 'Selesai' }).tap()
  await page.getByRole('button', { name: /^Waktu Kirim paket/ }).tap()
  await page.getByLabel('Waktu lain').fill('Setelah mandi')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Selesai' }).tap()
  await page.getByRole('checkbox', { name: 'Kirim paket' }).tap()
  await expect(page.getByRole('checkbox', { name: 'Kirim paket' })).toBeChecked()
  await fits(page)

  // Dua hari kemudian
  await at(page, '29T08:00')
  await page.reload()
  const offer = page.getByRole('region', { name: 'Dari sebelumnya' })
  await expect(offer).toContainText('1 tugas')
  await page.getByRole('button', { name: 'Hari sebelumnya' }).tap()
  await page.getByRole('button', { name: 'Hari sebelumnya' }).tap()
  await expect(page.getByRole('heading', { name: 'Rabu 27 Januari' })).toBeVisible()
  await page.screenshot({ path: info.outputPath('pagi.png') })
  await nav(page, 'Beranda')
  await nav(page, 'Lembar')
  await page.getByRole('button', { name: 'Lewati tugas ini' }).tap()
  await expect(offer).toHaveCount(0)
  await page.getByRole('button', { name: 'Urungkan' }).tap()
  await page.getByRole('button', { name: 'Jadikan tugas' }).tap()
  await expect(page.getByRole('checkbox', { name: 'Balas email' })).not.toBeChecked()
  await expect(offer).toHaveCount(0)
})

test('Malam: Bahagia, Cerita, Kebiasaan, Untuk besok, lalu terlihat di halaman lain', async ({ page }, info) => {
  await nav(page, 'Pengaturan')
  await page.getByRole('button', { name: /^Atur Lembar/ }).tap()
  for (const t of ['Olahraga', 'Baca buku', 'Rapikan kamar']) {
    await page.getByLabel('Kebiasaan baru').fill(t)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: `Ubah ${t}` })).toBeVisible()
  }
  await fits(page)
  await page.screenshot({ path: info.outputPath('atur.png') })

  await at(page, '27T20:00')
  await page.goto('/#/')
  await nav(page, 'Lembar')
  await expect(page.getByRole('button', { name: 'Malam' })).toHaveAttribute('aria-pressed', 'true')
  const wheel = page.getByRole('button', { name: /^Bahagia/ })
  const box = (await wheel.boundingBox())!
  // Irisan ke-6: kiri bawah.
  const tapSixth = () => page.touchscreen.tap(box.x + 20, box.y + box.height / 2 + 15)
  await tapSixth()
  await expect(wheel).toHaveAccessibleName(/6 dari 8/)
  await tapSixth()
  await expect(wheel).toHaveAccessibleName(/5 dari 8/)
  await tapSixth()
  await expect(wheel).toHaveAccessibleName(/6 dari 8/)
  await page.getByLabel('Apa yang paling terasa').fill('Naik kereta waktu hujan')
  await page.getByRole('checkbox', { name: /^Baca buku/ }).tap()
  await expect(page.getByRole('checkbox', { name: 'Baca buku, 1 hari minggu ini' })).toBeChecked()
  await page.getByLabel('Tugas untuk besok').fill('Kirim berkas')
  await page.getByRole('button', { name: 'Tambah' }).tap()
  await expect(page.getByRole('button', { name: /^Ubah untuk besok: Kirim berkas/ })).toBeVisible()
  await fits(page)
  await page.screenshot({ path: info.outputPath('malam.png') })

  // Editor membuka tulisan yang sama; kembali membawa perubahannya.
  await page.getByRole('button', { name: 'Tulis lebih panjang' }).tap()
  await expect(page.getByLabel('Isi jurnal')).toHaveValue('Naik kereta waktu hujan')
  await page.getByLabel('Isi jurnal').fill('Naik kereta waktu hujan bikin tenang')
  await page.goBack()
  await expect(page.getByLabel('Apa yang paling terasa')).toHaveValue('Naik kereta waktu hujan bikin tenang')
  await page.getByRole('button', { name: 'Pagi' }).tap()
  await page.getByRole('button', { name: 'Malam' }).tap()
  await expect(page.getByLabel('Apa yang paling terasa')).toHaveValue('Naik kereta waktu hujan bikin tenang')

  await nav(page, 'Beranda')
  await expect(page.getByRole('button', { name: /^Lembar malam/ })).toContainText('Sudah diisi')
  await expect(page.locator('.row-title')).toHaveText(['Cerita hari ini'])
  await page.screenshot({ path: info.outputPath('beranda.png') })
  await page.locator('.row').tap()
  await expect(page.getByText('Bahagia 6 dari 8')).toBeVisible()
  await page.screenshot({ path: info.outputPath('hari.png') })
  await nav2(page)
  await page.getByRole('button', { name: 'Hari bahagia' }).tap()
  await expect(page.getByText('1 catatan')).toBeVisible()
  await page.getByLabel('Kata kunci').fill('kereta')
  await expect(page.locator('.row-title')).toHaveText(['Cerita hari ini'])

  // Lewat tengah malam masih Lembar yang sama.
  await at(page, '28T00:30')
  await page.goto('/#/lembar')
  await expect(page.getByRole('heading', { name: 'Rabu 27 Januari' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Malam' })).toHaveAttribute('aria-pressed', 'true')
})

const nav2 = async (page: Page) => {
  await page.goBack()
  await nav(page, 'Cari')
}

test('Cerita baru langsung dari Tulis lebih panjang tetap Cerita', async ({ page }) => {
  await page.goto('/#/lembar?bagian=malam')
  await page.getByRole('button', { name: 'Tulis lebih panjang' }).tap()
  await page.getByLabel('Isi jurnal').fill('Dari Editor')
  await page.getByRole('button', { name: 'Kembali' }).tap()
  await expect(page.getByLabel('Apa yang paling terasa')).toHaveValue('Dari Editor')
  await page.getByLabel('Apa yang paling terasa').fill('Dari Editor lalu Lembar')
  await nav(page, 'Beranda')
  await expect(page.locator('.row-title')).toHaveText(['Cerita hari ini'])
  await expect(page.locator('.row-body')).toHaveText(['Dari Editor lalu Lembar'])
})

test('Rekap minggu dan jam Lembar', async ({ page }, info) => {
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open('jurnal'); r.onsuccess = () => ok(r.result) })
    const tx = db.transaction(['sheets', 'entries'], 'readwrite')
    const joy = [null, 6, 3, 6, null, 4, 7]
    joy.forEach((j, i) => {
      if (j === null) return
      const date = `2027-01-${17 + i}`
      tx.objectStore('sheets').put({ date, carry: [], dump: [], tasks: [], tomorrow: [], joy: j, habits: [{ id: 'h', name: 'Baca buku', done: i > 2 }], updatedAt: `${date}T12:00:00.000Z` })
      tx.objectStore('entries').put({ id: date, entryDate: date, title: '', body: `Cerita tanggal ${17 + i}`, source: 'lembar', tags: [], createdAt: `${date}T12:00:00.000Z`, updatedAt: `${date}T12:00:00.000Z`, deletedAt: null })
    })
    await new Promise((ok) => (tx.oncomplete = ok))
    db.close()
  })
  await page.reload()
  await page.getByRole('button', { name: /^Rekap minggu/ }).tap()
  await expect(page.getByRole('heading', { name: 'Rekap 17-23 Januari' })).toBeVisible()
  await expect(page.getByText('Rata-rata 5,2 dari 8, dari 5 hari yang diisi')).toBeVisible()
  await expect(page.getByText('Cerita tanggal 23')).toBeVisible()
  await page.getByRole('button', { name: 'Selasa, bahagia 3 dari 8' }).tap()
  await expect(page.getByText('Cerita tanggal 19')).toBeVisible()
  await fits(page)
  await page.screenshot({ path: info.outputPath('rekap.png') })
  await page.getByRole('button', { name: 'Kamis, tidak diisi' }).tap()
  await expect(page.getByText('Hari ini tidak diisi, dan tidak apa-apa.')).toBeVisible()

  await page.goto('/#/atur-lembar')
  await page.getByLabel('Lembar malam mulai').selectOption('19.00')
  await page.getByLabel('Hari berganti').selectOption('05.00')
  await at(page, '27T04:30')
  await page.goto('/#/lembar')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Selasa 26 Januari' })).toBeVisible()
  await at(page, '27T18:00')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Pagi' })).toHaveAttribute('aria-pressed', 'true')
})

test('banyak catatan, layar pendek, dan papan ketik', async ({ page }, info) => {
  await page.goto('/#/lembar?bagian=pagi')
  await page.getByRole('button', { name: 'Tambah catatan' }).tap()
  for (let i = 1; i <= 8; i++) {
    await page.keyboard.type(`Catatan nomor ${i} yang lumayan panjang`)
    await page.keyboard.press('Enter')
  }
  await page.setViewportSize({ width: info.project.use.viewport!.width, height: 400 })
  await expect(page.getByLabel('Tambah ke Isi kepala')).toBeInViewport({ ratio: 1 })
  await page.getByRole('button', { name: 'Selesai' }).tap()
  await page.setViewportSize({ width: info.project.use.viewport!.width, height: 700 })
  await page.screenshot({ path: info.outputPath('daftar.png') })
  await page.getByRole('button', { name: 'Malam' }).tap()
  await page.setViewportSize({ width: info.project.use.viewport!.width, height: 400 })
  await page.getByLabel('Apa yang paling terasa').tap()
  await expect(page.getByLabel('Apa yang paling terasa')).toBeInViewport({ ratio: 1 })
  await page.getByLabel('Tugas untuk besok').tap()
  await expect(page.getByLabel('Tugas untuk besok')).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: info.outputPath('ketik.png') })
})
