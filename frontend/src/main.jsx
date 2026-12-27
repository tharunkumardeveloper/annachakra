import React from 'react'
import ReactDOM from 'react-dom/client'
import Root from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { loadLang } from './i18n.js'
// Self-hosted fonts (bundled) — the wordmark looks right even when Google Fonts is blocked/slow
import '@fontsource/plus-jakarta-sans/latin-600.css'
import '@fontsource/plus-jakarta-sans/latin-700.css'
import '@fontsource/plus-jakarta-sans/latin-800.css'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import './index.css'
import './install.js'   // capture the install prompt before React mounts

// Load the saved language's labels before the first paint, so nothing flashes in English
const saved = (() => { try { return JSON.parse(localStorage.getItem('lang')) } catch { return localStorage.getItem('lang') } })()
// A stalled language file must not leave a white screen: after 4 s the app opens in English and changes when the file arrives
const root = ReactDOM.createRoot(document.getElementById('root'))
const draw = (key) => root.render(
  <React.StrictMode>
    <ErrorBoundary key={key}><Root /></ErrorBoundary>
  </React.StrictMode>
)
let late = false
const words = loadLang(saved || 'en-IN')
Promise.race([words, new Promise(r => setTimeout(() => { late = true; r() }, 4000))]).finally(() => {
  const waited = late
  draw('app')
  if (waited) words.then(() => { if (!document.querySelector('.talk.full')) draw('app-lang') })
})

// The app was updated while this tab was open: its old files are gone, so load the new version, once.
// Never in the middle of a talk with Anna.
window.addEventListener('vite:preloadError', () => {
  let last = 0
  try { last = +sessionStorage.getItem('ac-reloaded') || 0 } catch { return }
  if (Date.now() - last < 60000 || document.querySelector('.talk.full')) return
  sessionStorage.setItem('ac-reloaded', Date.now())
  location.reload()
})

// Service worker: installable app + offline shell (production only — never caches dev builds)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}))
}
