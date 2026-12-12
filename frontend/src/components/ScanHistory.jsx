import React from 'react'
import { motion } from 'framer-motion'
import { Clock, Trash2 } from 'lucide-react'
import { STATUS, MODE } from '../constants.js'
import { LENS_ICON, Tile } from '../icons.jsx'
import { useT } from '../i18n.js'

export default function ScanHistory({ log, onClear }) {
  const t = useT()
  if (!log || log.length === 0) return null
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Clock size={12} color="var(--tx3)" /><span className="eyebrow">{t('recent_scans')}</span>
        </div>
        <button onClick={onClear} className="mini-btn"><Trash2 size={12} /> {t('clear')}</button>
      </div>
      <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4, scrollbarWidth: 'none' }}>
        {log.map((e, i) => {
          const st = STATUS[e.status] || STATUS.watch
          return (
            <motion.div key={e.ts} initial={{ opacity: 0, scale: .9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * .04 }}
              className="hist" style={{ borderColor: `${st.color}55` }}>
              <div className="hist-img">
                <img src={e.img64} alt="" />
                <Tile icon={LENS_ICON[e.mode]} color={MODE[e.mode]?.color} size={22} solid />
              </div>
              <div className="hist-l" title={e.label}>{e.label}</div>
            </motion.div>
          )
        })}
      </div>
    </div>
  )
}
