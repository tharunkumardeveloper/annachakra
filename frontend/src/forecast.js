// Shared by the planner (/plan) and the harvest forecast in My farm: asking the server, number formats, and
// what is kept on the phone. No figure is ever made up here: the phone only re-does "sales minus cost".
import { post, getPrices } from './api.js'
import { player } from './speech.js'
import { LS } from './useStore.js'
import { TTS_SPEEDS, VOICE } from './constants.js'
import { localDay, daysSince } from './day.js'
import { profitKey } from './askFlow.mjs'

// Crops with district harvest records. Vegetables and fruit have none, so they get no forecast.
export const FORECAST_CROPS = ['cotton', 'gram', 'groundnut', 'maize', 'mustard', 'rice', 'soybean', 'tur', 'wheat']
export const seasonOf = (m) => (m >= 4 && m <= 8 ? 'kharif' : m >= 9 ? 'rabi' : 'zaid')      // same as season_of in predict_core.py

export const rs = (n) => `${n < 0 ? '−' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`
// Profit is an estimate: ₹18,903 looks more exact than it is
export const rsRound = (n) => rs(Math.round(n / 100) * 100)
export const num = (n) => (+n).toLocaleString('en-IN', { maximumFractionDigits: 1 })
export const dayText = (iso, lang) => { try { return new Date(`${iso}T12:00`).toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric' }) } catch { return iso } }
export const dayMonth = (iso, lang) => new Date(`${iso}T12:00`).toLocaleDateString(lang, { day: 'numeric', month: 'long' })
// Many phones have no Odia or Punjabi month names and would show "June" or "M06"
const MONTHS = { 'pa-IN': ['ਜਨਵਰੀ', 'ਫ਼ਰਵਰੀ', 'ਮਾਰਚ', 'ਅਪ੍ਰੈਲ', 'ਮਈ', 'ਜੂਨ', 'ਜੁਲਾਈ', 'ਅਗਸਤ', 'ਸਤੰਬਰ', 'ਅਕਤੂਬਰ', 'ਨਵੰਬਰ', 'ਦਸੰਬਰ'],
  'od-IN': ['ଜାନୁଆରୀ', 'ଫେବୃଆରୀ', 'ମାର୍ଚ୍ଚ', 'ଅପ୍ରେଲ', 'ମଇ', 'ଜୁନ', 'ଜୁଲାଇ', 'ଅଗଷ୍ଟ', 'ସେପ୍ଟେମ୍ବର', 'ଅକ୍ଟୋବର', 'ନଭେମ୍ବର', 'ଡିସେମ୍ବର'] }
export const monthText = (m, lang) => MONTHS[lang]?.[m - 1] || new Date(2026, m - 1, 15).toLocaleDateString(lang, { month: 'long' })

export const lossText = (t, n) => (n < 1 ? t('pl_loss0') : t('pl_loss', { n }))
export const profitText = (t, crop, c) => { const k = profitKey(c.low, c.high), x = k === 'pl_say1' ? 1 : -1; return t(k, { crop, a: rsRound(c.low * x), b: rsRound(k === 'as_loss2' ? -c.high : c.high) }) }
// The same, the way she says it
export const profitSaid = (t, c) => { const k = profitKey(c.low, c.high), x = k === 'pl_say1' ? 1 : -1; return t({ pl_say1: 'sp_gain', as_loss: 'sp_mix', as_loss2: 'sp_lose' }[k], { a: rsRound(c.low * x), b: rsRound(k === 'as_loss2' ? -c.high : c.high) }) }
export const planFacts = (crop, c, res) => ({ crop, district: res.district.name, profit_per_acre_rs: { low: Math.round(c.low / 100) * 100, likely: Math.round(c.likely / 100) * 100, high: Math.round(c.high / 100) * 100 }, loses_money_in_years_of_10: c.loss_in_10,
  harvest_quintal_per_acre: { low: c.yield.low, likely: c.yield.likely, high: c.yield.high }, price_rs_per_quintal: { low: c.price.low, likely: c.price.likely, high: c.price.high }, cost_per_acre_rs: c.cost })

const voiceNow = (lang) => ({ lang, voice: LS.get('voice', VOICE), speed: (TTS_SPEEDS.find(s => s.id === LS.get('ttsSpeed', 'normal')) || {}).pace ?? 1 })
export const say = (text, lang, more) => player.speak(text, { ...voiceNow(lang), ...more })
// A talk with Anna is spoken, on a phone and on a computer, until her voice is switched off in the talk itself.
// (Settings > "Read results aloud" is about scan results, and is off on computers.)
export const talkOn = () => LS.get('talkVoice', true) !== false
export const warmSay = (text, lang) => player.warm(text, voiceNow(lang))

// Always answers with an object: { available:false, reason } instead of throwing, so every screen has a next step
export async function predict(body, ms = 15000) {
  if (!navigator.onLine) return { available: false, reason: 'offline' }
  try {
    const r = await post('/api/predict', body, 1, ms)
    return r?.error ? { available: false, reason: 'busy', detail: r.error } : r
  } catch { return { available: false, reason: navigator.onLine ? 'busy' : 'offline' } }
}

// Today's mandi price (Rs per quintal) for each crop in this state. A missing crop is fine: the server then
// uses the last price on record and says which month it is from.
// The feed can answer with an older record: over a week old is refused, and `days` (when asked for) gets each price's own date.
// `india` collects all-India prices (10 mandis or more): the server uses one only where the state has no clean recent price, and says so.
export async function pricesToday(crops, state, days = {}, india = {}, ms = 9000) {
  const one = async (c) => {
    try {
      const d = await getPrices(c === 'rice' ? 'paddy' : c, state)
      const day = String(d?.date || '').split('/').reverse().join('-')            // 27/12/2026 -> 2026-12-27
      if (!d?.found || d.clean === false || !(d.median > 0) || !/^\d{4}-\d\d-\d\d$/.test(day) || daysSince(day) > 7) return null
      if (d.scope !== 'state') { if (d.count >= 10) { india[c] = Math.round(d.median); days[c] = day } return null }
      days[c] = day
      return [c, Math.round(d.median)]
    } catch { return null }
  }
  const late = new Promise(r => setTimeout(() => r(null), ms))
  return Object.fromEntries((await Promise.all(crops.map(c => Promise.race([one(c), late])))).filter(Boolean))
}

// ms: how long to wait for today's mandi prices; without them the latest price in our records is used, and shown as such
export async function makePlan(input, ms) {
  const first = await predict({ action: 'plan', ...input })
  if (!first.available) return first
  const days = {}, prices_india = {}, prices = await pricesToday(first.crops.map(c => c.crop), first.district.state, days, prices_india, ms)
  const best = Object.keys(prices).length + Object.keys(prices_india).length ? await predict({ action: 'plan', ...input, prices, prices_india }) : first
  for (const c of best.crops || []) if (c.price.now_date === 'today') c.price.now_day = days[c.crop]
  return best.available ? best : first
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
