const MAX_SIDE = 1600
const THUMB = 240

async function draw(source: ImageBitmap, width: number, height: number, [sx, sy, sw, sh]: number[], quality: number) {
  const canvas = new OffscreenCanvas(width, height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Kanvas tidak tersedia')
  ctx.fillStyle = '#fff' // Latar untuk gambar transparan.
  ctx.fillRect(0, 0, width, height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, width, height)
  return canvas.convertToBlob({ type: 'image/jpeg', quality })
}

/** Perkecil foto dan buat thumbnail persegi. Data lokasi dari kamera ikut terbuang. */
export async function shrinkPhoto(file: Blob) {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const { width: w, height: h } = image
    const scale = Math.min(1, MAX_SIDE / Math.max(w, h))
    const blob = await draw(image, Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)), [0, 0, w, h], 0.85)
    const side = Math.min(w, h)
    const thumb = await draw(image, THUMB, THUMB, [(w - side) / 2, (h - side) / 2, side, side], 0.8)
    return { blob, thumb }
  } finally {
    image.close()
  }
}
