import { useLiveQuery } from 'dexie-react-hooks'
import { formatFullDate } from '../date'
import { daysLeft, preview, restoreEntry, trashedEntries } from '../entries'
import { PageHead } from '../PageHead'
import { showToast } from '../toast'

export function Sampah() {
  const entries = useLiveQuery(trashedEntries)

  const restore = (id: string, date: string) =>
    restoreEntry(id).then(
      () => showToast({ text: `Dipulihkan ke ${formatFullDate(date)}` }),
      () => showToast({ text: 'Catatan gagal dipulihkan' }),
    )

  return (
    <main className="page with-action">
      <PageHead title="Sampah" fallback="/pengaturan" />
      {entries && (
        <p className="inset soft">
          {entries.length ? 'Catatan di sini terhapus permanen setelah 30 hari.' : 'Sampah kosong.'}
        </p>
      )}
      {!!entries?.length && (
        <section className="glass list" aria-label="Catatan terhapus">
          {entries.map((e) => {
            const p = preview(e)
            return (
              <article key={e.id} className="list-item trashed">
                <h2>{p.title}</h2>
                {p.text && <p className="row-body">{p.text}</p>}
                <div className="trashed-foot">
                  <span>Sisa {daysLeft(e.deletedAt!)} hari</span>
                  <button type="button" className="text-button" aria-label={`Pulihkan ${p.title}`} onClick={() => void restore(e.id, e.entryDate)}>Pulihkan</button>
                </div>
              </article>
            )
          })}
        </section>
      )}
    </main>
  )
}
