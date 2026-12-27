import { useCallback, useEffect, useRef, useState } from 'react'
import { stt as apiStt } from './api.js'
import { player } from './speech.js'

const blobToB64 = (blob) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob) })
const TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']
const worked = (r) => typeof r?.text === 'string'      // '' means it listened and heard no words; no text at all means the service failed
const WAIT = 7000         // ms to wait for the first word
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

// The ears of a spoken conversation. One microphone stays open for the whole talk:
//   listen(auto)  hears one turn and stops by itself when the speaker stops
//   guard()       while Anna speaks: if the farmer starts talking, onCut fires and that turn is heard from its first word
//   hold()        lets go of the microphone
// onHeard({ text, lang, cut, auto }): the words and their language; text is '' when nothing was understood.
export function useVoice({ lang, onHeard, onError, onCut, meter }) {
  const [state, setState] = useState('')      // '' | 'rec' | 'busy'
  const cb = useRef({}), S = useRef({ seq: 0, mode: '', recs: [] })
  cb.current = { onHeard, onError, onCut, lang }
  const supported = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder)

  const record = () => {
    const type = TYPES.find(t => window.MediaRecorder?.isTypeSupported?.(t)) || ''
    const mr = new MediaRecorder(S.current.stream, type ? { mimeType: type } : undefined), r = { mr, at: Date.now(), chunks: [], done: null }
    mr.ondataavailable = (e) => e.data.size && r.chunks.push(e.data)
    mr.onstop = () => r.done?.(new Blob(r.chunks, { type: mr.mimeType || 'audio/webm' }))
    mr.start(); return r
  }
  const end = (r) => { r.done = null; try { if (r.mr.state !== 'inactive') r.mr.stop() } catch { /* already gone */ } }
  const drop = () => { S.current.recs.forEach(end); S.current.recs = [] }

  const hold = useCallback(() => {
    const s = S.current
    if (s.duck) { s.duck = false; player.duck(false) }
    s.seq++; s.mode = ''; drop(); clearInterval(s.tick); s.tick = 0
    s.stream?.getTracks().forEach(t => t.stop()); s.ctx?.close?.().catch(() => {})
    s.stream = s.ctx = s.an = null
    meter?.current?.style.setProperty('--lv', 0); setState('')
  }, [meter])
  useEffect(() => () => hold(), [hold])

  // They seem to have finished: have the words written down now, while we make sure. If they go on, this is thrown away.
  const peek = (s, r) => {
    if (s.peeks >= 4 || !/webm|ogg/.test(r.mr.mimeType || '')) return
    s.peeks++
    const p = s.early = { text: null, out: null }
    p.out = (async () => {
      const got = new Promise(res => { r.mr.addEventListener('dataavailable', () => res(), { once: true }); setTimeout(res, 300) })
      r.mr.requestData(); await got
      const blob = new Blob(r.chunks, { type: r.mr.mimeType })
      if (blob.size < 800) return null
      const out = await apiStt(await blobToB64(blob), blob.type, cb.current.lang).catch(() => null)
      if (worked(out)) p.text = out.text
      return out
    })().catch(() => null)
  }

  // The turn is over: send what was recorded and hand back the words
  const finish = useCallback(async () => {
    const s = S.current, r = s.recs[0]
    if (s.mode !== 'listen' || !r) return
    const my = ++s.seq, { cut, auto, early } = s
    s.mode = ''; s.recs = []; setState('busy'); meter?.current?.style.setProperty('--lv', 0)
    // A call or an unplugged headset ends the recorder by itself, and then it never reports back: use what we have
    const quick = early && await early.out                                     // written down already: do not wait for the recorder
    const known = worked(quick) && !!quick.text
    const blob = known ? (r.mr.state !== 'inactive' && r.mr.stop(), { size: 0 }) : await new Promise(res => {
      const have = () => res(new Blob(r.chunks, { type: r.mr.mimeType || 'audio/webm' }))
      r.done = res; setTimeout(have, 1500)
      try { if (r.mr.state === 'inactive') have(); else r.mr.stop() } catch { have() }
    })
    if (IOS && s.stream) { s.stream.getTracks().forEach(t => t.stop()); s.stream = null }      // an open microphone makes iPhones play quietly
    let out = { text: '' }
    if (known) out = quick
    else if (blob.size >= 800) {
      const b64 = await blobToB64(blob), t0 = Date.now(), ask = () => apiStt(b64, blob.type, cb.current.lang).catch(() => null)
      out = await ask()
      if (my === s.seq && !worked(out) && navigator.onLine && Date.now() - t0 < 4000) out = await ask()      // a short hiccup: the same words once more
    }
    if (my !== s.seq) return
    setState('')
    if (!worked(out)) { hold(); return cb.current.onError(navigator.onLine ? 'voice_off' : 'pl_e_offline') }      // our side failed: never blame the speaker
    cb.current.onHeard({ text: out.text, lang: out.lang, cut, auto })
  }, [meter, hold])

  const tick = () => {
    const s = S.current, now = Date.now()
    if (!s.an || !s.mode) return
    if (s.mode === 'guard' && now - s.recs[s.recs.length - 1].at > 1200) {      // two overlapping recordings: the first word is never lost
      s.recs.push(record())
      if (s.recs.length > 2) { end(s.recs.shift()) }
    }
    if (s.ctx.state !== 'running') { if (s.mode === 'listen' && s.auto && now - s.t0 > 1500) hold(); else if (s.mode === 'listen' && now - s.t0 > 12000) finish(); return }   // cannot hear silence: a tap still ends the turn
    s.an.getFloatTimeDomainData(s.buf)
    let sum = 0; for (const v of s.buf) sum += v * v
    const rms = Math.sqrt(sum / s.buf.length)
    // The floor follows the background (a pump, wind), so only a voice above it counts
    // It hardly rises while somebody talks, and a voice may get softer towards the end: long sentences are heard to their last word
    const on = s.mode === 'listen' && s.heard
    let limit = Math.max(on ? 0.007 : 0.008, s.floor * (on ? 2 : 2.4))
    if (s.mode === 'guard') {
      s.outs = [...(s.outs || []).slice(-5), player.level()]                    // her echo arrives a moment later
      const loud = Math.max(...s.outs)
      if (loud > 0.02) {                                                        // how much of her own voice this phone hears
        const now_ = rms / loud, learning = ++s.learn < 10
        if (learning || !s.duck) s.echo = Math.max((s.echo || 0) * 0.985, learning ? now_ : Math.min(now_, (s.echo || 0) * 1.1))
        if (learning) { s.floor = Math.min(s.floor, rms); return }
      }
      limit = Math.max(0.025, s.floor * 3.5, (s.echo || 0) * loud * 1.8)
    }
    const voiced = rms > limit
    s.floor = rms < s.floor ? Math.max(0.002, rms) : s.floor + (rms - s.floor) * (s.mode === 'guard' ? 0.03 : voiced ? 0.004 : 0.01)
    s.run = voiced ? s.run + 1 : Math.max(0, s.run - 2)
    if (s.mode === 'guard') {
      // Somebody may be talking: she lowers her voice. If it goes on, it is their turn; a cough, a door or her own echo does not cut her off
      s.cuts = [...s.cuts.slice(-13), voiced]
      const n = s.cuts.slice(-10).filter(Boolean).length
      if (n >= 5 && !s.duck) { s.duck = true; player.duck(true) }
      else if (n < 2 && s.duck) { s.duck = false; player.duck(false) }
      if (s.cuts.filter(Boolean).length < 9) return
      s.duck = false
      const [first, ...rest] = s.recs                                          // half a second of voice over Anna's ("okay, bye" has gaps)
      rest.forEach(end); s.recs = [first]
      Object.assign(s, { mode: 'listen', heard: true, talked: 360, last: now, t0: now, cut: true, auto: true, early: null, peeks: 0 }); setState('rec'); cb.current.onCut?.(); player.duck(false)
      return
    }
    meter?.current?.style.setProperty('--lv', Math.min(1, rms * 9).toFixed(2))
    if (voiced) { s.talked += 60; s.early = null }                            // more words came: what was written down is not all
    if (s.run >= 3) { s.heard = true; s.last = now }
    else if (s.heard && !s.early && now - s.last > 500) peek(s, s.recs[0])
    // People breathe and think in the middle of a sentence. After a few words, or none understood yet, they get longer still.
    const said = s.early?.text ? s.early.text.trim().split(/\s+/).length : 0
    if ((s.heard && now - s.last > (said >= 4 ? 1150 : said ? 1500 : 1900)) || now - s.t0 > 25000) finish()
    else if (!s.heard && now - s.t0 > WAIT) {      // silence is never sent: the speech service makes up words for it
      if (!s.auto && s.talked >= 180) return finish()
      const tapped = !s.auto
      hold(); if (tapped) cb.current.onError('cant_hear')
    }
  }

  const open = async (auto) => {
    const s = S.current, my = s.seq
    if (s.stream?.getTracks().some(t => t.readyState === 'live')) return true
    clearInterval(s.tick); s.stream = null                                   // the last microphone was taken away: open a new one
    let ctx = null
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); ctx.resume?.() } catch {}      // opened inside the tap, or iPhones keep it asleep
    let stream
    try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record' } catch { /* not this browser */ }
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }) }
    catch { ctx?.close?.(); if (!auto && my === s.seq) cb.current.onError('mic_blocked'); return false }
    if (my !== s.seq) { stream.getTracks().forEach(t => t.stop()); ctx?.close?.().catch(() => {}); return false }
    s.ctx?.close?.().catch(() => {})
    Object.assign(s, { stream, ctx, floor: 0.01 })
    if (ctx) { s.an = ctx.createAnalyser(); s.an.fftSize = 2048; s.buf = new Float32Array(2048); ctx.createMediaStreamSource(stream).connect(s.an) }
    clearInterval(s.tick); s.tick = setInterval(() => { try { tick() } catch (e) { console.error(e); hold() } }, 60)
    stream.getTracks().forEach(t => { t.onended = () => { if (S.current.stream !== stream) return; if (S.current.mode === 'listen') finish(); else hold() } })
    return true
  }

  const listen = useCallback(async (auto = false) => {
    const s = S.current
    if (s.mode === 'listen') return
    const my = ++s.seq
    s.mode = ''; drop()
    if (!(await open(auto)) || my !== s.seq) return
    try { s.recs = [record()] } catch { hold(); return cb.current.onError('mic_blocked') }
    Object.assign(s, { mode: 'listen', heard: false, talked: 0, run: 0, last: 0, t0: Date.now(), cut: false, auto, early: null, peeks: 0 }); setState('rec')
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const guard = useCallback(async () => {
    const s = S.current
    if (IOS || s.mode) return
    const my = ++s.seq
    if (!(await open(true)) || my !== s.seq || !s.an) return
    try { s.recs = [record()] } catch { return hold() }
    Object.assign(s, { mode: 'guard', run: 0, cuts: [], outs: [], learn: 0, duck: false })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return { recording: state === 'rec', busy: state === 'busy', supported, listen, guard, finish, hold, canCut: !IOS }
}
