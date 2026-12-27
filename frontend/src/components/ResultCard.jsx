import React, { useState, useEffect, useContext } from 'react'
import { motion } from 'framer-motion'
import {
  Volume2, Square, UserRound, ExternalLink, Info, ListChecks, AlertTriangle, BadgeCheck, Stethoscope, FlaskConical, ShieldCheck, Phone, Sprout,
  Timer, Route, Lightbulb, QrCode, Utensils, Recycle, CheckCircle2, Leaf, Share2, MessageCircle, CloudSun, Thermometer, Snowflake, Store,
  Eye, Ban, LifeBuoy, RefreshCw, CloudRain, Pill,
} from 'lucide-react'
import { STATUS, SEVERITY, PRODUCE_ROUTES, FOOD_ROUTES } from '../constants.js'
import WeatherCard from './WeatherCard.jsx'
import Authorities from './Authorities.jsx'
import { useT, LangCtx } from '../i18n.js'
import { ROUTE_ICON, STATUS_ICON, Tile } from '../icons.jsx'
import MandiPrices, { usePrices } from './MandiPrices.jsx'
import SellCheck from './SellCheck.jsx'
import FoodCheck from './FoodCheck.jsx'
import { FSSAI_URL } from '../foodRules.js'
import { PanelBoundary } from './ErrorBoundary.jsx'
import { TreatList, BottleOption, RemedyStrip } from './TreatPanel.jsx'
import FieldWalk from './FieldWalk.jsx'
import LookAlike from './LookAlike.jsx'
import { waText } from '../share.js'
import { LS } from '../useStore.js'
import { localDay } from '../day.js'
import LotGrade from './LotGrade.jsx'

const haptic = (p) => { try { navigator.vibrate?.(p) } catch {} }
const KCC = 'tel:18001801551'
// The name the farmer reads: in their language when the scan gave one, else the English name
export const localName = (cls, lang, field = 'issue') => (lang !== 'en-IN' && cls.name_local) ? cls.name_local : cls[field]

// ── Crop Doctor ──────────────────────────────────────────────────────────────
function Diagnosis({ cls, why }) {
  const t = useT()
  const lang = useContext(LangCtx)
  const sev = SEVERITY[cls.severity] || SEVERITY.moderate
  const col = STATUS[cls.status?.type]?.color || '#f97316'
  return (
    <div className="panel">
      <div className="panel-h"><Stethoscope size={14} /> {t('diagnosis')}</div>
      <div className="kv">
        <span>{t('crop_l')}</span><b style={{ textTransform: 'capitalize' }}>{(lang !== 'en-IN' && cls.crop_local) || cls.crop}</b>
        <span>{t('problem')}</span><b>{localName(cls, lang)}{lang !== 'en-IN' && cls.name_local && cls.name_local !== cls.issue ? <small className="muted"> ({cls.issue})</small> : null}</b>
        {cls.cause && <><span>{t('cause')}</span><b>{cls.cause}</b></>}
      </div>
      <div style={{ marginTop: 12 }}>
        <div className="meter-label"><span>{t('severity')}: <b style={{ color: col }}>{t(`sev_${cls.severity}`)}</b></span><span>{t(cls.plant_part === 'fruit' ? 'fruit_area' : cls.plant_part && cls.plant_part !== 'leaf' ? 'part_area' : 'leaf_area').replace('{n}', cls.affected_pct)}</span></div>
        <div className="meter"><motion.span initial={{ width: 0 }} animate={{ width: `${sev.pct}%` }} transition={{ duration: .8, ease: [0.22, 1, 0.36, 1] }} style={{ background: `linear-gradient(90deg, #22c55e, #eab308, ${col})` }} /></div>
      </div>
      {cls.signs?.length > 0 && (
        <div className="chips" style={{ marginTop: 10 }}>{cls.signs.map(s => <span key={s} className="chip">{s}</span>)}</div>
      )}
      {why && <p className="why-line"><CloudRain size={14} /> <span><b>{t('why_l')}</b> {why}</span></p>}
      {cls.boxes?.length > 0 && <p className="src-line" style={{ marginTop: 8 }}>{t('marked_spots')}</p>}
      <a className="acc-link" href="/accuracy" style={{ marginTop: 8 }}><ShieldCheck size={13} /> {t('acc_link')}</a>
    </div>
  )
}

