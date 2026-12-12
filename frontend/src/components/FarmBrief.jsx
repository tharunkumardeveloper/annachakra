import React, { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Sprout, CalendarDays, MapPin, BellRing, BellOff, Hourglass, CheckCircle2, IndianRupee, Timer, Pencil, ScanText, X, ChevronRight } from 'lucide-react'
import { useT } from '../i18n.js'
import { weather as apiWeather } from '../api.js'
import { usePrices, perKg } from './MandiPrices.jsx'
import { LS } from '../useStore.js'
import { cropKey } from '../bodies.js'
import { notifyOnce, canNotify, askNotify } from '../notify.js'
import BottleCheck from './BottleCheck.jsx'

export const FARM_CROPS = ['tomato', 'potato', 'brinjal', 'chilli', 'okra', 'onion', 'cabbage', 'cauliflower', 'cucurbit', 'rice', 'wheat', 'maize',
  'cotton', 'groundnut', 'soybean', 'banana', 'mango', 'grape', 'sugarcane']
// Typical days from sowing/transplanting to the end of harvest (ICAR crop guides, rounded)
const DAYS = { tomato: 120, potato: 100, brinjal: 150, chilli: 150, okra: 100, onion: 120, cabbage: 100, cauliflower: 100, cucurbit: 90,
  rice: 120, wheat: 120, maize: 110, cotton: 160, groundnut: 110, soybean: 100, banana: 330, sugarcane: 330 }
const PERENNIAL = new Set(['mango', 'grape'])
// What to watch for at each stage of the main crops (well-known pest and disease timings)
const WATCH = {
  tomato: { veg: 'w_whitefly', flower: 'w_fruit_borer', fruit: 'w_blight_borer' },
  brinjal: { veg: 'w_sucking', flower: 'w_fsb', fruit: 'w_fsb' },
  chilli: { veg: 'w_thrips', flower: 'w_thrips', fruit: 'w_fruit_rot' },
  okra: { veg: 'w_yvmv', flower: 'w_fruit_borer', fruit: 'w_fruit_borer' },
  potato: { veg: 'w_late_blight', flower: 'w_late_blight', fruit: 'w_late_blight' },
  rice: { veg: 'w_stem_borer', flower: 'w_blast', fruit: 'w_bph' },
  cotton: { veg: 'w_sucking', flower: 'w_pbw', fruit: 'w_pbw' },
  maize: { veg: 'w_faw', flower: 'w_faw', fruit: 'w_cob' },
}
export function stageOf(crop, sown) {
  if (!sown || PERENNIAL.has(crop)) return null
  const day = Math.max(0, Math.floor((Date.now() - new Date(sown).getTime()) / 864e5)) + 1
  const D = DAYS[crop] || 120, f = day / D
  const id = f < 0.15 ? 'seed' : f < 0.4 ? 'veg' : f < 0.55 ? 'flower' : f < 0.9 ? 'fruit' : 'harvest'
  return { day, id, watch: WATCH[crop]?.[id] }
}

function Setup({ farm, place, onSave, onCancel }) {
  const t = useT()
  const [crop, setCrop] = useState(farm?.crop || 'tomato')
  const [sown, setSown] = useState(farm?.sown || new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10))
  return (
    <motion.div className="card brief brief-setup" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <div className="brief-top"><Sprout size={16} /> <b>{t('farm_setup')}</b>
        {onCancel && <button className="panel-x" onClick={onCancel} aria-label={t('close')}><X size={14} /></button>}</div>
      <div className="setup-grid">
        <label><span>{t('farm_crop')}</span>
          <select value={crop} onChange={e => setCrop(e.target.value)}>{FARM_CROPS.map(c => <option key={c} value={c}>{t(`cn_${c}`)}</option>)}</select></label>
        {!PERENNIAL.has(crop) && <label><span>{t('farm_sown')}</span><input type="date" value={sown} max={new Date().toISOString().slice(0, 10)} onChange={e => setSown(e.target.value)} /></label>}
      </div>
      <p className="brief-place"><MapPin size={12} /> {place?.name || t('farm_locating')}</p>
      <button className="btn btn-primary btn-sm" style={{ width: '100%', marginTop: 8 }} onClick={() => onSave({ crop, sown: PERENNIAL.has(crop) ? '' : sown })}>{t('farm_save')}</button>
      <p className="fine" style={{ marginTop: 6 }}>{t('farm_private')}</p>
    </motion.div>
  )
}

