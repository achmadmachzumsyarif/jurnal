import { useLiveQuery } from 'dexie-react-hooks'
import { formatFullDate, journalDate } from '../date'
import { trashedEntries } from '../entries'
import { ChevronRight } from '../icons'
import { Nav } from '../Nav'
import { useLock } from '../lock'
import { install, usePwa } from '../pwa'
import { go } from '../router'
import { getSetting } from '../settings'

export function Pengaturan() {
  const last = useLiveQuery(() => getSetting('lastBackupAt'))
  const trash = useLiveQuery(async () => (await trashedEntries()).length)
  const pwa = usePwa()
  const locked = useLock() === 'open'

  return (
    <>
      <main className="page with-nav settings-page">
        <h1 className="inset">Pengaturan</h1>
        <section className="glass panel">
          <h2>Cadangan</h2>
          <p>
            {last ? `Terakhir ${formatFullDate(journalDate(new Date(last), 0))}.` : 'Belum pernah dicadangkan.'}{' '}
            Simpan filenya ke Google Drive supaya jurnal aman kalau HP rusak atau hilang.
          </p>
          <div className="pair">
            <button type="button" className="primary" onClick={() => go('/cadangkan')}>Cadangkan</button>
            <button type="button" className="secondary" onClick={() => go('/pulihkan')}>Pulihkan</button>
          </div>
        </section>
        <section className="glass list settings">
          <button type="button" className="setting" onClick={() => go('/kunci')}>
            <span>
              <span>Kunci aplikasi</span>
              <small>{locked ? 'Aktif. Minta kata sandi setelah 5 menit' : 'Tidak aktif'}</small>
            </span>
            <span className={locked ? 'switch-mark on' : 'switch-mark'} aria-hidden="true" />
          </button>
          <button type="button" className="setting" onClick={() => go('/atur-lembar')}>
            <span>
              <span>Atur Lembar</span>
              <small>Kebiasaan dan jam Lembar</small>
            </span>
            <ChevronRight />
          </button>
          <button type="button" className="setting" onClick={() => go('/sampah')}>
            <span>
              <span>Sampah</span>
              <small>{trash ? `${trash} catatan, disimpan selama 30 hari` : 'Kosong'}</small>
            </span>
            <ChevronRight />
          </button>
          {pwa.install && (
            <button type="button" className="setting" onClick={() => void install()}>
              <span>
                <span>Pasang di layar utama</span>
                <small>Buka jurnal seperti aplikasi biasa</small>
              </span>
              <ChevronRight />
            </button>
          )}
          <div className="setting">
            <span>
              <span>Mode offline</span>
              <small>{pwa.offlineReady ? 'Siap dipakai tanpa internet' : 'Belum siap. Buka sekali saat ada internet.'}</small>
            </span>
          </div>
          <div className="setting">
            <span>
              <span>Perlindungan data</span>
              <small>
                {pwa.persisted
                  ? 'Aktif. Chrome tidak menghapus jurnal saat ruang HP menipis.'
                  : 'Belum aktif. Pasang aplikasi di layar utama, lalu buka lagi dari sana.'}
              </small>
            </span>
          </div>
        </section>
      </main>
      <Nav active="pengaturan" />
    </>
  )
}