const TANKS = [10, 15, 16, 20]
const fmt = (v) => (v >= 10 ? Math.round(v) : +v.toFixed(1))
const range = (lo, hi, u) => (lo === hi ? `${fmt(lo)} ${u}` : `${fmt(lo)}–${fmt(hi)} ${u}`)

// Only doses copied from the Government of India's CIB&RC registration list reach this panel.
function Chemical({ chem, crop, onLog, logged }) {
  const t = useT()
  const [tank, setTank] = useState(15)
  const [acres, setAcres] = useState(1)
  if (!chem) return null
  const [lo, hi] = chem.per_litre || []
  const u = chem.unit
  const tanksPerAcre = Math.ceil(200 / tank)          // ~200 L spray volume per acre (knapsack, field crops)
  const buy = (v) => { const n = v * 200 * acres; return n >= 1000 ? `${+(n / 1000).toFixed(1)} ${u === 'ml' ? 'L' : 'kg'}` : `${Math.round(n)} ${u}` }
  return (
    <div className="panel">
      <div className="panel-h"><FlaskConical size={14} /> {t('keeps_spreading')}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ fontWeight: 700, fontSize: 15 }}>{chem.name}</div>
        <span className="reg-badge"><BadgeCheck size={12} /> {t('reg_cibrc')}</span>
      </div>
      {chem.note && <p className="muted" style={{ marginTop: 4, fontSize: 13.5 }}>{chem.note}</p>}
      {lo != null && (
        <div className="dose">
          <div className="dose-row">
            <label>{t('tank')} <select value={tank} onChange={e => setTank(+e.target.value)}>{TANKS.map(t => <option key={t} value={t}>{t} L</option>)}</select></label>
            <label>{t('field')} <select value={acres} onChange={e => setAcres(+e.target.value)}>{[0.5, 1, 2, 3, 5].map(a => <option key={a} value={a}>{a} ac</option>)}</select></label>
          </div>
          <div className="dose-out">
            <div><b>{range(lo * tank, hi * tank, u)}</b><span>{t('per_tank')} · {tank} L</span></div>
            <div><b>{Math.ceil(tanksPerAcre * acres)}</b><span>{t('tanks_for')}</span></div>
            <div><b>{lo === hi ? buy(lo) : `${buy(lo)}–${buy(hi)}`}</b><span>{t('to_buy')}</span></div>
          </div>
        </div>
      )}
      <div className="phi"><Timer size={14} style={{ flex: 'none' }} />
        {chem.phi_days != null
          ? <span>{t('phi_wait')}: <b>{chem.phi_days} {t('days')}</b></span>
          : <span>{t('phi_packet')}</span>}
      </div>
      <p className="src-line">{t('label_dose')}: {chem.label_dose}{chem.alternatives?.length > 0 && <> · {t('also_registered')}: {chem.alternatives.map(a => a.name).join(', ')}</>} · <a href={chem.source_url} target="_blank" rel="noreferrer">CIB&amp;RC</a></p>
      <button className="btn btn-ghost btn-sm" style={{ marginTop: 10, width: '100%' }} disabled={logged}
        onClick={() => { haptic(10); onLog({ d: localDay(), what: `${chem.name}${lo != null ? ` ${range(lo, hi, u)}/L` : ''}`, organic: chem.kind === 'bio-insecticide', phi: chem.phi_days || 0, crop }) }}>
        {logged ? <><CheckCircle2 size={15} /> {t('added_log')}</> : <><QrCode size={15} /> {t('sprayed_this')}</>}
      </button>
    </div>
  )
}

// Nothing registered for this exact crop + problem: say so honestly and hand over to a human expert.
function NoChemical() {
  const t = useT()
  return (
    <div className="panel">
      <div className="panel-h"><FlaskConical size={14} /> {t('keeps_spreading')}</div>
      <p style={{ fontSize: 14, lineHeight: 1.55 }}>{t('no_reg_match')}</p>
      <a className="btn btn-primary btn-sm" style={{ marginTop: 10, width: '100%' }} href={KCC}><Phone size={15} /> {t('call_kcc')}</a>
    </div>
  )
}

