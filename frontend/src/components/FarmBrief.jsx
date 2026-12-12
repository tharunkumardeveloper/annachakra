import React, { useEffect, useState, useContext } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Sprout, CalendarDays, MapPin, BellRing, BellOff, Hourglass, CheckCircle2, IndianRupee, Timer, Pencil, ScanText, X, ChevronRight,
  Users, Cherry, Nut, Vegan, Flame, Leaf, Salad, Flower2, Citrus, Wheat, Popcorn, Cloud, Bean, Banana, Apple, Grape, Shrub, Droplets, CloudRain, FlaskConical, Recycle } from 'lucide-react'
import { useT } from '../i18n.js'
import { weather as apiWeather } from '../api.js'
import { usePrices, perKg } from './MandiPrices.jsx'
import { LS } from '../useStore.js'
import { cropKey } from '../bodies.js'
import { notifyOnce, canNotify, askNotify, pushSubscribe, pushUnsubscribe } from '../notify.js'
import { nearby as apiNearby } from '../api.js'
import { farmAlerts, sendFarmAlerts } from '../farmAlerts.js'
import { LangCtx } from '../i18n.js'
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
// Each crop gets its own line icon and colour, so the picker reads at a glance
export const CROP_LOOK = {
  tomato: [Cherry, '#ef4444'], potato: [Nut, '#d97706'], brinjal: [Vegan, '#a855f7'], chilli: [Flame, '#f97316'], okra: [Leaf, '#84cc16'],
  onion: [Sprout, '#f472b6'], cabbage: [Salad, '#4ade80'], cauliflower: [Flower2, '#e5e7eb'], cucurbit: [Citrus, '#22c55e'], rice: [Wheat, '#eab308'],
  wheat: [Wheat, '#f59e0b'], maize: [Popcorn, '#facc15'], cotton: [Cloud, '#cbd5e1'], groundnut: [Nut, '#b45309'], soybean: [Bean, '#a3e635'],
  banana: [Banana, '#fde047'], mango: [Apple, '#fb923c'], grape: [Grape, '#c084fc'], sugarcane: [Shrub, '#22c55e'],
}
export const CropIcon = ({ crop, size = 18 }) => { const [I, c] = CROP_LOOK[crop] || [Sprout, '#22c55e']; return <I size={size} color={c} strokeWidth={1.9} /> }
const STAGES = [['seed', 0], ['veg', 0.15], ['flower', 0.4], ['fruit', 0.55], ['harvest', 0.9]]
export const FARM_TYPES = ['organic', 'natural', 'chemical']
export const WATER = ['irrigated', 'rainfed']

export function stageOf(crop, sown) {
  if (!sown || PERENNIAL.has(crop)) return null
  const day = Math.max(0, Math.floor((Date.now() - new Date(sown).getTime()) / 864e5)) + 1
  const D = DAYS[crop] || 120, f = day / D
  const id = f < 0.15 ? 'seed' : f < 0.4 ? 'veg' : f < 0.55 ? 'flower' : f < 0.9 ? 'fruit' : 'harvest'
  const ni = STAGES.findIndex(([k]) => k === id) + 1
  const next = STAGES[ni] ? { id: STAGES[ni][0], inDays: Math.max(1, Math.round(STAGES[ni][1] * D - day)) } : null
  return { day, id, watch: WATCH[crop]?.[id], pct: Math.min(100, Math.round(f * 100)), next, total: D }
}

function Seg({ value, options, onChange, label }) {
  return (
    <div className="fs-seg" role="radiogroup" aria-label={label}>
      {options.map(([v, icon, text]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {icon}<span>{text}</span>
        </button>
      ))}
    </div>
  )
}

