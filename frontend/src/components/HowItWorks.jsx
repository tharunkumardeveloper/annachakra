import React from 'react'
import { motion } from 'framer-motion'
import { QrCode, CloudSun, ShieldCheck, IndianRupee } from 'lucide-react'
import WeatherCard from './WeatherCard.jsx'
import { useT } from '../i18n.js'

const fade = (i) => ({
  initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 },
  transition: { delay: 0.05 * i, duration: 0.4, ease: [0.22, 1, 0.36, 1] },
})

const EXTRAS = [
  { Icon: CloudSun,    t: 'ex_spray_t', d: 'ex_spray_d' },
  { Icon: QrCode,      t: 'ex_pp_t',    d: 'ex_pp_d' },
  { Icon: IndianRupee, t: 'ex_mandi_t', d: 'ex_mandi_d' },
  { Icon: ShieldCheck, t: 'ex_check_t', d: 'ex_check_d', href: '/accuracy' },
]

// Home screen: what the app does, plus today's spray forecast. The lens is picked in one place only
// (the tabs above the camera), and the language in one place only (the header).
export default function HowItWorks({ mode, place, onPlace, hasFarm }) {
  const t = useT()
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <motion.div {...fade(0)} className="desktop-only" style={{ padding: '6px 2px 4px' }}>
        <h1 className="hero-title" style={{ fontFamily: 'var(--fh)', fontWeight: 800, fontSize: 40, lineHeight: 1.05, letterSpacing: '-.035em' }}>
          {t('hero_a')}<br />
          <span style={{ background: 'var(--brand)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>
            {t('hero_b')}
          </span>
        </h1>
        <p className="hero-copy" style={{ color: 'var(--tx2)', fontSize: 15, marginTop: 12, maxWidth: '56ch', lineHeight: 1.65 }}>
          {t('hero_copy')}
        </p>
      </motion.div>

      {/* My farm already gives the spray window, so the weather card shows only without a farm profile */}
      {mode === 'crop' && !hasFarm && <motion.div {...fade(2)}><WeatherCard place={place} onPlace={onPlace} compact /></motion.div>}

      <motion.div {...fade(3)} className="card desktop-only extras">
        {EXTRAS.map(({ Icon, t: tk, d, href }) => {
          const body = <><span className="extra-i"><Icon size={15} /></span><div><div className="extra-t">{t(tk)}</div><div className="extra-d">{t(d)}</div></div></>
          return href ? <a key={tk} className="extra" href={href}>{body}</a> : <div key={tk} className="extra">{body}</div>
        })}
      </motion.div>
    </div>
  )
}
