import { expect, test } from '@playwright/test'

test('foto bisa dicubit, digeser, dan diketuk dua kali', async ({ page }, info) => {
  await page.goto('/')
  await page.getByRole('button', { name: /^Tulis/ }).tap()
  const data = await page.evaluate(async () => {
    const c = new OffscreenCanvas(1200, 1600)
    const g = c.getContext('2d')!
    for (let i = 0; i < 48; i++) { g.fillStyle = `hsl(${i * 30} 60% 50%)`; g.fillRect((i % 6) * 200, Math.floor(i / 6) * 200, 200, 200) }
    return [...new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg' })).arrayBuffer())]
  })
  await page.getByLabel('Tambah foto').setInputFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(data) })
  await page.getByRole('button', { name: 'Buka foto 1' }).tap()
  const img = page.getByAltText('Foto jurnal')
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1200)
  const stage = (await page.locator('.photo-stage').boundingBox())!
  const box = async () => (await img.boundingBox())!
  const zoomed = async () => (await box()).width / stage.width
  expect(await zoomed()).toBeCloseTo(1)

  const cdp = await page.context().newCDPSession(page)
  const send = (type: string, pts: number[][]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) } as never)
  const pinch = async (from: number, to: number, cx = 200, cy = 300) => {
    await send('touchStart', [[cx - from, cy], [cx + from, cy]])
    for (let i = 1; i <= 6; i++) { const d = from + ((to - from) * i) / 6; await send('touchMove', [[cx - d, cy], [cx + d, cy]]) }
    await send('touchEnd', [])
  }
  await pinch(40, 120)
  expect(await zoomed()).toBeCloseTo(3, 1)
  await page.screenshot({ path: info.outputPath('zoom.png') })

  // Digeser jauh pun tepi foto berhenti di tepi layar.
  const before = await box()
  await send('touchStart', [[100, 300]])
  await send('touchMove', [[150, 300]])
  await send('touchEnd', [])
  expect((await box()).x - before.x).toBeCloseTo(50, 0)
  for (let i = 0; i < 4; i++) { await send('touchStart', [[20, 300]]); await send('touchMove', [[330, 300]]); await send('touchEnd', []) }
  expect((await box()).x).toBeCloseTo(stage.x, 0)

  await pinch(120, 20)
  expect(await zoomed()).toBeCloseTo(1)
  await pinch(10, 180)
  expect(await zoomed()).toBeCloseTo(5)

  const doubleTap = async () => { for (let i = 0; i < 2; i++) { await send('touchStart', [[120, 250]]); await send('touchEnd', []) } }
  await doubleTap()
  await expect.poll(zoomed).toBeCloseTo(1)
  await page.waitForTimeout(350)
  await doubleTap()
  await expect.poll(zoomed).toBeCloseTo(2.5)

  await page.getByRole('button', { name: 'Tutup', exact: true }).tap()
  await expect(img).toHaveCount(0)
  // Dibuka lagi: kembali ke ukuran semula.
  await page.getByRole('button', { name: 'Buka foto 1' }).tap()
  await expect(img).toBeVisible()
  expect(await zoomed()).toBeCloseTo(1)
  await page.screenshot({ path: info.outputPath('utuh.png') })
})
