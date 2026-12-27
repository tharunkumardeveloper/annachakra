import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, ArrowUp, Check, Copy, Keyboard, MessageCircle, Mic, RotateCcw, Square, Volume2, X } from 'lucide-react'
import AnnaFace from './AnnaFace.jsx'
import Dots from './Dots.jsx'
import { RemedyStrip } from './TreatPanel.jsx'
import { player } from '../speech.js'
import { useVoice } from '../useVoice.js'
import { useT } from '../i18n.js'

// Used only if the analysis didn't return its own follow-up questions
const STARTERS = { 'en-IN': ['Is it safe to eat?', 'How do I stop it spreading?', 'Which scheme can help me?'] }

function useNarrow() {
  const q = '(max-width: 959px)'
  const [n, setN] = useState(() => window.matchMedia(q).matches)
  useEffect(() => { const m = window.matchMedia(q), on = () => setN(m.matches); m.addEventListener('change', on); return () => m.removeEventListener('change', on) }, [])
  return n
}

// Each question with its answer is one block, so a new answer always opens at its first line
function blocksOf(history) {
  const out = []
  for (const m of history) {
    if (m.role === 'user') out.push({ q: m })
    else if (out.length && !out[out.length - 1].a) out[out.length - 1].a = m
    else out.push({ a: m })
  }
  return out
}

// What Anna says. lines: [where and when, the answer, the details…]; a plain reply is one paragraph.
function Said({ m }) {
  if (!m.lines) return <p className="tk-p">{m.content}</p>
  const [ctx, head, ...rest] = m.lines
  return <>{ctx && <p className="tk-ctx">{ctx}</p>}<p className="tk-head">{head}</p>{rest.map((x, i) => <p key={i} className="tk-more">{x}</p>)}</>
}

