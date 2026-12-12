import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Camera, ChevronRight, Type } from 'lucide-react'
import { useT } from '../i18n.js'
import { LS } from '../useStore.js'
import { Grid } from './LanguagePicker.jsx'
import { Setup } from './FarmBrief.jsx'
import { saveFarm } from '../plots.js'

// The outline a farmer fills with one leaf: the same shape is drawn over the live camera
export const LeafOutline = ({ size = 120 }) => (
  <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-hidden="true">
    <path d="M60 10C30 30 20 60 32 88c6 14 18 22 28 22s22-8 28-22c12-28 2-58-28-78Z" stroke="currentColor" strokeWidth="3" strokeDasharray="7 6" strokeLinejoin="round" />
    <path d="M60 22v86M60 48l-14-10M60 64l16-12M60 80l-16-10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" opacity=".6" />
  </svg>
)

// First open: language, text size and crop, then straight to the first photo. Every step can be skipped.
export default function Welcome({ lang, onLang, place, onDone, onPhoto }) {
  const t = useT()
  const [step, setStep] = useState(0)
  const [size, setSize] = useState(() => LS.get('textSize', 'm'))
  const finish = (photo) => { LS.set('welcomed', true); onDone(); if (photo) setTimeout(onPhoto, 150) }
  const pickSize = (s) => { setSize(s); LS.set('textSize', s); document.documentElement.dataset.ts = s }
  return (
    <motion.div className="welcome" role="dialog" aria-modal="true" aria-label={t('wl_title')} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="wl-card">
        <div className="wl-dots" aria-hidden="true">{[0, 1, 2].map(i => <i key={i} className={i === step ? 'on' : i < step ? 'done' : ''} />)}</div>
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: .22 }}>
            {step === 0 && (
              <>
                <h2 className="wl-h">{t('wl_lang')}</h2>
                <Grid lang={lang} onPick={(l) => { onLang(l); setStep(1) }} />
                <div className="wl-size">
                  <span><Type size={15} /> {t('text_size')}</span>
                  <div className="wl-seg" role="radiogroup" aria-label={t('text_size')}>
                    {[['m', 'A', t('wl_size_m')], ['l', 'A+', t('wl_size_l')]].map(([v, a, l]) => (
                      <button key={v} role="radio" aria-checked={size === v} className={size === v ? 'on' : ''} onClick={() => pickSize(v)}>
                        <b style={{ fontSize: v === 'l' ? 20 : 16 }}>{a}</b> {l}
                      </button>
                    ))}
                  </div>
                </div>
                <button className="btn btn-primary wl-next" onClick={() => setStep(1)}>{t('wl_next')} <ChevronRight size={16} /></button>
              </>
            )}
            {step === 1 && (
              <>
                <h2 className="wl-h">{t('wl_crop')}</h2>
                <Setup farm={null} place={place} onSave={(f) => { saveFarm(f, true); setStep(2) }} onCancel={() => setStep(2)} />
                <button className="linkish wl-skip" onClick={() => setStep(2)}>{t('wl_skip')}</button>
              </>
            )}
            {step === 2 && (
              <div className="wl-photo">
                <h2 className="wl-h">{t('wl_photo')}</h2>
                <span className="wl-leaf"><LeafOutline size={130} /></span>
                <ul className="wl-tips">
                  <li>{t('wl_tip1')}</li><li>{t('wl_tip2')}</li><li>{t('wl_tip3')}</li>
                </ul>
                <button className="btn btn-primary wl-next" onClick={() => finish(true)}><Camera size={17} /> {t('take_photo')}</button>
                <button className="linkish wl-skip" onClick={() => finish(false)}>{t('wl_later')}</button>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
        {step < 2 && <button className="linkish wl-skip all" onClick={() => finish(false)}>{t('wl_skip_all')}</button>}
      </div>
    </motion.div>
  )
}
