import React from 'react'
import ReactDOM from 'react-dom/client'
import Root from './App.jsx'
// Self-hosted fonts (bundled) — the wordmark looks right even when Google Fonts is blocked/slow
import '@fontsource/syne/latin-700.css'
import '@fontsource/syne/latin-800.css'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import './index.css'
import './install.js'   // capture the install prompt before React mounts

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
)

// Service worker: installable app + offline shell (production only — never caches dev builds)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}))
}