// Talking with Anna. On phones it opens over the whole screen; on a computer it sits in its card.
// Speak: she stops listening when you stop, answers aloud, then listens again.
export default function Talk({ history, loading, starters, lang = 'en-IN', onSend, onListen, onExplain, treat, onTreat, greet, plain }) {
  const t = useT(), narrow = useNarrow()
  const [open, setOpen] = useState(false)
  const [typing, setTyping] = useState(false)
  const [input, setInput] = useState('')
  const [err, setErr] = useState('')
  const [speaking, setSpeaking] = useState(player.state.speaking)
  const [copied, setCopied] = useState(-1)
  const thread = useRef(null), mic = useRef(null), byVoice = useRef(false), live = useRef({})

  const send = (text, opts) => {
    const q = String(text || '').trim()
    if (!q || loading) return
    setInput(''); setErr(''); player.stop()
    onSend(q, opts)
  }
  const voice = useVoice({ lang, meter: mic, onError: (k) => { byVoice.current = false; setErr(k) }, onText: (x) => { byVoice.current = true; send(x) } })
  live.current = { active: !narrow || open, loading, typing, voice }

  const listen = () => { player.stop(); setErr(''); setTyping(false); voice.start() }
  const tapMic = () => (voice.recording ? voice.stop() : listen())

  // A spoken conversation continues by itself: when Anna finishes, she listens for the reply
  useEffect(() => {
    let wait
    const off = player.subscribe(s => {
      setSpeaking(s.speaking)
      clearTimeout(wait)
      if (!s.speaking && s.ended && byVoice.current) wait = setTimeout(() => {
        const l = live.current
        if (l.active && !l.loading && !l.typing && document.visibilityState === 'visible') l.voice.start(true)
      }, 250)
    })
    return () => { off(); clearTimeout(wait) }
  }, [])

  // Full screen: the phone's Back button closes the talk, not the app
  const show = () => { if (narrow && !open) { history_push(); setOpen(true) } }
  const hide = useCallback(() => { byVoice.current = false; live.current.voice.cancel(); player.stop(); setOpen(false); setTyping(false); setErr('') }, [])
  const close = () => { if (window.history.state?.talk) window.history.back(); else hide() }
  useEffect(() => {
    if (!open) return
    const back = () => hide(), key = (e) => e.key === 'Escape' && close()
    window.addEventListener('popstate', back); window.addEventListener('keydown', key)
    return () => { window.removeEventListener('popstate', back); window.removeEventListener('keydown', key) }
  }, [open, hide])
  useEffect(() => () => { if (window.history.state?.talk) window.history.back() }, [])
  useEffect(() => { if (open && !narrow) close() }, [narrow])      // eslint-disable-line react-hooks/exhaustive-deps

  // The keyboard covers part of the screen: use only the part that is still visible
  const [box, setBox] = useState(null)
  useEffect(() => {
    const v = window.visualViewport
    if (!open || !v) return
    const f = () => setBox({ height: v.height, top: v.offsetTop })
    f(); v.addEventListener('resize', f); v.addEventListener('scroll', f)
    return () => { v.removeEventListener('resize', f); v.removeEventListener('scroll', f); setBox(null) }
  }, [open])

  const blocks = useMemo(() => blocksOf(history), [history])
  const shown = !narrow || open
  // The last block is as tall as the view, so it can always be scrolled to its first line
  useLayoutEffect(() => {
    const el = thread.current
    if (!el || !shown) return
    let first = true
    const fit = () => {
      el.style.setProperty('--th', `${el.clientHeight - 24}px`)
      const last = el.querySelector('.tk-block:last-of-type')
      if (last) el.scrollTo({ top: last.offsetTop - 12, behavior: first || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      first = false
    }
    fit()
    const ro = new ResizeObserver(fit); ro.observe(el)
    return () => ro.disconnect()
  }, [history.length, loading, shown])

  const asked = new Set(history.filter(m => m.role === 'user').map(m => m.content))
  const opening = (starters?.length ? starters : plain ? [] : STARTERS[lang] || STARTERS['en-IN']).filter(q => !asked.has(q))
  const last = history[history.length - 1]
  const next = loading || last?.role !== 'assistant' || last.failed ? [] : last.next?.length ? last.next : plain ? [] : opening
  const state = voice.recording ? 'listening' : voice.busy || loading ? 'thinking' : speaking && shown ? 'speaking' : ''
  const status = { listening: t('as_lis'), thinking: t('as_think'), speaking: t('as_ai'), '': t('as_ai') }[state]
  const pick = (q) => { byVoice.current = false; voice.cancel(); send(q); show() }
  const choices = (list) => list.length > 0 && <div className="tk-next">{list.map(q => <button key={q} onClick={() => pick(q)} disabled={loading}>{q}</button>)}</div>
  const copy = (m, i) => navigator.clipboard?.writeText(m.content).then(() => { setCopied(i); setTimeout(() => setCopied(-1), 1400) }).catch(() => {})

  const talk = (
    <>
      <header className="tk-top">
        <AnnaFace size={42} state={state} />
        <span className="tk-who"><b>Anna</b><small>{status}</small></span>
        {narrow && <button className="tk-x" onClick={close} aria-label={t('close')}><X size={20} /></button>}
      </header>

      <div className="tk-thread" ref={thread} aria-live="polite">
        {!blocks.length && !loading && (
          <div className="tk-hello">
            <AnnaFace size={96} state={state} />
            <p className="tk-head">{t('as_hi')}</p>
            <p className="tk-more">{greet || t('as_hi2')}</p>
            {choices(opening)}
          </div>
        )}
        {blocks.map((b, i) => {
          const end = i === blocks.length - 1, m = b.a
          return (
            <section key={i} className={`tk-block${end ? '' : ' old'}`}>
              {b.q && <p className="tk-me">{b.q.content}</p>}
              {m && (
                <div className={`tk-anna${m.failed ? ' failed' : ''}`}>
                  <Said m={m} />
                  {m.uses?.length > 0 && treat?.length > 0 && <RemedyStrip small items={m.uses.map(id => treat.find(x => x.id === id)).filter(Boolean)} onOpen={onTreat} />}
                  {m.act && <a className="btn btn-primary btn-sm tk-go" href={m.act.href}>{m.act.label} <ArrowRight size={15} /></a>}
                  <div className="tk-acts">
                    {m.failed ? <button onClick={() => send(m.retry, { retry: true })}><RotateCcw size={14} /> {t('try_again')}</button> : <>
                      {end && speaking ? <button onClick={() => { byVoice.current = false; player.stop() }}><Square size={14} /> {t('stop')}</button>
                        : <button onClick={() => { byVoice.current = false; voice.cancel(); onListen(m.content) }}><Volume2 size={15} /> {t('listen')}</button>}
                      {m.facts && onExplain && <button disabled={loading} onClick={() => onExplain(m)}><MessageCircle size={14} /> {t('pl_explain')}</button>}
                      {(m.lines || !plain) && <button onClick={() => copy(m, i)} aria-label={t('copy')}>{copied === i ? <Check size={14} /> : <Copy size={14} />}</button>}
                    </>}
                  </div>
                </div>
              )}
              {end && !m && loading && <p className="tk-wait"><Dots color="var(--tx2)" /></p>}
              {end && choices(next)}
            </section>
          )
        })}
      </div>

      {err && <p className="tk-err" role="alert">{t(err)}</p>}
      {typing || !narrow || !voice.supported ? (
        <form className="tk-type" onSubmit={(e) => { e.preventDefault(); byVoice.current = false; send(input) }}>
          {voice.supported && <button ref={narrow ? null : mic} type="button" className={`tk-mic sm ${state}`} onClick={tapMic} disabled={loading || voice.busy} aria-label={t(voice.recording ? 'listening' : 'as_tap')}>{voice.recording ? <Square size={16} /> : <Mic size={20} />}</button>}
          <input value={input} onChange={e => setInput(e.target.value)} autoFocus={narrow && typing} enterKeyHint="send" maxLength={300} autoComplete="off"
            aria-label={t('as_title')} placeholder={voice.recording ? t('as_lis') : t('as_type')} />
          <button type="submit" className="tk-send" disabled={!input.trim() || loading} aria-label={t('send')}><ArrowUp size={20} /></button>
        </form>
      ) : (
        <div className="tk-dock">
          <button className="tk-side" onClick={() => { byVoice.current = false; voice.cancel(); setTyping(true) }} aria-label={t('as_type')}><Keyboard size={21} /></button>
          <span className="tk-mid">
            <button ref={mic} className={`tk-mic ${state}`} onClick={tapMic} disabled={loading || voice.busy} aria-label={t(voice.recording ? 'listening' : 'as_tap')}>
              {state === 'thinking' ? <Dots color="#fff" /> : voice.recording ? <Square size={24} /> : <Mic size={30} />}
            </button>
            <small>{voice.recording ? t('as_lis') : state === 'thinking' ? t('as_think') : t('as_tap')}</small>
          </span>
          <span className="tk-side none" />
        </div>
      )}
    </>
  )

  if (!narrow) return <div className={`talk card${blocks.length ? ' on' : ''}`}>{talk}</div>
  return (
    <>
      <div className="tk-card card">
        <button className="tk-hi" onClick={() => { show(); if (!history.length && !voice.supported) setTyping(true) }}>
          <AnnaFace size={54} />
          <span><b>{t('as_hi')}</b><small>{greet || t('as_hi2')}</small></span>
        </button>
        <div className="tk-start">
          <button className="btn btn-primary" onClick={() => { show(); if (voice.supported) listen(); else setTyping(true) }}><Mic size={20} /> {t('as_talk')}</button>
          <button className="btn btn-ghost btn-icon" onClick={() => { show(); setTyping(true) }} aria-label={t('as_type')}><Keyboard size={20} /></button>
        </div>
        {history.length > 0 ? <button className="tk-resume" onClick={show}><MessageCircle size={16} /> <span>{t('as_on')}</span> <ArrowRight size={16} /></button>
          : opening.length > 0 && <div className="tk-quick">{opening.map(q => <button key={q} onClick={() => pick(q)}>{q}</button>)}</div>}
      </div>
      {open && createPortal(
        <div className="talk full" role="dialog" aria-modal="true" aria-label={t('as_title')} style={box ? { height: box.height, top: box.top } : undefined}><div className="tk-in">{talk}</div></div>, document.body)}
    </>
  )
}
const history_push = () => window.history.pushState({ talk: 1 }, '')
