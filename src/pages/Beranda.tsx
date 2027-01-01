import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { addDays, dateParts, formatDay, formatRange, sheetPart, weekStart } from '../date'
import { db } from '../db'
import { preview, recentEntries, storyOn } from '../entries'
import { idsOf, RowContent } from '../EntryList'
import { BookArt, CloseIcon, PenIcon } from '../icons'
import { Nav } from '../Nav'
import { firstPhotos } from '../photos'
import { go, writeNew } from '../router'
import { backupReminder, getEveningHour, setSetting } from '../settings'
import { eveningFilled, morningFilled } from '../sheets'
import { useToday } from '../useToday'

const PAGE = 50
/** Diingat selama aplikasi terbuka, supaya kembali dari catatan menemukan daftar yang sama panjang. */
let lastLimit = PAGE

export function Beranda() {
  const today = useToday()
  const [limit, setLimit] = useState(lastLimit)
  // Ambil satu lebih banyak untuk tahu apakah masih ada sisanya.
  const found = useLiveQuery(() => recentEntries(limit + 1), [limit])
  const entries = found?.slice(0, limit)
  const photos = useLiveQuery(() => firstPhotos(idsOf(entries)), [idsOf(entries).join()])
  const reminder = useLiveQuery(() => backupReminder())
  const shortcut = useLiveQuery(async () => {
    const part = sheetPart(await getEveningHour())
    const sheet = await db.sheets.get(today)
    const filled = part === 'pagi' ? morningFilled(sheet) : eveningFilled(sheet) || !!(await storyOn(today))
    return { part, filled, any: (await db.sheets.count()) > 0 }
  }, [today])
  const lastWeek = addDays(weekStart(today), -7)
  const shortcuts = shortcut && (
    <div className="shortcuts">
      <button type="button" onClick={() => go('/lembar')}>
        <span>Lembar {shortcut.part}</span>
        <small>{shortcut.filled ? 'Sudah diisi' : 'Belum diisi'}</small>
      </button>
      <button type="button" onClick={() => go('/rekap')}>
        <span>Rekap minggu</span>
        <small>{formatRange(lastWeek, addDays(lastWeek, 6))}</small>
      </button>
    </div>
  )
  const write = () => writeNew(today)

  return (
    <>
      <main className="page with-nav">
        <h1 className="inset">{formatDay(today)}</h1>
        {entries?.length === 0 && (
          <section className="glass empty">
            <BookArt />
            <h2>Mulai dari satu kalimat</h2>
            <p>Judul, tag, dan foto bisa menyusul. Semua tersimpan otomatis di HP ini.</p>
            <button type="button" className="primary" onClick={write}>Tulis catatan pertama</button>
            <button type="button" className="secondary" onClick={() => go('/pulihkan')}>Pulihkan dari cadangan</button>
          </section>
        )}
        {entries?.length === 0 && shortcut?.any && shortcuts}
        {!!entries?.length && (
          <>
            <button type="button" className="glass write" onClick={write}>
              <span>Tulis tentang<br />hari ini</span>
              <span className="write-icon"><PenIcon size={24} /></span>
            </button>
            {shortcuts}
            {reminder && (
              <div className="reminder">
                <span>{reminder}</span>
                <button type="button" className="text-button" onClick={() => go('/cadangkan')}>Cadangkan</button>
                <button type="button" className="icon-button" aria-label="Tutup pengingat" onClick={() => void setSetting('reminderClosedAt', new Date().toISOString())}><CloseIcon /></button>
              </div>
            )}
            <section className="glass list" aria-label="Catatan terbaru">
              {entries.map((e, i) => {
                const prev = entries[i - 1]
                const d = dateParts(e.entryDate)
                const month = e.entryDate.slice(0, 7)
                const newMonth = month !== (prev ? prev.entryDate.slice(0, 7) : today.slice(0, 7))
                const newDate = prev?.entryDate !== e.entryDate
                const p = preview(e)
                return (
                  <div key={e.id} className="list-item">
                    {newMonth && <h2 className="month">{d.month} {d.year}</h2>}
                    <button type="button" className="row" onClick={() => go(`/hari/${e.entryDate}`)}>
                      <span className={newDate ? 'row-date' : 'row-date sr-only'}>
                        <span className="row-n">{d.n}</span>
                        <span>{d.dayShort}</span>
                      </span>
                      {!newDate && <span className="row-date" />}
                      <RowContent {...p} photo={photos?.get(e.id)} />
                    </button>
                  </div>
                )
              })}
            </section>
            {found!.length > limit && (
              <button type="button" className="text-button center" onClick={() => setLimit((lastLimit = limit + PAGE))}>
                Tampilkan lebih banyak
              </button>
            )}
          </>
        )}
      </main>
      <Nav active="beranda" />
    </>
  )
}
