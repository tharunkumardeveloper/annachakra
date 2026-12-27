import React, { useCallback, useEffect, useState } from 'react'
import { RefreshCw, ExternalLink } from 'lucide-react'
import { quota as fetchQuota } from '../api.js'
import { useT } from '../i18n.js'

const COLOR = { active: '#22c55e', limited: '#f59e0b', inactive: '#ef4444', missing: '#64748b', unknown: '#64748b', free: '#22c55e' }
const n = (v) => (v == null ? '—' : Number(v).toLocaleString('en-IN'))

function Svc({ logo, name, role, status, right, link }) {
  const t = useT()
  const c = COLOR[status] || COLOR.unknown
  return (
    <a className="lim-row" href={link} target="_blank" rel="noreferrer">
      <img className="lim-logo" src={logo} alt="" />
      <span className="lim-mid"><b>{name}</b><small>{role}</small></span>
      <span className="lim-right">{right}<span className="lim-dot" style={{ background: c, boxShadow: `0 0 8px ${c}` }} title={t(`lim_${status}`)} /></span>
    </a>
  )
}

// Settings → Limits: one line per service with its logo, what it does here, and whether it is working
export default function LimitsPanel({ usage }) {
  const t = useT()
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const load = useCallback(async (fresh = false) => {
    setBusy(true); setErr('')
    // keep the last good answer: a busy or offline moment shows it instead of an error
    try { const d = await fetchQuota(fresh); setData(d); try { localStorage.setItem('quotaLast', JSON.stringify(d)) } catch {} }
    catch { let last = null; try { last = JSON.parse(localStorage.getItem('quotaLast') || 'null') } catch {}
      if (last) setData(d => d || last); else setErr(t('lim_offline')) }
    finally { setBusy(false) }
  }, [t])
  // A count taken in the last hour is good enough: asking again costs some of the day's photo checks
  useEffect(() => {
    let last = null; try { last = JSON.parse(localStorage.getItem('quotaLast') || 'null') } catch {}
    if (last?.groq?.models?.[0]?.requests?.remaining != null && Date.now() / 1000 - (last.checked_at || 0) < 3600) setData(last); else load(false)
  }, [load])
  const g = data?.groq, gm = g?.models?.[0]
  const keys = g?.keys || []
  const tod = usage?.today || {}
  return (
    <div className="lim">
      <div className="lim-top">
        <span>{busy ? t('lim_checking') : err || t('lim_title')}</span>
        <button className="s-icon-btn" onClick={() => load(true)} disabled={busy} aria-label={t('lim_again')}><RefreshCw size={14} className={busy ? 'spin' : ''} /></button>
      </div>
      <Svc logo="/brand/groq.png" name="Groq" role={t('lim_r_groq')} status={g?.status || 'unknown'} link="https://console.groq.com"
        right={<span className="lim-keys">{keys.map(k => <i key={k.label} style={{ background: COLOR[k.status] || COLOR.unknown }} title={`${k.label}: ${t(`lim_${k.status}`)}`} />)}
          {gm?.requests?.remaining != null && <em>{t('lim_req_left', { n: n(gm.requests.remaining) })}</em>}</span>} />
      <Svc logo="/brand/gemini.png" name="Gemini" role={t('lim_r_gemini')} status={data?.gemini?.status || 'unknown'} link={data?.gemini?.usage_url || 'https://aistudio.google.com/usage'}
        right={<em>{data?.gemini?.model?.replace('gemini-', '') || ''}</em>} />
      <Svc logo="/brand/sarvam.png" name="Sarvam AI" role={t('lim_r_sarvam')} status={data?.sarvam?.status || 'unknown'} link={data?.sarvam?.usage_url || 'https://dashboard.sarvam.ai'}
        right={<em>{(data?.sarvam?.keys || []).filter(k => k.status === 'active').length}/{(data?.sarvam?.keys || []).length || '—'}</em>} />
      <Svc logo="/brand/openmeteo.png" name="Open-Meteo" role={t('lim_r_weather')} status="free" link="https://open-meteo.com" right={<em>{t('lim_free')}</em>} />
      <Svc logo="/brand/datagov.png" name="Agmarknet · data.gov.in" role={t('lim_r_prices')} status="free" link="https://data.gov.in" right={<em>{t('lim_free')}</em>} />
      <div className="lim-today">
        <b>{t('lim_today')}</b> {t('lim_today_line', { s: n(tod.classifyCalls || 0), a: n(tod.chatCalls || 0), v: n(tod.ttsCalls || 0) })}
      </div>
      <p className="s-foot">{t('lim_shared_s')} <a href="https://console.groq.com/settings/limits" target="_blank" rel="noreferrer">{t('lim_dash')} <ExternalLink size={10} /></a></p>
    </div>
  )
}
