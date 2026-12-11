import React, { useState } from 'react'
import { Landmark, ChevronDown } from 'lucide-react'
import { BODIES } from '../constants.js'
import { useT } from '../i18n.js'

// The real Indian bodies behind each step — builds trust and shows where the rules come from
export default function Authorities({ mode }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const list = BODIES[mode] || []
  const shown = open ? list : list.slice(0, 2)
  return (
    <div className="panel">
      <div className="panel-h"><Landmark size={14} /> {t('governs')}</div>
      <div className="bodies">
        {shown.map(b => (
          <a key={b.name} href={b.url} target="_blank" rel="noreferrer" className="body">
            <span className="body-logo">{b.logo ? <img src={b.logo} alt="" loading="lazy" /> : <b>{b.mark}</b>}</span>
            <span style={{ minWidth: 0 }}>
              <span className="body-n">{b.name}</span>
              <span className="body-r">{b.role}</span>
              <span className="body-h">✓ {b.how}</span>
            </span>
          </a>
        ))}
      </div>
      {list.length > 2 && (
        <button className="mini-btn" style={{ marginTop: 8 }} onClick={() => setOpen(o => !o)}>
          <ChevronDown size={11} style={{ transform: open ? 'rotate(180deg)' : 'none' }} /> {open ? 'Show less' : `+${list.length - 2} more`}
        </button>
      )}
      <p className="fine">Independent project — not affiliated with or endorsed by these bodies.</p>
    </div>
  )
}
