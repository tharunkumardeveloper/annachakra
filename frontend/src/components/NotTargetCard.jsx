import React from 'react'
import { motion } from 'framer-motion'
import { Volume2, ScanSearch } from 'lucide-react'
import { LENS_ICON, Tile } from '../icons.jsx'
import { MODE } from '../constants.js'

const WANT = { crop: 'a crop leaf or plant', produce: 'harvested fruits, vegetables or grain', food: 'food or leftovers' }
const SUGGEST = { plant: 'crop', produce: 'produce', food: 'food' }

// Shown when the photo isn't what the current lens looks for — and points to the right lens
export default function NotTargetCard({ cls, onListen, onSwitch }) {
  const want = WANT[cls.mode] || 'the item'
  const msg = cls.announce || `This doesn’t look like ${want}. Try a clear, close photo in daylight.`
  const better = SUGGEST[cls.subject]
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12, borderColor: 'rgba(139,92,246,.35)' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <Tile icon={ScanSearch} color="#a78bfa" size={40} />
        <div>
          <div className="eyebrow" style={{ color: '#a78bfa', marginBottom: 4 }}>{MODE[cls.mode]?.name} needs {want}</div>
          <p style={{ fontSize: 14.5, lineHeight: 1.6, color: 'var(--tx)' }}>{msg}</p>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button onClick={() => onListen(msg)} className="btn btn-ghost btn-sm"><Volume2 size={16} /> Listen</button>
        {better && better !== cls.mode && (
          <button onClick={() => onSwitch(better)} className="btn btn-primary btn-sm" style={{ flex: 'none' }}>
            {React.createElement(LENS_ICON[better], { size: 16 })} Try {MODE[better].name} instead
          </button>
        )}
      </div>
    </motion.div>
  )
}
