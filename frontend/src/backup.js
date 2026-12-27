import { localDay } from './day.js'
// Backup of what a farmer would hate to lose (plots, spray log, passports, settings), never photos.
// A short code kept on the server for 180 days, or a file to keep anywhere.
const KEYS = ['plots', 'plotId', 'farm', 'sprayLog', 'fieldWalks', 'passports', 'lang', 'voice', 'ttsSpeed', 'textSize', 'sunlight',
  'shareNear', 'expertWa', 'autoRead', 'alertsOn', 'place', 'impact', 'soilCard', 'wasteLog', 'lastPlan', 'forecasts', 'plotIssues', 'harvests']

export function collect() {
  const data = {}
  for (const k of KEYS) { const v = localStorage.getItem(k); if (v != null) data[k] = v }
  return { app: 'annachakra', v: 1, at: new Date().toISOString(), data }
}

export function restore(b) {
  if (!b || b.app !== 'annachakra' || typeof b.data !== 'object') throw new Error('not a backup')
  for (const [k, v] of Object.entries(b.data)) if (KEYS.includes(k) && typeof v === 'string') localStorage.setItem(k, v)
}

const call = (body) => fetch('/api/backup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  .then(r => r.json().catch(() => ({ error: 'failed' })))
export const saveCode = () => call({ action: 'save', data: collect() })
export const loadCode = (code) => call({ action: 'load', code })

export function downloadFile() {
  const blob = new Blob([JSON.stringify(collect(), null, 1)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = `annachakra-backup-${localDay()}.json`
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
