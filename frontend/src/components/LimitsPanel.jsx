import React, { useCallback, useEffect, useState } from 'react'
import { RefreshCw, CheckCircle2, AlertCircle, XCircle, ExternalLink, Zap, Sparkles, Volume2 } from 'lucide-react'
import { quota as fetchQuota } from '../api.js'

const TOKENS_PER_SCAN = 2000   // ≈ prompt + JSON answer for one analysis
const STATUS = {
  active:   { Icon: CheckCircle2, color: '#22c55e', text: 'Working' },
  limited:  { Icon: AlertCircle,  color: '#f59e0b', text: 'Limit reached' },
  inactive: { Icon: XCircle,      color: '#ef4444', text: 'Not working' },
  missing:  { Icon: XCircle,      color: '#64748b', text: 'No key' },
  unknown:  { Icon: AlertCircle,  color: '#64748b', text: 'Unknown' },
}
const n = (v) => (v == null ? '—' : Number(v).toLocaleString('en-IN'))
const dur = (s) => {
  if (s == null) return null
  if (s < 1) return 'under a second'
  if (s < 60) return `${Math.round(s)} s`
  if (s < 3600) return `${Math.round(s / 60)} min`
  return `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`
}

function Pill({ status }) {
  const st = STATUS[status] || STATUS.unknown
  return (
    <span className="lim-pill" style={{ color: st.color, borderColor: `${st.color}55`, background: `${st.color}14` }}>
      <st.Icon size={12} /> {st.text}
    </span>
  )
}

function Meter({ label, remaining, limit, hint }) {
  const pct = limit ? Math.max(0, Math.min(100, (remaining / limit) * 100)) : 0
  const color = pct > 40 ? '#22c55e' : pct > 15 ? '#f59e0b' : '#ef4444'
  return (
    <div className="lim-meter">
      <div className="lim-meter-row">
        <span>{label}</span>
        <b>{n(remaining)} <span style={{ color: 'var(--tx3)', fontWeight: 500 }}>/ {n(limit)} left</span></b>
      </div>
      <div className="lim-bar"><div style={{ width: `${pct}%`, background: color }} /></div>
      {hint && <div className="lim-hint">{hint}</div>}
    </div>
  )
}

function Service({ icon, name, role, data, children }) {
  return (
    <div className="lim-card">
      <div className="lim-head">
        <span className="lim-icon">{icon}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="lim-name">{name} {data?.plan && <span className="lim-plan">{data.plan}</span>}</div>
          <div className="lim-role">{role}</div>
        </div>
        {data && <Pill status={data.status} />}
      </div>
      {data?.error && <div className="lim-err">{data.error}</div>}
      {children}
    </div>
  )
}

const UsageRow = ({ label, today, total }) => (
  <tr><td>{label}</td><td>{n(today)}</td><td>{n(total)}</td></tr>
)

