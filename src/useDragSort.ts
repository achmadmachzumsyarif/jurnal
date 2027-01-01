import { useEffect, useRef, type RefObject } from 'react'

const HOLD_MS = 350
const SLOP = 10
const EDGE = 110
const SCROLL_STEP = 7

interface Item {
  id: string
  content: HTMLElement
  top: number
  height: number
}

/**
 * Tahan lalu seret untuk mengurutkan. Baris ditandai `data-id` dan `data-group`; hanya bisa bertukar
 * tempat di dalam grup yang sama. Yang bergerak hanya `.row-main`, jadi tanggal dan nama bulan diam.
 */
export function useDragSort(ref: RefObject<HTMLElement | null>, onDrop: (ids: string[], id: string, index: number) => void) {
  const latest = useRef(onDrop)
  latest.current = onDrop

  useEffect(() => {
    const list = ref.current!
    const page = list.closest('.page')!
    let timer: ReturnType<typeof setTimeout> | undefined
    let start = { x: 0, y: 0 }
    let drag: { items: Item[]; from: number; to: number; y: number; scroll: number; frame: number } | null = null

    const groupOf = (target: EventTarget | null) => {
      const row = (target as Element).closest<HTMLElement>('[data-group]')
      if (!row) return null
      const rows = [...list.querySelectorAll<HTMLElement>('[data-group]')].filter((r) => r.dataset.group === row.dataset.group)
      return rows.length > 1 ? { rows, from: rows.indexOf(row) } : null
    }

    const draw = () => {
      if (!drag) return
      const { items, from } = drag
      const moved = drag.y - start.y + page.scrollTop - drag.scroll
      const first = items[0]
      const last = items[items.length - 1]
      const me = items[from]
      const dy = Math.min(Math.max(moved, first.top - me.top), last.top + last.height - me.top - me.height)
      // Bertukar saat tepi yang maju melewati tengah baris lain.
      drag.to = from
      items.forEach((it, i) => {
        const middle = it.top + it.height / 2
        if (i < from && me.top + dy < middle) drag!.to = Math.min(drag!.to, i)
        if (i > from && me.top + me.height + dy > middle) drag!.to = Math.max(drag!.to, i)
      })
      items.forEach((it, i) => {
        const shift = i === from ? dy : i >= drag!.to && i < from ? me.height : i <= drag!.to && i > from ? -me.height : 0
        it.content.style.transform = shift ? `translateY(${shift}px)` : ''
      })
    }

    /** Gulir sendiri saat jari berada di dekat tepi layar. */
    const tick = () => {
      if (!drag) return
      const step = drag.y < EDGE ? -SCROLL_STEP : drag.y > window.innerHeight - EDGE ? SCROLL_STEP : 0
      const { items } = drag
      const offset = page.scrollTop - drag.scroll
      const hidden = step < 0 ? items[0].top - offset < EDGE : items[items.length - 1].top + items[items.length - 1].height - offset > window.innerHeight - EDGE
      if (step && hidden) {
        page.scrollTop += step
        draw()
      }
      drag.frame = requestAnimationFrame(tick)
    }

    const stop = () => {
      clearTimeout(timer)
      timer = undefined
      if (!drag) return
      cancelAnimationFrame(drag.frame)
      list.classList.remove('sorting')
      for (const { content } of drag.items) {
        content.style.transform = ''
        content.classList.remove('dragged')
      }
      drag = null
    }

    const onStart = (e: TouchEvent) => {
      stop()
      const group = e.touches.length === 1 && groupOf(e.target)
      if (!group) return
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY }
      timer = setTimeout(() => {
        timer = undefined
        const items = group.rows.map((row) => {
          const { top, height } = row.getBoundingClientRect()
          return { id: row.dataset.id!, content: row.querySelector<HTMLElement>('.row-main')!, top, height }
        })
        drag = { items, from: group.from, to: group.from, y: start.y, scroll: page.scrollTop, frame: requestAnimationFrame(tick) }
        list.classList.add('sorting')
        items[group.from].content.classList.add('dragged')
        navigator.vibrate?.(20)
      }, HOLD_MS)
    }
    const onMove = (e: TouchEvent) => {
      const t = e.touches[0]
      if (drag) {
        e.preventDefault()
        drag.y = t.clientY
        draw()
      } else if (timer && Math.hypot(t.clientX - start.x, t.clientY - start.y) > SLOP) stop() // Menggulir biasa.
    }
    const onEnd = (e: TouchEvent) => {
      if (!drag) return stop()
      e.preventDefault() // Melepas seretan bukan ketukan.
      const { items, from, to } = drag
      stop()
      if (from === to) return
      const ids = items.map((i) => i.id)
      ids.splice(to, 0, ...ids.splice(from, 1))
      latest.current(ids, items[from].id, to)
    }
    // Menu tekan-lama dan seret gambar bawaan Chrome akan membatalkan sentuhan.
    const noMenu = (e: Event) => void (groupOf(e.target) && e.preventDefault())

    list.addEventListener('touchstart', onStart, { passive: true })
    list.addEventListener('touchmove', onMove, { passive: false })
    list.addEventListener('touchend', onEnd)
    list.addEventListener('touchcancel', stop)
    list.addEventListener('contextmenu', noMenu)
    list.addEventListener('dragstart', noMenu)
    return () => {
      stop()
      list.removeEventListener('touchstart', onStart)
      list.removeEventListener('touchmove', onMove)
      list.removeEventListener('touchend', onEnd)
      list.removeEventListener('touchcancel', stop)
      list.removeEventListener('contextmenu', noMenu)
      list.removeEventListener('dragstart', noMenu)
    }
  }, [ref])
}
