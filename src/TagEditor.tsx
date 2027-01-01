import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { allActive } from './entries'
import { CloseIcon } from './icons'
import { addTag, cleanTag, tagCounts } from './tags'

export function TagEditor({ tags, onChange }: { tags: string[]; onChange: (tags: string[]) => void }) {
  const [adding, setAdding] = useState(false)
  const [text, setText] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const known = useLiveQuery(async () => (adding ? tagCounts(await allActive()) : []), [adding])
  const typed = cleanTag(text)
  const suggestions = known?.filter((t) => !tags.includes(t) && t.startsWith(typed)).slice(0, 8) ?? []

  const add = (raw: string) => {
    const next = addTag(tags, raw)
    if (next !== tags) onChange(next)
    setText('')
  }

  return (
    <section className="glass tags" aria-label="Tag">
      <div className="strip">
        {tags.map((t) => (
          <button key={t} type="button" className="tag" aria-label={`Hapus tag ${t}`} onClick={() => onChange(tags.filter((x) => x !== t))}>
            #{t}<CloseIcon />
          </button>
        ))}
        {adding ? (
          <form onSubmit={(e) => { e.preventDefault(); add(text) }}>
            <input
              ref={input}
              autoFocus
              aria-label="Tag baru"
              placeholder="Ketik tag"
              value={text}
              autoCapitalize="none"
              autoComplete="off"
              enterKeyHint="done"
              onChange={(e) => (/[,\n]$/.test(e.target.value) ? add(e.target.value) : setText(e.target.value))}
              onBlur={() => { add(text); setAdding(false) }}
            />
          </form>
        ) : (
          <button type="button" className="text-button" onClick={() => setAdding(true)}>Tambah tag</button>
        )}
      </div>
      {adding && suggestions.length > 0 && (
        <div className="strip" aria-label="Saran tag">
          {suggestions.map((t) => (
            // pointerdown dicegah agar isian tidak kehilangan fokus sebelum ketukan selesai.
            <button key={t} type="button" className="tag" onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={() => { add(t); input.current?.focus() }}>#{t}</button>
          ))}
        </div>
      )}
    </section>
  )
}
