// Shared by the planner (/plan) and the harvest forecast in My farm: asking the server, number formats, and
// what is kept on the phone. No figure is ever made up here: the phone only re-does "sales minus cost".
import { post, getPrices } from './api.js'
import { player } from './speech.js'
import { LS } from './useStore.js'
import { TTS_SPEEDS } from './constants.js'
import { localDay, daysSince } from './day.js'

// Crops with district harvest records. Vegetables and fruit have none, so they get no forecast.
export const FORECAST_CROPS = ['cotton', 'gram', 'groundnut', 'maize', 'mustard', 'rice', 'soybean', 'tur', 'wheat']
export const seasonOf = (m) => (m >= 4 && m <= 8 ? 'kharif' : m >= 9 ? 'rabi' : 'zaid')      // same as season_of in predict_core.py

export const rs = (n) => `${n < 0 ? '−' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`
// Profit is an estimate: ₹18,903 looks more exact than it is
export const rsRound = (n) => rs(Math.round(n / 100) * 100)
export const num = (n) => (+n).toLocaleString('en-IN', { maximumFractionDigits: 1 })
export const dayText = (iso, lang) => { try { return new Date(`${iso}T12:00`).toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric' }) } catch { return iso } }
export const monthText = (m, lang) => new Date(2026, m - 1, 15).toLocaleDateString(lang, { month: 'long' })

export const say = (text, lang) => player.speak(text, { lang, voice: LS.get('voice', 'shubh'), speed: (TTS_SPEEDS.find(s => s.id === LS.get('ttsSpeed', 'normal')) || {}).pace ?? 1 })

// Always answers with an object: { available:false, reason } instead of throwing, so every screen has a next step
export async function predict(body) {
  if (!navigator.onLine) return { available: false, reason: 'offline' }
  try {
    const r = await post('/api/predict', body, 1, 15000)
    return r?.error ? { available: false, reason: 'busy', detail: r.error } : r
  } catch { return { available: false, reason: navigator.onLine ? 'busy' : 'offline' } }
}

// Today's mandi price (Rs per quintal) for each crop in this state. A missing crop is fine: the server then
// uses the last price on record and says which month it is from.
// The feed can answer with an older record: over a week old is refused, and `days` (when asked for) gets each price's own date.
export async function pricesToday(crops, state, days = {}) {
  const one = async (c) => {
    try {
      const d = await getPrices(c === 'rice' ? 'paddy' : c, state)
      const day = String(d?.date || '').split('/').reverse().join('-')            // 27/12/2026 -> 2026-12-27
      if (!d?.found || d.scope !== 'state' || !(d.median > 0) || !/^\d{4}-\d\d-\d\d$/.test(day) || daysSince(day) > 7) return null
      days[c] = day
      return [c, Math.round(d.median)]
    } catch { return null }
  }
  const late = new Promise(r => setTimeout(() => r(null), 9000))
  return Object.fromEntries((await Promise.all(crops.map(c => Promise.race([one(c), late])))).filter(Boolean))
}

export async function makePlan(input) {
  const first = await predict({ action: 'plan', ...input })
  if (!first.available) return first
  const days = {}, prices = await pricesToday(first.crops.map(c => c.crop), first.district.state, days)
  const best = Object.keys(prices).length ? await predict({ action: 'plan', ...input, prices }) : first
  for (const c of best.crops || []) if (c.price.now_date === 'today') c.price.now_day = days[c.crop]
  return best.available ? best : first
}

// The farmer's own cost: sales stay as forecast, only the cost line changes (41 sales points, worst to best)
export function withCost(c, cost) {
  const p = c.revenue.map(r => r - cost)
  return { ...c, cost, own: cost !== c.cost || c.own, low: p[4], poor: p[10], likely: p[20], high: p[36],
    loss_in_10: Math.round(10 * p.filter(v => v < 0).length / p.length) }
}

// ── What this phone remembers ──
export const saveForecast = (plotId, f) => LS.set('forecasts', { ...LS.get('forecasts', {}), [plotId]: f })
export const savedForecast = (plotId) => LS.get('forecasts', {})[plotId] || null

const SERIOUS = new Set(['moderate', 'severe'])
// A crop scan the forecast may listen to: this plot's crop, moderate or severe, sure, and both AIs agreed
export function noteScan(cls, cropKey) {
  const c = { ...cls, ...(cls?._en || {}) }
  const farm = LS.get('farm', null), id = LS.get('plotId', '')
  if (!farm || !id || !FORECAST_CROPS.includes(farm.crop) || cropKey(c.crop) !== farm.crop) return null
  if (cls.sample && !farm.demo) return null                         // a sample photo is not this farmer's leaf
  if (!SERIOUS.has(c.severity) || !(c.confidence >= 0.6) || cls.verify?.agree !== true) return null
  const issue = { text: c.issue, name: cls.name_local || '', lang: LS.get('lang', 'en-IN'), severity: c.severity, confidence: c.confidence, agree: true, at: localDay() }
  LS.set('plotIssues', { ...LS.get('plotIssues', {}), [id]: issue })
  return issue
}
export const issueOf = (plotId) => LS.get('plotIssues', {})[plotId] || null
export const clearIssue = (plotId) => { const { [plotId]: _, ...rest } = LS.get('plotIssues', {}); LS.set('plotIssues', rest); window.dispatchEvent(new Event('farm-change')) }
