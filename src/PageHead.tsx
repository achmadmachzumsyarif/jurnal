import { BackIcon } from './icons'
import { back } from './router'

export function PageHead({ title, fallback }: { title: string; fallback: string }) {
  return (
    <header className="page-head">
      <button type="button" className="round-button" aria-label="Kembali" onClick={() => back(fallback)}><BackIcon /></button>
      <h1>{title}</h1>
    </header>
  )
}
