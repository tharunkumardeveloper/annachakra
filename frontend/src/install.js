import { useEffect, useState } from 'react'

// Captures the browser's "install app" prompt as early as possible (imported in
// main.jsx) so the Install button works whenever the user wants it.
let deferred = null
let installed = typeof window !== 'undefined' && (
  window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true)
const subs = new Set()
const emit = () => subs.forEach(fn => fn())

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; emit() })
  window.addEventListener('appinstalled', () => { installed = true; deferred = null; emit(); window.dispatchEvent(new Event('ac-installed')) })
}

const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
export const isIOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)

export async function promptInstall() {
  if (!deferred) return 'unavailable'
  const e = deferred
  deferred = null; emit()
  e.prompt()
  const { outcome } = await e.userChoice
  if (outcome === 'accepted') {
    installed = true; emit()
    // ask for notifications straight after the install click, while the tap still counts
    try { if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission() } catch {}
    window.dispatchEvent(new Event('ac-installed'))
  }
  return outcome
}

export const standalone = () => typeof window !== 'undefined' && (
  window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true)

export function useInstall() {
  const [, force] = useState(0)
  useEffect(() => { const fn = () => force(x => x + 1); subs.add(fn); return () => subs.delete(fn) }, [])
  return { canPrompt: !!deferred, installed, ios: isIOS, install: promptInstall }
}
