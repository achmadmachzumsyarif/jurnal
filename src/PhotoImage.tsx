import { useEffect, useState } from 'react'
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
  useEffect(() => {
    const next = URL.createObjectURL(size === 'full' ? photo.blob : photo.thumb)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
    // Isi foto tidak pernah berubah untuk id yang sama.
  }, [photo.id, size])
  return <img src={url} alt={alt} className={className} draggable={false} />
}
