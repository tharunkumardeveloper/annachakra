import React, { useState } from 'react'
import { motion } from 'framer-motion'
import { Landmark, ChevronDown, ExternalLink } from 'lucide-react'
import { bodiesFor } from '../bodies.js'
import { useT } from '../i18n.js'

// The Indian bodies behind THIS answer: the crop's own institute, the rules the shown products follow, and so on
export default function Authorities({ cls, ana, place }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const list = bodiesFor(cls, ana, place)
  if (!list.length) return null
  const shown = open ? list : list.slice(0, 3)
  return (
    <div className="panel">
      <div className="panel-h"><Landmark size={14} /> {t('governs')}</div>
      <div className="bodies">
        {shown.map((b, i) => (
          <motion.a key={b.name} href={b.url} target={b.url.startsWith('tel:') ? undefined : '_blank'} rel="noreferrer" className="body"
            initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}>
            <span className="body-logo">{b.logo ? <img src={b.logo} alt="" loading="lazy" /> : <b>{b.mark}</b>}</span>
            <span style={{ minWidth: 0, flex: 1 }}>
              <span className="body-n">{b.name}</span>
              <span className="body-r">{b.role}</span>
            </span>
            <ExternalLink size={12} style={{ color: 'var(--tx3)', flex: 'none' }} />
          </motion.a>
        ))}
      </div>
      {list.length > 3 && (
        <button className="mini-btn" style={{ marginTop: 8 }} onClick={() => setOpen(o => !o)}>
          <ChevronDown size={11} style={{ transform: open ? 'rotate(180deg)' : 'none' }} /> {open ? t('show_less') : t('n_more', { n: list.length - 3 })}
        </button>
      )}
      <p className="fine">{t('not_affiliated')}</p>
    </div>
  )
}
