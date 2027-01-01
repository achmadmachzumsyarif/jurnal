import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { addDays, dateParts, formatRange } from '../date'
import { HabitDots } from '../HabitDots'
import { PageHead } from '../PageHead'
import { MAX_JOY, weekRecap } from '../sheets'
import { useToday } from '../useToday'

const BAR_PX = 15

export function Rekap() {
  const today = useToday()
  const recap = useLiveQuery(() => weekRecap(today), [today])
  const [picked, setPicked] = useState<number | null>(null)
  if (!recap) return null

  const { days, average, scored, habits, start } = recap
  // Awalnya hari terakhir yang terisi.
  const selected = picked ?? Math.max(days.findLastIndex((d) => d.filled), 0)
  const day = days[selected]

  return (
    <main className="page recap">
      <PageHead title={`Rekap ${formatRange(start, addDays(start, 6))}`} fallback="/" />
      <section className="glass" aria-label="Bahagia">
        <h2>Bahagia</h2>
        <p>
          {average === null
            ? 'Belum ada skor yang diisi minggu itu'
            : `Rata-rata ${average.toLocaleString('id-ID', { maximumFractionDigits: 1 })} dari ${MAX_JOY}, dari ${scored} hari yang diisi`}
        </p>
        <div className="bars">
          {days.map((d, i) => {
            const name = dateParts(d.date).day
            return (
              <button key={d.date} type="button" aria-pressed={i === selected} aria-label={`${name}, ${d.joy === null ? 'tidak diisi' : `bahagia ${d.joy} dari ${MAX_JOY}`}`} onClick={() => setPicked(i)}>
                <b>{i === selected ? (d.joy ?? 'Kosong') : ''}</b>
                {d.joy !== null && <i style={{ height: Math.max(d.joy * BAR_PX, 3) }} />}
                <span>{name.slice(0, 3)}</span>
              </button>
            )
          })}
        </div>
      </section>
      <section className="glass recap-story" aria-label="Cerita">
        <h2>Cerita {dateParts(day.date).day}</h2>
        <p>{day.story ?? (day.filled ? 'Tidak ada cerita di hari ini.' : 'Hari ini tidak diisi, dan tidak apa-apa.')}</p>
      </section>
      <section className="glass" aria-label="Kebiasaan">
        <h2>Kebiasaan</h2>
        {!habits.length && <p>Belum ada kebiasaan yang dicatat minggu itu.</p>}
        {habits.map((h) => (
          <div key={h.id} className="recap-habit">
            <span>{h.name}</span>
            <HabitDots week={h.week} />
            <span>{h.week.filter(Boolean).length} hari</span>
          </div>
        ))}
      </section>
    </main>
  )
}