// "My farm": the app keeps watch and says it first, so the farmer does not have to ask.
export default function FarmBrief({ place, sprayLog }) {
  const t = useT()
  const [farm, setFarmRaw] = useState(() => LS.get('farm', null))
  const [editing, setEditing] = useState(false)
  const [w, setW] = useState(null)
  const [bottle, setBottle] = useState(false)
  const [alerts, setAlerts] = useState(() => canNotify() && LS.get('alertsOn', false))
  const setFarm = (f) => { setFarmRaw(f); LS.set('farm', f); setEditing(false) }
  useEffect(() => {   // Settings → Farm changes the same profile
    const f = () => { setFarmRaw(LS.get('farm', null)); setAlerts(canNotify() && LS.get('alertsOn', false)) }
    window.addEventListener('farm-change', f); return () => window.removeEventListener('farm-change', f)
  }, [])
  const prices = usePrices(farm ? (farm.crop === 'cucurbit' ? 'bottle gourd' : farm.crop) : '', farm ? place : null)

  useEffect(() => {
    if (!farm || !place?.lat) return
    let on = true
    apiWeather(place.lat, place.lon).then(d => on && setW(d)).catch(() => {})
    return () => { on = false }
  }, [farm, place?.lat, place?.lon])

  const st = farm ? stageOf(farm.crop, farm.sown) : null
  const mine = (w?.alerts || []).filter(a => !farm || a.crops.includes(cropKey(farm.crop) || farm.crop))
  const last = (sprayLog || []).filter(e => e.phi > 0).map(e => ({ ...e, safe: new Date(new Date(e.d).getTime() + e.phi * 864e5) }))
    .filter(e => e.safe > Date.now()).sort((a, b) => b.safe - a.safe)[0]

  // A daily heads-up on the phone: the worst alert for this crop, or the spray window
  useEffect(() => {
    if (!alerts || !w || !farm) return
    const a = mine[0]
    if (a) notifyOnce(`al-${a.id}`, t(`al_${a.id}`), `${t(`lvl_${a.level}`)} · ${t('al_next48')}. ${t('nt_check')}`)
    else if (!w.spray.ok_now && w.spray.reason_id === 'rain') notifyOnce('rain', t('nt_rain'), t('nt_rain_d'))
  }, [alerts, w, farm]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!farm || editing) return <Setup farm={farm} place={place} onSave={setFarm} onCancel={farm ? () => setEditing(false) : null} />

  const toggleAlerts = async () => {
    if (alerts) { setAlerts(false); LS.set('alertsOn', false); return }
    const ok = await askNotify()
    setAlerts(ok); LS.set('alertsOn', ok)
  }
  const row = (i, icon, body, cls = '') => (
    <motion.div className={`brief-row ${cls}`} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 * i }}>{icon}<span>{body}</span></motion.div>
  )
  return (
    <motion.div className="card brief" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <div className="brief-top">
        <Sprout size={16} /> <b>{t(`cn_${farm.crop}`)}</b>
        {st && <span className="brief-stage">{t('day_n', { n: st.day })} · {t(`stg_${st.id}`)}</span>}
        <button className="panel-x" onClick={() => setEditing(true)} aria-label={t('farm_edit')}><Pencil size={13} /></button>
      </div>
      <div className="brief-rows">
        {st?.watch && row(0, <CalendarDays size={14} />, <><b>{t('watch_l')}</b> {t(st.watch)}</>)}
        {mine.slice(0, 1).map(a => row(1, <BellRing size={14} />, <><b>{t(`al_${a.id}`)}</b> · {t(`lvl_${a.level}`)} · {t('al_next48')}</>, `al ${a.level}`))}
        {w && row(2, w.spray.ok_now ? <CheckCircle2 size={14} /> : <Hourglass size={14} />,
          w.spray.ok_now ? <b>{t('spray_ok')}</b> : <><b>{t('spray_wait')}</b> · {t(`wr_${w.spray.reason_id}`)}</>, w.spray.ok_now ? 'ok' : 'wait')}
        {last && row(3, <Timer size={14} />, <><b>{t('safe_pick')}</b> {last.safe.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · {last.what.split(' ')[0]}</>)}
        {prices.data?.found && row(4, <IndianRupee size={14} />, <><b>{perKg(prices.data.median)}</b> {t('mandi_typical')}{prices.data.best && <> · {t('best_at')} {prices.data.best.market.replace(/\s*APMC\s*/i, ' ').trim()} {perKg(prices.data.best.modal)}</>}</>)}
        {!w && place?.lat && row(5, <Hourglass size={14} />, <span className="muted">{t('wx_loading')}</span>)}
      </div>
      <div className="brief-tools">
        <button className={`tool${alerts ? ' on' : ''}`} onClick={toggleAlerts}>{alerts ? <BellRing size={14} /> : <BellOff size={14} />} {t(alerts ? 'alerts_on' : 'alerts_off')}</button>
        <button className="tool" onClick={() => setBottle(b => !b)}><ScanText size={14} /> {t('bt_short')} <ChevronRight size={12} style={{ transform: bottle ? 'rotate(90deg)' : 'none', transition: 'transform .2s' }} /></button>
      </div>
      <AnimatePresence>
        {bottle && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
          <BottleCheck crop={farm.crop} cropLabel={t(`cn_${farm.crop}`)} compact onClose={() => setBottle(false)} />
        </motion.div>}
      </AnimatePresence>
    </motion.div>
  )
}
