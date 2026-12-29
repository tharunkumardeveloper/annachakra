import React, { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Sprout, ShoppingBasket, Utensils, Volume2 } from 'lucide-react'
import Logo, { MARK } from './Logo.jsx'
import { out } from '../speech.js'
import { score } from '../introSound.js'
import { talkOn } from '../forecast.js'

// Intro, told as the loop itself (~3.4 s, tap to skip, once per session):
//  1. a seed drops into the soil      2. a sprout grows
//  3. the cycle draws around it in the three lens colours (field → market → plate)
//  4. it settles into the app icon     5. "Anna" — food — appears in nine Indian scripts
//  6. the icon flies into the header (shared layoutId "brand-logo")
const EASE = [0.22, 1, 0.36, 1]
const DURATION = 3400

// Same geometry as Logo.jsx (512 × 512), so the drawing becomes the icon exactly
const ARCS = MARK.arcs
// Lens badges sit just outside each arc (fractions of the emblem box)
const LENSES = [
  { Icon: Sprout,         label: 'Field',  color: '#22c55e', x: 0.50, y: 0.03 },
  { Icon: ShoppingBasket, label: 'Market', color: '#eab308', x: 0.95, y: 0.80 },
  { Icon: Utensils,       label: 'Plate',  color: '#f97316', x: 0.05, y: 0.80 },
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

  // Its sound. A browser may allow sound only after a touch: then the first tap turns it on from where the picture is, and the next one skips
  const [silent, setSilent] = useState(false)
  const began = useRef(performance.now()), playing = useRef(false), wake = useRef(false)
  const passed = () => (performance.now() - began.current) / 1000
  useEffect(() => {
    const ctx = talkOn() ? out() : null
    if (!ctx) return
    began.current = performance.now()
    let fade = null
    const go = () => { if (fade || ctx.state !== 'running') return; playing.current = true; setSilent(false); fade = score(ctx, reduce ? 1.7 : passed()) }
    ctx.addEventListener('statechange', go)
    ctx.resume().catch(() => {}); go()
    const hint = setTimeout(() => { if (!playing.current) setSilent(true) }, 350)
    return () => { clearTimeout(hint); ctx.removeEventListener('statechange', go); fade?.(passed() > 3 ? 1.4 : .25); playing.current = false }
  }, [reduce])
  const press = () => { wake.current = silent && !playing.current && passed() < 2.2 }
  const tap = () => { if (wake.current) { wake.current = false; return } doneRef.current() }

  const S = 'min(62vw, 34vh, 250px)'          // emblem size, fits phones and short laptops
  const at = (s) => (reduce ? 0 : s)          // collapse delays when motion is reduced

  return (
    <motion.div
      className="splash" onPointerDown={press} onClick={tap} role="presentation"
      initial={{ opacity: 1 }} transition={{ duration: 0.45, ease: EASE }}
    >
      {/* soft field-light behind the emblem */}
      <motion.div className="splash-glow" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: at(0.9), duration: 1.4, ease: EASE }} />

      <div className="splash-emblem" style={{ width: S, height: S }}>
        {/* Drawing layer — fades out as the real icon takes over */}
        <motion.svg viewBox="0 0 512 512" className="splash-svg"
          initial={{ opacity: 1 }} animate={{ opacity: reduce ? 0 : [1, 1, 0] }}
          transition={{ duration: 2.0, times: [0, 0.85, 1] }}>
          {/* soil */}
          <motion.ellipse cx="256" cy="334" rx="62" ry="12" fill="#a16207" opacity=".55"
            initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} style={{ transformBox: 'fill-box', originX: 0.5 }}
            transition={{ delay: at(0.35), duration: 0.35, ease: EASE }} />
          {/* seed */}
          <motion.ellipse cx="256" cy="324" rx="11" ry="15" fill="#eab308"
            initial={{ y: reduce ? 0 : -260, opacity: 0 }} animate={{ y: 0, opacity: [0, 1, 1, 0] }}
            transition={{ y: { duration: 0.5, ease: [0.5, 0, 0.75, 0] }, opacity: { duration: 0.9, times: [0, 0.1, 0.7, 1] } }} />
          {/* stem + leaves */}
          <motion.path d={MARK.stem} stroke={MARK.ink} strokeWidth="20" strokeLinecap="round" fill="none"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: at(0.55), duration: 0.4, ease: EASE }} />
          <motion.path d={MARK.leafL} fill={MARK.ink}
            initial={{ scale: 0, rotate: 30 }} animate={{ scale: 1, rotate: 0 }} style={{ transformBox: 'fill-box', originX: 1, originY: 1 }}
            transition={{ delay: at(0.85), duration: 0.45, ease: EASE }} />
          <motion.path d={MARK.leafR} fill={MARK.ink}
            initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} style={{ transformBox: 'fill-box', originX: 0, originY: 1 }}
            transition={{ delay: at(0.95), duration: 0.45, ease: EASE }} />
          {/* the wheel: field, market, plate */}
          {ARCS.map((a, i) => (
            <g key={i}>
              <motion.path d={a.d} fill="none" stroke={a.color} strokeWidth="42" strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }}
                transition={{ delay: at(1.05 + i * 0.16), duration: 0.42, ease: 'easeInOut', opacity: { delay: at(1.05 + i * 0.16), duration: 0.05 } }} />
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
          <motion.span initial={{ opacity: 0 }} animate={{ opacity: silent ? 0.95 : 0.55 }} transition={{ delay: silent ? 0 : 1 }}>{silent ? <><Volume2 size={13} style={{ verticalAlign: '-2px' }} /> tap for sound</> : 'tap to skip'}</motion.span>
        </div>
      )}
    </motion.div>
  )
}
