import React, { useRef, useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Send, Volume2, RotateCcw, MessageCircle, Mic, Square } from 'lucide-react'
import { PROV_LABEL } from '../constants.js'
import Dots from './Dots.jsx'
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
        else onError(r?.error || 'Could not hear that — try again or type.')
      }
      mr.start()
      setRec(mr)
      setTimeout(() => mr.state === 'recording' && mr.stop(), 25000)
    } catch { onError('Microphone blocked — allow mic access, or type your question.') }
  }
  return { recording: !!rec, busy, toggle: () => (rec ? stop() : start()), supported: !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder) }
}

function Chips({ items, onPick, disabled }) {
  if (!items?.length) return null
  return (
    <div className="chat-chips">
      {items.map(q => (
        <button key={q} className="chat-chip" onClick={() => onPick(q)} disabled={disabled}>{q}</button>
      ))}
    </div>
  )
}

function Bubble({ msg, onListen, onRetry }) {
  const me = msg.role === 'user'
  return (
    <motion.div initial={{ opacity: 0, y: 8, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }}
      className={`chat-msg ${me ? 'me' : 'bot'}`}>
      <div className={`chat-bubble${msg.failed ? ' failed' : ''}`}>{msg.content}</div>
      {!me && (
        <div className="chat-meta">
          {msg.failed ? (
            <button onClick={() => onRetry(msg.retry)} className="chat-act"><RotateCcw size={12} /> Try again</button>
          ) : (
            <button onClick={() => onListen(msg.content)} className="chat-act"><Volume2 size={12} /> Listen</button>
          )}
          {msg.provider && PROV_LABEL[msg.provider] && <span className="chat-prov">{PROV_LABEL[msg.provider]}</span>}
        </div>
      )}
    </motion.div>
  )
}

// Follow-up chat about the scanned item. Answers know the steps already shown,
// arrive in the chosen language, are read aloud, and suggest what to ask next.
export default function ChatCard({ history, loading, starters, lang = 'en-IN', onSend, onListen }) {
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
    : (!loading && last?.role === 'assistant' && !last.failed ? (last.next?.length ? last.next : opening) : null)

  return (
    <div className="chat card">
      <div className="chat-head">
        <MessageCircle size={14} color="var(--ac)" />
        <span>{t('ask_followup')}</span>
        <span className="chat-head-hint">answers in your language</span>
      </div>

      {(history.length > 0 || loading) && (
        <div className="chat-thread">
          <AnimatePresence initial={false}>
            {history.map((m, i) => (
              <Bubble key={i} msg={m} onListen={onListen} onRetry={(q) => send(q, { retry: true })} />
            ))}
          </AnimatePresence>
          {loading && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="chat-msg bot">
              <div className="chat-bubble"><Dots /></div>
            </motion.div>
          )}
        </div>
      )}

      <Chips items={chips} onPick={(q) => send(q)} disabled={loading} />
      <div ref={endRef} />

      {voiceErr && <p className="muted" style={{ color: '#fca5a5', padding: '0 14px' }}>{voiceErr}</p>}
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
          aria-label="Ask a follow-up question"
          placeholder={voice.recording ? t('listening') : t('ask_placeholder')}
          autoComplete="off"
        />
        <button type="submit" disabled={!input.trim() || loading} aria-label="Send">
          <Send size={17} />
        </button>
      </form>
    </div>
  )
}
