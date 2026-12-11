import React from 'react'
import { motion } from 'framer-motion'
import { Languages, QrCode, CloudSun, ShieldCheck, IndianRupee } from 'lucide-react'
import { LENS_ICON, Tile } from '../icons.jsx'
import { MODES, LANGUAGES } from '../constants.js'
import WeatherCard from './WeatherCard.jsx'
import { useT } from '../i18n.js'

const fade = (i) => ({
  initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 },
  transition: { delay: 0.05 * i, duration: 0.4, ease: [0.22, 1, 0.36, 1] },
})

const EXTRAS = [
  { Icon: CloudSun,  t: 'Spray window',   d: 'Weather turned into “spray now” or “wait”' },
  { Icon: QrCode,    t: 'Farm Passport',  d: 'Tamper-proof QR from farm to shelf' },
  { Icon: IndianRupee, t: 'Live mandi prices', d: 'Today’s Agmarknet rates for your state' },
  { Icon: ShieldCheck, t: 'Double-checked', d: 'Two AI models review every photo' },
]

// Home screen: the loop, the lenses, and today's spray forecast
export default function HowItWorks({ mode, onMode, place, onPlace }) {
  const t = useT()
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <motion.div {...fade(0)} className="desktop-only" style={{ padding: '6px 2px 4px' }}>
        <h1 className="hero-title" style={{ fontFamily: 'var(--fh)', fontWeight: 800, fontSize: 40, lineHeight: 1.05, letterSpacing: '-.035em' }}>
          From seed to plate to soil.<br />
          <span style={{ background: 'var(--brand)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>
            Nothing wasted.
          </span>
        </h1>
        <p className="hero-copy" style={{ color: 'var(--tx2)', fontSize: 15, marginTop: 12, maxWidth: '56ch', lineHeight: 1.65 }}>
          One camera, three lenses. Diagnose a sick crop, grade a harvest and give it a traceable passport,
          or rescue food before it’s thrown away, with every answer spoken in your language.
        </p>
      </motion.div>

      {/* The loop */}
      <div className="loop-grid">
        {MODES.map((m, i) => (
          <motion.button key={m.id} {...fade(i + 1)} onClick={() => onMode(m.id)}
            className={`card lift loop-card${mode === m.id ? ' on' : ''}`} style={{ '--mc': m.color }}>
            <div className="loop-top"><Tile icon={LENS_ICON[m.id]} color={m.color} size={34} /><span className="loop-step">{t(`loop_${m.id}`)}</span></div>
            <div className="loop-name">{t(m.id)}</div>
            <div className="loop-who">{m.who}</div>
          </motion.button>
        ))}
      </div>

      {mode === 'crop' && <motion.div {...fade(4)}><WeatherCard place={place} onPlace={onPlace} compact /></motion.div>}

      <motion.div {...fade(5)} className="card desktop-only extras">
        {EXTRAS.map(({ Icon, t, d }) => (
          <div key={t} className="extra">
            <span className="extra-i"><Icon size={15} /></span>
            <div><div className="extra-t">{t}</div><div className="extra-d">{d}</div></div>
          </div>
        ))}
      </motion.div>

      <motion.div {...fade(6)} className="card desktop-only home-langs" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <Languages size={14} color="var(--brand-a)" />
          <span className="eyebrow">Speaks {LANGUAGES.length} Indian languages</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {LANGUAGES.map(l => <span key={l.code} className="chip">{l.label}</span>)}
        </div>
      </motion.div>
    </div>
  )
}
