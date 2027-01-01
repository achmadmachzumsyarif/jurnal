import type { Entry, Photo } from './db'
import { PhotoImage } from './PhotoImage'

/** Judul, cuplikan, dan foto pertama; dipakai di Beranda dan Cari. */
export function RowContent({ above, title, text, photo }: { above?: string; title: string; text: string; photo?: Photo }) {
  return (
    <>
      <span className="row-text">
        {above && <span className="meta">{above}</span>}
        <span className="row-title">{title}</span>
        {text && <span className="row-body">{text}</span>}
      </span>
      {photo && <PhotoImage photo={photo} size="thumb" className="row-photo" />}
    </>
  )
}

export const idsOf = (entries: Entry[] | undefined) => entries?.map((e) => e.id) ?? []
