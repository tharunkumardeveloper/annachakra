import React, { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Volume2, Square, AlertTriangle, BadgeCheck, HandCoins, Stethoscope, FlaskConical, ShieldCheck, Phone, Sprout,
  PackageCheck, Timer, Route, Lightbulb, QrCode, Utensils, Recycle, CheckCircle2, Leaf, Share2, MessageCircle, CloudSun, Thermometer, Snowflake, IndianRupee,
} from 'lucide-react'
import { STATUS, SEVERITY, GRADE, PRODUCE_ROUTES, FOOD_ROUTES, HELPLINES } from '../constants.js'
import WeatherCard from './WeatherCard.jsx'
import Authorities from './Authorities.jsx'
import { useT } from '../i18n.js'
import { ROUTE_ICON, STATUS_ICON, Tile } from '../icons.jsx'
import MandiPrices from './MandiPrices.jsx'
import SellCheck from './SellCheck.jsx'
import FoodCheck from './FoodCheck.jsx'
import { FSSAI_URL } from '../foodRules.js'

const haptic = (p) => { try { navigator.vibrate?.(p) } catch {} }
const item = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }
const container = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { staggerChildren: .06 } } }
const P = ({ children }) => <motion.div variants={item}>{children}</motion.div>

// ── Crop Doctor ──────────────────────────────────────────────────────────────
function Diagnosis({ cls }) {
  const t = useT()
  const sev = SEVERITY[cls.severity] || SEVERITY.moderate
  const col = STATUS[cls.status?.type]?.color || '#f97316'
  return (
    <div className="panel">
      <div className="panel-h"><Stethoscope size={14} /> {t('diagnosis')}</div>
      <div className="kv">
        <span>{t('crop_l')}</span><b style={{ textTransform: 'capitalize' }}>{cls.crop}</b>
        <span>{t('problem')}</span><b>{cls.issue}</b>
        {cls.cause && <><span>{t('cause')}</span><b>{cls.cause}</b></>}
      </div>
      <div style={{ marginTop: 12 }}>
        <div className="meter-label"><span>{t('severity')}: <b style={{ color: col }}>{t(`sev_${cls.severity}`)}</b></span><span>{cls.affected_pct}% of leaf area</span></div>
        <div className="meter"><motion.span initial={{ width: 0 }} animate={{ width: `${sev.pct}%` }} transition={{ duration: .8, ease: [0.22, 1, 0.36, 1] }} style={{ background: `linear-gradient(90deg, #22c55e, #eab308, ${col})` }} /></div>
      </div>
      {cls.signs?.length > 0 && (
        <div className="chips" style={{ marginTop: 10 }}>{cls.signs.map(s => <span key={s} className="chip">🔎 {s}</span>)}</div>
      )}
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
      {chem.note && <p className="muted" style={{ marginTop: 4 }}>{chem.note}</p>}
      {lo != null && (
        <div className="dose">
          <div className="dose-row">
            <label>{t('tank')} <select value={tank} onChange={e => setTank(+e.target.value)}>{TANKS.map(t => <option key={t} value={t}>{t} L</option>)}</select></label>
            <label>{t('field')} <select value={acres} onChange={e => setAcres(+e.target.value)}>{[0.5, 1, 2, 3, 5].map(a => <option key={a} value={a}>{a} ac</option>)}</select></label>
          </div>
          <div className="dose-out">
            <div><b>{range(lo * tank, hi * tank, u)}</b><span>{t('per_tank')} · {tank} L</span></div>
            <div><b>{Math.ceil(tanksPerAcre * acres)}</b><span>{t('tanks_for')} · {acres} ac</span></div>
            <div><b>{lo === hi ? buy(lo) : `${buy(lo)}–${buy(hi)}`}</b><span>{t('to_buy')}</span></div>
          </div>
        </div>
      )}
      <div className="phi"><Timer size={14} style={{ flex: 'none' }} />
        {chem.phi_days != null
          ? <span>{t('phi_wait')}: <b>{chem.phi_days} {t('days')}</b></span>
          : <span>{t('phi_unstated')}</span>}
      </div>
      <p className="src-line">{t('label_dose')}: {chem.label_dose} · <a href={chem.source_url} target="_blank" rel="noreferrer">{chem.source}</a></p>
      {chem.alternatives?.length > 0 && <p className="src-line">{t('also_registered')}: {chem.alternatives.map(a => a.name).join(', ')}</p>}
      <button className="btn btn-ghost btn-sm" style={{ marginTop: 10, width: '100%' }} disabled={logged}
        onClick={() => { haptic(10); onLog({ d: new Date().toISOString().slice(0, 10), what: `${chem.name}${lo != null ? ` ${range(lo, hi, u)}/L` : ''}`, organic: chem.kind === 'bio-insecticide', phi: chem.phi_days || 0, crop }) }}>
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
      <p style={{ fontSize: 13.5, lineHeight: 1.55 }}>{t('no_reg_match')}</p>
      <a className="btn btn-primary btn-sm" style={{ marginTop: 10, width: '100%' }} href="tel:18001801551"><Phone size={15} /> {t('call_kcc')}</a>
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

function Helpline() {
  const t = useT()
  return (
    <div className="panel helpline">
      <Phone size={16} />
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 700, fontSize: 13.5 }}>{t('human_expert')}</div>
        <div className="muted">{HELPLINES[0].name} · {HELPLINES[0].note}</div>
      </div>
      <a className="btn btn-ghost btn-sm" href={`tel:${HELPLINES[0].number.replace(/-/g, '')}`}>{HELPLINES[0].number}</a>
    </div>
  )
}

