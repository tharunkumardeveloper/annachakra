import React, { useRef, useCallback, useState, useEffect, lazy, startTransition, Suspense } from 'react'
import { CloudOff } from 'lucide-react'
import { motion } from 'framer-motion'
import { STATUS, MODE, LANGUAGES } from './constants.js'
import { langOf } from './askFlow.mjs'
import { foodVerdict, HISTORY_EN, RULE_EN } from './foodRules.js'
import { scan as apiScan, analyze as apiAnalyze, chat as apiChat, warmUp, priceFacts } from './api.js'
import { player, buildScript, stepsScript } from './speech.js'
import { useStore, LS, wantsSunlight } from './useStore.js'
import { noteScan, talkOn } from './forecast.js'
import { cropKey } from './bodies.js'
import { LangCtx, makeT } from './i18n.js'
import SpeechNotice from './components/SpeechNotice.jsx'

import Header            from './components/Header.jsx'
import ModeTabs          from './components/ModeTabs.jsx'
import CameraZone        from './components/CameraZone.jsx'
import Skeleton          from './components/Skeleton.jsx'
import ResultCard, { covers } from './components/ResultCard.jsx'
import Talk, { useNarrow } from './components/Talk.jsx'
import BottomBar         from './components/BottomBar.jsx'
import Footer            from './components/Footer.jsx'
import ConfidenceWarning from './components/ConfidenceWarning.jsx'
import ScanHistory       from './components/ScanHistory.jsx'
import ImpactBar         from './components/ImpactBar.jsx'
import Splash            from './components/Splash.jsx'
import Welcome           from './components/Welcome.jsx'
import CameraModal       from './components/CameraModal.jsx'
import HowItWorks        from './components/HowItWorks.jsx'
import { NotTargetResult } from './components/NotTargetCard.jsx'
import InstallCard       from './components/InstallCard.jsx'
import Samples           from './components/Samples.jsx'
import { photoProblem, photoKey, scanCache, sampleIn, pickLocal } from './photo.js'
// Loaded only when someone opens them: keeps the first load small on a 2G/3G phone
import AskAnna from './components/AskAnna.jsx'
import FarmBrief, { HarvestEffect } from './components/FarmBrief.jsx'
import WasteLog from './components/WasteLog.jsx'
import HomeTabs from './components/HomeTabs.jsx'
import { locate } from './components/WeatherCard.jsx'
import { whereAmI } from './api.js'
const SettingsDrawer = lazy(() => import('./components/SettingsDrawer.jsx'))
const PassportModal  = lazy(() => import('./components/PassportModal.jsx'))
const PassportView   = lazy(() => import('./components/PassportView.jsx'))
const AccuracyPage   = lazy(() => import('./components/AccuracyPage.jsx'))
const FilmPage       = lazy(() => import('./components/FilmPage.jsx'))
const PlanPage       = lazy(() => import('./components/PlanPage.jsx'))

const haptic = (p) => { try { navigator.vibrate?.(p) } catch {} }

// /p/<token> is the public trace page a buyer lands on after scanning a crate's QR
// /film is the 4 minute film, /accuracy the public benchmark page, /plan the "before you sow" planner
export default function Root() {
  const m = location.pathname.match(/^\/p\/([A-Za-z0-9_\-.]+)$/)
  const plan = location.pathname === '/plan'
  const film = location.pathname === '/film'
  if (!m && !plan && !film && location.pathname !== '/accuracy') return <App />
  const d = document.documentElement.dataset
  d.ts = LS.get('textSize', 'm'); if (plan) d.theme = wantsSunlight() ? 'sun' : ''
  let lang = 'en-IN'
  try { lang = JSON.parse(localStorage.getItem('lang') || '"en-IN"') || 'en-IN' } catch {}
  return (
    <LangCtx.Provider value={lang}>
      <Suspense fallback={<div className="pv-wrap" />}>{m ? <PassportView token={m[1]} /> : plan ? <PlanPage /> : film ? <FilmPage /> : <AccuracyPage />}</Suspense>
      <SpeechNotice />
    </LangCtx.Provider>
  )
}

