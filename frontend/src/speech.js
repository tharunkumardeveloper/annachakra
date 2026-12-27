// ── Shared speech player (Sarvam TTS) ─────────────────────────────────────
// • Splits text into sentence chunks and requests them all at once, so the
//   first sentence starts playing while the rest is still synthesising.
// • Audio is kept as Blob object URLs (not huge base64 data: URLs) in a small
//   LRU cache — replaying "Read aloud" or a voice preview costs no credits.
// • One <audio> element and one cancellation token for the whole app, so two
//   things can never talk over each other and stopped playback never leaks.
import { tts as apiTTS } from './api.js'

const STEP_WORD = {
  'en-IN': 'Step',   'hi-IN': 'चरण',   'ta-IN': 'படி',   'te-IN': 'దశ',
  'kn-IN': 'ಹಂತ',    'ml-IN': 'ഘട്ടം',  'mr-IN': 'पायरी', 'gu-IN': 'પગલું',
  'bn-IN': 'ধাপ',    'pa-IN': 'ਕਦਮ',   'od-IN': 'ପଦକ୍ଷେପ',
}
const DANDA_LANGS = new Set(['hi-IN', 'bn-IN', 'pa-IN', 'od-IN'])
const SENTENCE_END = /[.!?।॥]$/

// Strip things TTS reads badly: markdown, emojis, URLs, brackets, slashes.
export function cleanForSpeech(text) {
  return String(text || '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\be\.g\./gi, 'for example').replace(/\bi\.e\./gi, 'that is')
    .replace(/[*_#`>~|]/g, '')
    .replace(/\p{Extended_Pictographic}️?/gu, '')
    .replace(/\s*[()[\]{}]\s*/g, ', ')
    .replace(/\s*\/\s*/g, ' ')
    .replace(/\s+([,.!?।])/g, '$1')
    .replace(/,\s*([.!?।])/g, '$1')
    .replace(/([,.!?।])(\s*[,.])+/g, '$1')
    .replace(/^[,\s]+|[,\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

const endSentence = (s, lang) =>
  SENTENCE_END.test(s) ? s : s + (DANDA_LANGS.has(lang) ? '।' : '.')

function stepsBody(ana, lang) {
  if (ana?.speech && String(ana.speech).trim()) return cleanForSpeech(ana.speech)
  const parts = []
  const word  = STEP_WORD[lang] || STEP_WORD['en-IN']
  const steps = Array.isArray(ana?.steps) ? ana.steps : []
  steps.forEach((s, i) => {
    const body = cleanForSpeech(String(s).replace(/^\s*(step\s*)?\d+\s*[:.)\-]\s*/i, ''))
    if (body) parts.push(endSentence(`${word} ${i + 1}, ${body}`, lang))
  })
  if (ana?.hazard_note) parts.push(endSentence(cleanForSpeech(ana.hazard_note), lang))
  return parts.join(' ')
}

// What to do, spoken naturally — the LLM's `speech` paragraph ("first… then…
// finally…", fully in-language) or a fallback with localised step words.
export const stepsScript = (ana, lang) => stepsBody(ana, lang)

// Full read-aloud: one-line description of the item, then the steps.
export function buildScript(ana, cls, lang) {
  if (ana?.speech && String(ana.speech).trim()) return cleanForSpeech(ana.speech)
  const intro = ana?.summary || ''
  return [intro && endSentence(cleanForSpeech(intro), lang), stepsBody(ana, lang)].filter(Boolean).join(' ')
}

// First chunk is a single short sentence so the first sound comes fast; later
// chunks are grouped up to ~450 chars so prosody stays natural.
export function splitChunks(text) {
  const sentences = cleanForSpeech(text).replace(/([.!?।॥])\s+/g, '$1\n').split('\n').map(x => x.trim()).filter(Boolean)      // no lookbehind: iPhones before iOS 16.4 cannot read it
  const chunks = []
  let cur = ''
  for (const s of sentences) {
    const limit = chunks.length === 0 ? 160 : 450
    if (!cur) cur = s
    else if ((cur + ' ' + s).length <= limit) cur += ' ' + s
    else { chunks.push(cur); cur = s }
    if (chunks.length === 0 && cur.length >= 25) { chunks.push(cur); cur = '' }
  }
  if (cur) chunks.push(cur)
  return chunks
}

// ── Blob-URL LRU cache ─────────────────────────────────────────────────────
const CACHE_MAX = 24
const cache = new Map()          // key -> Promise<string | null>
const inUse = new Set()          // keys of the utterance currently playing

function b64ToBlobUrl(b64, mime) {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return URL.createObjectURL(new Blob([bytes], { type: mime || 'audio/mpeg' }))
}

function evict() {
  for (const [k, p] of cache) {
    if (cache.size <= CACHE_MAX) break
    if (inUse.has(k)) continue
    cache.delete(k)
    p.then(u => u && URL.revokeObjectURL(u))
  }
}

function getAudio(text, { lang, voice, speed, onRequest }) {
  const key = `${lang}|${voice}|${speed}|${text}`
  if (cache.has(key)) {
    const p = cache.get(key)
    cache.delete(key); cache.set(key, p)     // refresh LRU position
    return { key, promise: p }
  }
  onRequest?.(text.length)
  const t0 = Date.now(), ask = () => apiTTS(text, lang, voice, speed).catch(() => null)
  const p = ask()
    .then(r => (r?.audio || r?.disabled || !navigator.onLine || Date.now() - t0 > 4000 ? r : ask()))      // a short hiccup: once more
    .then(r => {
      if (r?.disabled) throw Object.assign(new Error('disabled'), { disabled: true })
      if (!r?.audio) throw new Error(r?.error || 'no audio')
      return b64ToBlobUrl(r.audio, r.mime)
    })
  const safe = p.catch(err => { cache.delete(key); if (err.disabled) throw err; return null })
  cache.set(key, safe)
  evict()
  return { key, promise: safe }
}

// ── Player ─────────────────────────────────────────────────────────────────
let audio   = null
let token   = 0
let wake    = null               // resolves the current "wait for end" promise
let queue   = []                 // chunk jobs still to play for the current utterance
let running = false
let tapped  = false              // this utterance was asked for by a tap just now
let paused  = false, goOn = null     // held by the listener; goes on from the same word
let state   = { speaking: false, id: null }
const listeners = new Set()

const el = () => (audio ||= new Audio())
const setState = (s) => { state = s; listeners.forEach(fn => fn(state)) }

function playUntilEnd(url) {
  return new Promise(resolve => {
    const a = el()
    const done = (ok = true) => { clearInterval(watch); a.onended = a.onerror = null; wake = null; resolve(ok) }
    wake = () => done()
    a.onended = () => done()
    a.onerror = () => done(false)
    a.src = url
    // A phone call or a lost headset can stop the sound without telling us: 5 s without progress ends this piece
    let at = -1, still = 0
    const watch = setInterval(() => {
      if (paused || a.currentTime !== at) { at = a.currentTime; still = 0 } else if (++still >= 5) done()
    }, 1000)
    // A browser may refuse sound that nobody tapped for (automatic reading). That is not a broken voice.
    a.play().catch((e) => { if (!paused) done(e?.name === 'NotAllowedError' && !tapped) })
  })
}

// Fire every chunk request now (parallel); they play in order as they arrive.
function enqueue(text, o) {
  const jobs = splitChunks(text).map(c => getAudio(c, o))
  jobs.forEach(j => { inUse.add(j.key); j.promise.catch(() => {}) })   // later chunks may never be awaited
  queue.push(...jobs)
  return jobs.length
}

async function run(my) {
  running = true
  let result = 'done', missing = false       // missing: some of the words were never heard
  try {
    while (queue.length) {
      const url = await queue.shift().promise
      if (my !== token) return 'stopped'
      while (paused && my === token) await new Promise(r => { goOn = r })
      if (my !== token) return 'stopped'
      if (!url || !(await playUntilEnd(url))) missing = true
      if (my !== token) return 'stopped'
    }
  } catch {
    result = 'error'
    queue = []
  } finally {
    if (my === token) running = false
  }
  if (my === token) { inUse.clear(); setState({ speaking: false, id: null, ended: result === 'done', failed: missing || result === 'error' }) }   // ended: finished by itself, not stopped
  return missing ? 'error' : result
}

export const player = {
  get state() { return state },
  get token() { return token },     // identifies the utterance started by the last speak()

  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },

  pause() {
    if (!state.speaking || paused) return
    paused = true; audio?.pause()
    setState({ ...state, paused: true })
  },
  resume() {
    if (!paused) return
    paused = false
    setState({ ...state, paused: false })
    if (wake && audio?.src) audio.play().catch(() => wake?.())
    goOn?.()
  },

  stop() {
    token++
    paused = false; goOn?.()
    queue = []
    running = false
    inUse.clear()
    if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load() }
    wake?.()
    if (state.speaking) setState({ speaking: false, id: null })
  },

  // Start a new utterance. Resolves 'done' | 'stopped' | 'error'.
  speak(text, { lang = 'en-IN', voice = 'shubh', speed = 1, id = null, onRequest } = {}) {
    this.stop()
    const my = token
    tapped = !!navigator.userActivation?.isActive
    if (!enqueue(text, { lang, voice, speed, onRequest })) return Promise.resolve('done')
    setState({ speaking: true, id })
    return run(my)
  },

  // Continue the utterance `forToken` (e.g. steps after the quick announcement).
  // Ignored if the user stopped it or something else started speaking since.
  append(text, forToken, { lang = 'en-IN', voice = 'shubh', speed = 1, id = null, onRequest } = {}) {
    if (forToken !== token) return Promise.resolve('stopped')
    if (!enqueue(text, { lang, voice, speed, onRequest })) return Promise.resolve('done')
    if (running) return Promise.resolve('queued')
    setState({ speaking: true, id })
    return run(token)
  },
}
