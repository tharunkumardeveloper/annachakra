const post = async (url, body) => {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  try { return await res.json() }
  catch { return { error: `HTTP ${res.status}` } }   // e.g. HTML timeout page
}

// mode: 'crop' | 'produce' | 'food'
export const scan = (image, lang, mode) => post('/api/scan', { image, lang, mode })

// Wake the serverless functions while the user is still choosing a photo,
// so the first real request doesn't pay the cold-start delay.
export const warmUp = () => {
  for (const fn of ['scan', 'chat', 'tts']) fetch(`/api/${fn}`, { method: 'GET' }).catch(() => {})
}

// The scan result goes back to the advisory brain, which writes localised advice
const slim = (s) => {
  const { announce, source, alternatives, status, photoOnly, answers, ...rest } = s || {}
  return rest
}

export const analyze = (mode, scanResult, lang, place = '') =>
  post('/api/chat', { type: 'analyze', mode, scan: slim(scanResult), lang, place })

// context = what the app already told the user (so answers stay consistent)
export const chat = (mode, scanResult, lang, messages, context = '', place = '') =>
  post('/api/chat', { type: 'chat', mode, scan: slim(scanResult), lang, messages, context, place })

export const weather = async (lat, lon) => {
  const r = await fetch(`/api/weather?lat=${lat}&lon=${lon}`)
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`)
  return j
}

// Farm Passport — signed, database-free trace record
const priceCache = new Map()
export const getPrices = (item, state = '', district = '', lat = null, lon = null) => {
  const p = { item, state, district }
  if (lat != null && lon != null) { p.lat = lat.toFixed(2); p.lon = lon.toFixed(2) }   // ~1 km is plenty for mandi distances
  const q = new URLSearchParams(p).toString()
  if (!priceCache.has(q)) {
    priceCache.set(q, fetch(`/api/prices?${q}`).then(r => { if (!r.ok) throw new Error('prices'); return r.json() })
      .catch(e => { priceCache.delete(q); throw e }))
  }
  return priceCache.get(q)
}

// One line of facts for the chat, so answers about price quote real numbers
export const priceFacts = async (item, placeName = '') => {
  const parts = String(placeName).split(',').map(s => s.trim()).filter(Boolean)
  try {
    const d = await getPrices(item, parts.length ? parts[parts.length - 1] : '', parts.length > 1 ? parts[0] : '')
    if (!d?.found) return ''
    const kg = (q) => `Rs ${(q / 100).toFixed(1)}/kg`
    const list = d.markets.slice(0, 4).map(m => `${m.market} (${m.district}) ${kg(m.modal)}`).join('; ')
    return `Today's Agmarknet wholesale prices for ${d.commodity}${d.state ? ` in ${d.state}` : ' in India'} (${d.date}): typical ${kg(d.median)}; ${list}.`
  } catch { return '' }
}

export const issuePassport = (data) => post('/api/passport', { action: 'issue', data })
export const appendPassport = (token, event) => post('/api/passport', { action: 'append', token, event })
export const verifyPassport = async (token) => {
  const r = await fetch(`/api/passport?t=${encodeURIComponent(token)}`)
  return r.json().catch(() => ({ valid: false, error: 'Could not read this passport.' }))
}

export const quota = async (fresh = false) => {
  const r = await fetch(`/api/quota${fresh ? '?fresh=1' : ''}`)
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.json()
}

// speed is a multiplier on the server's per-language pace (0.8 / 1.0 / 1.2)
export const tts = (text, languageCode, speaker, speed = 1) =>
  post('/api/tts', { text, language_code: languageCode, speaker, full: true, speed })

// Ask by voice: a short recorded clip -> text in the user's language (Sarvam speech-to-text)
export const stt = (audio, mime, lang) => post('/api/stt', { audio, mime, lang })
