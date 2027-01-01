import { useEffect, useRef, type RefObject } from 'react'

const SWIPE_PX = 50

/** Geser mendatar pada `ref`: 1 untuk geser ke kiri (berikutnya), -1 untuk ke kanan (sebelumnya). */
export function useSwipe(ref: RefObject<HTMLElement | null>, onSwipe: (step: 1 | -1) => void) {
  const latest = useRef(onSwipe)
  latest.current = onSwipe

  useEffect(() => {
    const el = ref.current!
    let start: { x: number; y: number } | null = null
    const delta = (t: Touch) => ({ dx: t.clientX - start!.x, dy: t.clientY - start!.y })

    const onStart = (e: TouchEvent) => {
      // Deretan foto punya guliran mendatar sendiri, dan foto satu layar tidak ikut mengganti hari.
      const ownScroll = (e.target as Element).closest('.strip, dialog')
      start = e.touches.length === 1 && !ownScroll ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null
    }
    const onMove = (e: TouchEvent) => {
      if (!start || !e.cancelable) return
      const { dx, dy } = delta(e.touches[0])
      // Tanpa ini, jentikan cepat dianggap gulir meluncur oleh Chrome dan ketukan berikutnya hilang.
      if (Math.abs(dx) > Math.abs(dy)) e.preventDefault()
    }
    const onEnd = (e: TouchEvent) => {
      if (!start) return
      const { dx, dy } = delta(e.changedTouches[0])
      start = null
      if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.5) latest.current(dx < 0 ? 1 : -1)
    }
    const onCancel = () => (start = null)

    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd)
    el.addEventListener('touchcancel', onCancel)
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onCancel)
    }
  }, [ref])
}
