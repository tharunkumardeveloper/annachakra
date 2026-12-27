// Every request has a time limit: on a weak signal one can stay open for ever, and the screen would wait with it
const timed = async (url, ms, read = r => r) => {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ms)
  try { return await read(await fetch(url, { signal: ctl.signal })) } finally { clearTimeout(timer) }
}

// ms: give up after this long and answer { busy: true }
export const post = async (url, body, retry = 1, ms = 32000) => {
  const ctl = ms ? new AbortController() : null
  const timer = ctl && setTimeout(() => ctl.abort(), ms)
  let res
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctl?.signal,
    })
  } catch (e) {
    if (e?.name === 'AbortError') return { error: 'timeout', busy: true }
    clearTimeout(timer)
    throw e                                   // no network at all: the caller keeps the photo for later
  }
  try { return await res.json() }             // the limit covers the answer's body too
  catch (e) {
    if (e?.name === 'AbortError') return { error: 'timeout', busy: true }
    // A crashed or timed-out serverless function answers with an HTML page, not JSON
    if (retry > 0 && res.status >= 500) { await new Promise(r => setTimeout(r, 600)); return post(url, body, retry - 1, ms) }
    return { error: `HTTP ${res.status}`, busy: true }
  } finally { clearTimeout(timer) }
}

// mode: 'crop' | 'produce' | 'food'
// A confirmed crop disease is filed as an anonymous sighting for a ~10 km area (crop, problem, day),
// unless the farmer turned sharing off in Settings. Only a rounded location is sent.
const nearCtx = () => {
  try {
    const crop = JSON.parse(localStorage.getItem('farm') || 'null')?.crop
    const hint = crop ? { crop_hint: crop } : {}            // My farm's crop helps the model name the right plant
    if (JSON.parse(localStorage.getItem('shareNear') ?? 'true') === false) return { ...hint, share: false }
    const p = JSON.parse(localStorage.getItem('place') || 'null')
    return p?.lat != null ? { ...hint, near: { lat: +(+p.lat).toFixed(2), lon: +(+p.lon).toFixed(2) } } : hint
  } catch { return {} }
}
// No quiet retry: the server already tries every AI in its time budget; a busy answer offers Retry or Save for later
export const scan = (image, lang, mode) => post('/api/scan', { image, lang, mode, ...(mode === 'crop' ? nearCtx() : {}) }, 0, 28000)

// Disease sightings within 25 km over 14 days: { enabled, n, issues: [...], timeline: [...] }
export const nearby = (lat, lon, crop = '') =>
  fetch(`/api/reports?lat=${(+lat).toFixed(2)}&lon=${(+lon).toFixed(2)}&crop=${encodeURIComponent(crop)}`).then(r => r.json()).catch(() => ({ enabled: false }))

// Web push: alerts that arrive while the app is closed
export const pushInfo = () => fetch('/api/push').then(r => r.json()).catch(() => ({ enabled: false }))
export const pushSave = (body) => post('/api/push', body)

// Read a pesticide label; the verdict comes from the government lists on the server
export const checkBottle = (image, lang, crop = '', issue = '') => post('/api/scan', { image, lang, mode: 'bottle', crop, issue }, 0, 28000)

// Copy a Soil Health Card: values, the card's own ratings and its fertilizer table, converted per acre on the server
export const readSoilCard = (image, lang, crop = '') => post('/api/scan', { image, lang, mode: 'soilcard', crop }, 0, 28000)

// Wake the serverless functions while the user is still choosing a photo,
// so the first real request doesn't pay the cold-start delay.
export const warmUp = () => {
  for (const fn of ['scan', 'chat', 'tts']) fetch(`/api/${fn}`, { method: 'GET' }).catch(() => {})
}

// The scan result goes back to the advisory brain, which writes localised advice
const slim = (s) => {
  const { announce, source, alternatives, status, photoOnly, answers, _en, _local, boxes, box_labels, attest, ...rest } = s || {}
  return rest
}

// How the farmer farms (My farm), so advice fits: organic farmers get no chemical sprays
const farmCtx = () => { try { const f = JSON.parse(localStorage.getItem('farm') || 'null'); return f ? { type: f.type || '', water: f.water || '' } : null } catch { return null } }

export const analyze = (mode, scanResult, lang, place = '') =>
  post('/api/chat', { type: 'analyze', mode, scan: slim(scanResult), lang, place, farm: farmCtx() })

