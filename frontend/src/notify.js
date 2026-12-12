import { pushInfo, pushSave } from './api.js'
// Phone notifications for the daily farm brief. Shown at most once a day per alert, through the service
// worker when there is one (works when the app is installed), else the page's own Notification.
export const canNotify = () => typeof window !== 'undefined' && 'Notification' in window

export async function askNotify() {
  if (!canNotify()) return false
  if (Notification.permission === 'granted') return true
  if (Notification.permission === 'denied') return false
  try { return (await Notification.requestPermission()) === 'granted' } catch { return false }
}

// Returns true if it was shown now. { ever: true } shows it once ever instead of once a day.
export async function notifyOnce(id, title, body, { ever = false } = {}) {
  if (!canNotify() || Notification.permission !== 'granted') return false
  const key = ever ? `nt-${id}` : `nt-${id}-${new Date().toISOString().slice(0, 10)}`
  try { if (localStorage.getItem(key)) return false; localStorage.setItem(key, '1') } catch {}
  const opts = { body, icon: '/icon-192.png', badge: '/icon-192.png', tag: id }
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) { await reg.showNotification(title, opts); return true }
  } catch {}
  try { new Notification(title, opts); return true } catch { return false }
}

// One welcome notification after the app is installed (once ever, not once a day).
export async function welcome(title, body) {
  try { if (localStorage.getItem('welcomed')) return false } catch {}
  if (!canNotify() || Notification.permission !== 'granted') return false
  try { localStorage.setItem('welcomed', '1') } catch {}
  await notifyOnce('welcome', title, body)
  return true
}

// ── Alerts while the app is closed (Web Push) ────────────────────────────────
// The server sends one empty push a day at 7 am; the service worker then fetches the message, which
// the server writes from these templates in the farmer's own language.

const b64ToBytes = (s) => { const b = atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)) }
const ALERT_IDS = ['late_blight', 'blast', 'powdery_mildew', 'sucking_pest']
export const DZ = ['late_blight', 'early_blight', 'septoria', 'bacterial_spot', 'leaf_curl', 'bunchy_top', 'mosaic', 'leaf_mold', 'powdery_mildew', 'downy_mildew', 'sigatoka', 'brown_spot', 'bacterial_blight', 'tungro', 'gray_leaf_spot', 'northern_leaf_blight', 'rust', 'scab', 'black_rot', 'blast', 'sheath_blight', 'purple_blotch', 'canker', 'phomopsis', 'anthracnose', 'leaf_spot', 'damping_off', 'nematode', 'wilt', 'fruit_fly', 'fruit_rot', 'mites', 'sucking_pest', 'borer', 'deficiency']

export async function pushSubscribe({ farm, place, t }) {
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || Notification.permission !== 'granted' || !place?.lat) return false
    const info = await pushInfo()
    if (!info.enabled || !info.publicKey) return false
    const reg = await navigator.serviceWorker.ready
    const sub = (await reg.pushManager.getSubscription()) ||
      await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(info.publicKey) })
    const texts = {
      crop: t(`cn_${farm.crop}`), nt_risk_t: t('nt_risk_t'), nt_risk_b: t('nt_risk_b'), nt_near_t: t('nt_near_t'), nt_near_b: t('nt_near_b'),
      nt_rain: t('nt_rain'), nt_rain_d: t('nt_rain_d'), lvl: { high: t('lvl_high'), medium: t('lvl_medium') },
      al: Object.fromEntries(ALERT_IDS.map(id => [id, t(`al_${id}`)])),
      dz: Object.fromEntries(DZ.map(id => [id, t(`dz_${id}`)])),
    }
    const r = await pushSave({ action: 'subscribe', sub: sub.toJSON(), farm, lat: place.lat, lon: place.lon, texts })
    if (r?.ok) localStorage.setItem('pushAt', new Date().toISOString().slice(0, 10))
    return !!r?.ok
  } catch { return false }
}

export async function pushUnsubscribe() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    const sub = await reg?.pushManager.getSubscription()
    if (sub) { await pushSave({ action: 'unsubscribe', endpoint: sub.endpoint }); await sub.unsubscribe() }
    localStorage.removeItem('pushAt')
  } catch {}
}
