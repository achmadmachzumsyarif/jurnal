import type { Draft } from './draft'
import { shrinkPhoto } from './image'
import { addPhoto } from './photos'
import { showToast } from './toast'

/** Tambah foto satu per satu. Tetap berjalan walaupun Editor keburu ditutup. */
export async function addPhotos(draft: Draft, files: File[]) {
  let unreadable = 0
  for (const file of files) {
    let image
    try {
      image = await shrinkPhoto(file)
    } catch {
      unreadable++
      continue
    }
    try {
      await draft.flush()
      await addPhoto(draft.id, draft.value, image)
      draft.markStored()
    } catch {
      return showToast({ text: 'Foto gagal disimpan. Periksa ruang kosong di HP.' })
    }
  }
  if (unreadable) showToast({ text: unreadable === 1 ? 'Satu foto tidak bisa dibaca' : `${unreadable} foto tidak bisa dibaca` })
}
