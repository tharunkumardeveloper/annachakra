import React, { useState } from 'react'
import { motion } from 'framer-motion'
import {
  Volume2, Square, AlertTriangle, Stethoscope, FlaskConical, ShieldCheck, Phone, Sprout,
  PackageCheck, Timer, Route, Lightbulb, QrCode, Utensils, Recycle, CheckCircle2, Leaf, Share2,
} from 'lucide-react'
import { STATUS, SEVERITY, GRADE, PRODUCE_ROUTES, FOOD_ROUTES, HELPLINES } from '../constants.js'
import WeatherCard from './WeatherCard.jsx'
import Authorities from './Authorities.jsx'
import { useT } from '../i18n.js'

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
function Chemical({ chem, crop, onLog, logged }) {
  const t = useT()
  const [tank, setTank] = useState(15)
  const [acres, setAcres] = useState(1)
  if (!chem) return null
  const per = chem.dose_value ? +(chem.dose_value * tank).toFixed(1) : null
  const tanksPerAcre = Math.ceil(200 / tank)          // ~200 L spray volume per acre (knapsack, field crops)
  const total = chem.dose_value ? +(chem.dose_value * 200 * acres).toFixed(0) : null
  return (
    <div className="panel">
      <div className="panel-h"><FlaskConical size={14} /> {t('keeps_spreading')}</div>
      <div style={{ fontWeight: 700, fontSize: 15 }}>{chem.name}</div>
      {chem.note && <p className="muted" style={{ marginTop: 4 }}>{chem.note}</p>}
      {per && (
        <div className="dose">
          <div className="dose-row">
            <label>Tank <select value={tank} onChange={e => setTank(+e.target.value)}>{TANKS.map(t => <option key={t} value={t}>{t} L</option>)}</select></label>
            <label>Field <select value={acres} onChange={e => setAcres(+e.target.value)}>{[0.5, 1, 2, 3, 5].map(a => <option key={a} value={a}>{a} acre{a === 1 ? '' : 's'}</option>)}</select></label>
          </div>
          <div className="dose-out">
            <div><b>{per} {chem.dose_unit}</b><span>{t('per_tank')} · {tank} L</span></div>
            <div><b>{Math.ceil(tanksPerAcre * acres)}</b><span>{t('tanks_for')} · {acres} ac</span></div>
            <div><b>{total >= 1000 ? `${(total / 1000).toFixed(1)} ${chem.dose_unit === 'ml' ? 'L' : 'kg'}` : `${total} ${chem.dose_unit}`}</b><span>{t('to_buy')}</span></div>
          </div>
        </div>
      )}
      {chem.phi_days != null && (
        <div className="phi"><Timer size={14} style={{ flex: 'none' }} /><span>Wait <b>{chem.phi_days} days</b> after spraying before you harvest (pre-harvest interval).</span></div>
      )}
      <button className="btn btn-ghost btn-sm" style={{ marginTop: 10, width: '100%' }} disabled={logged}
        onClick={() => { haptic(10); onLog({ d: new Date().toISOString().slice(0, 10), what: `${chem.name}${chem.dose_value ? ` ${chem.dose_value} ${chem.dose_unit}/L` : ''}`, organic: false, phi: chem.phi_days || 0, crop }) }}>
        {logged ? <><CheckCircle2 size={15} /> {t('added_log')}</> : <><QrCode size={15} /> {t('sprayed_this')}</>}
      </button>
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
        <div><span>🌡️ {t('room_temp')}</span><div className="bar"><motion.i initial={{ width: 0 }} animate={{ width: `${(cls.shelf_ambient / max) * 100}%` }} style={{ background: '#f97316' }} /></div><b>{cls.shelf_ambient} d</b></div>
        <div><span>❄️ {t('cool_store')}</span><div className="bar"><motion.i initial={{ width: 0 }} animate={{ width: `${(cls.shelf_cool / max) * 100}%` }} style={{ background: '#38bdf8' }} /></div><b>{cls.shelf_cool} d</b></div>
      </div>
      {cls.defects?.length > 0 && <div className="chips" style={{ marginTop: 10 }}>{cls.defects.map(d => <span key={d} className="chip">⚠ {d}</span>)}</div>}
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
              <span className="route-e">{r.emoji}</span>
              <div style={{ minWidth: 0 }}>
                <div className="route-l">{t(r.k)}{on && <em>{t('recommended')}</em>}</div>
                <div className="route-s">{r.sub}</div>
              </div>
            </div>
          )
        })}
      </div>
      {reason && <p className="muted" style={{ marginTop: 10 }}>💡 {reason}</p>}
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
      {cls.spoilage_signs?.length > 0 && <div className="chips" style={{ marginTop: 10 }}>{cls.spoilage_signs.map(d => <span key={d} className="chip">⚠ {d}</span>)}</div>}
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
  const chem = ana.chemical ? `\n🧪 ${ana.chemical.name}${ana.chemical.dose_value ? ` ${ana.chemical.dose_value} ${ana.chemical.dose_unit}/L` : ''}${ana.chemical.phi_days != null ? ` · wait ${ana.chemical.phi_days} days before harvest` : ''}` : ''
  return `${head}\n${ana.summary || ''}\n\n${steps}${chem}\n\n— AnnaChakra (${location.origin})`
}

