// Phone notifications for the daily farm brief. Shown at most once a day per alert, through the service
// worker when there is one (works when the app is installed), else the page's own Notification.
export const canNotify = () => typeof window !== 'undefined' && 'Notification' in window

export async function askNotify() {
  if (!canNotify()) return false
  if (Notification.permission === 'granted') return true
  if (Notification.permission === 'denied') return false
  try { return (await Notification.requestPermission()) === 'granted' } catch { return false }
}

export async function notifyOnce(id, title, body) {
  if (!canNotify() || Notification.permission !== 'granted') return
  const key = `nt-${id}-${new Date().toISOString().slice(0, 10)}`
  try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1') } catch {}
  const opts = { body, icon: '/icon-192.png', badge: '/icon-192.png', tag: id }
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) return reg.showNotification(title, opts)
  } catch {}
  try { new Notification(title, opts) } catch {}
}

// One welcome notification after the app is installed (once ever, not once a day).
export async function welcome(title, body) {
  try { if (localStorage.getItem('welcomed')) return false } catch {}
  if (!canNotify() || Notification.permission !== 'granted') return false
  try { localStorage.setItem('welcomed', '1') } catch {}
  await notifyOnce('welcome', title, body)
  return true
}
