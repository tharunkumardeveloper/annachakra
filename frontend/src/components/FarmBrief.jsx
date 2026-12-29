import React, { useEffect, useState, useContext } from 'react'
import { motion } from 'framer-motion'
import { Sprout, CalendarDays, MapPin, BellRing, BellOff, Hourglass, CheckCircle2, IndianRupee, Timer, Pencil, ScanText, X, ChevronRight,
  Users, Plus, ChevronDown, ListChecks, Landmark, Phone, ExternalLink, Trash2, Sun, Cherry, Nut, Vegan, Flame, Leaf, Salad, Flower2, Citrus, Wheat, Popcorn, Cloud, Bean, Banana, Apple, Grape, Shrub, Droplets, CloudRain, FlaskConical, FlaskRound, Recycle } from 'lucide-react'
import { useT } from '../i18n.js'
import { weather as apiWeather } from '../api.js'
import { usePrices, perKg } from './MandiPrices.jsx'
import { LS } from '../useStore.js'
import { cropKey } from '../bodies.js'
import { notifyOnce, canNotify, askNotify, pushSubscribe, pushUnsubscribe } from '../notify.js'
import { nearby as apiNearby } from '../api.js'
import { farmAlerts, sendFarmAlerts } from '../farmAlerts.js'
import { LangCtx } from '../i18n.js'
import { photoOf } from './CropPhoto.jsx'
import BottleCheck from './BottleCheck.jsx'
import SoilCard from './SoilCard.jsx'
import WaterCard, { useWater, waterHead } from './WaterCard.jsx'
import AfterHarvest from './AfterHarvest.jsx'
import { find as findHarvest, lastYield } from '../season.mjs'
import HarvestForecast, { useHarvest } from './HarvestForecast.jsx'
import { issueOf, dayText } from '../forecast.js'
import { getPlots, activePlotId, choosePlot, saveFarm, removePlot } from '../plots.js'
import { localDay, daysSince, fromDay } from '../day.js'

export const FARM_CROPS = ['tomato', 'potato', 'brinjal', 'chilli', 'okra', 'onion', 'cabbage', 'cauliflower', 'cucurbit', 'rice', 'wheat', 'maize',
  'cotton', 'groundnut', 'soybean', 'gram', 'mustard', 'tur', 'banana', 'mango', 'grape', 'sugarcane']
// Typical days from sowing/transplanting to the end of harvest (ICAR crop guides, rounded)
const DAYS = { tomato: 120, potato: 100, brinjal: 150, chilli: 150, okra: 100, onion: 120, cabbage: 100, cauliflower: 100, cucurbit: 90,
  rice: 120, wheat: 120, maize: 110, cotton: 160, groundnut: 110, soybean: 100, gram: 120, mustard: 125, tur: 180, banana: 330, sugarcane: 330 }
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
  wheat: [Wheat, '#f59e0b'], maize: [Popcorn, '#facc15'], cotton: [Cloud, '#cbd5e1'], groundnut: [Nut, '#b45309'], soybean: [Bean, '#a3e635'], gram: [Bean, '#d6a35c'], mustard: [Flower2, '#facc15'], tur: [Bean, '#fb923c'],
  banana: [Banana, '#fde047'], mango: [Apple, '#fb923c'], grape: [Grape, '#c084fc'], sugarcane: [Shrub, '#22c55e'],
}
export const CropIcon = ({ crop, size = 18 }) => { const p = photoOf(crop), [I, c] = CROP_LOOK[crop] || [Sprout, '#22c55e']; if (p) return <img className="cp-ic" src={p.small} alt="" style={{ width: size + 12, height: size + 12 }} />; return <I size={size} color={c} strokeWidth={1.9} /> }
const STAGES = [['seed', 0], ['veg', 0.15], ['flower', 0.4], ['fruit', 0.55], ['harvest', 0.9]]
export const FARM_TYPES = ['organic', 'natural', 'chemical']
export const WATER = ['irrigated', 'rainfed']

