import React, { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Sprout, ShoppingBasket, Utensils } from 'lucide-react'
import Logo from './Logo.jsx'

// Intro, told as the loop itself (~3.4 s, tap to skip, once per session):
//  1. a seed drops into the soil      2. a sprout grows
//  3. the cycle draws around it in the three lens colours (field → market → plate)
//  4. it settles into the app icon     5. "Anna" — food — appears in nine Indian scripts
//  6. the icon flies into the header (shared layoutId "brand-logo")
const EASE = [0.22, 1, 0.36, 1]
const DURATION = 3400

// Same geometry as Logo.jsx (512 × 512)
const ARCS = [
  { d: 'M 294.2 102.7 A 158 158 0 0 1 411.6 283.4', head: '406.4,313.0 435.2,287.6 388.0,279.3', color: '#22c55e' },
  { d: 'M 369.7 365.8 A 158 158 0 0 1 154.4 377.0', head: '131.5,357.8 139.0,395.4 169.9,358.6', color: '#eab308' },
  { d: 'M 104.1 299.6 A 158 158 0 0 1 202.0 107.5', head: '230.2,97.3 193.8,85.0 210.2,130.1', color: '#f97316' },
]
// Lens badges sit just outside each arc (fractions of the emblem box)
const LENSES = [
  { Icon: Sprout,         label: 'Field',  color: '#22c55e', x: 0.86, y: 0.17 },
  { Icon: ShoppingBasket, label: 'Market', color: '#eab308', x: 0.50, y: 0.985 },
  { Icon: Utensils,       label: 'Plate',  color: '#f97316', x: 0.12, y: 0.24 },
]
// "Anna" (food, grain) — the same word across India
const ANNA = ['अन्न', 'অন্ন', 'அன்னம்', 'అన్నం', 'ಅನ್ನ', 'അന്നം', 'અન્ન', 'ਅੰਨ', 'ଅନ୍ନ']
const TAG = [['Seed', '#86efac'], ['Harvest', '#eab308'], ['Plate', '#f97316'], ['Soil', '#a3e635']]

