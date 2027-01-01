/** Chrome Android hanya mau membagikan jenis file tertentu; .txt termasuk, jenis buatan sendiri tidak. */
export function backupFile(bytes: Uint8Array<ArrayBuffer>, date: string) {
  return new File([bytes], `jurnal-cadangan-${date}.txt`, { type: 'text/plain' })
}

export const canShare = (file: File) => !!navigator.canShare?.({ files: [file] })

/** Mengembalikan false jika menu Bagikan tidak terbuka atau dibatalkan. */
export async function shareFile(file: File) {
  try {
    await navigator.share({ files: [file] })
    return true
  } catch {
    return false
  }
}

export function downloadFile(file: File) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
