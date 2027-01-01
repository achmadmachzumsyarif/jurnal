import { ChevronRight } from '../icons'
import { Nav } from '../Nav'
import { go } from '../router'

export function Pengaturan() {
  return (
    <>
      <main className="page with-nav">
        <h1 className="inset">Pengaturan</h1>
        <section className="glass list">
          <button type="button" className="setting" onClick={() => go('/sampah')}>
            <span>Sampah</span>
            <ChevronRight />
          </button>
        </section>
      </main>
      <Nav active="pengaturan" />
    </>
  )
}