// Set up "My farm": what is grown, when it went in, and how it is farmed. One card, no scrolling on a PC;
// on a phone the crop row scrolls sideways.
function Setup({ farm, place, onSave, onCancel }) {
  const t = useT()
  const [crop, setCrop] = useState(farm?.crop || 'tomato')
  const [sown, setSown] = useState(farm?.sown || new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10))
  const [type, setType] = useState(farm?.type || 'chemical')
  const [water, setWater] = useState(farm?.water || 'irrigated')
  const ago = (d) => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10)
  const QUICK = [[3, 'fs_week'], [14, 'fs_2w'], [30, 'fs_1m'], [60, 'fs_2m'], [90, 'fs_3m']]
  const tree = PERENNIAL.has(crop)
  const st = tree ? null : stageOf(crop, sown)
  return (
    <motion.div className="card brief fs" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <div className="fs-head">
        <span className="fs-badge"><Sprout size={18} /></span>
        <span className="fs-title"><b>{t('farm_setup')}</b><small>{t('fs_sub')}</small></span>
        {onCancel && <button className="panel-x" onClick={onCancel} aria-label={t('close')}><X size={14} /></button>}
      </div>

      <div className="fs-q">{t('fs_q_crop')}</div>
      <div className="fs-crops" role="radiogroup" aria-label={t('farm_crop')}>
        {FARM_CROPS.map(c => (
          <button key={c} type="button" role="radio" aria-checked={crop === c} className={`fs-crop${crop === c ? ' on' : ''}`}
            style={{ '--cc': (CROP_LOOK[c] || [])[1] }} onClick={() => setCrop(c)}>
            <span className="fs-ci"><CropIcon crop={c} size={17} /></span><span>{t(`cn_${c}`)}</span>
          </button>
        ))}
      </div>

      <div className="fs-q">{tree ? t('fs_tree') : t('fs_q_sown')}</div>
      {!tree && (
        <div className="fs-when">
          <div className="fs-quick">
            {QUICK.map(([d, k]) => <button key={k} type="button" className={sown === ago(d) ? 'on' : ''} onClick={() => setSown(ago(d))}>{t(k)}</button>)}
          </div>
          <label className="fs-date"><CalendarDays size={14} /><input type="date" value={sown} max={new Date().toISOString().slice(0, 10)} onChange={e => setSown(e.target.value)} aria-label={t('farm_sown')} /></label>
        </div>
      )}
      {st && (
        <p className="fs-preview">
          <b>{t('day_n', { n: st.day })} · {t(`stg_${st.id}`)}</b>
          {st.next && <> · {t('fs_next', { stage: t(`stg_${st.next.id}`), n: st.next.inDays })}</>}
        </p>
      )}

      <div className="fs-two">
        <div>
          <div className="fs-q">{t('fs_q_type')}</div>
          <Seg value={type} onChange={setType} label={t('fs_q_type')} options={[
            ['organic', <Leaf size={14} />, t('ft_organic')], ['natural', <Recycle size={14} />, t('ft_natural')], ['chemical', <FlaskConical size={14} />, t('ft_chemical')]]} />
        </div>
        <div>
          <div className="fs-q">{t('fs_q_water')}</div>
          <Seg value={water} onChange={setWater} label={t('fs_q_water')} options={[
            ['irrigated', <Droplets size={14} />, t('fw_irrigated')], ['rainfed', <CloudRain size={14} />, t('fw_rainfed')]]} />
        </div>
      </div>

      <div className="fs-foot">
        <span className="brief-place"><MapPin size={12} /> {place?.name || t('farm_locating')}</span>
        <button className="btn btn-primary btn-sm" onClick={() => onSave({ crop, sown: tree ? '' : sown, type, water })}>{t('farm_save')}</button>
      </div>
      <p className="fine">{t('farm_private')}</p>
    </motion.div>
  )
}

// 14 tiny bars, one per day, oldest first: is it growing or fading near me?
function Spark({ data = [], title }) {
  const max = Math.max(1, ...data)
  return (
    <span className="spark" role="img" aria-label={`${title}: ${data.join(', ')}`} title={title}>
      {data.map((v, i) => <i key={i} style={{ height: `${Math.max(8, (v / max) * 100)}%`, opacity: v ? 1 : 0.25 }} />)}
    </span>
  )
}

