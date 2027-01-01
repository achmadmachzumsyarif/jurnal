import { useLiveQuery } from 'dexie-react-hooks'
import { useRef } from 'react'
import { addMonths, dateParts, formatDay, isDate, monthGrid, WEEKDAYS } from '../date'
import { BackIcon, PenIcon } from '../icons'
import { Nav } from '../Nav'
import { PhotoImage } from '../PhotoImage'
import { monthMarks } from '../photos'
import { go, writeNew } from '../router'
import { useSwipe } from '../useSwipe'
import { useToday } from '../useToday'

/** `month` (YYYY-MM) berasal dari alamat, sehingga tombol kembali membuka bulan yang sama. */
export function Kalender({ month: wanted }: { month: string | null }) {
  const today = useToday()
  const thisMonth = today.slice(0, 7)
  const month = isDate(`${wanted}-01`) && wanted! <= thisMonth ? wanted! : thisMonth
  const marks = useLiveQuery(async () => ({ month, dates: await monthMarks(month) }), [month])
  // Hasil bulan sebelumnya tidak boleh dipakai saat bulan baru masih dimuat.
  const dates = marks?.month === month ? marks.dates : null
  const atEnd = month >= thisMonth
  const { month: name, year } = dateParts(`${month}-01`)

  const show = (next: string) => {
    if (next !== month && next <= thisMonth) go(`/kalender?bulan=${next}`, { replace: true })
  }

  const panel = useRef<HTMLElement>(null)
  useSwipe(panel, (step) => show(addMonths(month, step)))

  return (
    <>
      <main className="page with-nav calendar-page">
        <section
          ref={panel}
          className="glass calendar"
          aria-label="Kalender bulan"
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
              const mark = dates?.get(date)
              const filled = !!mark
              const cover = mark?.cover
              const state = cover ? `${mark.count} foto` : filled ? 'ada catatan' : 'tulis catatan'
              return (
                <button
                  key={i}
                  type="button"
                  className={cover ? 'day photo' : filled ? 'day filled' : 'day'}
                  aria-current={date === today ? 'date' : undefined}
                  aria-label={`${formatDay(date)}, ${state}`}
                  onClick={() => dates && (filled ? go(`/hari/${date}`) : writeNew(date))}
                >
                  {cover && <PhotoImage key={cover.id} photo={cover} size="thumb" />}
                  <span>{n}</span>
                  {mark && mark.count > 1 && <small>{mark.count}</small>}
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
