import React from 'react'
import { motion } from 'framer-motion'
import { MODES } from '../constants.js'
import { useT } from '../i18n.js'
import { LENS_ICON, Tile } from '../icons.jsx'

// One camera, three lenses. The active lens tints the whole app.
export default function ModeTabs({ mode, onChange, disabled }) {
  const t = useT()
  return (
    <div className="mode-tabs" role="tablist" aria-label="Choose a lens">
      {MODES.map(m => {
        const on = m.id === mode
        return (
          <button
            key={m.id} role="tab" aria-selected={on} disabled={disabled && !on}
            onClick={() => !on && onChange(m.id)}
            className={`mode-tab${on ? ' on' : ''}`}
            style={{ '--mc': m.color }}
          >
            {on && <motion.span layoutId="mode-pill" className="mode-pill" transition={{ type: 'spring', damping: 26, stiffness: 320 }} />}
            <Tile className="mode-emoji" icon={LENS_ICON[m.id]} color={m.color} size={28} solid={on} />
            <span className="mode-text">
              <span className="mode-name">{t(m.id)}</span>
              <span className="mode-loop">{t(`loop_${m.id}`)}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
