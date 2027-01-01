import type { Entry } from './db'
import { preview } from './entries'

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export interface Indexed {
  entry: Entry
  text: string
}

export const buildIndex = (entries: Entry[]): Indexed[] =>
  entries.map((entry) => ({ entry, text: fold(`${entry.title}\n${entry.body}\n${entry.tags.join(' ')}`) }))

const wordsOf = (query: string) => fold(query).split(/\s+/).filter((w) => w && w !== '#')

/** Semua kata harus ada, urutannya bebas. Kata berawalan # hanya dicocokkan dengan awal tag. */
export function search(index: Indexed[], query: string, filter: { tag?: string | null; hasPhoto?: Set<string> | null; dates?: Set<string> | null } = {}) {
  const words = wordsOf(query)
  return index
    .filter(
      ({ entry, text }) =>
        (!filter.tag || entry.tags.includes(filter.tag)) &&
        (!filter.dates || filter.dates.has(entry.entryDate)) &&
        (!filter.hasPhoto || filter.hasPhoto.has(entry.id)) &&
        words.every((w) => (w[0] === '#' ? entry.tags.some((t) => fold(t).startsWith(w.slice(1))) : text.includes(w))),
    )
    .map((i) => i.entry)
}

/** Cuplikan di sekitar kata yang dicari, jika letaknya jauh dari awal. */
export function excerpt(entry: Entry, query: string) {
  const { title, text } = preview(entry)
  const low = text.toLowerCase()
  const at = Math.min(...wordsOf(query).map((w) => low.indexOf(w)).filter((i) => i >= 0))
  if (!Number.isFinite(at) || at < 60) return { title, text }
  const from = text.lastIndexOf(' ', at - 25) + 1
  return { title, text: `…${text.slice(from)}` }
}

/** Jumlah hasil per layar. */
export const RESULTS = 30
const EMPTY = { query: '', tag: null as string | null, photo: false, happy: false, limit: RESULTS }
let last = EMPTY
/** Diingat selama aplikasi terbuka, supaya hasilnya masih ada setelah membuka sebuah catatan. */
export const lastSearch = () => last
export const rememberSearch = (next = EMPTY) => void (last = next)
