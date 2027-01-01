import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { addPhotos } from '../addPhotos'
import { formatFullDate, isDate, journalDate } from '../date'
import { db } from '../db'
import { Draft } from '../draft'
import { BackIcon, ChevronDown, PlusIcon } from '../icons'
import { Notice } from '../Notice'
import { settled, track } from '../pending'
import { PhotoDialog } from '../PhotoDialog'
import { PhotoImage } from '../PhotoImage'
import { photosOf, removePhoto, undoRemovePhoto } from '../photos'
import { back, closeTo, isFresh, markOpened } from '../router'
import { TagEditor } from '../TagEditor'
import { closeDraft, showToast, takeFailed } from '../toast'

export function Editor({ id, date, story }: { id: string; date: string | null; story: boolean }) {
  const today = journalDate()
  const startDate = isDate(date) && date <= today ? date : today
  const blank = () => new Draft(id, { entryDate: startDate, title: '', body: '', ...(story && { source: 'lembar' as const }) }, false)
  // Catatan baru langsung tampil tanpa menunggu database, agar papan ketik muncul dalam satu ketukan.
  const [draft, setDraft] = useState<Draft | 'trashed' | 'missing' | 'failed' | null>(() => takeFailed(id) ?? (isFresh(id) ? blank() : null))

  useEffect(() => {
    markOpened(id)
    if (draft) return
    let alive = true
    settled().then(() => db.entries.get(id)).then(
      (e) => {
        if (!alive) return
        if (e?.deletedAt) setDraft('trashed')
        else if (e) setDraft(new Draft(id, { entryDate: e.entryDate, title: e.title, body: e.body, tags: e.tags }, true))
        // Alamat catatan baru yang dimuat ulang sebelum sempat diisi.
        else setDraft(isDate(date) ? blank() : 'missing')
      },
      () => alive && setDraft('failed'),
    )
    return () => void (alive = false)
    // Komponen dibuat ulang untuk setiap id.
  }, [])

  if (!draft) return null
  if (draft === 'trashed') return <Notice title="Catatan ini ada di Sampah" text="Pulihkan dulu dari Sampah untuk mengubahnya." />
  if (draft === 'missing') return <Notice title="Catatan tidak ditemukan" text="Mungkin sudah terhapus permanen." />
  if (draft === 'failed') return <Notice title="Catatan gagal dibuka" text="Tutup aplikasi, lalu buka lagi." />
  return <Form draft={draft} />
}

function Form({ draft }: { draft: Draft }) {
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const { entryDate, title, body } = draft.value
  const today = journalDate()
  const tags = draft.value.tags ?? []
  const photos = useLiveQuery(() => photosOf([draft.id]), [draft])
  draft.photoCount = photos?.length ?? draft.photoCount
  const [adding, setAdding] = useState(0)
  const [openId, setOpenId] = useState<string | null>(null)
  const opened = photos?.find((p) => p.id === openId)

  const pick = async (files: File[]) => {
    setAdding((n) => n + files.length)
    await track(addPhotos(draft, files))
    setAdding((n) => n - files.length)
  }
  const remove = async (id: string) => {
    try {
      const removed = await removePhoto(id)
      if (!removed) return
      const undo = () => undoRemovePhoto(removed).then(
        () => showToast({ text: 'Foto dikembalikan' }),
        () => showToast({ text: 'Foto gagal dikembalikan' }),
      )
      showToast({ text: 'Foto dihapus', action: { label: 'Urungkan', run: undo } })
    } catch {
      showToast({ text: 'Foto gagal dihapus' })
    }
  }

  // Sebelum layar digambar, masih di dalam ketukan yang sama, agar papan ketik muncul.
  useLayoutEffect(() => {
    const el = bodyRef.current!
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [])

  useEffect(() => {
    draft.onStatus = redraw
    const save = () => void draft.flush()
    const onHide = () => document.visibilityState === 'hidden' && save()
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', save)
    return () => {
      draft.onStatus = () => {}
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', save)
      void closeDraft(draft)
    }
  }, [draft])

  const change = (patch: Partial<Draft['value']>) => {
    draft.change(patch)
    redraw()
  }

  const status = {
    idle: '',
    saving: 'Menyimpan…',
    saved: 'Tersimpan',
    error: 'Gagal disimpan',
  }[draft.status]

  return (
    <div className="editor">
      <h1 className="sr-only">Tulis catatan</h1>
      <header>
        <button type="button" className="icon-button" aria-label="Kembali" onClick={() => back()}><BackIcon /></button>
        <span className="status" role="status">{adding ? 'Menambah foto…' : draft.emptied ? 'Kosong: masuk Sampah saat ditutup' : status}</span>
        {draft.status === 'error' ? (
          <button type="button" className="text-button" onClick={() => void draft.flush()}>Coba lagi</button>
        ) : (
          <button
            type="button"
            className="text-button"
            onClick={() => (title.trim() || body.trim() || draft.photoCount ? closeTo(`/hari/${entryDate}`) : back())}
          >
            Selesai
          </button>
        )}
      </header>
      <main className="glass editor-panel">
        <label className="date-field">
          <span>{formatFullDate(entryDate)}</span>
          <ChevronDown />
          <input
            type="date"
            aria-label="Tanggal catatan"
            value={entryDate}
            max={today}
            onClick={(e) => {
              try {
                e.currentTarget.showPicker()
              } catch {
                // Pemilih tanggal bawaan tetap terbuka sendiri.
              }
            }}
            onChange={(e) => {
              const next = e.target.value
              if (isDate(next) && next <= journalDate()) change({ entryDate: next })
            }}
          />
        </label>
        <input
          className="title-input"
          aria-label="Judul"
          placeholder="Judul (boleh kosong)"
          value={title}
          enterKeyHint="next"
          autoComplete="off"
          onChange={(e) => change({ title: e.target.value })}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
            e.preventDefault()
            bodyRef.current?.focus()
          }}
        />
        <textarea
          ref={bodyRef}
          className="body-input"
          aria-label="Isi jurnal"
          value={body}
          onChange={(e) => change({ body: e.target.value })}
        />
        <div className="strip editor-photos">
          {photos?.map((p, i) => (
            <button key={p.id} type="button" aria-label={`Buka foto ${i + 1}`} onClick={() => setOpenId(p.id)}><PhotoImage photo={p} size="thumb" /></button>
          ))}
          <label className="add-photo">
            <PlusIcon />Foto
            <input
              type="file"
              accept="image/*"
              multiple
              aria-label="Tambah foto"
              onChange={(e) => {
                void pick([...(e.target.files ?? [])])
                e.target.value = ''
              }}
            />
          </label>
        </div>
      </main>
      <TagEditor tags={tags} onChange={(next) => change({ tags: next })} />
      {opened && <PhotoDialog photo={opened} onClose={() => setOpenId(null)} onRemove={() => void remove(opened.id)} />}
    </div>
  )
}
