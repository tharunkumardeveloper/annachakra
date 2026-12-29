import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, ArrowUp, Check, Copy, Keyboard, MessageCircle, Mic, Pause, PhoneOff, Play, RotateCcw, Square, Volume2, VolumeX, X } from 'lucide-react'
import AnnaFace from './AnnaFace.jsx'
import Dots from './Dots.jsx'
import AnnaCard from './AnnaCards.jsx'
import { RemedyStrip } from './TreatPanel.jsx'
import { player } from '../speech.js'
import { useVoice } from '../useVoice.js'
import { say, warmSay, talkOn } from '../forecast.js'
import { LS } from '../useStore.js'
import { useT } from '../i18n.js'

// Used only if the analysis didn't return its own follow-up questions
const STARTERS = { 'en-IN': ['Is it safe to eat?', 'How do I stop it spreading?', 'Which scheme can help me?'] }

export function useNarrow() {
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
  if (!m.lines) return <><p className="tk-p">{m.content}</p>{m.note && <p className="tk-ctx">{m.note}</p>}</>
  const [ctx, head, ...rest] = m.lines
  return <>{ctx && <p className="tk-ctx">{ctx}</p>}<p className="tk-head">{head}</p>{rest.map((x, i) => <p key={i} className="tk-more">{x}</p>)}</>
}

// Her own voice coming back through the microphone is not the farmer talking
const isEcho = (heard, said) => {
  const w = (x) => String(x || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean)
  const a = w(heard), b = new Set(w(said))
  return a.length > 0 && a.filter(x => b.has(x)).length / a.length >= 0.7
}