// context = what the app already told the user (so answers stay consistent)
export const chat = (mode, scanResult, lang, messages, context = '', place = '') =>
  post('/api/chat', { type: 'chat', mode, scan: slim(scanResult), lang, messages, context, place, farm: farmCtx() }, 0, 20000)

export const weather = async (lat, lon) => {
  const [r, j] = await timed(`/api/weather?lat=${lat}&lon=${lon}`, 10000, async x => [x, await x.json().catch(() => ({}))])
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`)
  return j
}

// Rough location from the network (Vercel edge headers): no prompt, city level
export const whereAmI = async () => {
  return timed('/api/weather?where=1', 5000, r => { if (!r.ok) throw new Error('no network location'); return r.json() })
}

// Farm Passport — signed, database-free trace record
const priceCache = new Map()
export const getPrices = (item, state = '', district = '', lat = null, lon = null) => {
  const p = { item, state, district }
  if (lat != null && lon != null) { p.lat = lat.toFixed(2); p.lon = lon.toFixed(2) }   // ~1 km is plenty for mandi distances
  const q = new URLSearchParams(p).toString()
  if (!priceCache.has(q)) {
    priceCache.set(q, timed(`/api/prices?${q}`, 15000, r => { if (!r.ok) throw new Error('prices'); return r.json() })
      .then(d => d?.relay ? relayPrices(p, d.relay) : d)
      .catch(e => { priceCache.delete(q); throw e }))
  }
  return priceCache.get(q)
}

// data.gov.in refuses cloud servers but answers browsers, so when the server says "relay"
// the phone fetches the raw Agmarknet records itself and the server does the rest.
const DG_FIELDS = ['state', 'district', 'market', 'commodity', 'variety', 'arrival_date', 'min_price', 'max_price', 'modal_price']
const relayPrices = async (p, relay) => {
  const got = await Promise.all((relay.queries || []).map(async (q) => {
    const u = new URL(relay.url)
    u.search = new URLSearchParams({
      'api-key': relay.key, format: 'json', limit: '300', 'filters[commodity]': q.commodity,
      ...(q.state ? { 'filters[state]': q.state } : {}), ...(q.district ? { 'filters[district]': q.district } : {}),
    }).toString()
    try {
      const r = await fetch(u, AbortSignal.timeout ? { signal: AbortSignal.timeout(12000) } : {})
      if (!r.ok) return null
      const recs = (await r.json()).records || []
      return [q.k, recs.map(x => Object.fromEntries(DG_FIELDS.map(f => [f, x[f] ?? ''])))]
    } catch { return null }
  }))
  const res = await fetch('/api/prices', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...p, records: Object.fromEntries(got.filter(Boolean)) }),
  })
  if (!res.ok) throw new Error('prices')
  return res.json()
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
  post('/api/tts', { text, language_code: languageCode, speaker, full: true, speed }, 0, 12000)

// The same, live: raw sound that is played while it is still being made. false when nothing came or it broke off.
export async function ttsStream(text, languageCode, speaker, speed, signal, onRate, onBytes) {
  const ctl = new AbortController(), stop = () => ctl.abort()
  signal.addEventListener('abort', stop)
  let timer = setTimeout(stop, 8000)                       // no sound for this long: give up
  try {
    const r = await fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal,
      body: JSON.stringify({ text, language_code: languageCode, speaker, speed, stream: true }) })
    if (!r.ok || !/audio\/pcm/.test(r.headers.get('Content-Type') || '')) { stop(); return false }
    onRate(+r.headers.get('X-Rate') || 22050)
    const reader = r.body.getReader()
    let any = false
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return any
      any = true; onBytes(value)
      clearTimeout(timer); timer = setTimeout(stop, 8000)
    }
  } finally { clearTimeout(timer); signal.removeEventListener('abort', stop) }
}

// Ask by voice: a short recorded clip -> text in the user's language (Sarvam speech-to-text)
// auto: the farmer may have changed language; the answer says which one was heard
export const stt = (audio, mime, lang) => post('/api/stt', { audio, mime, lang, auto: true }, 0, 12000)

// When the two AIs disagree: yes/no questions the farmer answers by looking at the plant
export const tellApart = (scanResult, options, lang) =>
  post('/api/chat', { type: 'tellapart', mode: 'crop', scan: slim(scanResult), options, lang })
