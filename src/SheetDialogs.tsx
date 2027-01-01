import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { SheetItem, SheetTask } from './db'
import { CloseIcon } from './icons'

/** Panel di atas layar. Tombol kembali Android menutupnya, bukan meninggalkan halaman. */
function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    ref.current!.showModal()
    // showModal() memindahkan fokus ke tombol pertama; kembalikan ke isian agar papan ketik muncul.
    ref.current!.querySelector<HTMLInputElement>('[data-first]')?.focus()
  }, [])
  return (
    <dialog ref={ref} className="sheet-dialog" aria-label={title} onClose={onClose}>
      <header>
        <h2>{title}</h2>
        <button type="button" className="text-button" onClick={() => ref.current!.close()}>Selesai</button>
      </header>
      {children}
    </dialog>
  )
}

/** Isian yang tersimpan dengan Enter atau tombol, dan juga saat ditinggalkan, agar tulisan tidak hilang. */
export function AddForm({ label, placeholder, first, onAdd }: { label: string; placeholder: string; first?: boolean; onAdd: (text: string) => void }) {
  const [text, setText] = useState('')
  const latest = useRef({ text, onAdd })
  latest.current = { text, onAdd }
  const add = () => {
    const clean = latest.current.text.trim()
    latest.current.text = ''
    setText('')
    if (clean) latest.current.onAdd(clean)
  }
  useEffect(() => add, [])
  return (
    <form className="add-form" onSubmit={(e) => { e.preventDefault(); add() }}>
      <input aria-label={label} placeholder={placeholder} value={text} data-first={first || undefined} autoComplete="off" enterKeyHint="done" onChange={(e) => setText(e.target.value)} onBlur={add} />
      {/* Fokus tetap di isian, supaya bisa langsung menulis yang berikutnya. */}
      <button type="submit" onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}>Tambah</button>
    </form>
  )
}

/** Teks yang bisa diubah; dikosongkan berarti batal. */
export function EditText({ label, value, onChange, autoFocus }: { label: string; value: string; onChange: (text: string) => void; autoFocus?: boolean }) {
  const [text, setText] = useState(value)
  const latest = useRef({ text, value, onChange })
  latest.current = { text, value, onChange }
  const save = () => {
    const { text, value, onChange } = latest.current
    const clean = text.trim()
    if (clean && clean !== value) onChange(clean)
    else if (!clean) setText(value)
  }
  useEffect(() => save, [])
  return (
    <input
      className="edit-text" aria-label={label} value={text} autoFocus={autoFocus} autoComplete="off" enterKeyHint="done"
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && e.currentTarget.blur()}
    />
  )
}

export function ListDialog({ title, placeholder, items, onAdd, onChange, onClose }: {
  title: string
  placeholder: string
  items: SheetItem[]
  onAdd: (text: string) => void
  onChange: (id: string, text: string | null) => void
  onClose: () => void
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      <AddForm label={`Tambah ke ${title}`} placeholder={placeholder} first onAdd={onAdd} />
      <div className="dialog-list">
        {items.map((i) => (
          <div key={i.id}>
            <EditText label={`Ubah ${i.text}`} value={i.text} onChange={(text) => onChange(i.id, text)} />
            <button type="button" className="icon-button" aria-label={`Hapus ${i.text}`} onClick={() => onChange(i.id, null)}><CloseIcon /></button>
          </div>
        ))}
      </div>
    </Sheet>
  )
}

const TIMES = ['Setelah sarapan', 'Habis makan siang', 'Sore sepulang', 'Malam di kamar']

export function TaskDialog({ task, onChange, onRemove, onClose }: {
  task: SheetTask
  onChange: (patch: { text?: string; when?: string | null }) => void
  onRemove: () => void
  onClose: () => void
}) {
  const own = task.when && !TIMES.includes(task.when) ? task.when : ''
  return (
    <Sheet title="Tugas" onClose={onClose}>
      <EditText label="Nama tugas" value={task.text} onChange={(text) => onChange({ text })} />
      <h3>Kapan dikerjakan?</h3>
      <div className="times" role="group" aria-label="Pilih waktu">
        {[...TIMES, ...(own ? [own] : [])].map((t) => (
          <button key={t} type="button" aria-pressed={task.when === t} onClick={() => { onChange({ when: task.when === t ? null : t }); onClose() }}>{t}</button>
        ))}
      </div>
      <AddForm label="Waktu lain" placeholder="Waktu lain, misalnya setelah mandi" onAdd={(when) => onChange({ when })} />
      <button type="button" className="secondary" onClick={onRemove}>Hapus tugas</button>
    </Sheet>
  )
}
