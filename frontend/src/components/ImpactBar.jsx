import React from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ScanLine, ShieldCheck, Scale, QrCode } from 'lucide-react'

// Personal impact, kept on the device: what the loop has saved so far
export default function ImpactBar({ impact, savedNow }) {
  if (!impact.scans && !savedNow) return null      // nothing to show yet: no row of zeros
  const pills = [
    { I: ScanLine,    v: impact.scans,      l: 'scans',     c: 'var(--tx2)' },
    { I: ShieldCheck, v: impact.caught,     l: 'caught',    c: '#22c55e' },
    { I: Scale,       v: impact.kg,         l: 'kg',  c: '#eab308' },
    { I: QrCode,      v: impact.passports,  l: 'QR',        c: '#f97316' },
  ]
  return (
    <div className="impact">
      {pills.map(({ I, v, l, c }) => (
        <div key={l} className="impact-pill" title={l}>
          <I size={12} color={c} /><b>{v}</b><span>{l}</span>
        </div>
      ))}
      <AnimatePresence>
        {savedNow > 0 && (
          <motion.div key={savedNow} className="impact-pop" initial={{ opacity: 0, scale: .6, y: 4 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
            +{savedNow} kg saved
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
