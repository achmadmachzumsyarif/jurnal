import { useEffect, type RefObject } from 'react'

const MAX = 5
const DOUBLE = 2.5
const TAP_MS = 300
const SLOP = 12

/** Cubit untuk memperbesar, geser saat diperbesar, ketuk dua kali untuk memperbesar atau mengembalikan. */
export function useZoom(stage: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = stage.current!
    let scale = 1
    let x = 0
    let y = 0
    /** Keadaan saat jumlah jari terakhir berubah. */
    let from = { px: 0, py: 0, gap: 0, scale, x, y }
    let moved = false
    let lastTap = { at: 0, px: 0, py: 0 }

    /** Titik tengah semua jari terhadap tengah layar foto, dan jarak dua jari pertama. */
    const read = (touches: TouchList) => {
      const box = el.getBoundingClientRect()
      const list = [...touches].slice(0, 2)
      const px = list.reduce((n, t) => n + t.clientX, 0) / list.length - box.left - box.width / 2
      const py = list.reduce((n, t) => n + t.clientY, 0) / list.length - box.top - box.height / 2
      const gap = list.length > 1 ? Math.hypot(list[0].clientX - list[1].clientX, list[0].clientY - list[1].clientY) : 0
      return { px, py, gap }
    }

    const show = (smooth = false) => {
      const img = el.querySelector('img')
      if (!img?.naturalWidth) return
      // Foto tidak boleh terseret sampai keluar layar.
      const fit = Math.min(el.clientWidth / img.naturalWidth, el.clientHeight / img.naturalHeight)
      const limit = (size: number, view: number) => Math.max(0, (size * fit * scale - view) / 2)
      const lx = limit(img.naturalWidth, el.clientWidth)
      const ly = limit(img.naturalHeight, el.clientHeight)
      x = Math.min(lx, Math.max(-lx, x))
      y = Math.min(ly, Math.max(-ly, y))
      img.style.transition = smooth ? 'transform 0.2s' : ''
      img.style.transform = scale === 1 ? '' : `translate(${x}px, ${y}px) scale(${scale})`
    }

    /** Ubah skala dengan titik (px, py) pada foto tetap di bawah jari. */
    const zoom = (next: number, px: number, py: number) => {
      scale = Math.min(MAX, Math.max(1, next))
      x = px - ((from.px - from.x) * scale) / from.scale
      y = py - ((from.py - from.y) * scale) / from.scale
    }

    const rebase = (touches: TouchList) => (from = { ...read(touches), scale, x, y })

    const onStart = (e: TouchEvent) => {
      moved = e.touches.length > 1
      rebase(e.touches)
    }
    const onMove = (e: TouchEvent) => {
      e.preventDefault()
      const { px, py, gap } = read(e.touches)
      if (Math.hypot(px - from.px, py - from.py) > SLOP) moved = true
      zoom(from.gap && gap ? (from.scale * gap) / from.gap : from.scale, px, py)
      show()
    }
    const onEnd = (e: TouchEvent) => {
      if (e.touches.length) return rebase(e.touches)
      if (moved) return void (lastTap.at = 0)
      const { px, py } = read(e.changedTouches)
      const again = e.timeStamp - lastTap.at < TAP_MS && Math.hypot(px - lastTap.px, py - lastTap.py) < 40
      lastTap = { at: again ? 0 : e.timeStamp, px, py }
      if (!again) return
      from = { px, py, gap: 0, scale, x, y }
      zoom(scale > 1 ? 1 : DOUBLE, px, py)
      show(true)
    }
    const onResize = () => show()

    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd)
    window.addEventListener('resize', onResize)
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      window.removeEventListener('resize', onResize)
    }
  }, [stage])
}
