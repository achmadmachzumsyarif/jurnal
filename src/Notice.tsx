import { go } from './router'

export function Notice({ title, text }: { title: string; text: string }) {
  return (
    <main className="page">
      <section className="glass empty" role="alert">
        <h1>{title}</h1>
        <p>{text}</p>
        <button type="button" className="primary" onClick={() => go('/', { replace: true })}>Ke Beranda</button>
      </section>
    </main>
  )
}
