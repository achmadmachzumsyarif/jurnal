import '@fontsource-variable/plus-jakarta-sans'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { startPwa } from './pwa'
import './styles.css'

startPwa()

createRoot(document.getElementById('root')!).render(<App />)