// ── Harvest Grade ────────────────────────────────────────────────────────────
function Quality({ cls }) {
  const t = useT()
  const g = GRADE[cls.grade] || GRADE.B
  const max = Math.max(cls.shelf_cool, cls.shelf_ambient, 1)
  return (
    <div className="panel">
      <div className="panel-h"><PackageCheck size={14} /> {t('quality')}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div className="grade" style={{ '--g': g.color }}>{cls.grade}</div>
        <div>
          <div style={{ fontWeight: 700 }}>{g.label}</div>
          <div className="muted" style={{ textTransform: 'capitalize' }}>{cls.ripeness} · {cls.uniformity} uniformity{cls.variety ? ` · ${cls.variety}` : ''}</div>
        </div>
      </div>
      <div className="shelf">
        <div><span><Thermometer size={13} /> {t('room_temp')}</span><div className="bar"><motion.i initial={{ width: 0 }} animate={{ width: `${(cls.shelf_ambient / max) * 100}%` }} style={{ background: '#f97316' }} /></div><b>{cls.shelf_ambient} d</b></div>
        <div><span><Snowflake size={13} /> {t('cool_store')}</span><div className="bar"><motion.i initial={{ width: 0 }} animate={{ width: `${(cls.shelf_cool / max) * 100}%` }} style={{ background: '#38bdf8' }} /></div><b>{cls.shelf_cool} d</b></div>
      </div>
      {cls.defects?.length > 0 && <div className="chips" style={{ marginTop: 10 }}>{cls.defects.map(d => <span key={d} className="chip">{d}</span>)}</div>}
    </div>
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
              <Tile icon={ROUTE_ICON[r.id]} color={on ? 'var(--ac)' : 'var(--tx3)'} size={30} />
              <div style={{ minWidth: 0 }}>
                <div className="route-l">{t(r.k)}{on && <em>{t('recommended')}</em>}</div>
                <div className="route-s">{r.sub}</div>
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

function PassportCTA({ onPassport }) {
  const t = useT()
  return (
    <div className="panel cta">
      <div className="panel-h"><QrCode size={14} /> {t('passport')}</div>
      <p className="muted">Give this batch a tamper-proof QR. Buyers scan it to see your farm, harvest date, this AI grade and your honest spray log, so they pay more for proven quality.</p>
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
          <div className="muted">{cls.safe === 'no' ? 'Keep it away from people and pets' : `About ${cls.days_left} day${cls.days_left === 1 ? '' : 's'} left in the fridge`} · <span style={{ textTransform: 'capitalize' }}>{String(cls.condition).replace('_', ' ')}</span></div>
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
        <div style={{ fontWeight: 700, fontSize: 13.5 }}>{t('closing_loop')}</div>
        <div className="muted">Food that can’t be eaten becomes compost, and compost feeds the next crop. That’s the AnnaChakra: seed → harvest → plate → soil.</div>
      </div>
      {onCrop && <button className="btn btn-ghost btn-sm" onClick={onCrop}><Sprout size={15} /> {t('crop')}</button>}
    </div>
  )
}

// Plain-text summary for WhatsApp — the channel farmers already use with family, dealers and buyers
function shareText(cls, ana) {
  const head = cls.mode === 'crop' ? `🌱 ${cls.crop}: ${cls.issue}` : cls.mode === 'produce' ? `🧺 ${cls.item}: Grade ${cls.grade}` : `🍲 ${cls.item}`
  const steps = (ana.steps || []).map((s, i) => `${i + 1}. ${s}`).join('\n')
  const chem = ana.chemical ? `\n🧪 ${ana.chemical.name}${ana.chemical.per_litre ? ` ${range(ana.chemical.per_litre[0], ana.chemical.per_litre[1], ana.chemical.unit)}/L` : ''}${ana.chemical.phi_days != null ? ` · wait ${ana.chemical.phi_days} days before harvest` : ''}` : ''
  return `${head}\n${ana.summary || ''}\n\n${steps}${chem}\n\n— AnnaChakra (${location.origin})`
}

// ── Shared shell ─────────────────────────────────────────────────────────────
// Wide screens show "Today" + chat in the middle column and tab the rest on the right;
// everything narrower gets one swipeable pager, so no screen needs a long scroll.
function useWide() {
  const q = '(min-width: 1280px) and (min-height: 800px)'
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches)
  useEffect(() => {
    const m = window.matchMedia(q); const on = () => setWide(m.matches)
    m.addEventListener('change', on); return () => m.removeEventListener('change', on)
  }, [])
  return wide
}

function Pager({ panels, tab, setTab }) {
  const idx = Math.max(0, panels.findIndex(p => p.id === tab))
  const go = (d) => { const n = panels[idx + d]; if (n) { haptic(8); setTab(n.id) } }
  return (
    <div className="pager">
      <div className="pager-tabs" role="tablist">
        {panels.map(p => (
          <motion.button layout transition={{ type: 'spring', damping: 30, stiffness: 360 }} key={p.id} title={p.label} aria-label={p.label} role="tab" aria-selected={p.id === panels[idx].id} className={`pager-tab${p.id === panels[idx].id ? ' on' : ''}`} onClick={() => setTab(p.id)}>
            {p.id === panels[idx].id && <motion.span layoutId="pager-pill" className="pager-pill" transition={{ type: 'spring', damping: 28, stiffness: 340 }} />}
            <span className="pager-ic">{p.icon}</span><span className="pager-l">{p.label}</span>
          </motion.button>
        ))}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={panels[idx].id} className="pager-body"
          initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -18 }} transition={{ duration: 0.18 }}
          drag="x" dragDirectionLock dragConstraints={{ left: 0, right: 0 }} dragElastic={0.18}
          onDragEnd={(_, info) => { if (info.offset.x < -70) go(1); else if (info.offset.x > 70) go(-1) }}>
          {panels[idx].body}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

export default function ResultCard({ ana, cls, speaking, onReadAloud, onStop, chat, place, onPlace, onLogSpray, sprayLog, onPassport, onSwitchMode, onFoodAnswer }) {
  const t = useT()
  const wide = useWide()
  const [tab, setTab] = useState('today')
  useEffect(() => { setTab(wide ? '' : 'today') }, [ana, wide])
  if (!ana || !cls) return null
  const mode  = cls.mode
  const st    = STATUS[cls.status?.type] || STATUS.watch
  const steps = Array.isArray(ana.steps) ? ana.steps : []
  const logged = mode === 'crop' && ana.chemical && sprayLog?.some(e => e.what.startsWith(ana.chemical.name) && e.d === new Date().toISOString().slice(0, 10))
  const stepsTitle = mode === 'crop' ? t('do_today') : mode === 'produce' ? t('handle_right') : t('do_now')

  const today = (
    <div className="ana-main card" style={{ overflow: 'hidden' }}>
      <div style={{ padding: '14px 14px 0' }}>
        <div className="chip-status" style={{ '--st': st.color }}>{React.createElement(STATUS_ICON[cls.status?.type] || STATUS_ICON.watch, { size: 13 })} {mode === 'crop' ? t(`sev_${cls.severity}`) : mode === 'produce' ? (GRADE[cls.grade]?.label || 'Graded') : ({ yes: t('safe'), check: t('check_first'), no: t('unsafe') }[cls.safe])}</div>
        <p style={{ fontSize: 14, color: 'var(--tx)', lineHeight: 1.55, marginTop: 8 }}>{ana.summary}</p>
      </div>
      {mode === 'food' && cls.needs_history && cls.safe !== 'no' && !cls.answers && <FoodCheck onAnswer={onFoodAnswer} />}
      {mode === 'food' && cls.answers && (
        <p className="src-line" style={{ margin: '8px 14px 0' }}>
          {t(`fc_${cls.answers.when}`)} · {t(`fc_${cls.answers.kept}`)} · <button className="linkish" onClick={() => onFoodAnswer && onFoodAnswer('', '')}>{t('fc_change')}</button> · <a href={FSSAI_URL} target="_blank" rel="noreferrer">FSSAI</a>
        </p>
      )}
      {steps.length > 0 && <div style={{ padding: '12px 14px 6px' }}><span className="eyebrow">{stepsTitle}</span></div>}
      <div style={{ padding: '0 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {steps.map((s, i) => (
          <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <div className="step-n" style={{ background: `linear-gradient(135deg, ${st.color}, ${st.color}bb)`, boxShadow: `0 2px 8px ${st.glow}` }}>{i + 1}</div>
            <div style={{ fontSize: 13.5, color: 'var(--tx)', lineHeight: 1.55, paddingTop: 1 }}>{String(s).replace(/^step\s*\d+[:.)\-\s]*/i, '')}</div>
          </div>
        ))}
      </div>
      {ana.hazard_note && (
        <div className="hazard"><AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} /><div>{ana.hazard_note}</div></div>
      )}
      <div style={{ padding: 14, display: 'flex', gap: 8 }}>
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
           href={`https://wa.me/?text=${encodeURIComponent(shareText(cls, ana))}`}>
          <Share2 size={15} /> {t('share_whatsapp')}
        </a>
      </div>
    </div>
  )

  const both = (...nodes) => <div className="pager-stack">{nodes.filter(Boolean).map((n, i) => <React.Fragment key={i}>{n}</React.Fragment>)}</div>
  // One short section per tab, so every tab fits on one screen
  const mid = ({
    crop: [
      cls.severity !== 'none' && { id: 'a', icon: <Stethoscope size={16} />, label: t('tab_diagnosis'), body: <Diagnosis cls={cls} /> },
      { id: 'b', icon: <CloudSun size={16} />, label: t('tab_weather'), body: <WeatherCard place={place} onPlace={onPlace} /> },
      ana.chemical ? { id: 'c', icon: <FlaskConical size={16} />, label: t('tab_dose'), body: <Chemical chem={ana.chemical} crop={cls.crop} onLog={onLogSpray} logged={logged} /> }
        : ana.chemical_gap && { id: 'c', icon: <FlaskConical size={16} />, label: t('tab_dose'), body: <NoChemical /> },
      ana.prevention?.length && { id: 'd', icon: <Leaf size={16} />, label: t('tab_prevent'), body: <ListPanel icon={<Leaf size={14} />} title={t('prevent')} items={ana.prevention} accent="#22c55e" /> },
      { id: 'e', icon: <Phone size={16} />, label: t('tab_help'), body: both(<Helpline />, <Authorities mode="crop" />) },
    ],
    produce: [
      { id: 'a', icon: <PackageCheck size={16} />, label: t('tab_quality'), body: <Quality cls={cls} /> },
      { id: 'b', icon: <Route size={16} />, label: t('tab_next'), body: both(<Routes routes={PRODUCE_ROUTES} pick={cls.route} reason={ana.route_reason} title={t('best_move')} extra={ana.storage && <p className="muted note"><Snowflake size={14} /> <span>{ana.storage}</span></p>} />,
          ana.value_ideas?.length > 0 && <ListPanel icon={<Lightbulb size={14} />} title={t('lower_grades')} items={ana.value_ideas} accent="#eab308" />) },
      { id: 'p', icon: <IndianRupee size={16} />, label: t('tab_prices'), body: <MandiPrices item={cls.item} place={place} /> },
      { id: 's', icon: <HandCoins size={16} />, label: t('tab_sell'), body: <SellCheck item={cls.item} place={place} /> },
      { id: 'd', icon: <QrCode size={16} />, label: t('tab_passport'), body: both(<PassportCTA onPassport={onPassport} />, <Authorities mode="produce" />) },
    ],
    food: [
      { id: 'a', icon: <ShieldCheck size={16} />, label: t('tab_safety'), body: <Safety cls={cls} /> },
      { id: 'b', icon: <Route size={16} />, label: t('tab_next'), body: <Routes routes={FOOD_ROUTES} pick={cls.route} title={t('keep_out_bin')} extra={ana.storage && <p className="muted note"><Snowflake size={14} /> <span>{ana.storage}</span></p>} /> },
      ana.uses?.length && { id: 'c', icon: <Utensils size={16} />, label: t('tab_recipes'), body: <ListPanel icon={<Utensils size={14} />} title={t('use_it_up')} items={ana.uses} accent="#f97316" /> },
      { id: 'd', icon: <Recycle size={16} />, label: t('tab_loop'), body: both(<LoopCard onCrop={() => onSwitchMode('crop')} />, <Authorities mode="food" />) },
    ],
  }[mode] || []).filter(Boolean)

  if (wide) {
    return (
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="ana-grid ana-wide">
        <div className="ana-col pager-body">{today}{chat}</div>
        <Pager panels={mid} tab={tab} setTab={setTab} />
      </motion.div>
    )
  }
  const panels = [
    { id: 'today', icon: <CheckCircle2 size={15} />, label: t('tab_today'), body: today },
    ...mid,
    ...(chat ? [{ id: 'ask', icon: <MessageCircle size={15} />, label: t('tab_ask'), body: chat }] : []),
  ]
  return <Pager panels={panels} tab={tab} setTab={setTab} />
}
