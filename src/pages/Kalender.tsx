import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, type TouchEvent } from 'react'
import { addMonths, dateParts, formatDay, isDate, monthGrid, WEEKDAYS } from '../date'
import { datesWithEntries } from '../entries'
import { BackIcon, PenIcon } from '../icons'
import { Nav } from '../Nav'
import { go, writeNew } from '../router'
import { useToday } from '../useToday'

const SWIPE_PX = 50

/** `month` (YYYY-MM) berasal dari alamat, sehingga tombol kembali membuka bulan yang sama. */
export function Kalender({ month: wanted }: { month: string | null }) {
  const today = useToday()
  const thisMonth = today.slice(0, 7)
  const month = isDate(`${wanted}-01`) && wanted! <= thisMonth ? wanted! : thisMonth
  const marks = useLiveQuery(async () => ({ month, dates: await datesWithEntries(month) }), [month])
  // Hasil bulan sebelumnya tidak boleh dipakai saat bulan baru masih dimuat.
  const dates = marks?.month === month ? marks.dates : null
  const atEnd = month >= thisMonth
  const { month: name, year } = dateParts(`${month}-01`)

  const show = (next: string) => {
    if (next !== month && next <= thisMonth) go(`/kalender?bulan=${next}`, { replace: true })
  }

  const start = useRef<{ x: number; y: number } | null>(null)
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    // Tanpa ini, jentikan cepat dianggap gulir meluncur oleh Chrome dan ketukan berikutnya hilang.
    // Perlu { passive: false }, yang tidak tersedia lewat onTouchMove milik React.
    const el = panel.current!
    const onMove = (e: globalThis.TouchEvent) => {
      if (!start.current || !e.cancelable) return
      const dx = Math.abs(e.touches[0].clientX - start.current.x)
      const dy = Math.abs(e.touches[0].clientY - start.current.y)
      if (dx > dy) e.preventDefault()
    }
    el.addEventListener('touchmove', onMove, { passive: false })
    return () => el.removeEventListener('touchmove', onMove)
  }, [])
  const onTouchStart = (e: TouchEvent) => {
    start.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null
  }
  const onTouchEnd = (e: TouchEvent) => {
    if (!start.current) return
    const dx = e.changedTouches[0].clientX - start.current.x
    const dy = e.changedTouches[0].clientY - start.current.y
    start.current = null
    if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.5) show(addMonths(month, dx < 0 ? 1 : -1))
  }

  return (
    <>
      <main className="page with-nav calendar-page">
        <section
          ref={panel}
          className="glass calendar"
          aria-label="Kalender bulan"
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          onTouchCancel={() => (start.current = null)}
        >
          <header>
            <label className="month-field">
              <h1>{name} <span>{year}</span></h1>
              <input
                type="month"
                aria-label="Pilih bulan dan tahun"
                value={month}
                max={thisMonth}
                onClick={(e) => {
                  try {
                    e.currentTarget.showPicker()
                  } catch {
                    // Pemilih bulan bawaan tetap terbuka sendiri.
                  }
                }}
                onChange={(e) => isDate(`${e.target.value}-01`) && show(e.target.value)}
              />
            </label>
            <div>
              <button type="button" aria-label="Bulan sebelumnya" onClick={() => show(addMonths(month, -1))}><BackIcon /></button>
              <button type="button" className="flip" aria-label="Bulan berikutnya" disabled={atEnd} onClick={() => show(addMonths(month, 1))}><BackIcon /></button>
            </div>
          </header>
          <div className="weekdays" aria-hidden="true">{WEEKDAYS.map((d) => <span key={d}>{d}</span>)}</div>
          <div className="days">
            {monthGrid(month).map((date, i) => {
              if (!date) return <span key={i} />
              const n = Number(date.slice(8))
              if (date > today) return <span key={i} className="day future">{n}</span>
              const filled = dates?.has(date)
              return (
                <button
                  key={i}
                  type="button"
                  className={filled ? 'day filled' : 'day'}
                  aria-current={date === today ? 'date' : undefined}
                  aria-label={`${formatDay(date)}, ${filled ? 'ada catatan' : 'tulis catatan'}`}
                  onClick={() => dates && (filled ? go(`/hari/${date}`) : writeNew(date))}
                >
                  {n}
                </button>
              )
            })}
          </div>
        </section>
        <button type="button" className="primary with-icon" onClick={() => writeNew(today)}><PenIcon size={20} />Tulis hari ini</button>
      </main>
      <Nav active="kalender" />
    </>
  )
}
