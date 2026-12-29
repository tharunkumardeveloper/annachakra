// ── Anna's voice ───────────────────────────────────────────────────────────
// • The whole answer is one request and one breath. The sound is played while it is still being made:
//   she starts after about a third of a second, and there are no seams between sentences.
// • Sounds are kept in a small cache: "Listen" again, or a voice preview, costs no credits.
// • One player for the whole app: two things never talk at once, and what was stopped never comes back.
import { tts as apiTTS, ttsStream } from './api.js'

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

// One piece, so the melody runs through the whole answer. Only a very long text is cut, between sentences.
const PIECE = 1800
export function splitChunks(text) {
  const all = cleanForSpeech(text)
  if (all.length <= PIECE) return all ? [all] : []
  const out = ['']
  for (const x of all.replace(/([.!?।॥])\s+/g, '$1\n').split('\n')) {      // no lookbehind: iPhones before iOS 16.4 cannot read it
    if (out[out.length - 1] && (out[out.length - 1] + x).length > PIECE) out.push('')
    out[out.length - 1] = `${out[out.length - 1]} ${x}`.trim()
  }
  return out.filter(Boolean)
}

// ── The loudspeaker ────────────────────────────────────────────────────────
let ctx = null
export const out = () => { try { ctx ||= new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }) } catch { /* no sound on this device */ } return ctx }
// Phones let a page make sound only after a touch: the first touch anywhere opens the loudspeaker
const unlock = () => { if (!paused && out() && ctx.state !== 'running') ctx.resume().catch(() => {}) }
for (const e of ['pointerdown', 'touchend', 'click', 'keydown']) window.addEventListener(e, unlock, { capture: true, passive: true })

// ── Sounds: { parts, rate, done, failed }, filling up while they arrive ─────
const CACHE_MAX = 24
const cache = new Map()
const slowNet = () => { const c = navigator.connection; return !!c && (c.saveData || /2g/.test(c.effectiveType || '')) }

function pcm(job) {
  let rest = null
  return (bytes) => {
    if (rest) { const b = new Uint8Array(rest.length + bytes.length); b.set(rest); b.set(bytes, rest.length); bytes = b; rest = null }
    if (bytes.length % 2) { rest = bytes.slice(-1); bytes = bytes.slice(0, -1) }
    if (!bytes.length) return
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), f = new Float32Array(bytes.length / 2)
    for (let i = 0; i < f.length; i++) f[i] = v.getInt16(i * 2, true) / 32768
    job.parts.push(f); job.tell()
  }
}

async function load(job, text, { lang, voice, speed }) {
  // The small file: for slow connections, and when the live line fails
  const file = async () => {
    const r = await apiTTS(text, lang, voice, speed).catch(() => null)
    if (!r?.audio || job.gone) return false
    const b = await out().decodeAudioData(Uint8Array.from(atob(r.audio), c => c.charCodeAt(0)).buffer)
    job.rate = b.sampleRate; job.parts.push(b.getChannelData(0)); return true
  }
  const live = () => ttsStream(text, lang, voice, speed, job.ctl.signal, (rate) => { job.rate = rate }, pcm(job)).catch(() => false)
  try {
    let ok = !slowNet() && await live()
    if (!ok && !job.gone && !job.parts.length && navigator.onLine) ok = await file()
    job.failed = !ok
  } catch { job.failed = true }
  job.done = true
  if (job.failed && cache.get(job.key) === job) cache.delete(job.key)      // next time it is asked for again
  job.tell()
}

function sound(text, o) {
  const key = `${o.lang}|${o.voice}|${o.speed}|${text}`
  let job = cache.get(key)
  if (job) { cache.delete(key); cache.set(key, job); return job }
  o.onRequest?.(text.length)
  job = { key, parts: [], rate: 22050, done: false, failed: false, gone: false, ctl: new AbortController(), wake: null }
  job.tell = () => { job.wake?.(); job.wake = null }
  cache.set(key, job)
  for (const [k, j] of cache) { if (cache.size <= CACHE_MAX) break; if (j.done && !queue.includes(j)) cache.delete(k) }
  load(job, text, o)
  return job
}
const forget = (job) => { if (job.done) return; job.gone = true; job.ctl.abort(); if (cache.get(job.key) === job) cache.delete(job.key) }

