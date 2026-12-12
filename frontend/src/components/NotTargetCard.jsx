import React from 'react'
import { motion } from 'framer-motion'
import { Volume2, ScanSearch } from 'lucide-react'
import { LENS_ICON, Tile } from '../icons.jsx'
import { useT } from '../i18n.js'

const SUGGEST = { plant: 'crop', produce: 'produce', food: 'food' }

// Shown when the photo isn't what the current lens looks for — and points to the right lens
export default function NotTargetCard({ cls, onListen, onSwitch }) {
  const t = useT()
  const want = t(`want_${cls.mode}`)
  // A drawing, a screen or a microscope slide: say why we won't judge it, whatever the AI's sentence says
  const fake = cls.photo_type && cls.photo_type !== 'photo'
  const msg = fake ? t('nt_not_photo', { want }) : cls.announce || t('nt_default', { want })
  const better = SUGGEST[cls.subject]
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12, borderColor: 'rgba(139,92,246,.35)' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <Tile icon={ScanSearch} color="#a78bfa" size={40} />
        <div>
          <div className="eyebrow" style={{ color: '#a78bfa', marginBottom: 4 }}>{t('nt_needs', { lens: t(cls.mode), want })}</div>
          <p style={{ fontSize: 14.5, lineHeight: 1.6, color: 'var(--tx)' }}>{msg}</p>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button onClick={() => onListen(msg)} className="btn btn-ghost btn-sm"><Volume2 size={16} /> {t('listen')}</button>
        {!fake && better && better !== cls.mode && (
          <button onClick={() => onSwitch(better)} className="btn btn-primary btn-sm" style={{ flex: 'none' }}>
            {React.createElement(LENS_ICON[better], { size: 16 })} {t('try_lens', { lens: t(better) })}
          </button>
        )}
      </div>
    </motion.div>
  )
}
