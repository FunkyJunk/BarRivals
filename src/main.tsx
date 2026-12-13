import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-700-italic.css'
import { createRoot } from 'react-dom/client'
import App from './App'
import './style.css'

const root = createRoot(document.getElementById('root')!)
if (import.meta.env.MODE === 'private') {
  void import('./PrivateApp').then(({ default: PrivateApp }) => root.render(<PrivateApp />))
} else {
  root.render(<App />)
}

if (import.meta.env.PROD && import.meta.env.MODE !== 'private' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(error => {
      console.warn('BarRivals offline installation is unavailable.', error)
    })
  })
}
