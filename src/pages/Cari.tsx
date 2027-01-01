import { useLiveQuery } from 'dexie-react-hooks'
import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { formatFullDate } from '../date'
import { db } from '../db'
import { allActive } from '../entries'
import { idsOf, RowContent } from '../EntryList'
import { SearchIcon } from '../icons'
import { Nav } from '../Nav'
import { firstPhotos } from '../photos'
import { go } from '../router'
import { buildIndex, excerpt, search } from '../search'
import { tagCounts } from '../tags'

const PAGE = 30

/** Diingat selama aplikasi terbuka, supaya hasilnya masih ada setelah membuka sebuah catatan. */
let last = { query: '', tag: null as string | null, photo: false }

export function Cari() {
  const [query, setQuery] = useState(last.query)
  const [tag, setTag] = useState(last.tag)
  const [photo, setPhoto] = useState(last.photo)
  const [limit, setLimit] = useState(PAGE)
  useEffect(() => void (last = { query, tag, photo }), [query, tag, photo])
  useEffect(() => setLimit(PAGE), [query, tag, photo])

  const entries = useLiveQuery(allActive)
  // uniqueKeys membaca indeks saja, tanpa memuat satu foto pun.
  const withPhoto = useLiveQuery(async () => new Set((await db.photos.orderBy('entryId').uniqueKeys()) as string[]))
  const index = useMemo(() => buildIndex(entries ?? []), [entries])
  const tags = useMemo(() => tagCounts(entries ?? []), [entries])
  const activeTag = tag && tags.includes(tag) ? tag : null
  const shownQuery = useDeferredValue(query)

  const active = !!shownQuery.trim() || !!activeTag || photo
  const results = useMemo(
    () => (active ? search(index, shownQuery, { tag: activeTag, hasPhoto: photo ? (withPhoto ?? new Set()) : null }) : []),
    [index, shownQuery, activeTag, photo, withPhoto, active],
  )
  const visible = results.slice(0, limit)
  const photos = useLiveQuery(() => firstPhotos(idsOf(visible)), [idsOf(visible).join()])

  return (
    <>
      <main className="page with-nav">
        <h1 className="inset">Cari</h1>
        <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement)?.blur() }}>
          <SearchIcon />
          <input
            type="search"
            className="glass"
            aria-label="Kata kunci"
            placeholder="Kata, judul, atau tag"
            value={query}
            autoCapitalize="none"
            autoComplete="off"
            enterKeyHint="search"
            onChange={(e) => setQuery(e.target.value)}
          />
        </form>
        <div className="strip filters" role="group" aria-label="Filter">
          <button type="button" aria-pressed={photo} onClick={() => setPhoto(!photo)}>Ada foto</button>
          {tags.map((t) => (
            <button key={t} type="button" aria-pressed={t === activeTag} onClick={() => setTag(t === activeTag ? null : t)}>#{t}</button>
          ))}
        </div>
        <p role="status" className="inset soft">
          {!entries ? '' : !active ? 'Ketik kata, atau pilih filter.' : results.length ? `${results.length} catatan` : 'Tidak ada yang cocok. Coba kata lain atau matikan filter.'}
        </p>
        {visible.length > 0 && (
          <section className="glass list" aria-label="Hasil">
            {visible.map((e) => (
              <div key={e.id} className="list-item">
                <button type="button" className="row" onClick={() => go(`/hari/${e.entryDate}`)}>
                  <RowContent above={formatFullDate(e.entryDate)} {...excerpt(e, shownQuery)} photo={photos?.get(e.id)} />
                </button>
              </div>
            ))}
          </section>
        )}
        {results.length > limit && (
          <button type="button" className="text-button center" onClick={() => setLimit(limit + PAGE)}>Tampilkan lebih banyak</button>
        )}
      </main>
      <Nav active="cari" />
    </>
  )
}
