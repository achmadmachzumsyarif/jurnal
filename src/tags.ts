const MAX = 40

/** "#Kopi Pagi " menjadi "kopi-pagi". */
export const cleanTag = (raw: string) =>
  raw.normalize('NFC').toLowerCase().replace(/[#,]/g, ' ').trim().replace(/\s+/g, '-').slice(0, MAX)

export function addTag(tags: string[], raw: string) {
  const tag = cleanTag(raw)
  return tag && !tags.includes(tag) ? [...tags, tag] : tags
}

/** Semua tag, yang paling sering dipakai dulu. */
export function tagCounts(entries: { tags: string[] }[]) {
  const counts = new Map<string, number>()
  for (const e of entries) for (const t of e.tags) counts.set(t, (counts.get(t) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t)
}
