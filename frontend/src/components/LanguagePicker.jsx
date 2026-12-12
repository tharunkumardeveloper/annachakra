import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Languages, ChevronDown, Check, X } from 'lucide-react'
import { LANGUAGES } from '../constants.js'
import { useT } from '../i18n.js'

const useIsPhone = () => {
  const q = '(max-width: 599px)'
  const [m, setM] = useState(() => window.matchMedia?.(q).matches ?? false)
  useEffect(() => {
    const mq = window.matchMedia?.(q); if (!mq) return
    const fn = (e) => setM(e.matches)
    mq.addEventListener('change', fn)
    return () => mq.removeEventListener('change', fn)
  }, [])
  return m
}

export function Grid({ lang, onPick }) {
  const selRef = useRef(null)
  useEffect(() => { selRef.current?.focus({ preventScroll: true }) }, [])
  return (
    <div className="lang-grid" role="listbox" aria-label="Language">
      {LANGUAGES.map(l => {
        const on = l.code === lang.code
        return (
          <button
            key={l.code} ref={on ? selRef : null}
            role="option" aria-selected={on}
            className={`lang-tile${on ? ' on' : ''}`}
            onClick={() => onPick(l)}
            lang={l.code.slice(0, 2)}
          >
            <span className="lang-tile-native">{l.label}</span>
            <span className="lang-tile-name">{l.code === 'en-IN' ? 'Default' : l.name}</span>
            {on && <span className="lang-tile-check"><Check size={12} strokeWidth={3} /></span>}
          </button>
        )
      })}
    </div>
  )
}

// Header language switcher: dropdown on PC, bottom sheet on phones.
// Switching re-translates the current result and speaks it in the new language.
export default function LanguagePicker({ lang, onChange }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const phone   = useIsPhone()
  const wrapRef = useRef(null)
  const current = LANGUAGES.find(l => l.code === lang.code) || LANGUAGES[0]

  useEffect(() => {
    if (!open) return
    const onKey  = (e) => e.key === 'Escape' && setOpen(false)
    const onDown = (e) => { if (!phone && wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false) }
    window.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown) }
  }, [open, phone])

  const pick = (l) => { setOpen(false); if (l.code !== lang.code) onChange(l) }

  const head = (
    <div className="lang-head">
      <div>
        <div className="lang-title">{t('choose_lang')}</div>
        <div className="lang-sub">{t('lang_sub')}</div>
      </div>
      {phone && (
        <button className="btn-icon-sm" onClick={() => setOpen(false)} aria-label="Close"><X size={18} /></button>
      )}
    </div>
  )

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <button
        className={`lang-trigger${open ? ' open' : ''}`}
        onClick={() => setOpen(o => !o)}
        aria-haspopup="listbox" aria-expanded={open}
        aria-label={`Language: ${current.name}`}
      >
        <Languages size={15} className="lang-trigger-icon" />
        <span className="lang-trigger-short">{current.short}</span>
        <span className="lang-trigger-native" lang={current.code.slice(0, 2)}>{current.label}</span>
        <ChevronDown size={13} className="lang-trigger-chev" />
      </button>

      {/* PC: dropdown */}
      <AnimatePresence>
        {open && !phone && (
          <motion.div
            className="lang-pop"
            initial={{ opacity: 0, y: -6, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: .97 }}
            transition={{ duration: .16, ease: 'easeOut' }}
          >
            {head}
            <Grid lang={lang} onPick={pick} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Phone: bottom sheet (portal — the header's backdrop-filter would trap position:fixed) */}
      {createPortal(
        <AnimatePresence>
          {open && phone && (
            <>
              <motion.div key="lang-backdrop" className="sheet-backdrop"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                onClick={() => setOpen(false)} />
              <motion.div key="lang-sheet" className="lang-sheet" role="dialog" aria-modal="true" aria-label="Choose language"
                initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
                transition={{ type: 'spring', damping: 30, stiffness: 320 }}
              >
                <div className="sheet-handle" />
                {head}
                <Grid lang={lang} onPick={pick} />
              </motion.div>
            </>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  )
}