// asOf: the saved example shows its own day, not today. A date still to come has no stage yet.
export function stageOf(crop, sown, asOf = '') {
  if (!sown || PERENNIAL.has(crop)) return null
  const since = daysSince(sown) - (asOf ? daysSince(asOf) : 0)
  if (since < 0) return null
  const day = since + 1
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
export function Setup({ farm, place, onSave, onCancel, onRemove }) {
  const t = useT()
  const [crop, setCrop] = useState(farm?.crop || 'tomato')
  const [sown, setSown] = useState(farm?.sown || localDay(Date.now() - 30 * 864e5))
  const [type, setType] = useState(farm?.type || 'chemical')
  const [water, setWater] = useState(farm?.water || 'irrigated')
  const [planned, setPlanned] = useState(!!farm?.planned)
  const ago = (d) => localDay(Date.now() - d * 864e5)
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

      <div className="fs-part">
      <div className="fs-q">{t('fs_q_crop')}</div>
      <div className="fs-crops" role="radiogroup" aria-label={t('farm_crop')}>
        {FARM_CROPS.map(c => (
          <button key={c} type="button" role="radio" aria-checked={crop === c} className={`fs-crop${crop === c ? ' on' : ''}`}
            style={{ '--cc': (CROP_LOOK[c] || [])[1] }} onClick={() => setCrop(c)}>
            <span className="fs-ci"><CropIcon crop={c} size={17} /></span><span>{t(`cn_${c}`)}</span>
          </button>
        ))}
      </div>
      </div>

      <div className="fs-part">
      <div className="fs-q">{tree ? t('fs_tree') : t('fs_q_sown')}</div>
      {!tree && (
        <div className="fs-when">
          <div className="fs-quick">
            {QUICK.map(([d, k]) => <button key={k} type="button" className={!planned && sown === ago(d) ? 'on' : ''} onClick={() => { setPlanned(false); setSown(ago(d)) }}>{t(k)}</button>)}
            <button type="button" className={planned ? 'on' : ''} onClick={() => { setPlanned(true); if (sown <= localDay()) setSown(ago(-7)) }}>{t('fs_not_yet')}</button>
          </div>
          <label className="fs-date"><CalendarDays size={14} /><input type="date" value={sown} max={planned ? ago(-365) : localDay()} onChange={e => setSown(e.target.value)} aria-label={t('farm_sown')} /></label>
        </div>
      )}
      {planned && !tree && <a className="fs-plan" href="/plan"><Sprout size={15} /> {t('fs_help')} <ChevronRight size={14} /></a>}
      {st && !planned && (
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
      </div>

      <div className="fs-foot">
        <span className="brief-place"><MapPin size={12} /> {place?.name || t('farm_locating')}</span>
        <button className="btn btn-primary btn-sm" onClick={() => onSave({ ...(farm?.crop === crop ? farm : { acres: farm?.acres, district: farm?.district }), crop, sown: tree ? '' : sown, type, water, planned: planned && !tree ? true : undefined, demo: undefined, asOf: undefined,
          // a new sowing starts dry, and takes the last recorded harvest of this crop here
          ...(farm?.crop === crop && farm?.sown === sown ? {} : { watered: undefined, dry: undefined, lastYield: lastYield(LS.get('harvests', []), crop, farm?.district?.id, sown) || (farm?.crop === crop ? farm?.lastYield : undefined) }) })}>{t('farm_save')}</button>
      </div>
      <p className="fine">{t('farm_private')}{onRemove && <> · <button className="linkish danger" onClick={onRemove}><Trash2 size={12} /> {t('plot_remove')}</button></>}</p>
    </motion.div>
  )
}

// Government help a farmer is owed, in the order it is usually needed
function Schemes({ crop }) {
  const t = useT()
  const [soil, setSoil] = useState(false)
  const card = LS.get('soilCard', null)
  return (
    <div className="schemes">
      <div className="plan-h"><Landmark size={14} /> {t('sch_title')}</div>
      <p className="sch-pmfby"><b>{t('sch_pmfby_t')}</b> {t('sch_pmfby_b')} <a href="tel:14447"><Phone size={12} /> 14447</a></p>
      <p className="sch-pmfby"><b>{t('sch_vistaar_t')}</b> {t('sch_vistaar_b')} <a href="tel:155261"><Phone size={12} /> 155261</a></p>
      <div className="sch-links">
        <a href="https://pmkisan.gov.in/" target="_blank" rel="noreferrer">{t('sch_pmkisan')} <ExternalLink size={11} /></a>
        <a href="https://pmfby.gov.in/" target="_blank" rel="noreferrer">{t('sch_pmfby')} <ExternalLink size={11} /></a>
        <a href="https://soilhealth.dac.gov.in/" target="_blank" rel="noreferrer">{t('sch_shc')} <ExternalLink size={11} /></a>
      </div>
      {/* The same camera reads the Soil Health Card: the card's own doses, per acre and in bags */}
      {soil ? <SoilCard crop={crop} onClose={() => setSoil(false)} />
        : <button className="btn btn-ghost btn-sm sch-soil" onClick={() => setSoil(true)}><FlaskRound size={15} /> {card ? t('sc_open_saved', { d: card.at }) : t('sc_btn')}</button>}
    </div>
  )
}

// The way in to /plan for someone who has nothing in the ground yet
const PlanCard = () => {
  const t = useT()
  return (
    <a className="card plan-card" href="/plan">
      <span className="fs-badge"><Sprout size={20} /></span>
      <span className="fs-title"><b>{t('pl_title')}</b><small>{t('pl_card')}</small></span><ChevronRight size={18} />
    </a>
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

// After a scan: what this disease could do to the harvest forecast of the plot in My farm. Nothing at all
// for mild, unsure or disputed results, or when the scan is of another crop.
export function HarvestEffect({ cls, place }) {
  const farm = LS.get('farm', null)
  const c = { ...cls, ...(cls._en || {}) }
  if (!farm?.district || cropKey(c.crop) !== farm.crop || issueOf(activePlotId())?.text !== c.issue) return null
  return <Effect farm={farm} place={place} />
}
function Effect({ farm, place }) {
  const hv = useHarvest(farm)
  return <div style={{ padding: '8px 14px 0' }}><HarvestForecast farm={farm} place={place} hv={hv} /></div>
}

// "My farm": the app keeps watch and says it first, so the farmer does not have to ask.
export default function FarmBrief({ place, sprayLog, scanLog = [], tabs = false }) {
  const t = useT()
  const lang = useContext(LangCtx)
  const [farm, setFarmRaw] = useState(() => LS.get('farm', null))
  const [setup, setSetup] = useState(() => window.innerWidth >= 960)      // phones: one row until it is wanted
  const [editing, setEditing] = useState(false)      // false | 'edit' | 'new'
  const [plots, setPlots] = useState(getPlots)
  // On a computer (tabs) "More" takes the place of the first view instead of growing below it: nothing to scroll
  const [more, setMoreRaw] = useState(() => !tabs && LS.get('briefMore', false))
  const setMore = (v) => { setMoreRaw(v); if (!tabs) LS.set('briefMore', v) }
  const [w, setW] = useState(null)
  const [bottle, setBottle] = useState(false)
  const [alerts, setAlerts] = useState(() => canNotify() && LS.get('alertsOn', false))
  const setFarm = (f) => { saveFarm(f, editing === 'new'); setEditing(false) }
  useEffect(() => {   // Settings → Farm changes the same profile
    const f = () => { setFarmRaw(LS.get('farm', null)); setPlots(getPlots()); setAlerts(canNotify() && LS.get('alertsOn', false)) }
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
    if (LS.get('pushAt', '') === localDay() && LS.get('pushFor', '') === `${farm.crop}|${lang}`) return
    pushSubscribe({ farm, place, t }).then(ok => ok && LS.set('pushFor', `${farm.crop}|${lang}`))
  }, [alerts, farm?.crop, place?.lat, lang]) // eslint-disable-line react-hooks/exhaustive-deps

  const hv = useHarvest(farm)
  const reaped = findHarvest(LS.get('harvests', []), farm)
  const [, redraw] = useState(0)
  const wait = farm?.planned && farm.sown ? -daysSince(farm.sown) : null        // days until a planned sowing (0 or less: the day has come)
  const st = farm && !farm.planned ? stageOf(farm.crop, farm.sown, farm.demo ? farm.asOf : '') : null
  const wets = !!(farm && st && farm.water === 'irrigated' && !farm.demo && !reaped && st.id !== 'harvest')
  const wa = useWater(farm, place, wets)
  const mine = farm?.planned || farm?.demo ? [] : (w?.alerts || []).filter(a => !farm || a.crops.includes(cropKey(farm.crop) || farm.crop))
  const last = (sprayLog || []).filter(e => e.phi > 0).map(e => ({ ...e, safe: new Date(fromDay(e.d).getTime() + e.phi * 864e5) }))
    .filter(e => e.safe > Date.now()).sort((a, b) => b.safe - a.safe)[0]

  // Phone alerts, one message per scenario (risk, rain, safe-to-pick, re-check, spray window, new stage, harvest)
  useEffect(() => {
    if (!alerts || !w || !farm || farm.demo) return
    sendFarmAlerts(farmAlerts({ farm, st, w, risks: mine, sprayLog, scanLog, prices: prices.data, near, forecast: hv.f, water: wa?.say === 'water' ? waterHead(t, wa) : '', t, lang }))
  }, [alerts, w, farm, prices.data, near, hv.f, wa]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!farm && !editing) return (
    <>
      <PlanCard />
      {!setup && <button className="card plan-card" onClick={() => setSetup(true)}><span className="fs-badge"><Leaf size={20} /></span><span className="fs-title"><b>{t('farm_setup')}</b><small>{t('fs_sub')}</small></span><ChevronRight size={18} /></button>}
      {setup && <Setup farm={null} place={place} onSave={setFarm} onCancel={window.innerWidth < 960 ? () => setSetup(false) : null} />}
    </>
  )
  if (editing) return <Setup farm={editing === 'new' ? null : farm} place={place} onSave={setFarm} onCancel={farm ? () => setEditing(false) : null}
    onRemove={editing === 'edit' && plots.length > 1 ? () => { removePlot(activePlotId()); setEditing(false) } : null} />

  const toggleAlerts = async () => {
    if (alerts) { setAlerts(false); LS.set('alertsOn', false); pushUnsubscribe(); return }
    const ok = await askNotify()
    setAlerts(ok); LS.set('alertsOn', ok)
    if (ok) notifyOnce(`on-${farm.crop}`, t('nt_on_t', { crop: t(`cn_${farm.crop}`) }), t('nt_on_b'), { ever: true })
  }
  const row = (i, icon, body, cls = '') => (
    <motion.div className={`brief-row ${cls}`} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 * i }}>{icon}<span>{body}</span></motion.div>
  )
  const dz = (g) => t(`dz_${g.issue}`) !== `dz_${g.issue}` ? t(`dz_${g.issue}`) : g.name
  const cn = (c) => t(`cn_${c}`) !== `cn_${c}` ? t(`cn_${c}`) : c
  const nearMine = near?.enabled && near.issues?.find(g => g.crop === farm.crop)
  const safeDate = last && last.safe.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
  // The one thing to do today, most urgent first; everything else waits under "More"
  const today = wait != null ? { id: 'plan', cls: '', icon: <CalendarDays size={18} />, head: wait > 0 ? t('td_sow', { n: wait }) : t(wait ? 'td_sown_q' : 'hd_planned', { d: dayText(farm.sown, lang) }),
      body: wait > 0 ? t('td_sow_b') : <span className="td-acts"><button className="btn btn-primary btn-sm" onClick={() => saveFarm({ ...farm, planned: undefined })}>{t('td_yes')}</button><button className="btn btn-ghost btn-sm" onClick={() => setEditing('edit')}>{t('td_change')}</button></span> }
    : mine[0] ? { id: 'risk', cls: `al ${mine[0].level}`, icon: <BellRing size={18} />,
      head: <>{t(`al_${mine[0].id}`)} · {t(`lvl_${mine[0].level}`)}</>,
      body: w ? (w.spray.ok_now ? t('today_risk_spray_ok') : `${t('spray_wait')} · ${t(`wr_${w.spray.reason_id}`)}`) : t('al_next48') }
    : last ? { id: 'pick', cls: 'wait', icon: <Timer size={18} />, head: <>{t('safe_pick')} {safeDate}</>, body: last.what }
    : nearMine ? { id: 'near', cls: 'al medium', icon: <Users size={18} />, head: <>{dz(nearMine)} {t('today_near')}</>,
      body: t(nearMine.n === 1 ? 'near_1' : 'near_n', { n: nearMine.n, km: Math.max(nearMine.km, 5) }) }
    : st?.watch ? { id: 'watch', cls: '', icon: <CalendarDays size={18} />, head: <>{t('watch_l')} {t(st.watch)}</>, body: t('today_walk') }
    : { id: 'quiet', cls: 'ok', icon: <Sun size={18} />, head: t('today_quiet'), body: t('today_walk') }
  const plan = st ? [1, 2, 3].map(n => `plan_${st.id}_${n}`).filter(k => t(k) !== k) : []
  return (
    <motion.div className={`card brief${tabs && more ? ' more' : ''}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <div className="plot-row" role="tablist" aria-label={t('plots')}>
        {plots.length > 1 && plots.map((p, i) => {
          const dup = plots.filter((q, j) => q.crop === p.crop && j < i).length
          return (
            <button key={p.id} role="tab" aria-selected={p.id === activePlotId()} className={`plot-chip${p.id === activePlotId() ? ' on' : ''}`}
              onClick={() => choosePlot(p.id)} style={{ '--cc': (CROP_LOOK[p.crop] || [])[1] }}>
              <CropIcon crop={p.crop} size={14} /> {cn(p.crop)}{dup ? ` ${dup + 1}` : ''}
            </button>
          )
        })}
        {plots.length < 6 && <button className="plot-chip add" onClick={() => setEditing('new')} aria-label={t('plot_add')}><Plus size={14} /> {plots.length < 2 && t('plot_add')}</button>}
      </div>
      <div className="brief-top">
        <span className="fs-ci big" style={{ '--cc': (CROP_LOOK[farm.crop] || [])[1] }}><CropIcon crop={farm.crop} size={18} /></span>
        <span className="brief-name"><b>{t(`cn_${farm.crop}`)}</b>
          <small>{[wait != null && t('hd_planned', { d: dayText(farm.sown, lang) }), st && t('day_n', { n: st.day }), st && t(`stg_${st.id}`), farm.type && t(`ft_${farm.type}`), farm.water && t(`fw_${farm.water}`)].filter(Boolean).join(' · ')}</small></span>
        <button className="panel-x" onClick={() => setEditing('edit')} aria-label={t('farm_edit')}><Pencil size={13} /></button>
      </div>
      {!(tabs && more) && <><motion.div key={today.id} className={`brief-today ${today.cls}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
        <span className="bt-ic">{today.icon}</span>
        <span><small>{t('today_l')}</small><b>{today.head}</b><span>{today.body}</span></span>
      </motion.div>
      {wets && <WaterCard key={`w${activePlotId()}`} farm={farm} r={wa} place={place} />}
      {!farm.demo && farm.district && (reaped || st?.id === 'harvest') && <AfterHarvest key={`h${activePlotId()}${farm.sown}`} farm={farm} h={hv.f?.h} onSaved={() => redraw(x => x + 1)} />}
      {!reaped && <HarvestForecast farm={farm} place={place} hv={hv} />}
      <a className="fs-plan" href="/plan"><Sprout size={15} /> {t('pl_next')} <ChevronRight size={14} /></a></>}
      {!w && place?.lat && <p className="muted brief-wait"><Hourglass size={12} /> {t('wx_loading')}</p>}
      <button className="brief-more" onClick={() => setMore(!more)} aria-expanded={more}>
        {more ? t('less') : t('brief_more')} <ChevronDown size={14} style={{ transform: more ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />
      </button>
      <>
        {more && (
          <motion.div className="brief-extra" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} style={{ overflow: 'hidden' }}>
            {st && (
              <div className="stg-line" aria-label={`${t(`stg_${st.id}`)} ${st.pct}%`}>
                <div className="stg-bar"><motion.i initial={{ width: 0 }} animate={{ width: `${st.pct}%` }} transition={{ duration: .9, ease: [0.22, 1, 0.36, 1] }} /></div>
                <div className="stg-steps">
                  {STAGES.map(([k]) => <span key={k} className={k === st.id ? 'on' : ''}>{t(`stg_${k}`)}</span>)}
                </div>
                {st.next && <small className="stg-next">{t('fs_next', { stage: t(`stg_${st.next.id}`), n: st.next.inDays })}</small>}
              </div>
            )}
            {plan.length > 0 && (
              <div className="plan">
                <div className="plan-h"><ListChecks size={14} /> {t('plan_title')}</div>
                <ul>{plan.map(k => <li key={k}>{t(k)}</li>)}</ul>
              </div>
            )}
            <div className="brief-rows">
              {today.id !== 'watch' && st?.watch && row(0, <CalendarDays size={14} />, <><b>{t('watch_l')}</b> {t(st.watch)}</>)}
              {today.id !== 'risk' && wait == null && w && row(2, w.spray.ok_now ? <CheckCircle2 size={14} /> : <Hourglass size={14} />,
                w.spray.ok_now ? <b>{t('spray_ok')}</b> : <><b>{t('spray_wait')}</b> · {t(`wr_${w.spray.reason_id}`)}</>, w.spray.ok_now ? 'ok' : 'wait')}
              {today.id !== 'pick' && last && row(3, <Timer size={14} />, <><b>{t('safe_pick')}</b> {safeDate} · {last.what.split(' ')[0]}</>)}
              {prices.data?.found && row(4, <IndianRupee size={14} />, <><b>{perKg(prices.data.median)}</b> {t('mandi_typical')}{prices.data.best && perKg(prices.data.best.modal) !== perKg(prices.data.median) && prices.data.best.modal > prices.data.median && <> · {t('best_at')} {prices.data.best.market.replace(/\s*APMC\s*/i, ' ').trim()}{prices.data.best.km > 4 && ` (${prices.data.best.km} km)`} {perKg(prices.data.best.modal)}</>}</>)}
              {near?.enabled && row(5, <Users size={14} />, near.issues?.length
                ? <span className="near-line"><span><b>{t('near_t')}</b> {dz(near.issues[0])} · {cn(near.issues[0].crop)} · {t(near.issues[0].n === 1 ? 'near_1' : 'near_n', { n: near.issues[0].n, km: Math.max(near.issues[0].km, 5) })}</span>
                    <Spark data={near.timeline} title={t('near_days', { n: near.days })} /></span>
                : <span className="muted">{t('near_none', { km: near.km })}</span>, nearMine ? 'al medium' : '')}
            </div>
            <Schemes crop={farm.crop} />
          </motion.div>
        )}
      </>
      <div className="brief-tools">
        <button className={`tool${alerts ? ' on' : ''}`} onClick={toggleAlerts}>{alerts ? <BellRing size={14} /> : <BellOff size={14} />} {t(alerts ? 'alerts_on' : 'alerts_off')}</button>
        <button className="tool" onClick={() => setBottle(b => !b)}><ScanText size={14} /> {t('bt_short')} <ChevronRight size={12} style={{ transform: bottle ? 'rotate(90deg)' : 'none', transition: 'transform .2s' }} /></button>
      </div>
      <>
        {bottle && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} style={{ overflow: 'hidden' }}>
          <BottleCheck crop={farm.crop} cropLabel={t(`cn_${farm.crop}`)} compact onClose={() => setBottle(false)} />
        </motion.div>}
      </>
    </motion.div>
  )
}
