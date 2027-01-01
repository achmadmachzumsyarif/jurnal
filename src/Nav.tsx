import { CalendarIcon, HomeIcon, SearchIcon, SettingsIcon } from './icons'
import { go } from './router'

// Lembar ditambahkan di Tahap 4.
const items = [
  { id: 'beranda', path: '/', label: 'Beranda', Icon: HomeIcon },
  { id: 'kalender', path: '/kalender', label: 'Kalender', Icon: CalendarIcon },
  { id: 'cari', path: '/cari', label: 'Cari', Icon: SearchIcon },
  { id: 'pengaturan', path: '/pengaturan', label: 'Pengaturan', Icon: SettingsIcon },
]

export function Nav({ active }: { active: string }) {
  return (
    <nav className="nav" aria-label="Navigasi utama">
      {items.map(({ id, path, label, Icon }) => (
        <button
          key={id}
          type="button"
          aria-current={id === active ? 'page' : undefined}
          onClick={() => id !== active && go(path)}
        >
          <Icon />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  )
}
