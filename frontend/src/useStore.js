import { useState, useCallback, useEffect } from 'react'
import { VOICES, VOICE, LANGUAGES, TTS_SPEEDS, MODE } from './constants.js'
import { player } from './speech.js'
import { loadLang } from './i18n.js'
import { localDay } from './day.js'

// Downscale to a 64px JPEG thumbnail. Waits for the image to decode first —
// drawing synchronously after setting src produced blank thumbnails.
function makeThumb(dataUrl) {
  return new Promise(resolve => {
    if (!dataUrl) return resolve(null)
    const img = new Image()
    img.onload = () => {
      try {
        const s  = Math.min(1, 64 / Math.max(img.naturalWidth, img.naturalHeight))
        const cv = document.createElement('canvas')
        cv.width  = Math.max(1, Math.round(img.naturalWidth  * s))
        cv.height = Math.max(1, Math.round(img.naturalHeight * s))
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height)
        resolve(cv.toDataURL('image/jpeg', 0.6))
      } catch { resolve(null) }
    }
    img.onerror = () => resolve(null)
    img.src = dataUrl
  })
}

// Current photo + result survive a reload (e.g. a phone discarding the tab in the
// background). sessionStorage = this tab only, cleared when it's closed.
const SESSION_KEY = 'ac-session'
const loadSession = () => {
  try {
    const v = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null')
    if (!v || typeof v.img64 !== 'string' || !v.img64.startsWith('data:image/') || v.img64.length < 1000) return null
    // A finished result comes back as-is; anything mid-flight comes back as "photo ready"
    return v.phase === 'result' && v.clsData ? v : { img64: v.img64, phase: 'loaded', mode: v.mode }
  } catch { return null }
}
const saveSession = (v) => {
  try {
    if (!v) sessionStorage.removeItem(SESSION_KEY)
    else sessionStorage.setItem(SESSION_KEY, JSON.stringify(v))
  } catch { /* storage full — not critical */ }
}

const ZERO = { classifyCalls: 0, chatCalls: 0, ttsCalls: 0, totalChars: 0 }
const todayKey = () => localDay()
const rollDay = (u) => (u.day === todayKey() ? u : { day: todayKey(), today: { ...ZERO }, total: u.total })
const loadUsage = () => {
  try {
    const u = JSON.parse(localStorage.getItem('apiUsage') || 'null')
    if (u?.total && u?.today) return rollDay({ day: u.day, today: { ...ZERO, ...u.today }, total: { ...ZERO, ...u.total } })
  } catch {}
  return { day: todayKey(), today: { ...ZERO }, total: { ...ZERO } }
}

// A history entry is only kept if it has a real label and a real thumbnail
const validScan = (e) => e && typeof e.label === 'string' && e.label.trim() &&
  !/^(null|none|undefined|unknown item)$/i.test(e.label.trim()) &&
  typeof e.img64 === 'string' && e.img64.startsWith('data:image/') && e.img64.length > 200

export const LS = {
  get: (k, def) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def } catch { return def } },
  set: (k, v)  => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} },
}

// Reading aloud by itself helps a farmer on a phone; on a laptop (a judge, an office) it surprises people
const defaultAutoRead = () => {
  try { return matchMedia('(display-mode: standalone)').matches || matchMedia('(pointer: coarse)').matches } catch { return false }
}

export const wantsSunlight = () => {
  const v = LS.get('sunlight', null)
  if (v !== null) return !!v
  try { const h = new Date().getHours(); return matchMedia('(pointer: coarse)').matches && h >= 9 && h < 17 } catch { return false }
}

