import { useLiveQuery } from 'dexie-react-hooks'
import { formatFullDate, formatTime } from '../date'
import { entriesOn, preview } from '../entries'
import { BackIcon, PenIcon, TrashIcon } from '../icons'
import { back, go, writeNew } from '../router'
import { removeEntry, useToast } from '../toast'

export function Hari({ date }: { date: string }) {
  const entries = useLiveQuery(() => entriesOn(date), [date])
  const toast = useToast()

  return (
    <>
      <main className="page with-action">
        <header className="page-head">
          <button type="button" className="round-button" aria-label="Kembali" onClick={() => back()}><BackIcon /></button>
          <h1>{formatFullDate(date)}</h1>
        </header>
        {entries?.length === 0 && <p className="inset">Tidak ada catatan di tanggal ini.</p>}
        {!!entries?.length && (
          <section className="glass list" aria-label="Catatan">
            {entries.map((e) => {
              const name = preview(e).title
              return (
                <article key={e.id} className="list-item entry">
                  <div className="entry-head">
                    <div>
                      {e.title.trim() && <h2>{e.title.trim()}</h2>}
                      <span className="meta">{formatTime(e.createdAt)}</span>
                    </div>
                    <button type="button" className="icon-button accent" aria-label={`Ubah ${name}`} onClick={() => go(`/tulis/${e.id}`)}><PenIcon /></button>
                    <button type="button" className="icon-button accent" aria-label={`Hapus ${name}`} onClick={() => void removeEntry(e.id)}><TrashIcon /></button>
                  </div>
                  {e.body.trim() && <p className="entry-body">{e.body.trim()}</p>}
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
    </>
  )
}
