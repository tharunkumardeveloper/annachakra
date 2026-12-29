import React, { useEffect, useState, useCallback, useContext } from 'react'
import { CloudSun, MapPin, Wind, Droplets, Thermometer, LocateFixed, CheckCircle2, Hourglass, BellRing, CalendarDays } from 'lucide-react'
import { CALENDAR } from '../calendar.js'
import { weather as apiWeather } from '../api.js'
import Dots from './Dots.jsx'
import { useT, LangCtx } from '../i18n.js'

// Day and hour names in the farmer's language (the browser knows every Indian locale)
const loc = (lang) => (lang === 'od-IN' ? 'or-IN' : lang)
const dayOf = (d, t, lang) => d.toDateString() === new Date().toDateString() ? t('d_today')
  : d.toDateString() === new Date(Date.now() + 864e5).toDateString() ? t('d_tomorrow')
  : d.toLocaleDateString(loc(lang), { weekday: 'long' })
// "7 in the morning", the way it is said, in every language
const hr = (d, t) => { const h = d.getHours(); return t(h >= 4 && h < 12 ? 'hr_m' : h >= 12 && h < 16 ? 'hr_a' : h >= 16 && h < 20 ? 'hr_e' : 'hr_n', { h: h % 12 || 12 }) }
// "tomorrow 6 am – 6 pm" or "today 4 pm – tomorrow 9 am"
export const span = (a, b, t, lang) => {
  const s = new Date(a), e = new Date(b), ds = dayOf(s, t, lang), de = dayOf(e, t, lang)
  return t('hr_span', { a: `${ds} ${hr(s, t)}`, b: ds === de ? hr(e, t) : `${de} ${hr(e, t)}` })
}

const RISK = { low: { color: '#22c55e' }, medium: { color: '#eab308' }, high: { color: '#ef4444' } }

// Ask the browser for a location once; name it with a free reverse-geocoder.
export async function locate() {
  const pos = await new Promise((res, rej) =>
    navigator.geolocation ? navigator.geolocation.getCurrentPosition(res, rej, { timeout: 10000, maximumAge: 6e5 }) : rej(new Error('no geo')))
  const lat = +pos.coords.latitude.toFixed(2), lon = +pos.coords.longitude.toFixed(2)
  let name = ''
  try {
    const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`)
    const j = await r.json()
    name = [j.locality || j.city, j.principalSubdivision].filter(Boolean).join(', ')
  } catch {}
  return { lat, lon, name: name || `${lat}, ${lon}` }
}

function MonthCard() {
  const t = useT()
  const lang = useContext(LangCtx)
  const m = new Date().getMonth() + 1
  return (
    <div className="month-card">
      <div className="panel-h" style={{ marginBottom: 4 }}><CalendarDays size={13} /> {t('this_month')} · {new Date().toLocaleString(loc(lang), { month: 'long' })}</div>
      <ul className="ticks">{CALENDAR[m].map((x, i) => <li key={i} style={{ '--tick': '#22c55e' }}>{t(`cal_${m}${'ab'[i]}`)}</li>)}</ul>
      <p className="src-line">{t('cal_note')}</p>
    </div>
  )
}

// Weather turned into decisions: can I spray now, and how risky is the week for fungus?
export default function WeatherCard({ place, onPlace, compact = false }) {
  const t = useT()
  const lang = useContext(LangCtx)
  const [w, setW] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!place) return
    let live = true
    setErr(''); setW(null)
    apiWeather(place.lat, place.lon).then(d => live && setW(d)).catch(() => live && setErr('wx_err'))
    return () => { live = false }
  }, [place?.lat, place?.lon])

  const ask = useCallback(async () => {
    setBusy(true); setErr('')
    try { onPlace(await locate()) }
    catch { setErr('wx_blocked') }
    finally { setBusy(false) }
  }, [onPlace])

  return (
    <div className={`panel${compact ? ' wx-compact' : ''}`}>
      <div className="panel-h"><CloudSun size={14} /> {t('spray_weather')}
        {place && <span className="panel-h-right"><MapPin size={11} /> {place.name}</span>}
      </div>

      {!place && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <p className="muted">{t('wx_ask')}</p>
          <button className="btn btn-ghost btn-sm" onClick={ask} disabled={busy}>
            {busy ? <Dots color="var(--tx2)" /> : <><LocateFixed size={15} /> {t('use_location')}</>}
          </button>
        </div>
      )}

      {place && !w && !err && <div className="muted" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Dots color="var(--tx3)" /> {t('wx_loading')}</div>}
      {err && <p className="muted" style={{ color: '#fca5a5' }}>{t(err)}</p>}

      {w && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className={`spray ${w.spray.ok_now ? 'ok' : 'wait'}`}>
            <div className="spray-big">{w.spray.ok_now ? <CheckCircle2 size={17} /> : <Hourglass size={17} />}<span>{w.spray.ok_now ? t('spray_ok') : t('spray_wait')}</span></div>
            <div className="spray-sub">
              {w.spray.ok_now ? t('wx_go') : `${t('wx_because')} ${w.spray.reason_id ? t(`wr_${w.spray.reason_id}`) : w.spray.reason}.`}
              {!w.spray.ok_now && w.spray.window && <> {t('next_window')}: <b>{span(w.spray.window.start, w.spray.window.end, t, lang)}</b></>}
              {!w.spray.ok_now && !w.spray.window && <> {t('wx_no_window')}</>}
            </div>
          </div>
          {!compact && (
            <div className="kv3">
              <div><Thermometer size={13} /> {Math.round(w.now.temp)}°C</div>
              <div><Droplets size={13} /> {w.now.humidity}% RH</div>
              <div><Wind size={13} /> {Math.round(w.now.wind)} km/h</div>
            </div>
          )}
          {(w.alerts?.length ? w.alerts.slice(0, compact ? 1 : 3) : [null]).map((a, i) => a ? (
            <div key={a.id} className={`alert-row ${a.level}`}>
              <BellRing size={14} style={{ flex: 'none', marginTop: 1 }} />
              <span><b>{t(`al_${a.id}`)}</b> · {t(`lvl_${a.level}`)} · {t('al_next48')}<small>{t(`alw_${a.basis}`)} {t('al_act')}</small></span>
            </div>
          ) : (
            <div key="none" className="risk-row">
              <span className="dot" style={{ background: RISK[w.fungal_risk.level].color, boxShadow: `0 0 10px ${RISK[w.fungal_risk.level].color}` }} />
              <span><b>{t('al_none')}</b> · {t('wx_humid', { n: w.fungal_risk.wet_hours })} · {t(w.rain_24h_mm < .2 ? 'wx_dry' : w.rain_24h_mm < 10 ? 'wx_little' : 'wx_much')}</span>
            </div>
          ))}
          {!compact && <MonthCard />}
        </div>
      )}
    </div>
  )
}
