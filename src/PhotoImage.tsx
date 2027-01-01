import { useEffect, useState } from 'react'
import { openPhoto } from './cipher'
import type { Photo } from './db'

interface Props {
  photo: Photo
  size: 'thumb' | 'full'
  alt?: string
  className?: string
}

/** Alamat gambar dibuat sekali per foto dan dilepas saat tidak tampil, agar memori tidak menumpuk. */
export function PhotoImage({ photo, size, alt = '', className }: Props) {
  const [url, setUrl] = useState<string>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    let made: string | undefined
    openPhoto(photo, size === 'full' ? 'blob' : 'thumb').then(
      (blob) => {
        if (!alive) return
        made = URL.createObjectURL(blob)
        setUrl(made)
      },
      () => alive && setFailed(true),
    )
    return () => {
      alive = false
      if (made) URL.revokeObjectURL(made)
    }
    // Isi foto tidak pernah berubah untuk id yang sama.
  }, [photo.id, size])
  if (failed) return <span role="img" aria-label="Foto gagal dibuka" className={className}>Foto gagal dibuka</span>
  return <img src={url} alt={alt} className={className} draggable={false} />
}