// What not to do, and how to stay safe and dispose of the pack: the lines that prevent the most real harm
function DontPanel({ dont, hazard }) {
  const t = useT()
  if (!dont?.length && !hazard) return null
  return (
    <div className="panel">
      <div className="panel-h"><Ban size={14} /> {t('dont_title')}</div>
      {dont?.length > 0 && <ul className="ticks dont">{dont.map((d, i) => <li key={i} style={{ '--tick': '#ef4444' }}>{d}</li>)}</ul>}
      {hazard && <div className="hazard" style={{ margin: '10px 0 0' }}><AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} /><div>{hazard}</div></div>}
    </div>
  )
}

// When to stop and get a person, and what to look for when checking again in 3 days
function HelpPanel({ callIf, recheck }) {
  const t = useT()
  if (!callIf && !recheck) return null
  return (
    <div className="panel">
      <div className="panel-h"><LifeBuoy size={14} /> {t('help_title')}</div>
      {recheck && <p className="help-line"><RefreshCw size={14} /> <span><b>{t('recheck_l')}</b> {recheck}</span></p>}
      {callIf && <p className="help-line"><Phone size={14} /> <span><b>{t('call_if_l')}</b> {callIf}</span></p>}
      <a className="btn btn-ghost btn-sm" style={{ marginTop: 10, width: '100%' }} href={KCC}><Phone size={15} /> {t('call_kcc')}</a>
      {/* The government's own voice helpline: works on any phone, day and night, when KCC is closed */}
      <a className="btn btn-ghost btn-sm" style={{ marginTop: 8, width: '100%' }} href="tel:155261"><Phone size={15} /> {t('call_vistaar')}</a>
    </div>
  )
}

function ListPanel({ icon, title, items, accent }) {
  if (!items?.length) return null
  return (
    <div className="panel">
      <div className="panel-h">{icon} {title}</div>
      <ul className="ticks">{items.map((t, i) => <li key={i} style={{ '--tick': accent }}>{t}</li>)}</ul>
    </div>
  )
}

// Where safe surplus can actually go: FSSAI's list of food recovery partners by city, and volunteer groups
function GiveAway() {
  const t = useT()
  return (
    <div className="give">
      <b>{t('give_t')}</b>
      <span className="muted">{t('give_b')}</span>
      <div className="sch-links">
        <a href="https://sharefood.fssai.gov.in/partner.html" target="_blank" rel="noreferrer">{t('give_fssai')} <ExternalLink size={11} /></a>
        <a href="https://robinhoodarmy.com/" target="_blank" rel="noreferrer">Robin Hood Army <ExternalLink size={11} /></a>
      </div>
    </div>
  )
}

// ── Harvest Grade ────────────────────────────────────────────────────────────
// Shelf life and defects as one short row inside "Today", so grading needs no tab of its own
function ShelfRow({ cls }) {
  const t = useT()
  return (
    <>
    <div className="shelf-row">
      <span className="chip"><Thermometer size={13} /> {t('room_temp')}: <b>{cls.shelf_ambient} d</b></span>
      <span className="chip"><Snowflake size={13} /> {t('cool_store')}: <b>{cls.shelf_cool} d</b></span>
      {cls.ripeness && <span className="chip">{t(`rip_${cls.ripeness}`)}</span>}
      {cls.uniformity && <span className="chip">{t(`uni_${cls.uniformity}`)}</span>}
      {cls.size_mm ? <span className="chip">{t('size_l')}: <b>~{cls.size_mm} mm</b></span> : null}
      {(cls.defects || []).map(d => <span key={d} className="chip">{d}</span>)}
    </div>
    {!cls.size_mm && !cls.sample && <p className="fine" style={{ margin: '6px 2px 0' }}>{t('coin_tip')}</p>}
    </>
  )
}

function Routes({ routes, pick, reason, title, extra }) {
  const t = useT()
  return (
    <div className="panel">
      <div className="panel-h"><Route size={14} /> {title || t('best_move')}</div>
      <div className="routes">
        {routes.map((r, i) => {
          const on = r.id === pick
          return (
            <div key={r.id} className={`route${on ? ' on' : ''}`}>
              <span className="route-n">{i + 1}</span>
              <Tile icon={ROUTE_ICON[r.id]} color={on ? 'var(--ac)' : 'var(--tx2)'} size={30} />
              <div style={{ minWidth: 0 }}>
                <div className="route-l">{t(r.k)}{on && <em>{t('recommended')}</em>}</div>
                <div className="route-s">{t(r.sk)}</div>
              </div>
            </div>
          )
        })}
      </div>
      {reason && <p className="muted note"><Lightbulb size={14} /> <span>{reason}</span></p>}
      {extra}
    </div>
  )
}

