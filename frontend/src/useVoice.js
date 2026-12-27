import { useCallback, useEffect, useRef, useState } from 'react'
import { stt as apiStt } from './api.js'

const blobToB64 = (blob) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob) })
const QUIET = 1400        // ms of silence that means "I have finished speaking"
const WAIT = 7000         // ms to wait for the first word

// Listens like a person: starts on a tap, stops by itself when the speaker stops, then returns the words.
// auto: Anna asked something and is waiting for the reply; if nobody speaks it ends quietly and nothing is sent.
export function useVoice({ lang, onText, onError, meter }) {
  const [state, setState] = useState('')      // '' | 'rec' | 'busy'
  const cur = useRef(null), seq = useRef(0), cb = useRef({})
  cb.current = { onText, onError, lang }
  const supported = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder)

  const end = (send) => { const c = cur.current; if (!c) return; c.send = send; if (c.mr.state === 'recording') c.mr.stop() }
  const cancel = useCallback(() => { seq.current++; end(false); setState('') }, [])
  useEffect(() => () => { seq.current++; end(false) }, [])

  const start = useCallback(async (auto = false) => {
    if (cur.current) return
    const my = ++seq.current
    let stream, ctx
    try {
      // Opened inside the tap, or iPhones keep it asleep
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); ctx.resume?.() } catch { ctx = null }
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    } catch { ctx?.close?.(); if (!auto && my === seq.current) cb.current.onError('mic_blocked'); return }
    const hush = () => { stream.getTracks().forEach(t => t.stop()); ctx?.close?.().catch(() => {}) }
    if (my !== seq.current) return hush()
    const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(t => window.MediaRecorder?.isTypeSupported?.(t)) || ''
    const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined)
    const c = cur.current = { mr, send: true }, chunks = []
    let tick, cap
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data)
    mr.onstop = async () => {
      clearInterval(tick); clearTimeout(cap); hush(); cur.current = null
      meter?.current?.style.setProperty('--lv', 0)
      const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' })
      if (my !== seq.current) return
      if (!c.send || blob.size < 800) return setState('')
      setState('busy')
      const r = await apiStt(await blobToB64(blob), blob.type, cb.current.lang).catch(() => null)
      if (my !== seq.current) return
      setState('')
      if (r?.text) cb.current.onText(r.text)
      else cb.current.onError(navigator.onLine ? 'cant_hear' : 'pl_e_offline')
    }
    mr.start(); setState('rec')
    cap = setTimeout(() => end(true), 25000)

    if (ctx) {
      const an = ctx.createAnalyser(); an.fftSize = 1024
      ctx.createMediaStreamSource(stream).connect(an)
      const buf = new Float32Array(an.fftSize), t0 = Date.now()
      let floor = 0.01, run = 0, heard = false, last = 0
      tick = setInterval(() => {
        if (ctx.state !== 'running') { if (auto && Date.now() - t0 > 1500) end(false); return }   // cannot hear silence: the tap still stops it
        an.getFloatTimeDomainData(buf)
        let s = 0; for (const v of buf) s += v * v
        const rms = Math.sqrt(s / buf.length), now = Date.now()
        // The floor follows the background (a pump, wind), so only a voice above it counts
        floor = rms < floor ? Math.max(0.002, rms) : floor + (rms - floor) * 0.01
        const voiced = rms > Math.max(0.008, floor * 2.4)
        run = voiced ? run + 1 : 0
        if (run >= 3) { heard = true; last = now }
        meter?.current?.style.setProperty('--lv', Math.min(1, rms * 9).toFixed(2))
        if (heard && now - last > QUIET) end(true)
        else if (!heard && now - t0 > WAIT) end(!auto)      // after a tap, a very soft voice still gets its chance
      }, 60)
    } else if (auto) end(false)
  }, [meter])

  return { recording: state === 'rec', busy: state === 'busy', supported, start, stop: () => end(true), cancel }
}