// ── Player ─────────────────────────────────────────────────────────────────
let token   = 0
let queue   = []                 // sounds still to be played for the current utterance
let now     = null               // the sound being played
let playing = []                 // pieces already handed to the loudspeaker
let vol     = null
let meter   = null               // how loud she is right now, so the microphone can tell her echo from a person
let at      = 0                  // loudspeaker time at which everything handed over is finished
let paused  = false
let tapped  = false              // this utterance was asked for by a tap just now
let state   = { speaking: false, id: null }
const listeners = new Set()
const partFns = new Set()
let marks = new Map()            // which part of the answer a sound is, so a picture can follow her words
// One text, or a list of texts that are heard as parts 0, 1, 2…
const sounds = (text, o) => {
  if (!Array.isArray(text)) return splitChunks(text).map(c => sound(c, o))
  return text.flatMap((x, i) => splitChunks(x).map((c, k) => { const j = sound(c, o); if (!k) marks.set(j, i); return j }))
}
const setState = (s) => { state = s; listeners.forEach(fn => fn(state)) }
const rest = (ms) => new Promise(r => setTimeout(r, ms))

function hand(part, rate) {
  const b = ctx.createBuffer(1, part.length, rate); b.getChannelData(0).set(part)
  const n = ctx.createBufferSource(); n.buffer = b; n.connect(vol)
  if (at < ctx.currentTime + 0.02) at = ctx.currentTime + (playing.length ? 0.06 : 0.15)      // a sleeping loudspeaker swallows the first moment
  n.start(at); at += b.duration
  playing.push(n); n.onended = () => { playing = playing.filter(x => x !== n) }
}

// Hand over the pieces as they come. true: all of it was handed over.
async function play(job, my) {
  now = job
  const part = marks.get(job)
  marks.delete(job)
  let need = 0.25                                                           // seconds to have ready before she starts
  for (let i = 0, going = false; ;) {
    if (going && !job.done && ctx.currentTime > at - 0.03) { going = false; need = Math.min(3, need * 4) }      // the line is too slow: one longer wait is better than a stutter
    if (!going) going = job.done || job.parts.slice(i).reduce((n, p) => n + p.length, 0) > job.rate * need
    while (my === token && going && i < job.parts.length) {
      const from = Math.max(at, ctx.currentTime)
      hand(job.parts[i], job.rate)
      if (!i && part != null) setTimeout(() => my === token && partFns.forEach(f => f(part)), (from - ctx.currentTime) * 1000)
      i++
    }
    if (my !== token) return false
    if (job.done && i >= job.parts.length) return !job.failed && job.parts.length > 0
    await new Promise(r => { job.wake = r; setTimeout(r, 200) })
  }
}

// Wait until the loudspeaker has said it all. A phone call can stop it without telling us: 5 s without progress is the end.
async function silent(my) {
  let last = -1, still = 0
  while (my === token && ctx.currentTime < at) {
    await rest(Math.min(120, Math.max(20, (at - ctx.currentTime) * 1000)))
    if (paused || ctx.currentTime !== last) { last = ctx.currentTime; still = 0 }
    else if (++still === 10) ctx.resume().catch(() => {})
    else if (still > 40) { hush(); return }
  }
  // Handed over is not yet heard: phones and Bluetooth play it a little later. Opening the microphone now would cut her last syllable
  if (my === token) await rest(Math.min(500, (ctx.outputLatency || ctx.baseLatency || 0.05) * 1000 + 180))
}
const hush = () => {
  if (vol && ctx) { try { vol.gain.setTargetAtTime(0, ctx.currentTime, 0.012) } catch { /* closed */ } }      // a short fade: cutting a voice dead makes a click
  const old = playing; playing = []; at = 0
  old.forEach(n => { n.onended = null; try { n.stop(ctx.currentTime + 0.06) } catch { /* not started */ } })
}