export default function Splash({ onDone }) {
  const reduce = useReducedMotion()
  const doneRef = useRef(onDone)
  doneRef.current = onDone
  const [word, setWord] = useState(-1)

  useEffect(() => {
    const t = setTimeout(() => doneRef.current(), reduce ? 900 : DURATION)
    if (reduce) { setWord(ANNA.length); return () => clearTimeout(t) }
    let i = -1, iv
    const start = setTimeout(() => {
      iv = setInterval(() => { i += 1; setWord(i); if (i >= ANNA.length) clearInterval(iv) }, 150)
    }, 1850)
    return () => { clearTimeout(t); clearTimeout(start); clearInterval(iv) }
  }, [reduce])

  const S = 'min(62vw, 34vh, 250px)'          // emblem size, fits phones and short laptops
  const at = (s) => (reduce ? 0 : s)          // collapse delays when motion is reduced

  return (
    <motion.div
      className="splash" onClick={() => doneRef.current()} role="presentation"
      initial={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45, ease: EASE }}
    >
      {/* soft field-light behind the emblem */}
      <motion.div className="splash-glow" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: at(0.9), duration: 1.4, ease: EASE }} />

      <div className="splash-emblem" style={{ width: S, height: S }}>
        {/* Drawing layer — fades out as the real icon takes over */}
        <motion.svg viewBox="0 0 512 512" className="splash-svg"
          initial={{ opacity: 1 }} animate={{ opacity: reduce ? 0 : [1, 1, 0] }}
          transition={{ duration: 2.0, times: [0, 0.85, 1] }}>
          {/* soil */}
          <motion.ellipse cx="256" cy="344" rx="70" ry="14" fill="#a16207" opacity=".55"
            initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} style={{ transformBox: 'fill-box', originX: 0.5 }}
            transition={{ delay: at(0.35), duration: 0.35, ease: EASE }} />
          {/* seed */}
          <motion.ellipse cx="256" cy="336" rx="11" ry="15" fill="#eab308"
            initial={{ y: reduce ? 0 : -260, opacity: 0 }} animate={{ y: 0, opacity: [0, 1, 1, 0] }}
            transition={{ y: { duration: 0.5, ease: [0.5, 0, 0.75, 0] }, opacity: { duration: 0.9, times: [0, 0.1, 0.7, 1] } }} />
          {/* stem + leaves */}
          <motion.path d="M256 338 V236" stroke="#86efac" strokeWidth="20" strokeLinecap="round" fill="none"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: at(0.55), duration: 0.4, ease: EASE }} />
          <motion.path d="M256 262 C 214 262 182 236 176 192 C 220 190 252 214 256 262 Z" fill="#4ade80"
            initial={{ scale: 0, rotate: 30 }} animate={{ scale: 1, rotate: 0 }} style={{ transformBox: 'fill-box', originX: 1, originY: 1 }}
            transition={{ delay: at(0.85), duration: 0.45, ease: EASE }} />
          <motion.path d="M256 238 C 262 192 296 164 344 166 C 338 214 302 238 256 238 Z" fill="#fde68a"
            initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} style={{ transformBox: 'fill-box', originX: 0, originY: 1 }}
            transition={{ delay: at(0.95), duration: 0.45, ease: EASE }} />
          {/* the cycle */}
          {ARCS.map((a, i) => (
            <g key={i}>
              <motion.path d={a.d} fill="none" stroke={a.color} strokeWidth="26" strokeLinecap="round"
                initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
                transition={{ delay: at(1.05 + i * 0.16), duration: 0.38, ease: 'easeInOut' }} />
              <motion.polygon points={a.head} fill={a.color} stroke={a.color} strokeWidth="10" strokeLinejoin="round"
                initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} style={{ transformBox: 'fill-box', originX: 0.5, originY: 0.5 }}
                transition={{ delay: at(1.38 + i * 0.16), duration: 0.25, ease: EASE }} />
            </g>
          ))}
        </motion.svg>

        {/* Lens badges ride in with their arcs, then leave with the drawing */}
        {!reduce && LENSES.map((l, i) => (
          <motion.div key={l.label} className="splash-lens" style={{ left: `${l.x * 100}%`, top: `${l.y * 100}%`, '--lc': l.color }}
            initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: [0, 1, 1, 0], scale: [0.4, 1, 1, 0.6] }}
            transition={{ delay: 1.15 + i * 0.16, duration: 1.05, times: [0, 0.25, 0.75, 1], ease: EASE }}>
            <l.Icon size={15} strokeWidth={2.4} />
            <span>{l.label}</span>
          </motion.div>
        ))}

        {/* The finished app icon — flies into the header when the intro ends */}
        <motion.div layoutId="brand-logo" className="splash-logo"
          initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: at(1.75), duration: 0.5, ease: EASE }}>
          <Logo size="100%" />
        </motion.div>
      </div>

      {/* Wordmark, wiped in */}
      <motion.div className="splash-title"
        initial={{ clipPath: 'inset(0 100% 0 0)', opacity: 0 }} animate={{ clipPath: 'inset(0 0% 0 0)', opacity: 1 }}
        transition={{ delay: at(1.95), duration: 0.6, ease: EASE }}>
        Anna<span>Chakra</span>
      </motion.div>

      {/* "Anna" in the scripts of India, then what it means */}
      <div className="splash-anna" aria-hidden>
        <motion.span key={word} initial={{ opacity: 0, y: 8 }} animate={{ opacity: word < 0 ? 0 : 1, y: 0 }} transition={{ duration: 0.12 }}>
          {word >= ANNA.length ? 'Anna means food, in every Indian language' : (ANNA[word] || '')}
        </motion.span>
      </div>

      <div className="splash-tag">
        {TAG.map(([w, c], i) => (
          <motion.span key={w} style={{ color: c }} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: at(2.3 + i * 0.12), duration: 0.35, ease: EASE }}>
            {w}{i < TAG.length - 1 && <em>→</em>}
          </motion.span>
        ))}
      </div>

      {!reduce && (
        <div className="splash-foot">
          <div className="splash-bar"><motion.i initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: DURATION / 1000, ease: 'linear' }} /></div>
          <motion.span initial={{ opacity: 0 }} animate={{ opacity: 0.55 }} transition={{ delay: 1 }}>tap to skip</motion.span>
        </div>
      )}
    </motion.div>
  )
}