function App() {
  const store = useStore()
  const captureRef = useRef(null)   // native camera (phones)
  const uploadRef  = useRef(null)   // file picker (all devices)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [autoCam, setAutoCam] = useState(false)   // opened by voice: it takes the photo by itself
  const byVoice = useRef(false)                   // this scan was asked for by voice: the result is spoken and the talk goes on
  const [front, setFront] = useState('anna')      // what Anna has put in front: anna | farm | weather | samples | plan | planner | camera
  const [chatLoading, setChatLoading] = useState(false)
  const [passportOpen, setPassportOpen] = useState(false)
  const [settingsUsed, setSettingsUsed] = useState(false)     // mount the drawer only after it is first opened
  useEffect(() => { if (store.settingsOpen) setSettingsUsed(true) }, [store.settingsOpen])
  // The intro plays once per visit: coming back from another page must not lock the screen for 3 seconds again
  const [showIntro, setShowIntro] = useState(() => { try { return !/[?&]nointro/.test(location.search) && !sessionStorage.getItem('ac-intro') } catch { return true } })
  useEffect(() => { if (!showIntro) try { sessionStorage.setItem('ac-intro', '1') } catch {} }, [showIntro])
  // Closing layers have no exit animation on purpose: the library sometimes never finished one, and an invisible sheet kept taking every tap
  // First open only: language, crop, first photo (people who already use the app never see it)
  const [showWelcome, setShowWelcome] = useState(() => !/[?&]nointro/.test(location.search) && !LS.get('welcomed', false)
    && !LS.get('farm', null) && !LS.get('scanLog', []).length)
  const autoScan = useRef(false)    // a freshly chosen photo is scanned without an extra tap
  const tr = makeT(store.lang.code)
  const langSeq = useRef(0)     // drops stale responses when language is switched quickly
  const busy = store.phase === 'classifying' || store.phase === 'analysing'
  const placeName = store.place?.name || ''

  useEffect(() => { warmUp(); document.documentElement.dataset.ts = LS.get('textSize', 'm') }, [])

  // Location without asking: the network's city first, then a quiet upgrade to GPS when it is allowed
  useEffect(() => {
    let on = true
    const gps = () => locate().then(p => on && !LS.get('place', null)?.said && store.setPlace(p)).catch(() => {})
    if (!store.place) whereAmI().then(p => on && p?.lat && !LS.get('place', null) && store.setPlace(p)).catch(() => {})
    if (store.place && !store.place.approx) return () => { on = false }
    const t = setTimeout(async () => {
      try {
        const st = await navigator.permissions?.query({ name: 'geolocation' })
        if (st?.state === 'denied') return
        if (st?.state === 'granted' || !LS.get('gpsAsked', false)) { LS.set('gpsAsked', true); gps() }
      } catch { gps() }
    }, 5000)
    return () => { on = false; clearTimeout(t) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Accent follows the result status, or the active lens before a result ──
  const st = store.clsData ? (STATUS[store.clsData.status?.type] || STATUS.watch) : null
  const acColor = st ? st.color : MODE[store.mode].color
  useEffect(() => {
    const r = document.documentElement
    r.style.setProperty('--ac',  acColor)
    r.style.setProperty('--acg', st ? st.glow : `${acColor}3d`)
    r.style.setProperty('--acs', st ? st.soft : `${acColor}1a`)
  }, [acColor, st])

  // ── Load image ─────────────────────────────────────────────────
  // Any source (camera, upload, drop, paste) → validated 640px JPEG data URL.
  const handleFile = useCallback((file) => {
    if (!file) return
    setCameraOpen(false)
    const fail = (k) => { store.setError(tr(k)); haptic([50, 100, 50]) }
    if (file.type && !file.type.startsWith('image/')) return fail('err_not_image')
    if (file.size === 0) return fail('err_empty')
    if (file.size > 40 * 1024 * 1024) return fail('err_big')
    haptic(10)
    const url = URL.createObjectURL(file)
    const im  = new Image()
    im.decoding = 'async'
    im.onload = () => {
      try {
        const w = im.naturalWidth, h = im.naturalHeight
        if (!w || !h) throw new Error('empty')
        if (Math.min(w, h) < 48) return fail('err_small')
        const MAX = 640, sc = Math.min(1, MAX / Math.max(w, h))
        const cv = document.createElement('canvas')
        cv.width = Math.max(1, Math.round(w * sc))
        cv.height = Math.max(1, Math.round(h * sc))
        const ctx = cv.getContext('2d')
        ctx.fillStyle = '#fff'                       // transparent PNG/GIF → white, not black
        ctx.fillRect(0, 0, cv.width, cv.height)
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(im, 0, 0, cv.width, cv.height)
        const bad = photoProblem(cv)                 // too dark, blank or blurred: say so now, spend no quota
        if (bad) { cv.width = cv.height = 0; return fail(bad) }
        const data = cv.toDataURL('image/jpeg', .88)
        cv.width = cv.height = 0                     // release canvas memory immediately
        if (!data || data.length < 1000) throw new Error('blank')
        store.stopSpeaking()
        store.setClsData(null)
        store.setAnaData(null)
        store.setHistory([])
        store.setError('')
        store.setImg64(data)
        store.setPhase('loaded')
        autoScan.current = true
      } catch {
        fail('err_read')
      } finally {
        URL.revokeObjectURL(url)
      }
    }
    im.onerror = () => {
      URL.revokeObjectURL(url)
      fail('err_read')
    }
    im.src = url
  }, [store, tr])

  // ── Camera / upload ────────────────────────────────────────────
  // In-app camera on every device: the page never leaves the screen, so phones
  // can't discard it in the background (that made photos vanish on reload).
  // No camera API (old browser / http) → the OS camera app via <input capture>.
  const openUpload = useCallback(() => { setCameraOpen(false); uploadRef.current?.click() }, [])
  const openNativeCamera = useCallback(() => { setCameraOpen(false); captureRef.current?.click() }, [])
  const openCamera = useCallback((voiced) => {
    byVoice.current = voiced === true; setAutoCam(voiced === true)
    if (navigator.mediaDevices?.getUserMedia && window.isSecureContext) setCameraOpen(true)
    else captureRef.current?.click()
  }, [])

  // Paste an image from the clipboard (Ctrl/⌘+V) — screenshots, copied photos
  useEffect(() => {
    const onPaste = (e) => {
      if (busy) return
      const item = [...(e.clipboardData?.items || [])].find(i => i.kind === 'file' && i.type.startsWith('image/'))
      if (!item) return              // let normal text paste through (chat box)
      e.preventDefault()
      handleFile(item.getAsFile())
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [busy, handleFile])

  // ── TTS — langCode explicit to avoid stale-closure language on switch ──
  const ttsOpts = useCallback((lang) => ({
    lang, voice: store.voice.id, speed: store.ttsSpeed?.pace ?? 1,
    onRequest: (chars) => store.bumpUsage('tts', chars),
  }), [store])
  const triggerTTS = useCallback((text, langCode = null) => player.speak(text, ttsOpts(langCode || store.lang.code)), [store, ttsOpts])

  // ── Scan → advise ──────────────────────────────────────────────
  const finish = useCallback(async (c, lang, announced) => {
    store.setPhase('analysing')
    let a = await apiAnalyze(c.mode, c, lang, placeName)
    if (!a || a.error) { await new Promise(r => setTimeout(r, 1200)); a = await apiAnalyze(c.mode, c, lang, placeName) }   // one quiet retry
    store.bumpUsage('chat')
    if (!a || a.error) throw new Error(a?.error || 'analyse failed')
    store.setAnaData(a)
    store.setPhase('result')
    store.setHistory([])

    if (c.mode === 'crop') noteScan(c, cropKey)            // a serious, confirmed disease shows beside this plot's harvest forecast
    store.recordImpact(c.mode, c)
    haptic([10, 50, 20, 50, 30])
    store.addScan({ label: c.mode === 'crop' ? `${c.crop}: ${c.issue}` : c.label, status: c.status?.type, mode: c.mode, img64: store.img64, ts: Date.now() })

    if (!store.autoRead && !byVoice.current) { /* user turned automatic reading off */ }
    else if (announced !== null) player.append(stepsScript(a, lang), announced, ttsOpts(lang))
    else player.speak(buildScript(a, c, lang), ttsOpts(lang))
  }, [store, ttsOpts, placeName])

  const handleAnalyse = useCallback(async () => {
    if (!store.img64 || busy) return
    haptic([20, 10, 20])
    store.stopSpeaking()
    store.setError('')
    store.setAnaData(null)
    store.setPhase('classifying')
    const lang = store.lang.code

    let c
    try {
      // The same photo always gets the same answer: a repeat scan comes from this phone, instantly and free
      // A one-model answer is asked again (a second opinion may answer now), but if it still comes back
      // one-model, the first answer is shown again so the same photo never flips between results.
      const key = await photoKey(store.img64, store.mode, lang)
      const hit = key && scanCache.get(key)
      c = hit && (hit.verify || !hit.is_target) ? hit : null
      if (!c) {
        const fresh = await apiScan(store.img64, lang, store.mode)
        store.bumpUsage('classify')
        if (!fresh || fresh.error || !fresh.status) throw Object.assign(new Error(fresh?.error || 'scan failed'), { busy: !!fresh?.busy })
        c = hit && !fresh.verify ? hit : fresh
        if (key && c !== hit) scanCache.put(key, c)
      }
    } catch (err) {
      console.error(err)
      // No signal in the field: keep the photo and check it when the phone is back online
      if (!navigator.onLine || err instanceof TypeError) {
        const q = LS.get('scanQueue', [])
        if (!q.some(x => x.img64 === store.img64)) LS.set('scanQueue', [...q, { img64: store.img64, mode: store.mode, ts: Date.now() }].slice(-5))
        setQueued(LS.get('scanQueue', []).length)
        store.setPhase('idle'); store.setImg64(null)
        store.setError(tr('queued_saved'))
        haptic(15)
        return
      }
      store.setPhase('loaded')
      // The AI services were slow or busy: keep the photo and offer Try again or Save for later
      if (err?.busy) { store.setError(tr('err_ai_busy')); setScanBusy(true); haptic([50, 100, 50]); return }
      store.setError(/too many/i.test(err?.message || '') ? tr('err_busy') : tr('err_scan'))
      haptic([50, 100, 50])
      return
    }
    store.setClsData(c)
    haptic(15)

    if (!c.is_target) {
      store.setPhase('result')
      if (c.announce && (store.autoRead || byVoice.current)) player.speak(c.announce, ttsOpts(lang))
      return
    }

    // Say the key finding immediately while the advice is being written
    let announced = null
    if (c.announce && (store.autoRead || byVoice.current)) { player.speak(c.announce, ttsOpts(lang)); announced = player.token }

    try {
      await finish(c, lang, announced)
    } catch (err) {
      console.error(err)
      store.setClsData(null)
      store.setPhase('loaded')
      store.setError(tr('err_advice'))
      haptic([50, 100, 50])
    }
  }, [store, busy, ttsOpts, finish, tr])

  // Photos saved while offline: offered again as soon as there is signal
  const [queued, setQueued] = useState(() => LS.get('scanQueue', []).length)
  const [scanBusy, setScanBusy] = useState(false)
  useEffect(() => { if (!store.error) setScanBusy(false) }, [store.error])
  const saveForLater = useCallback(() => {
    const q = LS.get('scanQueue', [])
    if (store.img64 && !q.some(x => x.img64 === store.img64)) LS.set('scanQueue', [...q, { img64: store.img64, mode: store.mode, ts: Date.now() }].slice(-5))
    setQueued(LS.get('scanQueue', []).length)
    store.setPhase('idle'); store.setImg64(null)
    store.setError(''); haptic(15)
  }, [store])
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])
  const checkQueued = useCallback(() => {
    const [first, ...rest] = LS.get('scanQueue', [])
    if (!first) return
    LS.set('scanQueue', rest); setQueued(rest.length)
    store.stopSpeaking(); store.setError('')
    if (first.mode && first.mode !== store.mode) store.setMode(first.mode)
    store.setClsData(null); store.setAnaData(null)
    store.setImg64(first.img64); store.setPhase('loaded')
    autoScan.current = true
  }, [store])

  // Start scanning as soon as a photo is chosen (camera, upload, drop or paste)
  useEffect(() => {
    if (autoScan.current && store.phase === 'loaded' && store.img64) { autoScan.current = false; handleAnalyse() }
  }, [store.phase, store.img64, handleAnalyse])

  // ── Sample photos: saved results load instantly, so a demo works even when the AI services are busy ──
  const handleSample = useCallback(async (smp) => {
    haptic(10)
    store.stopSpeaking()
    if (smp.mode !== store.mode) store.setMode(smp.mode)
    store.setError(''); store.setHistory([])
    // The photo answers the tap at once; the result comes in the next step, so a slow phone never freezes on both
    store.setImg64(smp.img); store.setClsData(null); store.setAnaData(null); store.setPhase('opening')
    await new Promise(r => { const t = setTimeout(r, 120); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); r() }, 0)) })
    const lang = store.lang.code
    const cls = sampleIn({ ...smp.cls, sample: true, _en: pickLocal(smp.cls), _local: smp.local }, lang)
    const show = (ana) => startTransition(() => { store.setClsData(cls); store.setAnaData(ana); store.setPhase('result') })
    if (cls.mode === 'crop') noteScan(cls, cropKey)
    if (lang === 'en-IN' || !smp.ana) return show(smp.ana)
    // Other languages: the advice is stored in every app language too, so it opens instantly and offline
    const loc = smp.ana_local?.[lang]
    if (loc) {
      const { chemical_note, ...rest } = loc
      // The translated steps line up one to one with the English ones, so the English match decides
      // which steps the remedy cards already cover (word matching is unreliable in Indian scripts)
      const en = (smp.ana.treat || []).slice(0, 3), st = rest.steps || []
      const today_steps = st.length === (smp.ana.steps || []).length ? st.filter((_, i) => !en.some(it => covers(it.name, smp.ana.steps[i]))) : undefined
      return show({ ...smp.ana, ...rest, today_steps, chemical: smp.ana.chemical ? { ...smp.ana.chemical, note: chemical_note || '' } : smp.ana.chemical })
    }
    // No stored copy: rewrite the saved advice in the farmer's language; keep the English if that fails
    store.setClsData(cls); store.setPhase('analysing')
    try {
      const a = await apiAnalyze(smp.mode, cls, lang, placeName)
      store.bumpUsage('chat')
      store.setAnaData(a && !a.error ? a : smp.ana)
    } catch { store.setAnaData(smp.ana) }
    store.setPhase('result')
  }, [store, placeName])

  // ── Food Saver: time + temperature answers → FSSAI verdict → re-advise ──
  const handleFoodAnswer = useCallback(async (when, kept) => {
    const cur = store.clsData
    if (!cur || cur.mode !== 'food') return
    haptic(10)
    const c0 = cur.photoOnly || cur                       // always judge from the photo's own verdict
    if (!when) { store.setClsData({ ...c0, photoOnly: undefined }); return }   // "change answers"
    const v = foodVerdict(c0, when, kept)
    const type = v.safe === 'no' ? 'danger' : v.safe === 'check' ? 'act' : v.route === 'donate' ? 'good' : 'watch'
    const c = { ...c0, safe: v.safe, route: v.route, can_donate: v.donate, status: { ...c0.status, type },
      answers: { when, kept, rule: v.rule }, photoOnly: c0, history: `${HISTORY_EN[when]}, ${HISTORY_EN[kept]}`, rule: RULE_EN[v.rule] }
    store.stopSpeaking()
    store.setClsData(c)
    store.setPhase('analysing')
    try {
      const a = await apiAnalyze(c.mode, c, store.lang.code, placeName)
      store.bumpUsage('chat')
      if (a.error) throw new Error(a.error)
      store.setAnaData(a)
      store.setPhase('result')
      if (store.autoRead) triggerTTS(buildScript(a, c, store.lang.code))
    } catch { store.setPhase('result'); store.setError(tr('err_update')) }
  }, [store, triggerTTS, placeName, tr])

  // ── Low confidence: user picks the right answer → re-advise ────
  const handleConfirm = useCallback(async (label) => {
    const c0 = store.clsData
    if (!c0) return
    haptic(10)
    const c = { ...c0, confidence: 1, alternatives: [],
      ...(c0.mode === 'crop' ? { issue: label, label: `${c0.crop} · ${label}` } : { label, item: label }) }
    store.stopSpeaking()
    store.setClsData(c)
    store.setAnaData(null)
    store.setPhase('analysing')
    try {
      const a = await apiAnalyze(c.mode, c, store.lang.code, placeName)
      store.bumpUsage('chat')
      if (a.error) throw new Error(a.error)
      store.setAnaData(a)
      store.setPhase('result')
      triggerTTS(buildScript(a, c, store.lang.code))
    } catch { store.setPhase('result'); store.setError(tr('err_update')) }
  }, [store, triggerTTS, placeName, tr])

  // ── Language change — rewrite the advice + chat in the new language ──
  // quiet: the farmer spoke another language to Anna; the screen follows without interrupting the talk
  const handleLangChange = useCallback(async (newLang, quiet = false) => {
    if (!quiet) store.stopSpeaking()
    store.setLang(newLang)
    const seq = ++langSeq.current
    if (store.clsData?.sample) store.setClsData(sampleIn(store.clsData, newLang.code))
    if (!(store.clsData?.is_target && store.anaData)) return
    const cls = store.clsData?.sample ? sampleIn(store.clsData, newLang.code) : store.clsData
    if (!quiet) store.setAnaData(null)
    try {
      const a = await apiAnalyze(cls.mode, cls, newLang.code, placeName)
      store.bumpUsage('chat')
      if (seq !== langSeq.current || a.error) return
      store.setAnaData(a)
      if (quiet) return
      triggerTTS(buildScript(a, cls, newLang.code), newLang.code)
      if (store.history.length > 0) {
        const newHistory = await Promise.all(store.history.map(async (msg) => {
          if (msg.role !== 'assistant') return msg
          try {
            const r = await apiChat(cls.mode, cls, newLang.code,
              [{ role: 'user', content: `Translate this to ${newLang.name}, keep the same meaning and tone: "${msg.content}"` }])
            store.bumpUsage('chat')
            return { ...msg, content: r.text || msg.content, next: [] }
          } catch { return msg }
        }))
        if (seq === langSeq.current) store.setHistory(newHistory)
      }
    } catch {}
  }, [store, triggerTTS, placeName])

  // ── Chat send ──────────────────────────────────────────────────
  const handleChatSend = useCallback(async (text, opts) => {
    if (!store.clsData || chatLoading) return
    haptic(8)
    const lang = langOf(text, opts?.lang, store.lang.code)          // answer in the language they just used
    if (lang !== store.lang.code) handleLangChange(LANGUAGES.find(l => l.code === lang), true)
    const userMsg = { role: 'user', content: text }
    const base = opts?.retry ? store.history.slice(0, -2) : store.history
    store.setHistory([...base, userMsg])
    setChatLoading(true)
    try {
      const a = store.anaData || {}
      const prices = store.clsData?.mode !== 'food' ? await Promise.race([priceFacts(store.clsData?.item || store.clsData?.crop || '', placeName), new Promise(r => setTimeout(r, 2500, ''))]) : ''
      const context = [prices, a.summary, ...(Array.isArray(a.steps) ? a.steps : []), a.chemical?.name, a.route_reason].filter(Boolean).join(' ')
      const r = await apiChat(store.clsData.mode, store.clsData, lang,
        [...base, userMsg].filter(m => !m.failed).map(({ role, content }) => ({ role, content })), context, placeName)
      store.bumpUsage('chat')
      if (r.error || !r.text) throw new Error('no text')
      store.setHistory(h => [...h, { role: 'assistant', content: r.text, provider: r.provider, next: r.next || [], uses: r.uses || [], end: !!r.end }])
      if (talkOn()) triggerTTS(r.text, lang)
    } catch {
      store.setHistory(h => [...h, { role: 'assistant', content: tr('err_chat'), provider: null, failed: true, retry: text }])
    } finally { setChatLoading(false) }
  }, [store, triggerTTS, chatLoading, placeName, tr, handleLangChange])

  const handleReadAloud = useCallback(() => {
    if (!store.anaData || !store.clsData) return
    triggerTTS(buildScript(store.anaData, store.clsData, store.lang.code))
  }, [store, triggerTTS])

  // Switching lens starts fresh: a sick leaf must never be offered for "Grade harvest"
  const switchMode = useCallback((m) => {
    if (m === store.mode && !store.clsData && !store.img64) return
    haptic(8)
    store.stopSpeaking()
    store.setMode(m)
    store.setImg64(null); store.setClsData(null); store.setAnaData(null); store.setHistory([]); store.setError('')
    store.setPhase('idle')
  }, [store])

  // Anna, or a tap, brings a part of the app to the front. The talk goes on beside it
  const show = useCallback((what) => {
    if (['camera', 'grade', 'food'].includes(what)) {
      const m = { camera: 'crop', grade: 'produce', food: 'food' }[what]
      if (m !== store.mode) switchMode(m)
      setFront('camera'); return openCamera(true)
    }
    setFront(what || 'anna')
    if (['farm', 'samples'].includes(what)) setTimeout(() => document.getElementById(`sec-${what}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
  }, [store.mode, switchMode, openCamera])
  useEffect(() => { if (!cameraOpen) setFront(f => (f === 'camera' ? 'anna' : f)) }, [cameraOpen])
  useEffect(() => { if (store.phase !== 'idle') setFront('anna') }, [store.phase])

  // The logo on the home page goes back to its start without loading the whole site again
  const goHome = useCallback(() => {
    setFront('anna'); setCameraOpen(false); setPassportOpen(false); store.setSettingsOpen(false)
    if (!busy) store.reset()
    document.querySelectorAll('.app-main, .col-results, .col-capture').forEach(e => e.scrollTo({ top: 0 }))
  }, [store, busy])

  const idle = store.phase === 'idle'
  const pc = !useNarrow(), tabs = pc && idle
  const notTarget = store.clsData?.is_target === false
  const barProps = {
    phase: store.phase, notWaste: notTarget, onTakePhoto: openCamera, onUpload: openUpload,
    onAnalyse: handleAnalyse, onReset: store.reset, mode: store.mode,
    speaking: store.speaking, canListen: !!store.anaData, onListen: handleReadAloud, onStop: store.stopSpeaking,
  }
  const inputProps = {
    type: 'file', accept: 'image/*', style: { display: 'none' },
    onChange: (e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = '' },
  }

  useEffect(() => { document.documentElement.lang = store.lang.code.split('-')[0] }, [store.lang.code])

  return (
    <LangCtx.Provider value={store.lang.code}>
    <div className="app">
      <>
        {showIntro && <Splash key="splash" onDone={() => setShowIntro(false)} />}
      </>

      <Header onHome={goHome} logoReady={!showIntro} lang={store.lang} onLangChange={handleLangChange} onSettingsOpen={() => store.setSettingsOpen(true)} acColor={acColor} />

      <main className={`app-main${['opening', 'classifying', 'analysing', 'result'].includes(store.phase) ? ' has-result' : ''}${notTarget && store.phase === 'result' ? ' is-nt' : ''}`}>
        <section className="col-capture" aria-label="Photo">
          <ModeTabs mode={store.mode} onChange={switchMode} disabled={busy} />
          <ImpactBar impact={store.impact} />
          <CameraZone img64={store.img64} clsData={store.clsData} phase={store.phase} mode={store.mode}
            onFile={handleFile} onPick={openUpload} />
          <div className="desktop-only"><BottomBar {...barProps} /></div>
        </section>

        <section className={`col-results${(store.anaData && store.clsData?.is_target) || (notTarget && store.phase === 'result') || tabs ? ' is-paged' : ''}`} aria-label="Result" aria-live="polite">
          <>
            {store.error && (
              <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} role="alert" className="err">{store.error}
                {scanBusy && store.img64 && (
                  <div className="err-acts">
                    <button className="btn btn-primary btn-sm" onClick={() => { store.setError(''); handleAnalyse() }}>{tr('try_again')}</button>
                    <button className="btn btn-ghost btn-sm" onClick={saveForLater}>{tr('save_later')}</button>
                  </div>
                )}
              </motion.div>
            )}
          </>

          {notTarget && store.phase === 'result' && (
            <NotTargetResult cls={store.clsData} onListen={(t) => player.speak(t, ttsOpts(store.lang.code))} onSwitch={switchMode}
              onPick={handleSample} place={store.place} onPlace={store.setPlace} />
          )}

          <>
            {store.clsData?.is_target && store.clsData.confidence < 0.6 && store.phase === 'result'
              && !(store.clsData.mode === 'crop' && store.clsData.verify && !store.clsData.verify.agree && store.clsData.verify.other) && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <ConfidenceWarning clsData={store.clsData} onConfirm={handleConfirm} />
              </motion.div>
            )}
          </>

          <>
            {(store.phase === 'analysing' || store.phase === 'classifying') && !store.anaData && (
              <motion.div key="skel" initial={{ opacity: 0 }} animate={{ opacity: 1 }}><Skeleton /></motion.div>
            )}
          </>

          <>
            {store.anaData && store.clsData?.is_target && (
              <motion.div key="ana" className="ana-wrap" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
                <ResultCard
                  ana={store.anaData} cls={store.clsData} img64={store.img64}
                  speaking={store.speaking} onReadAloud={handleReadAloud} onStop={store.stopSpeaking}
                  place={store.place} onPlace={store.setPlace} harvest={store.clsData.mode === 'crop' && <HarvestEffect cls={store.clsData} place={store.place} />}
                  sprayLog={store.sprayLog} onLogSpray={store.addSpray}
                  onPassport={() => setPassportOpen(true)} onSwitchMode={switchMode} onFoodAnswer={handleFoodAnswer}
                  onConfirm={handleConfirm} onRetake={openCamera}
                  chat={store.phase === 'result' && (
                    <Talk greet={tr('as_hi3')} history={store.history} loading={chatLoading} starters={store.anaData.follow_ups}
                      lang={store.lang.code} onSend={handleChatSend} onListen={(text) => triggerTTS(text)} auto={byVoice.current} />
                  )}
                />
              </motion.div>
            )}
          </>

          {(idle || store.phase === 'loaded') && !store.anaData && (
            <>
              {idle && queued > 0 && (
                <div className="queue-card card">
                  <CloudOff size={18} />
                  <span><b>{tr('queued_n', { n: queued })}</b><small>{online ? tr('queued_ready') : tr('queued_wait')}</small></span>
                  {online && <button className="btn btn-primary btn-sm" onClick={checkQueued}>{tr('queued_check')}</button>}
                </div>
              )}
              {idle && !pc && <AskAnna mode={store.mode} place={store.place} onPlace={store.setPlace} onLang={store.setLang} away={!['anna', 'weather'].includes(front) && front} onShow={(w) => w !== 'weather' && show(w)} />}
              {idle && store.mode === 'crop' && !pc && <span id="sec-farm" className="sec" />}
              {idle && store.mode === 'crop' && !pc && <FarmBrief place={store.place} sprayLog={store.sprayLog} scanLog={store.scanLog} />}
              {idle && !tabs && store.mode === 'food' && <WasteLog />}
              {tabs && <HomeTabs mode={store.mode} place={store.place} onPlace={store.setPlace} onLang={store.setLang} sprayLog={store.sprayLog} scanLog={store.scanLog} onSample={handleSample} onClearLog={store.clearLog} front={front} onShow={show} />}
              {idle && !tabs && <span id="sec-samples" className="sec" />}
              {idle && !tabs && <Samples mode={store.mode} onPick={handleSample} />}
              {!tabs && store.scanLog.length > 0 && <div className="hide-short"><ScanHistory log={store.scanLog} onClear={store.clearLog} /></div>}
              {!tabs && <HowItWorks mode={store.mode} onMode={switchMode} place={store.place} onPlace={store.setPlace} hasFarm={!!LS.get('farm', null)} />}
            </>
          )}

          <div className="desktop-only"><Footer /></div>
        </section>
      </main>

      <div className="mobile-only"><BottomBar {...barProps} /></div>
      <SpeechNotice />
      {!showIntro && !showWelcome && <InstallCard idle={idle} />}
      <>
        {!showIntro && showWelcome && <Welcome key="welcome" lang={store.lang} onLang={handleLangChange} place={store.place}
          onDone={() => setShowWelcome(false)} onPhoto={openCamera} />}
      </>

      <input ref={captureRef} {...inputProps} capture="environment" />
      <input ref={uploadRef}  {...inputProps} />

      <>
        {cameraOpen && (
          <CameraModal key="cam" auto={autoCam} mode={store.mode} onCapture={handleFile} onClose={() => setCameraOpen(false)} onUploadInstead={openUpload} onNativeCamera={openNativeCamera} />
        )}
      </>

      {['plan', 'planner'].includes(front) && <div className="plan-over"><Suspense fallback={null}><PlanPage embed={front} onClose={(w) => show(w)} /></Suspense></div>}

      <Suspense fallback={null}>
      <>
        {passportOpen && (
          <PassportModal key="pp" cls={store.clsData} sprayLog={store.sprayLog} place={store.place}
            onClose={() => setPassportOpen(false)}
            onIssued={(p) => { store.addPassport(p); store.recordImpact('produce', null, { passport: true }) }} />
        )}
      </>

      {settingsUsed && <SettingsDrawer
        open={store.settingsOpen}
        onClose={() => store.setSettingsOpen(false)}
        voice={store.voice}
        onVoiceChange={(v) => { store.setVoice(v); store.stopSpeaking() }}
        lang={store.lang}
        onLangChange={handleLangChange}
        ttsSpeed={store.ttsSpeed}
        onSpeedChange={store.setSpeed}
        autoRead={store.autoRead} onAutoRead={store.setAutoRead}
        sunlight={store.sunlight} onSunlight={store.setSunlight}
        place={store.place}
        onPlaceChange={store.setPlace}
        sprayLog={store.sprayLog}
        onRemoveSpray={store.removeSpray}
        passports={store.passports}
        usage={store.usage}
      />}
      </Suspense>
    </div>
    </LangCtx.Provider>
  )
}
