import React, { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Footprints, Sprout, RotateCcw, Phone, FlaskConical, Eye } from 'lucide-react'
import { useT } from '../i18n.js'
import { LS } from '../useStore.js'
import { localDay } from '../day.js'

const haptic = (p) => { try { navigator.vibrate?.(p) } catch {} }

// One leaf is not the field. Walk the field, look at 10 plants, tap the sick ones:
// few -> remove by hand and watch, some -> treat the patch today, most -> registered spray or KCC.
export default function FieldWalk({ crop, issue, advice, hasSpray, onTreat }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [sick, setSick] = useState(() => Array(10).fill(false))
  const [touched, setTouched] = useState(false)
  const n = sick.filter(Boolean).length
  const level = n <= 2 ? 'few' : n <= 5 ? 'some' : 'many'
  const col = { few: '#22c55e', some: '#eab308', many: '#ef4444' }[level]

  // The decision updates live as plants are tapped; the walk is saved once the taps stop
  useEffect(() => {
    if (!touched) return
    const id = setTimeout(() => {
      const today = localDay()
      const log = LS.get('fieldWalks', []).filter(w => !(w.d === today && w.crop === crop && w.issue === issue))
      LS.set('fieldWalks', [{ d: today, crop, issue, sick: n }, ...log].slice(0, 30))
    }, 1500)
    return () => clearTimeout(id)
  }, [n, touched]) // eslint-disable-line react-hooks/exhaustive-deps
  const reset = () => { setSick(Array(10).fill(false)); setTouched(false) }

  if (!open) {
    return (
      <button className="opt-row fw-start" onClick={() => setOpen(true)}>
        <span className="opt-ic" style={{ '--oc': '#38bdf8' }}><Footprints size={16} /></span>
        <span className="opt-txt"><b>{t('fw_title')}</b><small>{advice || t('fw_sub')}</small></span>
        <span className="fw-go">{t('fw_start')}</span>
      </button>
    )
  }
  return (
    <motion.div className="fw" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <div className="fw-head">
        <Footprints size={14} /> <b>{t('fw_title')}</b>
        <span className="fw-count" style={{ color: col }}>{n}/10 {t('fw_sick')}</span>
      </div>
      {!touched && <p className="fw-hint">{t('fw_hint')}</p>}
      <div className="fw-grid" role="group" aria-label={t('fw_title')}>
        {sick.map((s, i) => (
          <motion.button key={i} whileTap={{ scale: 0.88 }}
            className={`fw-plant${s ? ' sick' : ''}`} aria-pressed={s} aria-label={`${t('fw_plant')} ${i + 1}`}
            onClick={() => { haptic(8); setTouched(true); setSick(a => a.map((v, k) => (k === i ? !v : v))) }}>
            <Sprout size={18} strokeWidth={2} />
            <span>{i + 1}</span>
          </motion.button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        {touched && (
          <motion.div key={level} className="fw-res" style={{ '--fc': col }} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} aria-live="polite">
            <div className="fw-verdict">
              {level === 'few' ? <Eye size={18} /> : level === 'some' ? <Sprout size={18} /> : <FlaskConical size={18} />}
              <b>{t(`fw_${level}`)}</b>
            </div>
            <p>{t(`fw_${level}_d`)}{level === 'many' && !hasSpray ? ` ${t('fw_no_spray')}` : ''}</p>
            <div className="fw-acts">
              {level !== 'few' && onTreat && <button className="btn btn-ghost btn-sm" onClick={onTreat}><FlaskConical size={14} /> {t('fw_open_treat')}</button>}
              {level === 'many' && <a className="btn btn-ghost btn-sm" href="tel:18001801551"><Phone size={14} /> KCC</a>}
              <button className="btn btn-ghost btn-sm" onClick={reset} aria-label={t('fw_again')}><RotateCcw size={14} /></button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
