import React, { useContext, useEffect, useState } from 'react'
import { Droplets, Hourglass, CloudRain, Volume2, ChevronDown, Pencil } from 'lucide-react'
import Dots from './Dots.jsx'
import { Sources } from './ForecastParts.jsx'
import { useT, LangCtx } from '../i18n.js'
import { localDay, daysSince } from '../day.js'
import { saveFarm } from '../plots.js'
import { predict, say } from '../forecast.js'

// The crops of api/_lib/water.py. The others need another method, or the FAO tables do not have them.
export const WATER_CROPS = ['wheat', 'maize', 'cotton', 'groundnut', 'soybean', 'mustard', 'tomato', 'potato', 'brinjal', 'chilli', 'cabbage', 'cauliflower', 'cucurbit']
const NO = { no_crop: 'wa_no_crop', near_harvest: 'wa_late', too_long: 'wa_ask_last', offline: 'hf_offline', busy: 'wx_err' }

// Asks the server once the farmer has said when the plot was last watered and what the soil is like
export function useWater(farm, place, on) {
  const [r, setR] = useState(null)
  const w = farm?.watered, ready = on && WATER_CROPS.includes(farm.crop) && farm.soil && w && (farm.district || place?.lat != null)
  // A place guessed from the network can be a city away: the farmer's chosen district is better then
  const at = place?.lat != null && (!place.approx || !farm?.district) ? { lat: place.lat, lon: place.lon } : { district: farm?.district?.id }
  const key = ready ? JSON.stringify([farm.crop, farm.sown, w, farm.soil, at, farm.dry, localDay()]) : ''
  useEffect(() => {
    if (!key) { setR(null); return }
    let live = true
    setR(null)
    predict({ action: 'water', crop: farm.crop, sown: farm.sown, last: w === 'never' ? null : w, soil: farm.soil, dry: farm.dry || null, ...at }).then(x => live && setR(x))
    return () => { live = false }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return r
}

export const waterHead = (t, r) => r.say === 'water' ? t('wa_water') : r.say === 'rain' ? t('wa_rain') : r.say === 'soon' ? t('wa_soon')
  : r.days == null ? t('wa_long', { n: r.horizon }) : t('wa_wait', { n: r.days })

export default function WaterCard({ farm, r, place }) {
  const t = useT(), lang = useContext(LangCtx)
  const [open, setOpen] = useState(false)
  const [ask, setAsk] = useState(false)
  const set = (x) => saveFarm({ ...farm, ...x })
  const ago = (n) => localDay(Date.now() - n * 864e5)
  const old = farm.watered && farm.watered !== 'never' && farm.watered < farm.sown
  const needLast = !farm.watered || old || ask || r?.reason === 'too_long'
  const grown = daysSince(farm.sown)
  const head = <div className="hf-h"><Droplets size={16} /> <b>{t('wa_title')}</b></div>
  if (!farm.district && place?.lat == null) return null
  if (!WATER_CROPS.includes(farm.crop)) return <div className="hf hf-min">{head}<p className="muted">{t('wa_no_crop')}</p></div>
  if (needLast) return (
    <div className="hf wtr">{head}
      <p>{t('wa_ask_last')}</p>
      <div className="fs-quick wtr-q">
        {[0, 3, 7, 14, 21].filter(n => n <= grown).map(n => <button key={n} type="button" onClick={() => { set({ watered: ago(n) }); setAsk(false) }}>{n ? t('wa_ago', { n }) : t('today_l')}</button>)}
        {grown <= 60 && <button type="button" onClick={() => { set({ watered: 'never' }); setAsk(false) }}>{t('wa_never')}</button>}
      </div></div>
  )
  if (!farm.soil) return (
    <div className="hf wtr">{head}
      <p>{t('wa_ask_soil')}</p>
      <div className="fs-quick wtr-q">{['sandy', 'loam'].map(s => <button key={s} type="button" onClick={() => set({ soil: s })}>{t(`wa_${s}`)}</button>)}</div></div>
  )
  if (!r) return <div className="hf wtr">{head}<p className="muted"><Dots color="var(--tx2)" /></p></div>
  if (!r.available) return <div className="hf wtr">{head}<p className="muted">{t(NO[r.reason] || 'wx_err')}</p></div>
  const Icon = { water: Droplets, rain: CloudRain }[r.say] || Hourglass
  const main = waterHead(t, r)
  const why = r.why === 'first' ? t('wa_first') : t('wa_why', { u: r.used, r: r.rain })
  return (
    <div className="hf wtr">{head}
      <div className={`wtr-say ${r.say}`}><Icon size={20} /> <b>{main}</b></div>
      <p>{why}</p>
      <p><b>{t('wa_feel')}</b></p>
      <div className="wtr-acts">
        <button className="btn btn-ghost btn-sm" onClick={() => set({ watered: localDay(), dry: undefined })}>{t('wa_did')}</button>
        <button className="tool" onClick={() => say([main, why, t('wa_feel')].map(x => x.replace(/[.।]?$/, lang === 'hi-IN' ? '।' : '.')).join(' '), lang)}><Volume2 size={14} /> {t('listen')}</button>
        {r.rain > 0 && <button className="tool" onClick={() => set({ dry: localDay() })}>{t('wa_dry')}</button>}
      </div>
      <button className="brief-more" onClick={() => setOpen(!open)} aria-expanded={open}>{t(open ? 'less' : 'pl_how')} <ChevronDown size={14} style={{ transform: open ? 'rotate(180deg)' : 'none' }} /></button>
      {open && <div className="hf-det">
        <p>{t('wa_limit', { a: r.lost, b: r.ok })}</p>
        <p>{t('wa_full')} {t('wa_note')}</p>
        <button className="tool" onClick={() => { setAsk(true); set({ soil: undefined }) }}><Pencil size={14} /> {t('pl_again')}</button>
        <Sources list={r.sources} />
      </div>}
    </div>
  )
}
