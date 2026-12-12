import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Footprints, Sprout, RotateCcw, Phone, FlaskConical, Eye } from 'lucide-react'
import { useT } from '../i18n.js'
import { LS } from '../useStore.js'

const haptic = (p) => { try { navigator.vibrate?.(p) } catch {} }

// One leaf is not the field. Walk the field, look at 10 plants, tap the sick ones:
// few -> remove by hand and watch, some -> treat the patch today, most -> registered spray or KCC.
export default function FieldWalk({ crop, issue, advice, hasSpray, onTreat }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [sick, setSick] = useState(() => Array(10).fill(false))
  const [done, setDone] = useState(false)
  const n = sick.filter(Boolean).length
  const level = n <= 2 ? 'few' : n <= 5 ? 'some' : 'many'
  const col = { few: '#22c55e', some: '#eab308', many: '#ef4444' }[level]

  const finish = () => {
    haptic([10, 40, 20]); setDone(true)
    const log = LS.get('fieldWalks', [])
    LS.set('fieldWalks', [{ d: new Date().toISOString().slice(0, 10), crop, issue, sick: n }, ...log].slice(0, 30))
  }
  const reset = () => { setSick(Array(10).fill(false)); setDone(false) }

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
      {!done && <p className="fw-hint">{t('fw_hint')}</p>}
      <div className="fw-grid" role="group" aria-label={t('fw_title')}>
        {sick.map((s, i) => (
          <motion.button key={i} whileTap={{ scale: 0.88 }} disabled={done}
            className={`fw-plant${s ? ' sick' : ''}`} aria-pressed={s} aria-label={`${t('fw_plant')} ${i + 1}`}
            onClick={() => { haptic(8); setSick(a => a.map((v, k) => (k === i ? !v : v))) }}>
            <Sprout size={18} strokeWidth={2} />
            <span>{i + 1}</span>
          </motion.button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        {!done ? (
          <motion.button key="go" className="btn btn-primary btn-sm fw-done" onClick={finish} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {t('fw_decide')}
          </motion.button>
        ) : (
          <motion.div key="res" className="fw-res" style={{ '--fc': col }} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}>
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
