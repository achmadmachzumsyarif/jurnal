import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { addDays, formatFullDate, formatTime } from '../date'
import { db } from '../db'
import { entriesOn, preview } from '../entries'
import { BackIcon, PenIcon, TrashIcon } from '../icons'
import { PhotoDialog } from '../PhotoDialog'
import { PhotoImage } from '../PhotoImage'
import { photosOf, pickCover, setCover } from '../photos'
import { back, go, writeNew } from '../router'
import { removeEntry, showToast, useToast } from '../toast'
import { useSlide } from '../useSlide'
import { MAX_JOY, sheetFilled } from '../sheets'
import { useToday } from '../useToday'

/** Tanggal ini beserta tanggal di kiri dan kanannya, supaya geserannya mulus. */
export function Hari({ date }: { date: string }) {
  const today = useToday()
  const pager = useRef<HTMLDivElement>(null)
  const can = (step: number) => addDays(date, step) <= today
  useSlide(pager, can, (step) => go(`/hari/${addDays(date, step)}`, { replace: true }))
  return (
    <div ref={pager} className="day-pager">
      <div className="day-track">
        {[-1, 0, 1].filter((step) => !step || can(step)).map((step) => <Day key={addDays(date, step)} date={addDays(date, step)} side={step} />)}
      </div>
    </div>
  )
}

/** `side`: 0 untuk tanggal yang dibuka, -1 dan 1 untuk tetangganya. */
function Day({ date, side }: { date: string; side: number }) {
  const day = useLiveQuery(async () => {
    const entries = await entriesOn(date)
    const photos = await photosOf(entries.map((e) => e.id))
    const sheet = await db.sheets.get(date)
    return { entries, photos, sheet, cover: pickCover(photos, (await db.dayCovers.get(date))?.photoId) }
  }, [date])
  const entries = day?.entries
  const [picked, setPicked] = useState<string | null>(null)
  const [full, setFull] = useState(false)
  const toast = useToast()

  // Yang tampil besar: foto yang diketuk, atau sampulnya.
  const shown = day?.photos.find((p) => p.id === picked) ?? day?.cover
  const isCover = shown?.id === day?.cover?.id

  const sheet = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!side) return
    sheet.current!.scrollTop = 0
    setPicked(null)
  }, [side])

  return (
    <div className={shown ? 'day-page has-photo' : 'day-page'} style={{ left: `${side * 100}%` }} inert={side !== 0} aria-hidden={side !== 0}>
      {shown && (
        <div className="day-photo">
          <button type="button" aria-label="Lihat foto utuh" onClick={() => setFull(true)}><PhotoImage key={shown.id} photo={shown} size="full" /></button>
          {day!.photos.length > 1 && (
            <div className="strip">
              {day!.photos.map((p, i) => (
                <button key={p.id} type="button" aria-label={`Lihat foto ${i + 1}`} aria-pressed={p.id === shown.id} onClick={() => setPicked(p.id)}>
                  <PhotoImage photo={p} size="thumb" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="day-top">
        <button type="button" className="round-button" aria-label="Kembali" onClick={() => back()}><BackIcon /></button>
        {shown && (
          <button
            type="button"
            className="cover-button"
            disabled={isCover}
            onClick={() => setCover(date, shown.id).catch(() => showToast({ text: 'Sampul gagal disimpan' }))}
          >
            {isCover ? 'Sampul tanggal ini' : 'Jadikan sampul'}
          </button>
        )}
      </div>
      <main ref={sheet} className="day-sheet">
        <h1>{formatFullDate(date)}</h1>
        {sheetFilled(day?.sheet) && (
          <div className="day-sheet-link">
            <span>{day!.sheet!.joy === null ? 'Ada Lembar' : `Bahagia ${day!.sheet!.joy} dari ${MAX_JOY}`}</span>
            <button type="button" className="text-button" onClick={() => go(`/lembar?tanggal=${date}`)}>Buka Lembar</button>
          </div>
        )}
        {entries?.length === 0 && <p>Tidak ada catatan di tanggal ini.</p>}
        {!!entries?.length && (
          <section aria-label="Catatan">
            {entries.map((e) => {
              const name = preview(e).title
              return (
                <article key={e.id} className="entry">
                  <div className="entry-head">
                    <div>
                      {(e.title.trim() || e.source === 'lembar') && <h2>{name}</h2>}
                      <span className="meta">{formatTime(e.createdAt)}</span>
                    </div>
                    <button type="button" className="icon-button accent" aria-label={`Ubah ${name}`} onClick={() => go(`/tulis/${e.id}`)}><PenIcon /></button>
                    <button type="button" className="icon-button accent" aria-label={`Hapus ${name}`} onClick={() => void removeEntry(e.id)}><TrashIcon /></button>
                  </div>
                  {e.body.trim() && <p className="entry-body">{e.body.trim()}</p>}
                  {e.tags.length > 0 && <p className="entry-tags">{e.tags.map((t) => `#${t}`).join(' ')}</p>}
                </article>
              )
            })}
          </section>
        )}
      </main>
      {!toast && entries && (
        <div className="bottom">
          <button type="button" className="primary" onClick={() => writeNew(date)}>{entries.length ? 'Tulis lagi' : 'Tulis'}</button>
        </div>
      )}
      {full && shown && <PhotoDialog photo={shown} onClose={() => setFull(false)} />}
    </div>
  )
}
