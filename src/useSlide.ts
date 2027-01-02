import { useEffect, useRef, type RefObject } from 'react'

type Step = 1 | -1

const LOCK_PX = 8
const SWIPE_PX = 50
/** Jentikan singkat juga berpindah (piksel per milidetik). */
const FLICK = 0.35
const SLIDE_MS = 260

/**
 * Halaman mengikuti jari saat digeser mendatar, lalu meluncur ke halaman sebelah atau kembali.
 * Yang bergerak adalah anak pertama `ref`; halaman sebelahnya harus sudah terpasang di kiri dan kanannya.
 */
export function useSlide(ref: RefObject<HTMLElement | null>, can: (step: Step) => boolean, onSlide: (step: Step) => void) {
  const latest = useRef({ can, onSlide })
  latest.current = { can, onSlide }

  useEffect(() => {
    // Sentuhan ditangkap bingkai yang diam: tetangga yang `inert` tidak menerima sentuhan saat meluncur.
    const el = ref.current!
    const track = el.firstElementChild as HTMLElement
    let start: { x: number; y: number } | null = null
    let sliding = false
    let dx = 0
    let last = { x: 0, at: 0, speed: 0 }
    /** Luncuran yang sedang berjalan; `finish` langsung menyelesaikannya. */
    let finish: (() => void) | null = null

    const place = (x: number) => void (track.style.transform = x ? `translateX(${x}px)` : '')

    const slideTo = (step: Step | 0) => {
      const to = step * -el.clientWidth
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
      const anim = track.animate([{ transform: `translateX(${dx}px)` }, { transform: `translateX(${to}px)` }], {
        duration: calm ? 0 : SLIDE_MS, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'forwards',
      })
      dx = 0
      finish = () => {
        finish = null
        // Tanggal berganti dan posisinya kembali ke tengah di gambar yang sama, jadi tidak berkedip.
        if (step) latest.current.onSlide(step)
        place(0)
        anim.cancel()
      }
      anim.onfinish = () => finish?.()
    }

    const onStart = (e: TouchEvent) => {
      if (sliding) {
        // Jari kedua membatalkan geseran.
        sliding = false
        start = null
        return slideTo(0)
      }
      finish?.()
      // Deretan foto punya guliran mendatar sendiri, dan foto satu layar tidak ikut mengganti hari.
      const ownScroll = (e.target as Element).closest('.strip, dialog')
      const t = e.touches[0]
      start = e.touches.length === 1 && !ownScroll ? { x: t.clientX, y: t.clientY } : null
      last = { x: t.clientX, at: e.timeStamp, speed: 0 }
    }
    const onMove = (e: TouchEvent) => {
      if (!start) return
      const t = e.touches[0]
      const mx = t.clientX - start.x
      const my = t.clientY - start.y
      if (!sliding) {
        if (Math.hypot(mx, my) < LOCK_PX) return
        // Arah pertama menentukan: menggulir isi, atau menggeser halaman.
        if (Math.abs(mx) <= Math.abs(my) || !e.cancelable) return void (start = null)
        sliding = true
      }
      e.preventDefault()
      const dt = e.timeStamp - last.at
      if (dt > 0) last = { x: t.clientX, at: e.timeStamp, speed: (t.clientX - last.x) / dt }
      // Di ujung, halaman hanya tertarik sedikit.
      dx = latest.current.can(mx < 0 ? 1 : -1) ? mx : mx / 4
      place(dx)
    }
    const onEnd = (e: TouchEvent) => {
      start = null
      if (!sliding) return
      sliding = false
      const step: Step = dx < 0 ? 1 : -1
      const speed = e.timeStamp - last.at < 80 ? last.speed * -step : 0
      const go = latest.current.can(step) && speed > -FLICK && (Math.abs(dx) >= SWIPE_PX || speed > FLICK)
      slideTo(go ? step : 0)
    }
    const onCancel = () => {
      start = null
      if (sliding) slideTo(0)
      sliding = false
    }

    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd)
    el.addEventListener('touchcancel', onCancel)
    return () => {
      finish = null
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onCancel)
    }
  }, [ref])
}