async function run(my) {
  let missing = false                       // some of the words were never heard
  try {
    if (!out()) missing = true
    else {
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback' } catch { /* not this browser */ }      // iPhones: also with the silent switch on
      if (ctx.state !== 'running' && !paused) await Promise.race([ctx.resume().catch(() => {}), rest(800)])
      if (my !== token) return 'stopped'
      // A browser may refuse sound that nobody tapped for (automatic reading). That is not a broken voice.
      if (ctx.state !== 'running' && !paused) { missing = tapped; queue.forEach(forget); queue = [] }
      if (!meter) { meter = ctx.createAnalyser(); meter.fftSize = 2048; meter.connect(ctx.destination) }
      vol = ctx.createGain(); vol.connect(meter)
      do {
        while (queue.length) {
          const job = queue.shift(), filler = state.id === 'ack' && !queue.length
          if (!(await play(job, my)) && !filler) missing = true
          if (my !== token) return 'stopped'
        }
        await silent(my)
        if (my !== token) return 'stopped'
      } while (queue.length)
    }
  } catch (e) { console.error(e); missing = true; queue = [] }
  if (my !== token) return 'stopped'
  now = null
  setState({ speaking: false, id: null, ended: true, failed: missing })      // ended: finished by itself, not stopped
  return missing ? 'error' : 'done'
}
let running = Promise.resolve('done')

export const player = {
  get state() { return state },
  get token() { return token },     // identifies the utterance started by the last speak()

  onPart(fn) { partFns.add(fn); return () => partFns.delete(fn) },
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },

  pause() {
    if (!state.speaking || paused) return
    paused = true; ctx?.suspend().catch(() => {})
    setState({ ...state, paused: true })
  },
  resume() {
    if (!paused) return
    paused = false; ctx?.resume().catch(() => {})
    setState({ ...state, paused: false })
  },

  stop() {
    token++
    if (paused) { paused = false; ctx?.resume().catch(() => {}) }
    hush()
    if (now) forget(now)
    queue.forEach(forget)
    queue = []; now = null
    if (state.speaking) setState({ speaking: false, id: null })
  },

  // How loud she is at this moment (0 when silent), and lowering her voice when somebody may be talking to her
  level() {
    if (!meter || !state.speaking || paused) return 0
    const b = new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(b)
    let sum = 0; for (const v of b) sum += v * v
    return Math.sqrt(sum / b.length)
  },
  duck(on) { if (vol && ctx) vol.gain.setTargetAtTime(on ? 0.3 : 1, ctx.currentTime, on ? 0.05 : 0.15) },

  // Fetch a short sound before it is needed
  warm(text, { lang = 'en-IN', voice = 'roopa', speed = 1 } = {}) { if (!slowNet()) splitChunks(text).forEach(c => sound(c, { lang, voice, speed })) },

  // Start a new utterance. Resolves 'done' | 'stopped' | 'error'.
  // After a filler ("let me see…", id 'ack') she goes on in the same breath instead of cutting herself off.
  speak(text, { lang = 'en-IN', voice = 'roopa', speed = 1, id = null, onRequest } = {}) {
    if (state.speaking && state.id === 'ack' && !paused && id !== 'ack') {
      queue.push(...sounds(text, { lang, voice, speed, onRequest }))
      setState({ speaking: true, id })
      return running
    }
    this.stop()
    tapped = !!navigator.userActivation?.isActive
    marks = new Map()
    queue = sounds(text, { lang, voice, speed, onRequest })
    if (!queue.length) return Promise.resolve('done')
    setState({ speaking: true, id })
    return (running = run(token))
  },

  // Continue the utterance `forToken` (e.g. steps after the quick announcement).
  // Ignored if the user stopped it or something else started speaking since.
  append(text, forToken, { lang = 'en-IN', voice = 'roopa', speed = 1, id = null, onRequest } = {}) {
    if (forToken !== token) return Promise.resolve('stopped')
    const more = splitChunks(text).map(c => sound(c, { lang, voice, speed, onRequest }))
    if (!more.length) return Promise.resolve('done')
    queue.push(...more)
    if (state.speaking) return Promise.resolve('queued')
    setState({ speaking: true, id })
    return (running = run(token))
  },
}
