import React, { useEffect, useState, useCallback } from 'react'
import { CloudSun, MapPin, Wind, Droplets, Thermometer, LocateFixed, CheckCircle2, Hourglass, BellRing, CalendarDays } from 'lucide-react'
import { CALENDAR } from '../calendar.js'
import { weather as apiWeather } from '../api.js'
import Dots from './Dots.jsx'
import { useT } from '../i18n.js'

const dayOf = (d) => d.toDateString() === new Date().toDateString() ? 'today'
  : d.toDateString() === new Date(Date.now() + 864e5).toDateString() ? 'tomorrow'
  : d.toLocaleDateString('en-IN', { weekday: 'long' })
const hr = (d) => d.toLocaleTimeString('en-IN', { hour: 'numeric', hour12: true }).replace(' ', '\u00a0')
// "tomorrow 6 am – 6 pm" or "today 4 pm – tomorrow 9 am"
const span = (a, b) => {
  const s = new Date(a), e = new Date(b)
  return dayOf(s) === dayOf(e) ? `${dayOf(s)} ${hr(s)} – ${hr(e)}` : `${dayOf(s)} ${hr(s)} – ${dayOf(e)} ${hr(e)}`
}

const RISK = {
  low:    { color: '#22c55e', text: 'Low fungal risk' },
  medium: { color: '#eab308', text: 'Medium fungal risk' },
  high:   { color: '#ef4444', text: 'High fungal risk' },
}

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
  const m = new Date().getMonth() + 1
  return (
    <div className="month-card">
      <div className="panel-h" style={{ marginBottom: 4 }}><CalendarDays size={13} /> {t('this_month')} · {new Date().toLocaleString('en-IN', { month: 'long' })}</div>
      <ul className="ticks">{CALENDAR[m].map(x => <li key={x} style={{ '--tick': '#22c55e' }}>{x}</li>)}</ul>
      <p className="src-line">{t('cal_note')}</p>
    </div>
  )
}

// Weather turned into decisions: can I spray now, and how risky is the week for fungus?
export default function WeatherCard({ place, onPlace, compact = false }) {
  const t = useT()
  const [w, setW] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!place) return
    let live = true
    setErr(''); setW(null)
    apiWeather(place.lat, place.lon).then(d => live && setW(d)).catch(() => live && setErr('Weather unavailable right now.'))
    return () => { live = false }
  }, [place?.lat, place?.lon])

  const ask = useCallback(async () => {
    setBusy(true); setErr('')
    try { onPlace(await locate()) }
    catch { setErr('Location blocked — allow location access to get your spray window.') }
    finally { setBusy(false) }
  }, [onPlace])

  return (
    <div className={`panel${compact ? ' wx-compact' : ''}`}>
      <div className="panel-h"><CloudSun size={14} /> {t('spray_weather')}
        {place && <span className="panel-h-right"><MapPin size={11} /> {place.name}</span>}
      </div>

      {!place && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <p className="muted">Spraying before rain wastes money and pollutes. Share your farm’s location to see when it’s safe to spray.</p>
          <button className="btn btn-ghost btn-sm" onClick={ask} disabled={busy}>
            {busy ? <Dots color="var(--tx2)" /> : <><LocateFixed size={15} /> {t('use_location')}</>}
          </button>
        </div>
      )}

      {place && !w && !err && <div className="muted" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Dots color="var(--tx3)" /> Reading the sky…</div>}
      {err && <p className="muted" style={{ color: '#fca5a5' }}>{err}</p>}

      {w && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className={`spray ${w.spray.ok_now ? 'ok' : 'wait'}`}>
            <div className="spray-big">{w.spray.ok_now ? <CheckCircle2 size={17} /> : <Hourglass size={17} />}<span>{w.spray.ok_now ? t('spray_ok') : t('spray_wait')}</span></div>
            <div className="spray-sub">
              {w.spray.ok_now ? 'Calm, dry and daylight — go ahead.' : `Because ${w.spray.reason}.`}
              {!w.spray.ok_now && w.spray.window && <> {t('next_window')}: <b>{span(w.spray.window.start, w.spray.window.end)}</b></>}
              {!w.spray.ok_now && !w.spray.window && <> No safe window in the next 48 hours.</>}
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
              <span><b>{t('al_none')}</b> · {w.fungal_risk.wet_hours} {t('al_humid')} · {w.rain_24h_mm} mm / 24 h</span>
            </div>
          ))}
          {!compact && <MonthCard />}
        </div>
      )}
    </div>
  )
}
