import '@fontsource-variable/caveat'
import '@fontsource-variable/plus-jakarta-sans'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { startLock } from './lock'
import { startPwa } from './pwa'
import { loadHours } from './settings'
import './styles.css'

startPwa()

void startLock()
  .then(loadHours)
  .then(() => createRoot(document.getElementById('root')!).render(<App />))