// Talking with Anna. On phones it opens over the whole screen; on a computer it sits in its card.
// One tap starts a spoken talk that runs by itself: she hears when you stop, answers aloud, and listens again.
// Talk over her and she stops for you. Pause holds everything; it goes on from the same word. Say goodbye, or tap End.
export default function Talk({ history, loading, starters, lang = 'en-IN', onSend, onListen, onExplain, treat, onTreat, greet, plain, onStart, away, onShow, onPick, onAsk, place, onPlace, auto }) {
  const t = useT(), narrow = useNarrow()
  const [open, setOpen] = useState(false)
  const [typing, setTyping] = useState(false)
  const [input, setInput] = useState('')
  const [err, setErr] = useState('')
  const [play, setPlay] = useState(player.state)
  const [held, setHeld] = useState(false)            // paused by the farmer
  const [byVoice, setByVoice] = useState(false)      // a spoken talk is running
  const [copied, setCopied] = useState(-1)
  const [aloud, setAloud] = useState(talkOn)
  const thread = useRef(null), mic = useRef(null), live = useRef({}), misses = useRef(0), echoes = useRef(0), bye = useRef(0), closeSoon = useRef(null)
  const speaking = play.speaking && !play.paused

  const send = (text, opts) => {
    const q = String(text || '').trim()
    if (!q || loading) return
    clearTimeout(bye.current); setHeld(false); setInput(''); setErr(''); player.stop()
    onSend(q, opts)
  }
  const voice = useVoice({
    lang, meter: mic,
    onError: (k) => { setByVoice(false); setErr(k); player.resume(); if (live.current.end) closeSoon.current?.() },             // never leave her words held
    onCut: () => { clearTimeout(bye.current); player.pause() },                   // hold her words until we know somebody really spoke
    onHeard: ({ text, lang: heard, cut, auto }) => {
      const l = live.current
      if (l.end && (!text || isEcho(text, l.said))) { player.resume(); return closeSoon.current?.() }      // a sound during the goodbye: still goodbye
      if (cut && (!text || isEcho(text, l.said))) {                         // a cough, the dog, or her own voice: she goes on
        echoes.current++
        player.resume(); if (echoes.current < 3) l.voice.guard()
        return
      }
      if (text && l.loading) return player.resume()                         // she is still busy with the last question
      if (text) { misses.current = 0; return l.send(text, { lang: heard }) }
      if (auto && misses.current++ < 4) return l.voice.listen(true)
      setErr('cant_hear'); l.voice.hold()
    },
  })
  live.current = { active: !narrow || open || away, loading, typing, voice, byVoice, held, send, said: (m => m && (m.spoken || m.content))([...history].reverse().find(m => m.role === 'assistant')), end: history[history.length - 1]?.end }

  const listen = () => { onStart?.(); clearTimeout(bye.current); player.stop(); setErr(''); setTyping(false); setHeld(false); setByVoice(true); misses.current = echoes.current = 0; voice.listen() }
  const tapMic = () => (voice.recording ? voice.finish() : listen())
  const quiet = () => { setByVoice(false); setHeld(false); voice.hold() }
  const toggleAloud = () => { LS.set('talkVoice', !aloud); setAloud(!aloud); if (aloud) player.stop() }
  // A photo taken by voice: the talk goes on by itself once she has read out the result
  useEffect(() => { if (auto && voice.supported) { setByVoice(true); if (!player.state.speaking) setTimeout(() => !player.state.speaking && live.current.voice.listen(true), 600) } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const toggleHold = () => {
    if (held) { setHeld(false); if (player.state.paused) { player.resume(); voice.guard() } else voice.listen(true) }
    else { setHeld(true); voice.hold(); player.pause() }
  }

  // The turns pass by themselves: while she speaks she can be interrupted, and when she finishes she listens
  useEffect(() => {
    let wait
    const off = player.subscribe(s => {
      setPlay(s)
      clearTimeout(wait)
      const l = live.current
      if (!l.byVoice || !l.active || l.typing) return
      if (s.speaking && !s.paused) { if (s.id !== 'ack' && echoes.current < 3) wait = setTimeout(() => player.state.speaking && !player.state.paused && live.current.voice.guard(), 300) }
      else if (!s.speaking && s.ended) wait = setTimeout(() => {
        const n = live.current
        if (n.active && n.byVoice && !n.held && !n.loading && !n.typing && !n.end && document.visibilityState === 'visible') { n.voice.hold(); n.voice.listen(true) }
      }, 200)
    })
    const away = () => { if (document.visibilityState === 'hidden' && live.current.byVoice) { live.current.voice.hold(); if (player.state.speaking) { player.pause(); setHeld(true) } } }
    document.addEventListener('visibilitychange', away)
    return () => { off(); clearTimeout(wait); document.removeEventListener('visibilitychange', away) }
  }, [])

  // A person who has to look something up says so at once. She does too, instead of a silence, and goes straight on into the answer
  const ack = useRef(0)
  useEffect(() => {
    if (!byVoice) return
    const words = ['sp_ack1', 'sp_ack2', 'sp_ack3'].map(k => t(k))
    if (!loading) return void (talkOn() && words.slice(0, 2).forEach(w => warmSay(w, lang)))
    const id = setTimeout(() => { if (live.current.byVoice && !live.current.held && !player.state.speaking && talkOn()) say(words[ack.current++ % 3], lang, { id: 'ack' }) }, 700)
    return () => clearTimeout(id)
  }, [loading, byVoice, lang]) // eslint-disable-line react-hooks/exhaustive-deps

  // They said goodbye: let her finish, then close
  useEffect(() => {
    if (!history[history.length - 1]?.end || !live.current.active) return
    live.current.voice.hold()
    let t0 = Date.now()
    const look = () => { clearTimeout(bye.current); bye.current = setTimeout(() => (player.state.speaking && Date.now() - t0 < 15000 ? look() : finishTalk()), player.state.speaking ? 400 : 1600) }
    closeSoon.current = () => { t0 = Date.now(); look() }
    look()
    return () => { closeSoon.current = null; clearTimeout(bye.current) }
  }, [history.length]) // eslint-disable-line react-hooks/exhaustive-deps

  // Full screen: the phone's Back button closes the talk, not the app
  const show = () => { if (narrow && !open) { history_push(); setOpen(true) } }
  const hide = useCallback(() => { clearTimeout(bye.current); setByVoice(false); setHeld(false); live.current.voice.hold(); player.stop(); setOpen(false); setTyping(false); setErr('') }, [])
  const close = () => { hide(); if (window.history.state?.talk) window.history.back() }      // End works at once, whatever the browser does
  const finishTalk = () => { if (away) onShow?.('anna'); if (narrow) close(); else { quiet(); player.stop() } }
  useEffect(() => {
    if (!open) return
    const back = () => hide(), key = (e) => e.key === 'Escape' && close()
    window.addEventListener('popstate', back); window.addEventListener('keydown', key)
    return () => { window.removeEventListener('popstate', back); window.removeEventListener('keydown', key) }
  }, [open, hide])
  // The mark stays in the browser's history after a reload or a visit to another page. Left there, the next step back
  // would leave the app, so it is wiped on arrival, and only a talk that is really open steps back.
  const isOpen = useRef(false); isOpen.current = open
  useEffect(() => {
    if (window.history.state?.talk) window.history.replaceState(null, '')
    return () => { if (isOpen.current && window.history.state?.talk) window.history.back() }
  }, [])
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
  }, [history.length, loading, shown, away])

  const asked = new Set(history.filter(m => m.role === 'user').map(m => m.content))
  const opening = (starters?.length ? starters : plain ? [] : STARTERS[lang] || STARTERS['en-IN']).filter(q => !asked.has(q))
  const last = history[history.length - 1]
  const next = loading || last?.role !== 'assistant' || last.failed ? [] : last.next?.length ? last.next : plain ? [] : opening
  const state = held ? 'held' : voice.recording ? 'listening' : voice.busy || loading ? 'thinking' : speaking && shown ? 'speaking' : ''
  const hint = { listening: t('as_lis'), thinking: t('as_think'), held: t('as_paused'), speaking: byVoice && voice.canCut ? t('as_cut') : t('as_tap'), '': t('as_tap') }[state]
  const holdBtn = (byVoice || play.speaking) && !typing
  const pick = (q) => { voice.hold(); send(q); show() }
  const choices = (list) => list.length > 0 && <div className="tk-next">{list.map(q => <button key={q} onClick={() => pick(q)} disabled={loading}>{q}</button>)}</div>
  const copy = (m, i) => navigator.clipboard?.writeText(m.content).then(() => { setCopied(i); setTimeout(() => setCopied(-1), 1400) }).catch(() => {})

  const talk = (
    <>
      <header className="tk-top">
        <AnnaFace size={42} state={state} />
        <span className="tk-who"><b>Anna</b><small>{t('as_ai')}</small></span>
        <button className={`tk-vol${aloud ? ' on' : ''}`} onClick={toggleAloud} aria-pressed={aloud} aria-label={t('auto_read')} title={t('auto_read')}>{aloud ? <Volume2 size={19} /> : <VolumeX size={19} />}</button>
        {(narrow || byVoice || play.speaking) && <button className="tk-end" onClick={finishTalk}><PhoneOff size={17} /> {t('as_end')}</button>}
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
                <div className={`tk-anna${m.failed ? ' failed' : ''}${m.card ? ' has-card' : ''}`}>
                  {m.card && <div className="tk-card-in"><AnnaCard c={m.card} said={m.lang} onShow={onShow} live={end} lang={m.lang || lang} place={place} onPlace={onPlace} onPick={(q, means) => { voice.hold(); player.stop(); onPick(q, means) }} onSay={(x, l) => { if (!talkOn()) return; clearTimeout(bye.current); setHeld(false); voice.hold(); say(x, l) }} onAsk={(k, crop) => { voice.hold(); player.stop(); onAsk(k, crop) }} /></div>}
                  <div className="tk-words"><Said m={m} /></div>
                  {m.uses?.length > 0 && treat?.length > 0 && <RemedyStrip small items={m.uses.map(id => treat.find(x => x.id === id)).filter(Boolean)} onOpen={onTreat} />}
                  {m.act && (onShow ? <button className="btn btn-primary btn-sm tk-go" onClick={() => onShow(m.act.href === '/plan#last' ? 'plan' : 'planner')}>{m.act.label} <ArrowRight size={15} /></button> : <a className="btn btn-primary btn-sm tk-go" href={m.act.href}>{m.act.label} <ArrowRight size={15} /></a>)}
                  {m.card && end && !narrow && choices(m.card.type === 'season' ? next.filter(q => !['se_need_q', 'se_buy_q', 'se_money_q', 'se_show_q'].some(k => t(k) === q)) : m.card.type === 'compare' || (m.card.type === 'pick' && m.card.kind === 'crop') ? [] : m.card.type === 'pick' ? next.slice(-1) : next)}
                  <div className="tk-acts">
                    {m.failed ? <button onClick={() => send(m.retry, { retry: true })}><RotateCcw size={14} /> {t('try_again')}</button> : <>
                      {end && speaking ? <button onClick={() => { voice.hold(); player.stop() }}><Square size={14} /> {t('stop')}</button>
                        : <button onClick={() => { quiet(); onListen(m.spoken || m.content) }}><Volume2 size={15} /> {t('listen')}</button>}
                      {m.facts && onExplain && <button disabled={loading} onClick={() => onExplain(m)}><MessageCircle size={14} /> {t('pl_explain')}</button>}
                      {(m.lines || !plain) && <button onClick={() => copy(m, i)} aria-label={t('copy')}>{copied === i ? <Check size={14} /> : <Copy size={14} />}</button>}
                    </>}
                  </div>
                </div>
              )}
              {end && !m && loading && <p className="tk-wait"><Dots color="var(--tx2)" /></p>}
              {end && (narrow || !m?.card) && choices(m?.card?.type === 'compare' ? [] : m?.card?.type === 'pick' ? next.slice(-1) : next)}
            </section>
          )
        })}
      </div>

      {err && <p className="tk-err" role="alert">{t(err)}</p>}
      {typing || !narrow || !voice.supported ? (
        <form className="tk-type" onSubmit={(e) => { e.preventDefault(); quiet(); send(input) }}>
          {voice.supported && <button ref={narrow ? null : mic} type="button" className={`tk-mic sm ${state}`} onClick={tapMic} disabled={loading || voice.busy} aria-label={t(voice.recording ? 'listening' : 'as_tap')}>{voice.recording ? <Square size={16} /> : <Mic size={20} />}</button>}
          <input value={input} onChange={e => setInput(e.target.value)} autoFocus={narrow && typing} enterKeyHint="send" maxLength={300} autoComplete="off"
            aria-label={t('as_title')} placeholder={byVoice ? hint : t('as_type')} />
          {!narrow && holdBtn && <button type="button" className="tk-send alt" onClick={toggleHold} aria-label={t(held ? 'as_go' : 'as_pause')}>{held ? <Play size={18} /> : <Pause size={18} />}</button>}
          <button type="submit" className="tk-send" disabled={!input.trim() || loading} aria-label={t('send')}><ArrowUp size={20} /></button>
        </form>
      ) : (
        <div className="tk-dock">
          <button className="tk-side" onClick={() => { quiet(); setTyping(true) }} aria-label={t('as_type')}><Keyboard size={21} /></button>
          <span className="tk-mid">
            <button ref={mic} className={`tk-mic ${state}`} onClick={tapMic} disabled={loading || voice.busy} aria-label={t(voice.recording ? 'listening' : 'as_tap')}>
              {state === 'thinking' ? <Dots color="#fff" /> : voice.recording ? <ArrowUp size={30} /> : <Mic size={30} />}
            </button>
            <small>{hint}</small>
          </span>
          <button className={`tk-side${held ? ' on' : ''}${holdBtn ? '' : ' none'}`} onClick={toggleHold} aria-label={t(held ? 'as_go' : 'as_pause')}>{held ? <Play size={22} /> : <Pause size={22} />}</button>
        </div>
      )}
    </>
  )

  // Another part of the app is in front: Anna stays beside it, still talking and listening
  const lastSaid = [...history].reverse().find(m => m.role === 'assistant')
  const dock = away && (open || byVoice || play.speaking || loading || lastSaid?.nav) && createPortal(
    <div className={`anna-dock at-${away}`} role="region" aria-label={t('as_title')}>
      <button className="ad-main" onClick={() => onShow?.('anna')} aria-label={t('sh_back')}><AnnaFace size={46} state={state} /><span><b>{state === 'speaking' || !state ? 'Anna' : hint}</b><small>{lastSaid?.content}</small></span></button>
      {voice.supported && <button ref={mic} className={`tk-mic sm ${state}`} onClick={tapMic} disabled={loading || voice.busy} aria-label={t(voice.recording ? 'listening' : 'as_tap')}>{voice.recording ? <Square size={16} /> : <Mic size={20} />}</button>}
      <button className="ad-x" onClick={finishTalk} aria-label={t('as_end')}><X size={19} /></button>
    </div>, document.body)
  if (!narrow) return <><div className={`talk card${blocks.length ? ' on' : ''}`}>{talk}</div>{dock}</>
  return (
    <>{dock}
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
      {open && !away && createPortal(
        <div className="talk full" role="dialog" aria-modal="true" aria-label={t('as_title')} style={box ? { height: box.height, top: box.top } : undefined}><div className="tk-in">{talk}</div></div>, document.body)}
    </>
  )
}
const history_push = () => window.history.pushState({ talk: 1 }, '')