// Prices + sell check + routes, fetched once. With no price data at all, one honest line replaces both price panels.
function Market({ cls, ana, place }) {
  const t = useT()
  const prices = usePrices(cls.item, place)
  return (
    <div className="pager-stack">
      <Routes routes={PRODUCE_ROUTES} pick={cls.route} reason={ana.route_reason} title={t('best_move')}
        extra={ana.storage && <p className="muted note"><Snowflake size={14} /> <span>{ana.storage}</span></p>} />
      {prices.data?.found ? (
        <>
          <SellCheck data={prices.data} cached={prices.cached} place={place} />
          <MandiPrices data={prices.data} cached={prices.cached} />
        </>
      ) : !prices.loading && <div className="panel"><p className="muted" style={{ display: 'flex', gap: 8 }}><Store size={15} style={{ flex: 'none', marginTop: 2 }} /> {t('mandi_off')}</p></div>}
      {ana.value_ideas?.length > 0 && <ListPanel icon={<Lightbulb size={14} />} title={t('lower_grades')} items={ana.value_ideas} accent="#eab308" />}
    </div>
  )
}

function PassportCTA({ onPassport }) {
  const t = useT()
  return (
    <div className="panel cta">
      <div className="panel-h"><QrCode size={14} /> {t('passport')}</div>
      <p className="muted">{t('passport_cta')}</p>
      <button className="btn btn-primary btn-sm" style={{ marginTop: 10, width: '100%' }} onClick={onPassport}><QrCode size={16} /> {t('create_passport')}</button>
    </div>
  )
}

// ── Food Saver ───────────────────────────────────────────────────────────────
function Safety({ cls }) {
  const t = useT()
  const S = { yes: ['#22c55e', t('safe')], check: ['#eab308', t('check_first')], no: ['#ef4444', t('unsafe')] }[cls.safe] || ['#eab308', t('check_first')]
  return (
    <div className="panel">
      <div className="panel-h"><ShieldCheck size={14} /> {t('food_safety')}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div className="grade" style={{ '--g': S[0], fontSize: 22 }}>{cls.safe === 'no' ? '✕' : cls.safe === 'yes' ? '✓' : '?'}</div>
        <div>
          <div style={{ fontWeight: 700 }}>{S[1]}</div>
          <div className="muted">{cls.safe === 'no' ? t('keep_away') : t('days_fridge').replace('{n}', cls.days_left)} · {t(`cond_${cls.condition}`)}</div>
        </div>
      </div>
      {cls.spoilage_signs?.length > 0 && <div className="chips" style={{ marginTop: 10 }}>{cls.spoilage_signs.map(d => <span key={d} className="chip">{d}</span>)}</div>}
    </div>
  )
}

function LoopCard({ onCrop }) {
  const t = useT()
  return (
    <div className="panel loop">
      <Recycle size={18} />
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 700, fontSize: 14 }}>{t('closing_loop')}</div>
        <div className="muted">{t('loop_text')}</div>
      </div>
      {onCrop && <button className="btn btn-ghost btn-sm" onClick={onCrop}><Sprout size={15} /> {t('crop')}</button>}
    </div>
  )
}