// "My farm": the app keeps watch and says it first, so the farmer does not have to ask.
export default function FarmBrief({ place, sprayLog, scanLog = [] }) {
  const t = useT()
  const lang = useContext(LangCtx)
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
  const [near, setNear] = useState(null)
  const prices = usePrices(farm ? (farm.crop === 'cucurbit' ? 'bottle gourd' : farm.crop) : '', farm ? place : null)

  useEffect(() => {
    if (!farm || !place?.lat) return
    let on = true
    apiWeather(place.lat, place.lon).then(d => on && setW(d)).catch(() => {})
    return () => { on = false }
  }, [farm, place?.lat, place?.lon])

  // Disease sightings by other farms within 25 km (anonymous, from their confirmed scans)
  useEffect(() => {
    if (!farm || !place?.lat) return
    let on = true
    apiNearby(place.lat, place.lon, farm.crop).then(d => on && setNear(d))
    return () => { on = false }
  }, [farm?.crop, place?.lat, place?.lon])
  // Alerts on: keep this phone's push subscription fresh (crop, place, language) once a day
  useEffect(() => {
    if (!alerts || !farm || !place?.lat) return
    if (LS.get('pushAt', '') === new Date().toISOString().slice(0, 10) && LS.get('pushFor', '') === `${farm.crop}|${lang}`) return
    pushSubscribe({ farm, place, t }).then(ok => ok && LS.set('pushFor', `${farm.crop}|${lang}`))
  }, [alerts, farm?.crop, place?.lat, lang]) // eslint-disable-line react-hooks/exhaustive-deps

  const st = farm ? stageOf(farm.crop, farm.sown) : null
  const mine = (w?.alerts || []).filter(a => !farm || a.crops.includes(cropKey(farm.crop) || farm.crop))
  const last = (sprayLog || []).filter(e => e.phi > 0).map(e => ({ ...e, safe: new Date(new Date(e.d).getTime() + e.phi * 864e5) }))
    .filter(e => e.safe > Date.now()).sort((a, b) => b.safe - a.safe)[0]

  // Phone alerts, one message per scenario (risk, rain, safe-to-pick, re-check, spray window, new stage, harvest)
  useEffect(() => {
    if (!alerts || !w || !farm) return
    sendFarmAlerts(farmAlerts({ farm, st, w, risks: mine, sprayLog, scanLog, prices: prices.data, near, t, lang }))
  }, [alerts, w, farm, prices.data, near]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!farm || editing) return <Setup farm={farm} place={place} onSave={setFarm} onCancel={farm ? () => setEditing(false) : null} />

  const toggleAlerts = async () => {
    if (alerts) { setAlerts(false); LS.set('alertsOn', false); pushUnsubscribe(); return }
    const ok = await askNotify()
    setAlerts(ok); LS.set('alertsOn', ok)
    if (ok) notifyOnce(`on-${farm.crop}`, t('nt_on_t', { crop: t(`cn_${farm.crop}`) }), t('nt_on_b'), { ever: true })
  }
  const row = (i, icon, body, cls = '') => (
    <motion.div className={`brief-row ${cls}`} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 * i }}>{icon}<span>{body}</span></motion.div>
  )
  return (
    <motion.div className="card brief" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <div className="brief-top">
        <span className="fs-ci big" style={{ '--cc': (CROP_LOOK[farm.crop] || [])[1] }}><CropIcon crop={farm.crop} size={18} /></span>
        <span className="brief-name"><b>{t(`cn_${farm.crop}`)}</b>
          <small>{[st && t('day_n', { n: st.day }), farm.type && t(`ft_${farm.type}`), farm.water && t(`fw_${farm.water}`)].filter(Boolean).join(' · ')}</small></span>
        <button className="panel-x" onClick={() => setEditing(true)} aria-label={t('farm_edit')}><Pencil size={13} /></button>
      </div>
      {st && (
        <div className="stg-line" aria-label={`${t(`stg_${st.id}`)} ${st.pct}%`}>
          <div className="stg-bar"><motion.i initial={{ width: 0 }} animate={{ width: `${st.pct}%` }} transition={{ duration: .9, ease: [0.22, 1, 0.36, 1] }} /></div>
          <div className="stg-steps">
            {STAGES.map(([k]) => <span key={k} className={k === st.id ? 'on' : ''}>{t(`stg_${k}`)}</span>)}
          </div>
          {st.next && <small className="stg-next">{t('fs_next', { stage: t(`stg_${st.next.id}`), n: st.next.inDays })}</small>}
        </div>
      )}
      <div className="brief-rows">
        {st?.watch && row(0, <CalendarDays size={14} />, <><b>{t('watch_l')}</b> {t(st.watch)}</>)}
        {mine.slice(0, 1).map(a => row(1, <BellRing size={14} />, <><b>{t(`al_${a.id}`)}</b> · {t(`lvl_${a.level}`)} · {t('al_next48')}</>, `al ${a.level}`))}
        {w && row(2, w.spray.ok_now ? <CheckCircle2 size={14} /> : <Hourglass size={14} />,
          w.spray.ok_now ? <b>{t('spray_ok')}</b> : <><b>{t('spray_wait')}</b> · {t(`wr_${w.spray.reason_id}`)}</>, w.spray.ok_now ? 'ok' : 'wait')}
        {last && row(3, <Timer size={14} />, <><b>{t('safe_pick')}</b> {last.safe.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · {last.what.split(' ')[0]}</>)}
        {prices.data?.found && row(4, <IndianRupee size={14} />, <><b>{perKg(prices.data.median)}</b> {t('mandi_typical')}{prices.data.best && <> · {t('best_at')} {prices.data.best.market.replace(/\s*APMC\s*/i, ' ').trim()}{prices.data.best.km > 4 && ` (${prices.data.best.km} km)`} {perKg(prices.data.best.modal)}</>}</>)}
        {near?.enabled && row(5, <Users size={14} />, near.issues?.length
          ? <span className="near-line"><span><b>{t('near_t')}</b> {t(`dz_${near.issues[0].issue}`) !== `dz_${near.issues[0].issue}` ? t(`dz_${near.issues[0].issue}`) : near.issues[0].name} · {t(`cn_${near.issues[0].crop}`) !== `cn_${near.issues[0].crop}` ? t(`cn_${near.issues[0].crop}`) : near.issues[0].crop} · {t('near_n', { n: near.issues[0].n, km: Math.max(near.issues[0].km, 5) })}</span>
              <Spark data={near.timeline} title={t('near_days', { n: near.days })} /></span>
          : <span className="muted">{t('near_none', { km: near.km })}</span>, near.issues?.some(g => g.crop === farm.crop) ? 'al medium' : '')}
        {!w && place?.lat && row(6, <Hourglass size={14} />, <span className="muted">{t('wx_loading')}</span>)}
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
