import { CalendarIcon, HomeIcon, SettingsIcon } from './icons'
import { go } from './router'

// Lembar dan Cari ditambahkan di tahapnya masing-masing.
const items = [
  { id: 'beranda', path: '/', label: 'Beranda', Icon: HomeIcon },
  { id: 'kalender', path: '/kalender', label: 'Kalender', Icon: CalendarIcon },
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
