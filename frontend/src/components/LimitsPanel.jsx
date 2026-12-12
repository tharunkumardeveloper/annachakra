import React, { useCallback, useEffect, useState } from 'react'
import { RefreshCw, CheckCircle2, AlertCircle, XCircle, ExternalLink, Zap, Sparkles, Volume2 } from 'lucide-react'
import { quota as fetchQuota } from '../api.js'
import { useT } from '../i18n.js'

const TOKENS_PER_SCAN = 2000   // ≈ prompt + JSON answer for one analysis
const STATUS = {
  active:   { Icon: CheckCircle2, color: '#22c55e' },
  limited:  { Icon: AlertCircle,  color: '#f59e0b' },
  inactive: { Icon: XCircle,      color: '#ef4444' },
  missing:  { Icon: XCircle,      color: '#64748b' },
  unknown:  { Icon: AlertCircle,  color: '#64748b' },
}
const n = (v) => (v == null ? '—' : Number(v).toLocaleString('en-IN'))
const dur = (s, t) => {
  if (s == null) return null
  if (s < 1) return t('dur_lt1')
  if (s < 60) return `${Math.round(s)} s`
  if (s < 3600) return `${Math.round(s / 60)} min`
  return `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`
}

function Pill({ status }) {
  const t = useT()
  const st = STATUS[status] || STATUS.unknown
  return (
    <span className="lim-pill" style={{ color: st.color, borderColor: `${st.color}55`, background: `${st.color}14` }}>
      <st.Icon size={12} /> {t(`lim_${STATUS[status] ? status : 'unknown'}`)}
    </span>
  )
}

function Meter({ label, remaining, limit, hint }) {
  const t = useT()
  const pct = limit ? Math.max(0, Math.min(100, (remaining / limit) * 100)) : 0
  const color = pct > 40 ? '#22c55e' : pct > 15 ? '#f59e0b' : '#ef4444'
  return (
    <div className="lim-meter">
      <div className="lim-meter-row">
        <span>{label}</span>
        <b>{n(remaining)} <span style={{ color: 'var(--tx3)', fontWeight: 500 }}>/ {n(limit)} {t('lim_left')}</span></b>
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
  const t = useT()
  const [data, setData]   = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy]   = useState(false)

  const load = useCallback(async (fresh = false) => {
    setBusy(true); setError('')
    try { setData(await fetchQuota(fresh)) }
    catch (e) { setError(t('lim_offline')) }
    finally { setBusy(false) }
  }, [t])
  useEffect(() => { load(false) }, [load])

  const g  = data?.groq
  const gm = g?.models?.[0]
  const scansLeft = gm ? Math.floor((gm.requests.remaining ?? 0) / 2) : null
  const age = data?.checked_at ? Math.max(0, Math.round(Date.now() / 1000 - data.checked_at)) : null

  return (
    <div className="lim">
      <div className="lim-top">
        <div>
          <div className="lim-title">{t('lim_title')}</div>
          <div className="lim-sub">
            {busy ? t('lim_checking') : age != null ? (age < 5 ? t('lim_now') : t('lim_ago', { n: age })) : ' '}
          </div>
        </div>
        <button className="btn-icon-sm" onClick={() => load(true)} disabled={busy} aria-label={t('lim_again')}>
          <RefreshCw size={15} className={busy ? 'spin' : ''} />
        </button>
      </div>

      {error && <div className="lim-err">{error}</div>}

      {/* Groq */}
      <Service icon={<Zap size={16} color="#f55036" />} name="Groq" data={g}
        role={t('lim_groq_role')}>
        {g?.models?.map(m => (
          <div key={m.model} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {g.models.length > 1 && <div className="lim-hint">{m.model}</div>}
            <Meter label={t('lim_req')} remaining={m.requests.remaining} limit={m.requests.limit}
              hint={<>{t('lim_req_h', { n: n(scansLeft) })}
                {dur(m.requests.reset_s, t) && <> {t('lim_full_in', { t: dur(m.requests.reset_s, t) })}</>}</>} />
            <Meter label={t('lim_tok')} remaining={m.tokens.remaining} limit={m.tokens.limit}
              hint={<>{t('lim_tok_h', { n: n(TOKENS_PER_SCAN), m: Math.max(1, Math.floor((m.tokens.limit || 0) / TOKENS_PER_SCAN)) })}
                {dur(m.tokens.reset_s, t) && <> {t('lim_refill_in', { t: dur(m.tokens.reset_s, t) })}</>}</>} />
          </div>
        ))}
      </Service>

      {/* Gemini */}
      <Service icon={<Sparkles size={16} color="#8e75b2" />} name="Gemini" data={data?.gemini}
        role={t('lim_gem_role')}>
        {data?.gemini?.status !== 'missing' && (
          <div className="lim-hint">
            {t('lim_gem_q')}{' '}
            <a href={data?.gemini?.usage_url || 'https://aistudio.google.com/usage'} target="_blank" rel="noreferrer">{t('lim_gem_link')} <ExternalLink size={11} /></a>
          </div>
        )}
      </Service>

      {/* Sarvam */}
      <Service icon={<Volume2 size={16} color="#16c47f" />} name="Sarvam AI" data={data?.sarvam}
        role={t('lim_sarvam_role')}>
        {data?.sarvam?.keys?.map(k => (
          <div key={k.label} className="lim-key">
            <span>{t('lim_key', { label: k.label })}</span>
            <span style={{ color: (STATUS[k.status] || STATUS.unknown).color }}>{k.error || t('lim_active')}</span>
          </div>
        ))}
        {data?.sarvam?.status !== 'missing' && (
          <div className="lim-hint">
            {t('lim_sarvam_c')}{' '}
            <a href={data?.sarvam?.usage_url || 'https://dashboard.sarvam.ai'} target="_blank" rel="noreferrer">{t('lim_dash')} <ExternalLink size={11} /></a>
            {' '}{t('lim_chars_h')}
          </div>
        )}
      </Service>

      {/* This device */}
      <div className="lim-card">
        <div className="lim-name" style={{ marginBottom: 8 }}>{t('lim_device')}</div>
        <table className="lim-table">
          <thead><tr><th></th><th>{t('lim_today')}</th><th>{t('lim_all')}</th></tr></thead>
          <tbody>
            <UsageRow label={t('lim_photos')} today={usage?.today?.classifyCalls} total={usage?.total?.classifyCalls} />
            <UsageRow label={t('lim_answers')} today={usage?.today?.chatCalls} total={usage?.total?.chatCalls} />
            <UsageRow label={t('lim_clips')} today={usage?.today?.ttsCalls} total={usage?.total?.ttsCalls} />
            <UsageRow label={t('lim_chars')} today={usage?.today?.totalChars} total={usage?.total?.totalChars} />
          </tbody>
        </table>
        <div className="lim-hint" style={{ marginTop: 8 }}>
          {t('lim_shared')}
        </div>
      </div>
    </div>
  )
}