// Settings → Limits: what each AI service does, how much is left, and what this device used.
export default function LimitsPanel({ usage }) {
  const [data, setData]   = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy]   = useState(false)

  const load = useCallback(async (fresh = false) => {
    setBusy(true); setError('')
    try { setData(await fetchQuota(fresh)) }
    catch (e) { setError('Could not check the limits — are you online?') }
    finally { setBusy(false) }
  }, [])
  useEffect(() => { load(false) }, [load])

  const g  = data?.groq
  const gm = g?.models?.[0]
  const scansLeft = gm ? Math.floor((gm.requests.remaining ?? 0) / 2) : null
  const age = data?.checked_at ? Math.max(0, Math.round(Date.now() / 1000 - data.checked_at)) : null

  return (
    <div className="lim">
      <div className="lim-top">
        <div>
          <div className="lim-title">Limits &amp; usage</div>
          <div className="lim-sub">
            {busy ? 'Checking…' : age != null ? `Checked ${age < 5 ? 'just now' : `${age}s ago`}` : ' '}
          </div>
        </div>
        <button className="btn-icon-sm" onClick={() => load(true)} disabled={busy} aria-label="Check again">
          <RefreshCw size={15} className={busy ? 'spin' : ''} />
        </button>
      </div>

      {error && <div className="lim-err">{error}</div>}

      {/* Groq */}
      <Service icon={<Zap size={16} color="#f55036" />} name="Groq" data={g}
        role="Main AI — identifies the item in the photo and writes the steps and chat answers.">
        {g?.models?.map(m => (
          <div key={m.model} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {g.models.length > 1 && <div className="lim-hint">{m.model}</div>}
            <Meter label="Requests today" remaining={m.requests.remaining} limit={m.requests.limit}
              hint={<>Each scan uses 2 requests, each follow-up question 1 — about <b>{n(scansLeft)} scans</b> left today.
                {dur(m.requests.reset_s) && <> Fully refilled in {dur(m.requests.reset_s)}.</>}</>} />
            <Meter label="Tokens this minute" remaining={m.tokens.remaining} limit={m.tokens.limit}
              hint={<>A scan uses about {n(TOKENS_PER_SCAN)} tokens, so up to ~{Math.max(1, Math.floor((m.tokens.limit || 0) / TOKENS_PER_SCAN))} scans a minute.
                {dur(m.tokens.reset_s) && <> Refills in {dur(m.tokens.reset_s)}.</>}</>} />
          </div>
        ))}
      </Service>

      {/* Gemini */}
      <Service icon={<Sparkles size={16} color="#8e75b2" />} name="Gemini" data={data?.gemini}
        role="Backup AI — only used when Groq is busy or down.">
        {data?.gemini?.status !== 'missing' && (
          <div className="lim-hint">
            Remaining quota: Google doesn’t report this through its API.{' '}
            <a href={data?.gemini?.usage_url || 'https://aistudio.google.com/usage'} target="_blank" rel="noreferrer">See usage in AI Studio <ExternalLink size={11} /></a>
          </div>
        )}
      </Service>

      {/* Sarvam */}
      <Service icon={<Volume2 size={16} color="#16c47f" />} name="Sarvam AI" data={data?.sarvam}
        role="Voice — reads results aloud in 11 Indian languages. Charged per character spoken.">
        {data?.sarvam?.keys?.map(k => (
          <div key={k.label} className="lim-key">
            <span>{k.label} key</span>
            <span style={{ color: (STATUS[k.status] || STATUS.unknown).color }}>{k.error || 'Working'}</span>
          </div>
        ))}
        {data?.sarvam?.status !== 'missing' && (
          <div className="lim-hint">
            Credits left: Sarvam shows these only on its dashboard.{' '}
            <a href={data?.sarvam?.usage_url || 'https://dashboard.sarvam.ai'} target="_blank" rel="noreferrer">Open dashboard <ExternalLink size={11} /></a>
            {' '}A full result is about 400–700 characters; replays are cached and free.
          </div>
        )}
      </Service>

      {/* This device */}
      <div className="lim-card">
        <div className="lim-name" style={{ marginBottom: 8 }}>Used from this device</div>
        <table className="lim-table">
          <thead><tr><th></th><th>Today</th><th>All time</th></tr></thead>
          <tbody>
            <UsageRow label="Photos scanned" today={usage?.today?.classifyCalls} total={usage?.total?.classifyCalls} />
            <UsageRow label="AI answers (steps + chat)" today={usage?.today?.chatCalls} total={usage?.total?.chatCalls} />
            <UsageRow label="Voice clips" today={usage?.today?.ttsCalls} total={usage?.total?.ttsCalls} />
            <UsageRow label="Voice characters" today={usage?.today?.totalChars} total={usage?.total?.totalChars} />
          </tbody>
        </table>
        <div className="lim-hint" style={{ marginTop: 8 }}>
          The keys live on the server, so the limits above are shared by everyone using this website.
        </div>
      </div>
    </div>
  )
}