// Does a remedy card already say what this step says? Two shared content words is enough.
const STOP = new Set(['with', 'your', 'them', 'that', 'this', 'from', 'into', 'only', 'every', 'each', 'plant', 'plants', 'crop', 'days', 'today', 'then', 'when', 'over', 'all', 'and', 'the'])
const words = (x) => new Set(String(x || '').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(w => w.length >= 4 && !STOP.has(w)))
// "Send to my expert": the photo and both AI answers go to the farmer's own KVK officer or agronomist on WhatsApp.
// Phones that can share files send the photo too; otherwise a WhatsApp chat opens with the text.
const digits = (s) => String(s || '').replace(/\D/g, '')
function waNumber(n) { const d = digits(n); return d.length === 10 ? '91' + d : d }
function ExpertSend({ text, img64 }) {
  const t = useT()
  const [num, setNum] = useState(() => LS.get('expertWa', ''))
  const [edit, setEdit] = useState(false)
  const [draft, setDraft] = useState(num)
  const msg = `${t('expert_ask')}\n\n${text}`
  const send = async () => {
    if (img64 && navigator.canShare) {
      try {
        const blob = await (await fetch(img64)).blob()
        const file = new File([blob], 'crop.jpg', { type: blob.type || 'image/jpeg' })
        if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: msg }); return }
      } catch (e) { if (e?.name === 'AbortError') return }
    }
    if (!num) { setEdit(true); return }
    window.open(`https://wa.me/${waNumber(num)}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener')
  }
  const save = () => { const d = digits(draft); if (d.length >= 10) { LS.set('expertWa', d); setNum(d); setEdit(false) } }
  return (
    <div className="expert">
      {edit ? (
        <div className="expert-edit">
          <label>{t('expert_num_l')}
            <input type="tel" inputMode="tel" autoComplete="off" value={draft} placeholder="98xxxxxx10" onChange={e => setDraft(e.target.value)} />
          </label>
          <button className="btn btn-primary btn-sm" onClick={save} disabled={digits(draft).length < 10}>{t('farm_save')}</button>
        </div>
      ) : (
        <div className="expert-row">
          <button className="btn btn-ghost btn-sm" onClick={send}><UserRound size={15} /> {t('expert_send')}</button>
          <button className="linkish" onClick={() => { setDraft(num); setEdit(true) }}>{num ? `…${num.slice(-4)}` : t('expert_set')}</button>
        </div>
      )}
      <p className="fine">{t('expert_note')}</p>
    </div>
  )
}

export function covers(name, step) {
  const a = words(name); let n = 0
  for (const w of words(step)) if (a.has(w) || [...a].some(x => x.length >= 5 && (w.startsWith(x.slice(0, 5)) || x.startsWith(w.slice(0, 5))))) n++
  return n >= 2
}

// ── Shared shell ─────────────────────────────────────────────────────────────
// Wide screens show "Today" in the middle column and tab the rest, Anna included, on the right;
// everything narrower gets one swipeable pager with four tabs, so no screen needs a long scroll.
function useWide() {
  const q = '(min-width: 1280px) and (min-height: 800px)'
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches)
  useEffect(() => {
    const m = window.matchMedia(q); const on = () => setWide(m.matches)
    m.addEventListener('change', on); return () => m.removeEventListener('change', on)
  }, [])
  return wide
}

// Swipe left or right between the panels. Plain pointer events: the animation library's drag and layout features
// measured the whole page each time a result opened, which froze slow phones.
function useSwipe(go) {
  const s = React.useRef(null), moved = React.useRef(false)
  const end = (e) => {
    const p = s.current
    s.current = null
    if (!p?.on) return
    const dx = e.type === 'pointerup' ? e.clientX - p.x : 0
    p.el.style.transition = 'transform .18s'; p.el.style.transform = ''
    setTimeout(() => { p.el.style.transition = ''; moved.current = false }, 200)
    if (dx < -70) go(1); else if (dx > 70) go(-1)
  }
  return {
    onPointerDown: (e) => {
      moved.current = false
      if (!e.isPrimary || e.button || e.target.closest('input, select, textarea')) return
      for (let n = e.target; n !== e.currentTarget && n; n = n.parentElement) if (n.scrollWidth > n.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return      // a row that scrolls sideways itself
      s.current = { x: e.clientX, y: e.clientY, el: e.currentTarget }
    },
    onPointerMove: (e) => {
      const p = s.current
      if (!p) return
      const dx = e.clientX - p.x, dy = e.clientY - p.y
      if (!p.on) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { s.current = null; return }
        if (Math.abs(dx) < 10) return
        p.on = moved.current = true
        try { p.el.setPointerCapture(e.pointerId) } catch { /* the finger is already up */ }
      }
      p.el.style.transform = `translateX(${dx * 0.18}px)`
    },
    onPointerUp: end, onPointerCancel: end,
    onClickCapture: (e) => { if (moved.current) { moved.current = false; e.preventDefault(); e.stopPropagation() } },      // the end of a swipe is not a tap
  }
}

export function Pager({ panels, tab, setTab, kcc }) {
  const t = useT()
  const idx = Math.max(0, panels.findIndex(p => p.id === tab))
  const go = (d) => { const n = panels[idx + d]; if (n) { haptic(8); setTab(n.id) } }
  const swipe = useSwipe(go)
  // On a narrow phone only the open tab shows its name: a long press shows any tab's name
  const [peek, setPeek] = useState('')
  const timer = React.useRef(null)
  const longed = React.useRef(false)
  const press = (id) => { longed.current = false; clearTimeout(timer.current); timer.current = setTimeout(() => { longed.current = true; haptic(8); setPeek(id); timer.current = setTimeout(() => setPeek(''), 1500) }, 420) }
  const release = () => { if (!peek) clearTimeout(timer.current) }
  return (
    <div className="pager">
      <div className="pager-head">
        <div className="pager-tabs" role="tablist">
          {panels.map(p => (
            <button key={p.id} title={p.label} aria-label={p.label} role="tab" aria-selected={p.id === panels[idx].id} className={`pager-tab${p.id === panels[idx].id ? ' on' : ''}`} onClick={() => { if (longed.current) { longed.current = false; return } setTab(p.id) }}
              onPointerDown={() => press(p.id)} onPointerUp={release} onPointerLeave={release} onContextMenu={e => e.preventDefault()}>
              {peek === p.id && <span className="pager-peek" role="tooltip">{p.label}</span>}
              {p.id === panels[idx].id && <span className="pager-pill" />}
              <span className="pager-ic">{p.icon}</span><span className="pager-l">{p.label}</span>
            </button>
          ))}
        </div>
        {/* The free Kisan Call Centre stays one tap away on every tab */}
        {kcc && <a className="pager-kcc" href={KCC} title="Kisan Call Centre 1800-180-1551"><Phone size={16} /><span>{t('kcc_short')}</span></a>}
      </div>
      <div key={panels[idx].id} className="pager-body" {...swipe}>
        <PanelBoundary message={t('card_failed')}>{panels[idx].body}</PanelBoundary>
      </div>
    </div>
  )
}

// The result fills in from the top, one part per frame, so a slow phone answers a tap in between instead of freezing
function useParts(n, key) {
  const [part, setPart] = useState({ key, at: 1 })
  const at = part.key === key ? part.at : 1
  useEffect(() => {
    if (at >= n) return
    let id = 0
    const raf = requestAnimationFrame(() => { id = setTimeout(() => setPart({ key, at: at + 1 }), 0) })
    const slow = setTimeout(() => setPart({ key, at: at + 1 }), 250)      // no frames are drawn in a hidden tab
    return () => { cancelAnimationFrame(raf); clearTimeout(id); clearTimeout(slow) }
  }, [n, key, at])
  return at
}

export default function ResultCard({ ana: rawAna, cls, img64, speaking, onReadAloud, onStop, chat, place, onPlace, onLogSpray, sprayLog, onPassport, onSwitchMode, onFoodAnswer, onConfirm, onRetake, harvest }) {
  const t = useT()
  const lang = useContext(LangCtx)
  const wide = useWide()
  // Organic and natural farms (My farm) never see a synthetic spray, even in the ready-made sample advice
  const noChem = cls.mode === 'crop' && ['organic', 'natural'].includes(LS.get('farm', null)?.type)
  const ana = noChem && rawAna ? { ...rawAna, chemical: null, chemical_gap: false } : rawAna
  const [tab, setTab] = useState('today')
  useEffect(() => { setTab(wide ? '' : 'today') }, [img64, wide])      // not on new advice text: a language change must not close the talk
  const part = useParts(4, img64)
  if (!ana || !cls) return null
  const mode  = cls.mode
  const st    = STATUS[cls.status?.type] || STATUS.watch
  const strip = mode === 'crop' && cls.severity !== 'none' && cls.issue_type !== 'healthy' && ana.treat?.length > 0 ? ana.treat.slice(0, 3) : []
  // The remedy photo cards already say "pick off sick leaves" or "water at the base": the numbered list
  // keeps only the steps they do not cover, so Today never says the same thing twice
  const steps = Array.isArray(ana.today_steps) && strip.length ? ana.today_steps
    : (Array.isArray(ana.steps) ? ana.steps : []).filter(s => !strip.some(it => covers(it.name, s)))
  const logged = mode === 'crop' && ana.chemical && sprayLog?.some(e => e.what.startsWith(ana.chemical.name) && e.d === localDay())
  const stepsTitle = mode === 'crop' ? t('do_today') : mode === 'produce' ? t('handle_right') : t('do_now')
  // Food that needs its history: no verdict until the two questions are answered
  const awaitingFood = mode === 'food' && cls.needs_history && cls.safe !== 'no' && !cls.answers

  // chat replies that recommend a remedy show its photo; tapping it opens the Treat tab
  if (chat && mode === 'crop') chat = React.cloneElement(chat, { treat: ana.treat, onTreat: () => setTab('treat') })
  const today = (
    <div className="ana-main card" style={{ overflow: 'hidden' }}>
      <div style={{ padding: '14px 14px 0' }}>
        <div className="chip-status" style={{ '--st': st.color }}>{React.createElement(STATUS_ICON[cls.status?.type] || STATUS_ICON.watch, { size: 13 })} {mode === 'crop' ? t(`sev_${cls.severity}`) : mode === 'produce' ? t(`g_${cls.grade}`) : ({ yes: t('safe'), check: t('check_first'), no: t('unsafe') }[cls.safe])}</div>
        <p style={{ fontSize: 15, color: 'var(--tx)', lineHeight: 1.45, marginTop: 8 }}>{awaitingFood ? t('fc_need') : ana.summary}</p>
      </div>
      {mode === 'produce' && <div style={{ padding: '8px 14px 0' }}><ShelfRow cls={cls} /></div>}
      {mode === 'produce' && <div style={{ padding: '8px 14px 0' }}><LotGrade cls={cls} /></div>}
      {part > 1 && mode === 'crop' && (
        <div className="today-crop">
          {cls.verify && !cls.verify.agree && cls.verify.other && <LookAlike cls={cls} onConfirm={onConfirm} onRetake={onRetake} />}
          {ana.check_first && <div className="check-first"><Eye size={15} /><span><b>{t('check_first_l')}</b> {ana.check_first}</span></div>}
          {part > 1 && strip.length > 0 && <RemedyStrip items={strip} title={t('rem_title')} onOpen={() => setTab('treat')} />}
          {part > 2 && cls.severity !== 'none' && !cls.unconfirmed && (
            <FieldWalk crop={cls.crop} issue={cls.issue} advice={ana.act_or_watch} hasSpray={!!ana.chemical} onTreat={() => setTab(wide ? 'treat' : 'treat')} />
          )}
        </div>
      )}
      {part > 2 && harvest}
      {awaitingFood && <FoodCheck onAnswer={onFoodAnswer} />}
      {mode === 'food' && cls.answers && (
        <p className="src-line" style={{ margin: '8px 14px 0' }}>
          {t(`fc_${cls.answers.when}`)} · {t(`fc_${cls.answers.kept}`)} · <button className="linkish" onClick={() => onFoodAnswer && onFoodAnswer('', '')}>{t('fc_change')}</button> · <a href={FSSAI_URL} target="_blank" rel="noreferrer">FSSAI</a>
        </p>
      )}
      {part > 2 && steps.length > 0 && <div style={{ padding: '10px 14px 6px' }}><span className="eyebrow">{stepsTitle}</span></div>}
      <div style={{ padding: '0 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {part > 2 && steps.map((s, i) => (
          <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <div className="step-n" style={{ '--sc': st.color }}>{i + 1}</div>
            <div style={{ fontSize: 14, color: 'var(--tx)', lineHeight: 1.42, paddingTop: 1 }}>{String(s).replace(/^step\s*\d+[:.)\-\s]*/i, '')}</div>
          </div>
        ))}
      </div>
      {ana.hazard_note && mode !== 'crop' && (
        <div className="hazard"><AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} /><div>{ana.hazard_note}</div></div>
      )}
      {part > 3 && <div style={{ padding: 14, display: 'flex', gap: 8 }}>
        <span className="desktop-only" style={{ flex: 1, display: 'flex' }}>
          {!speaking ? (
            <button onClick={() => { haptic(10); onReadAloud() }} className="btn btn-ghost btn-sm" style={{ flex: 1, color: st.color }}>
              <Volume2 size={15} /> {t('read_aloud')}
            </button>
          ) : (
            <button onClick={() => { haptic([10, 50, 10]); onStop() }} className="btn btn-ghost btn-sm" style={{ flex: 1, color: '#fca5a5' }}>
              <Square size={15} /> {t('stop_reading')}
            </button>
          )}
        </span>
        <a className="btn btn-ghost btn-sm wa" style={{ flex: 1 }} target="_blank" rel="noreferrer"
           href={`https://wa.me/?text=${encodeURIComponent(waText({ cls, ana, lang, t, place }))}`}>
          <Share2 size={15} /> {t('share_whatsapp')}
        </a>
      </div>}
      {part > 3 && cls.mode !== 'food' && cls.is_target && <ExpertSend text={waText({ cls, ana, lang, t, place })} img64={img64} />}
    </div>
  )

  const both = (...nodes) => <div className="pager-stack">{nodes.filter(Boolean).map((n, i) => <React.Fragment key={i}>{n}</React.Fragment>)}</div>
  // Four tabs per lens: Today · two lens tabs · Ask
  const chemPanel = ana.chemical ? <Chemical chem={ana.chemical} crop={cls.crop} onLog={onLogSpray} logged={logged} /> : ana.chemical_gap ? <NoChemical /> : null
  const sick = cls.severity !== 'none' && cls.issue_type !== 'healthy'
  const mid = ({
    crop: [
      // Treat: what to use (photos + doses), the registered spray, what not to do, and the bottle check as an option
      ...(sick ? [{ id: 'treat', icon: <Pill size={16} />, label: t('tab_treat'), body: both(
          <TreatList items={ana.treat} />, chemPanel,
          <DontPanel dont={ana.dont} hazard={ana.hazard_note} />,
          <BottleOption crop={cls.crop} issue={cls.issue} cropLabel={(lang !== 'en-IN' && cls.crop_local) || cls.crop} />) }] : []),
      { id: 'a', icon: <Info size={16} />, label: t('tab_details'), body: both(
          sick && <Diagnosis cls={cls} why={ana.why} />,
          <HelpPanel callIf={ana.call_if} recheck={ana.recheck} />,
          <ListPanel icon={<Leaf size={14} />} title={t('prevent')} items={ana.prevention} accent="#22c55e" />,
          <Authorities cls={cls} ana={ana} place={place} />) },
      { id: 'b', icon: <CloudSun size={16} />, label: t('tab_weather'), body: <WeatherCard place={place} onPlace={onPlace} /> },
    ],
    produce: [
      { id: 'm', icon: <Store size={16} />, label: t('tab_market'), body: <Market cls={cls} ana={ana} place={place} /> },
      { id: 'd', icon: <QrCode size={16} />, label: t('tab_passport'), body: both(<PassportCTA onPassport={onPassport} />, <Authorities cls={cls} ana={ana} place={place} />) },
    ],
    food: [
      { id: 'a', icon: <ShieldCheck size={16} />, label: t('tab_safety'), body: both(<Safety cls={cls} />,
          <Routes routes={FOOD_ROUTES} pick={cls.route} title={t('keep_out_bin')} extra={<>
            {ana.storage && <p className="muted note"><Snowflake size={14} /> <span>{ana.storage}</span></p>}
            {cls.safe !== 'no' && <GiveAway />}
          </>} />) },
      { id: 'c', icon: <Utensils size={16} />, label: t('tab_recipes'), body: both(
          <ListPanel icon={<Utensils size={14} />} title={t('use_it_up')} items={ana.uses} accent="#f97316" />,
          <LoopCard onCrop={() => onSwitchMode('crop')} />, <Authorities cls={cls} ana={ana} place={place} />) },
    ],
  }[mode] || [])
  const kcc = mode === 'crop'
  const ask = chat ? [{ id: 'ask', icon: <MessageCircle size={15} />, label: t('tab_ask'), body: chat }] : []

  if (wide) {
    return (
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="ana-grid ana-wide">
        <div className="ana-col pager-body"><PanelBoundary message={t('card_failed')}>{today}</PanelBoundary></div>
        <Pager panels={[...mid, ...ask]} tab={tab} setTab={setTab} kcc={kcc} />
      </motion.div>
    )
  }
  const panels = [
    { id: 'today', icon: <ListChecks size={15} />, label: t('tab_today'), body: today },
    ...mid,
    ...ask,
  ]
  return <Pager panels={panels} tab={tab} setTab={setTab} kcc={kcc} />
}
