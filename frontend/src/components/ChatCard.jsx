import React, { useRef, useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowUp, ArrowRight, MessageCircle, Volume2, RotateCcw, Mic, Square, Sprout, Copy, Check } from 'lucide-react'
import { PROV_LABEL } from '../constants.js'
import Dots from './Dots.jsx'
import { RemedyStrip } from './TreatPanel.jsx'
import { stt as apiStt } from '../api.js'
import { useT } from '../i18n.js'

// Used only if the analysis didn't return its own follow-up questions
const STARTERS = {
  'en-IN': ['Is it safe to eat?', 'How do I stop it spreading?', 'Which scheme can help me?'],
}

const blobToB64 = (blob) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob) })

// Tap-to-talk: record a short clip, transcribe it in the user's language, send it as the question
function useVoice(lang, onText, onError) {
  const [rec, setRec] = useState(null)
  const [busy, setBusy] = useState(false)
  const stop = () => rec?.state === 'recording' && rec.stop()
  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(t => window.MediaRecorder?.isTypeSupported?.(t)) || ''
      const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined)
      const chunks = []
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data)
      mr.onstop = async () => {
        stream.getTracks().forEach(t => t.stop())
        setRec(null)
        const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' })
        if (blob.size < 800) return
        setBusy(true)
        const r = await apiStt(await blobToB64(blob), blob.type, lang).catch(() => null)
        setBusy(false)
        if (r?.text) onText(r.text)
        else onError(navigator.onLine ? 'cant_hear' : 'pl_e_offline')
      }
      mr.start()
      setRec(mr)
      setTimeout(() => mr.state === 'recording' && mr.stop(), 25000)
    } catch { onError('mic_blocked') }
  }
  return { recording: !!rec, busy, toggle: () => (rec ? stop() : start()), supported: !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder) }
}

function Chips({ items, onPick, disabled }) {
  if (!items?.length) return null
  return (
    <div className="chat-chips">
      {items.map((q, i) => (
        <motion.button key={q} className="chat-chip" onClick={() => onPick(q)} disabled={disabled}
          initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }}>{q}</motion.button>
      ))}
    </div>
  )
}

function Bubble({ msg, onListen, onRetry, onExplain, treat, onTreat }) {
  const t = useT()
  const me = msg.role === 'user'
  const [copied, setCopied] = useState(false)
  const copy = () => { navigator.clipboard?.writeText(msg.content).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1400) }).catch(() => {}) }
  return (
    <motion.div layout initial={{ opacity: 0, y: 10, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', damping: 24, stiffness: 300 }}
      className={`chat-msg ${me ? 'me' : 'bot'}`}>
      {!me && <span className="chat-av" aria-hidden><Sprout size={13} /></span>}
      <div className="chat-col">
        <div className={`chat-bubble${msg.failed ? ' failed' : ''}`}>{msg.content}</div>
        {!me && msg.uses?.length > 0 && treat?.length > 0 && (
          <RemedyStrip small items={msg.uses.map(id => treat.find(x => x.id === id)).filter(Boolean)} onOpen={onTreat} />
        )}
        {msg.act && <a className="btn btn-primary btn-sm chat-go" href={msg.act.href}>{msg.act.label} <ArrowRight size={14} /></a>}
        {!me && (
          <div className="chat-meta">
            {msg.failed ? (
              <button onClick={() => onRetry(msg.retry)} className="chat-act"><RotateCcw size={12} /> {t('try_again')}</button>
            ) : (<>
              <button onClick={() => onListen(msg.content)} className="chat-act" aria-label={t('listen')}><Volume2 size={13} /></button>
              <button onClick={copy} className="chat-act" aria-label={t('copy')}>{copied ? <Check size={13} /> : <Copy size={13} />}</button>
              {msg.facts && onExplain && <button onClick={() => onExplain(msg)} className="chat-act"><MessageCircle size={13} /> {t('pl_explain')}</button>}
            </>)}
            {msg.provider && PROV_LABEL[msg.provider] && <span className="chat-prov">{PROV_LABEL[msg.provider]}</span>}
          </div>
        )}
      </div>
    </motion.div>
  )
}

// Follow-up chat about the scanned item. Answers know the steps already shown,
// arrive in the chosen language, are read aloud, and suggest what to ask next.
export default function ChatCard({ history, loading, starters, lang = 'en-IN', onSend, onListen, onExplain, treat, onTreat, title, hint, plain }) {
  const [input, setInput] = useState('')
  const [voiceErr, setVoiceErr] = useState('')
  const endRef = useRef(null)
  const t = useT()

  useEffect(() => {
    if (history.length || loading) endRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [history.length, loading])

  const send = (text, opts) => {
    const q = String(text || '').trim()
    if (!q || loading) return
    setInput('')
    onSend(q, opts)
  }
  const voice = useVoice(lang, (txt) => { setVoiceErr(''); send(txt) }, setVoiceErr)

  const last    = history[history.length - 1]
  const asked   = new Set(history.filter(m => m.role === 'user').map(m => m.content))
  const opening = (starters?.length ? starters : STARTERS[lang] || STARTERS['en-IN']).filter(q => !asked.has(q))
  const chips = history.length === 0
    ? opening
    : (!loading && last?.role === 'assistant' && !last.failed ? (last.next?.length ? last.next : plain ? null : opening) : null)

  return (
    <div className="chat card">
      <div className="chat-head">
        <span className="chat-av big" aria-hidden><Sprout size={15} /></span>
        <span className="chat-title"><b>{title || t('ask_followup')}</b><small>{hint || <><i className="live-dot" /> {t('chat_hint')}</>}</small></span>
      </div>

      {history.length === 0 && !loading && !plain && <p className="chat-empty">{t('chat_empty')}</p>}
      {(history.length > 0 || loading) && (
        <div className="chat-thread">
          <AnimatePresence initial={false}>
            {history.map((m, i) => (
              <Bubble key={i} msg={m} onListen={onListen} onRetry={(q) => send(q, { retry: true })} onExplain={onExplain} treat={treat} onTreat={onTreat} />
            ))}
          </AnimatePresence>
          {loading && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="chat-msg bot">
              <span className="chat-av" aria-hidden><Sprout size={13} /></span>
              <div className="chat-col"><div className="chat-bubble typing"><Dots /></div></div>
            </motion.div>
          )}
        </div>
      )}

      <Chips items={chips} onPick={(q) => send(q)} disabled={loading} />
      <div ref={endRef} />

      {voiceErr && <p className="chat-err">{t(voiceErr)}</p>}
      <form className="chat-composer" onSubmit={(e) => { e.preventDefault(); send(input) }}>
        {voice.supported && (
          <button type="button" className={`mic${voice.recording ? ' rec' : ''}`} onClick={() => { setVoiceErr(''); voice.toggle() }}
            disabled={loading || voice.busy} aria-label={voice.recording ? t('listening') : t('hold_to_speak')} title={voice.recording ? t('listening') : t('hold_to_speak')}>
            {voice.busy ? <Dots color="var(--tx2)" /> : voice.recording ? <Square size={17} /> : <Mic size={19} />}
          </button>
        )}
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          enterKeyHint="send"
          maxLength={300}
          aria-label={title || t('ask_followup')}
          placeholder={voice.recording ? t('listening') : t('ask_placeholder')}
          autoComplete="off"
        />
        <button type="submit" className="send" disabled={!input.trim() || loading} aria-label={t('send')}>
          <ArrowUp size={18} />
        </button>
      </form>
    </div>
  )
}
