import { useEffect, useRef } from 'react'
import type { Photo } from './db'
import { PhotoImage } from './PhotoImage'
import { useZoom } from './useZoom'

/** Foto utuh satu layar. Tombol kembali Android menutupnya, bukan meninggalkan halaman. */
export function PhotoDialog({ photo, onClose, onRemove }: { photo: Photo; onClose: () => void; onRemove?: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  useZoom(stage)
  useEffect(() => ref.current!.showModal(), [])
  return (
    <dialog ref={ref} className="photo-dialog" aria-label="Foto" onClose={onClose}>
      <div ref={stage} className="photo-stage"><PhotoImage photo={photo} size="full" alt="Foto jurnal" /></div>
      <div className="photo-actions">
        {onRemove && <button type="button" className="secondary" onClick={() => { onRemove(); ref.current!.close() }}>Hapus foto</button>}
        <button type="button" className="primary" onClick={() => ref.current!.close()}>Tutup</button>
      </div>
    </dialog>
  )
}