export function useStore() {
  // image + result (restored after a reload)
  const [restored]            = useState(loadSession)
  const [img64, setImg64]     = useState(restored?.img64 ?? null)
  const [clsData, setClsData] = useState(restored?.clsData ?? null)
  const [anaData, setAnaData] = useState(restored?.anaData ?? null)
  const [history, setHistory] = useState(restored?.history ?? [])
  const [phase, setPhase]     = useState(restored?.phase ?? 'idle')
  const [error, setError]     = useState('')

  // persistent settings
  const [voice, setVoiceRaw]    = useState(() => VOICES.find(v => v.id === LS.get('voice', VOICE)) || VOICES[0])
  const [lang, setLangRaw]      = useState(() => LANGUAGES.find(l => l.code === LS.get('lang', 'en-IN')) || LANGUAGES[0])
  const [ttsSpeed, setSpeedRaw] = useState(() => TTS_SPEEDS.find(s => s.id === LS.get('ttsSpeed', 'normal')) || TTS_SPEEDS[1])

  const setVoice = useCallback((v) => { setVoiceRaw(v); LS.set('voice', v.id) }, [])
  // Fetch the language's labels first, then switch, so the screen changes language in one go
  const setLang  = useCallback((l) => { LS.set('lang', l.code); loadLang(l.code).finally(() => setLangRaw(l)) }, [])
  const setSpeed = useCallback((s) => { setSpeedRaw(s); LS.set('ttsSpeed', s.id) }, [])
  // read results aloud on their own (default on: many users read slowly or not at all)
  const [autoRead, setAutoReadRaw] = useState(() => { const v = LS.get('autoRead', null); return v === null ? defaultAutoRead() : v !== false })
  const setAutoRead = useCallback((v) => { setAutoReadRaw(v); LS.set('autoRead', v) }, [])
  // high-contrast light theme for reading a phone in direct sun
  // Sunlight mode: the farmer's own choice, or (never chosen) on by itself on a phone between 9 am and 5 pm
  const [sunlight, setSunlightRaw] = useState(wantsSunlight)
  const setSunlight = useCallback((v) => { setSunlightRaw(v); LS.set('sunlight', v) }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = sunlight ? 'sun' : ''
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', sunlight ? '#ffffff' : '#070d0a')
  }, [sunlight])

  // lens + farm location (for weather and the passport)
  const [mode, setModeRaw]  = useState(() => (restored?.mode && MODE[restored.mode]) ? restored.mode : (MODE[LS.get('mode', 'crop')] ? LS.get('mode', 'crop') : 'crop'))
  const setMode  = useCallback((m) => { setModeRaw(m); LS.set('mode', m) }, [])
  const [place, setPlaceRaw] = useState(() => LS.get('place', null))     // { lat, lon, name }
  const setPlace = useCallback((p) => { setPlaceRaw(p); LS.set('place', p) }, [])

  // spray / input log — becomes the honest "practices" section of a Farm Passport
  const [sprayLog, setSprayLog] = useState(() => LS.get('sprayLog', []))
  const addSpray = useCallback((entry) => setSprayLog(prev => {
    const next = [{ ...entry, ts: Date.now() }, ...prev].slice(0, 30)
    LS.set('sprayLog', next); return next
  }), [])
  const removeSpray = useCallback((ts) => setSprayLog(prev => {
    const next = prev.filter(e => e.ts !== ts); LS.set('sprayLog', next); return next
  }), [])

  // passports issued from this device
  const [passports, setPassports] = useState(() => LS.get('passports', []))
  const addPassport = useCallback((p) => setPassports(prev => {
    const next = [p, ...prev.filter(x => x.id !== p.id)].slice(0, 12)
    LS.set('passports', next); return next
  }), [])

  // settings drawer
  const [settingsOpen, setSettingsOpen] = useState(false)

  // TTS — state mirrors the shared player (see speech.js)
  const [speaking, setSpeaking]     = useState(player.state.speaking)
  const [speakingId, setSpeakingId] = useState(player.state.id)
  useEffect(() => player.subscribe(s => { setSpeaking(s.speaking); setSpeakingId(s.id) }), [])

  useEffect(() => {
    if (!img64) return saveSession(null)
    saveSession(phase === 'result'
      ? { img64, clsData, anaData, history, phase, mode }
      : { img64, phase: 'loaded', mode })
  }, [img64, clsData, anaData, history, phase, mode])

  // scan history (localStorage, max 20) — drop broken/empty entries from older versions
  const [scanLog, setScanLog] = useState(() => {
    const all = LS.get('scanLog', [])
    const ok = Array.isArray(all) ? all.filter(validScan) : []
    if (!Array.isArray(all) || ok.length !== all.length) LS.set('scanLog', ok)
    return ok
  })

  const addScan = useCallback(async (entry) => {
    const thumb = await makeThumb(entry.img64)
    const item = { ...entry, img64: thumb }
    if (!validScan(item)) return                 // never store empty/"null" scans
    setScanLog(prev => {
      const updated = [item, ...prev.filter(p => p.ts !== item.ts)].slice(0, 20)
      LS.set('scanLog', updated)
      return updated
    })
  }, [])

  const clearLog = useCallback(() => {
    setScanLog([])
    LS.set('scanLog', [])
  }, [])

  // impact counter: only things we actually know (scans, crop problems found, passports issued).
  // No "kg saved": a photo cannot tell us how much food was really kept out of the bin.
  const [impact, setImpact] = useState(() => { const v = LS.get('impact', {}); return { scans: v.scans || 0, caught: v.caught || 0, passports: v.passports || 0 } })
  const recordImpact = useCallback((m, cls, extra = {}) => {
    const caught = m === 'crop' && cls?.severity && cls.severity !== 'none' ? 1 : 0
    setImpact(prev => {
      const next = { ...prev, scans: prev.scans + (extra.passport ? 0 : 1), caught: prev.caught + caught,
                     passports: prev.passports + (extra.passport ? 1 : 0) }
      LS.set('impact', next); return next
    })
  }, [])

  // API usage from this device — today + all-time, kept in localStorage
  const [usage, setUsage] = useState(() => loadUsage())

  const bumpUsage = useCallback((type, chars = 0) => {
    setUsage(u0 => {
      const u = rollDay(u0)
      const add = (b) => ({
        classifyCalls: b.classifyCalls + (type === 'classify' ? 1 : 0),
        chatCalls:     b.chatCalls     + (type === 'chat'     ? 1 : 0),
        ttsCalls:      b.ttsCalls      + (type === 'tts'      ? 1 : 0),
        totalChars:    b.totalChars    + (type === 'tts' ? chars : 0),
      })
      const next = { day: u.day, today: add(u.today), total: add(u.total) }
      LS.set('apiUsage', next)
      return next
    })
  }, [])

  // TTS helpers
  const stopSpeaking = useCallback(() => player.stop(), [])

  const reset = useCallback(() => {
    stopSpeaking()
    setImg64(null)
    setClsData(null)
    setAnaData(null)
    setHistory([])
    setPhase('idle')
    setError('')
  }, [stopSpeaking])

  return {
    img64, setImg64,
    clsData, setClsData,
    anaData, setAnaData,
    history, setHistory,
    phase, setPhase,
    error, setError,
    voice, setVoice,
    lang, setLang,
    ttsSpeed, setSpeed,
    autoRead, setAutoRead,
    sunlight, setSunlight,
    mode, setMode,
    place, setPlace,
    sprayLog, addSpray, removeSpray,
    passports, addPassport,
    settingsOpen, setSettingsOpen,
    speaking, speakingId,
    usage, bumpUsage,
    scanLog, addScan, clearLog,
    impact, recordImpact,
    stopSpeaking,
    reset,
  }
}