// ── Shared shell ─────────────────────────────────────────────────────────────
export default function ResultCard({ ana, cls, speaking, onReadAloud, onStop, chat, place, onPlace, onLogSpray, sprayLog, onPassport, onSwitchMode }) {
  const t = useT()
  if (!ana || !cls) return null
  const mode  = cls.mode
  const st    = STATUS[cls.status?.type] || STATUS.watch
  const steps = Array.isArray(ana.steps) ? ana.steps : []
  const logged = mode === 'crop' && ana.chemical && sprayLog?.some(e => e.what.startsWith(ana.chemical.name) && e.d === new Date().toISOString().slice(0, 10))
  const stepsTitle = mode === 'crop' ? t('do_today') : mode === 'produce' ? t('handle_right') : t('do_now')

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="ana-grid">
      <div className="ana-col">
        <motion.div variants={item} className="ana-main card" style={{ overflow: 'hidden' }}>
          <div style={{ padding: '14px 14px 0' }}>
            <div className="chip-status" style={{ '--st': st.color }}>{st.emoji} {mode === 'crop' ? t(`sev_${cls.severity}`) : mode === 'produce' ? (GRADE[cls.grade]?.label || 'Graded') : ({ yes: t('safe'), check: t('check_first'), no: t('unsafe') }[cls.safe])}</div>
            <p style={{ fontSize: 14, color: 'var(--tx)', lineHeight: 1.55, marginTop: 8 }}>{ana.summary}</p>
          </div>
          <div style={{ padding: '14px 14px 6px' }}><span className="eyebrow">{stepsTitle}</span></div>
          <div style={{ padding: '0 14px', display: 'flex', flexDirection: 'column', gap: 9 }}>
            {steps.map((s, i) => (
              <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <div className="step-n" style={{ background: `linear-gradient(135deg, ${st.color}, ${st.color}bb)`, boxShadow: `0 2px 8px ${st.glow}` }}>{i + 1}</div>
                <div style={{ fontSize: 13.5, color: 'var(--tx)', lineHeight: 1.6, paddingTop: 1 }}>{String(s).replace(/^step\s*\d+[:.)\-\s]*/i, '')}</div>
              </div>
            ))}
          </div>
          {ana.hazard_note && (
            <div className="hazard"><AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} /><div>{ana.hazard_note}</div></div>
          )}
          <div className="desktop-only" style={{ padding: 14, display: 'flex', gap: 8 }}>
            {!speaking ? (
              <button onClick={() => { haptic(10); onReadAloud() }} className="btn btn-ghost btn-sm" style={{ flex: 1, color: st.color }}>
                <Volume2 size={15} /> {t('read_aloud')}
              </button>
            ) : (
              <button onClick={() => { haptic([10, 50, 10]); onStop() }} className="btn btn-ghost btn-sm" style={{ flex: 1, color: '#fca5a5' }}>
                <Square size={15} /> {t('stop_reading')}
              </button>
            )}
          </div>
          <div style={{ padding: '0 14px 14px' }}>
            <a className="btn btn-ghost btn-sm wa" style={{ width: '100%' }} target="_blank" rel="noreferrer"
               href={`https://wa.me/?text=${encodeURIComponent(shareText(cls, ana))}`}>
              <Share2 size={15} /> {t('share_whatsapp')}
            </a>
          </div>
        </motion.div>
        {chat && <motion.div variants={item}>{chat}</motion.div>}
      </div>

      <div className="ana-side">
        {mode === 'crop' && <>
          {cls.severity !== 'none' && <P><Diagnosis cls={cls} /></P>}
          <P><WeatherCard place={place} onPlace={onPlace} /></P>
          <P><Chemical chem={ana.chemical} crop={cls.crop} onLog={onLogSpray} logged={logged} /></P>
          <P><ListPanel icon={<Leaf size={14} />} title={t('prevent')} items={ana.prevention} accent="#22c55e" /></P>
          <P><Helpline /></P>
          <P><Authorities mode="crop" /></P>
        </>}

        {mode === 'produce' && <>
          <P><Quality cls={cls} /></P>
          <P><Routes routes={PRODUCE_ROUTES} pick={cls.route} reason={ana.route_reason} title={t('best_move')}
                     extra={ana.storage && <p className="muted" style={{ marginTop: 6 }}>❄️ {ana.storage}</p>} /></P>
          <P><ListPanel icon={<Lightbulb size={14} />} title={t('lower_grades')} items={ana.value_ideas} accent="#eab308" /></P>
          <P><PassportCTA onPassport={onPassport} /></P>
          <P><Authorities mode="produce" /></P>
        </>}

        {mode === 'food' && <>
          <P><Safety cls={cls} /></P>
          <P><Routes routes={FOOD_ROUTES} pick={cls.route} title={t('keep_out_bin')}
                     extra={ana.storage && <p className="muted" style={{ marginTop: 10 }}>❄️ {ana.storage}</p>} /></P>
          <P><ListPanel icon={<Utensils size={14} />} title={t('use_it_up')} items={ana.uses} accent="#f97316" /></P>
          <P><LoopCard onCrop={() => onSwitchMode('crop')} /></P>
          <P><Authorities mode="food" /></P>
        </>}
      </div>
    </motion.div>
  )
}
