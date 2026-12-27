import React, { useEffect, useState } from 'react'
import { ExternalLink, MapPin } from 'lucide-react'
import { useT } from '../i18n.js'
import { predict } from '../forecast.js'

// Low, likely and high on one line. The numbers are always written too, so colour and length are never the only signal.
export function RangeBar({ low, likely, high, min, max, fmt, label, zero, tone = '' }) {
  const a = Math.min(min ?? low, low), b = Math.max(max ?? high, high)
  const at = (v) => `${((v - a) / (b - a || 1)) * 100}%`
  return (
    <div className={`rb ${tone}`} role="img" aria-label={`${label}: ${fmt(low)}, ${fmt(likely)}, ${fmt(high)}`}>
      <div className="rb-track">
        {zero && a < 0 && b > 0 && <i className="rb-zero" style={{ left: at(0) }} />}
        {low < 0 && <i className="rb-span loss" style={{ left: at(low), right: `calc(100% - ${at(Math.min(high, 0))})` }} />}
        {high > 0 && <i className="rb-span" style={{ left: at(low < 0 ? 0 : low), right: `calc(100% - ${at(high)})` }} />}
        <i className="rb-mark" style={{ left: at(likely) }} />
      </div>
    </div>
  )
}

export function Sources({ list }) {
  const t = useT()
  const seen = new Map((list || []).map(s => [s.url, s]))
  return <p className="src-line">{t('pl_src')} {[...seen.values()].map((s, i) => <React.Fragment key={s.url}>{i ? ' · ' : ''}<a href={s.url} target="_blank" rel="noreferrer">{s.name} <ExternalLink size={11} /></a></React.Fragment>)}</p>
}

// State and district lists, pre-filled from the phone's location. The farmer always sees and can change the guess.
export function DistrictPick({ place, value, onChange }) {
  const t = useT()
  const [all, setAll] = useState(null)
  const [guess, setGuess] = useState(false)
  const [state, setState] = useState(value?.state || '')
  useEffect(() => {
    let on = true
    predict({ action: 'districts' }).then(r => on && setAll(r.available ? r.districts : []))
    return () => { on = false }
  }, [])
  useEffect(() => {
    if (value || place?.lat == null) return
    let on = true
    predict({ action: 'districts', lat: place.lat, lon: place.lon }).then(r => {
      if (!on || !r.available) return
      const d = r.districts[0]
      setGuess(true); setState(d.state); onChange({ id: d.id, name: d.name, state: d.state })
    })
    return () => { on = false }
  }, [place?.lat, place?.lon]) // eslint-disable-line react-hooks/exhaustive-deps
  const list = all?.length ? all : value ? [value] : []
  const states = [...new Set(list.map(d => d.state))]
  return (
    <div className="dp">
      <label className="pl-f"><span>{t('pl_state')}</span>
        <select value={state} onChange={e => { setState(e.target.value); setGuess(false); onChange(null) }}>
          <option value="">{all ? t('pl_choose') : t('pl_wait')}</option>
          {states.map(s => <option key={s}>{s}</option>)}
        </select></label>
      <label className="pl-f"><span>{t('pl_district')}</span>
        <select value={value?.id || ''} disabled={!state} onChange={e => { setGuess(false); onChange(list.find(d => d.id === +e.target.value) || null) }}>
          <option value="">{t('pl_choose')}</option>
          {list.filter(d => d.state === state).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select></label>
      {guess && <p className="dp-guess"><MapPin size={13} /> {t('pl_guess')}</p>}
    </div>
  )
}
