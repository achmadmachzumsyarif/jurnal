import '@fontsource-variable/caveat'
import '@fontsource-variable/plus-jakarta-sans'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { startLock } from './lock'
import { startPwa } from './pwa'
import { loadHours } from './settings'
import './styles.css'
import { showToast } from './toast'

startPwa()

// Jaring terakhir: kegagalan yang tidak tertangani di tempatnya tetap terlihat.
window.addEventListener('unhandledrejection', () => showToast({ text: 'Ada yang gagal. Coba lagi, atau tutup lalu buka aplikasi.' }))

void startLock()
  .then(loadHours)
  .then(() => createRoot(document.getElementById('root')!).render(<App />))
