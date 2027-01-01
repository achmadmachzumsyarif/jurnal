const pending = new Set<Promise<unknown>>()

/** Catat penyimpanan yang sedang berjalan, supaya kunci aplikasi menunggunya selesai. */
export function track<T>(work: Promise<T>): Promise<T> {
  pending.add(work)
  const done = () => void pending.delete(work)
  work.then(done, done)
  return work
}

/** Selesai setelah semua penyimpanan yang tercatat tuntas, berhasil atau tidak. */
export async function settled() {
  while (pending.size) await Promise.allSettled(pending)
}
