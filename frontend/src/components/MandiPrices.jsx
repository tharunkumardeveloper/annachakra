import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { IndianRupee, MapPin, TrendingUp, ExternalLink } from 'lucide-react'
import { getPrices } from '../api.js'
import { useT } from '../i18n.js'
import Dots from './Dots.jsx'

const rs = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`
const perKg = (q) => `₹${(q / 100).toFixed(q < 1000 ? 1 : 0)}/kg`

// Today's wholesale prices from Agmarknet (Govt. of India), for the item that was just graded
export default function MandiPrices({ item, place }) {
  const t = useT()
  const parts = String(place?.name || '').split(',').map(s => s.trim()).filter(Boolean)
  const district = parts.length > 1 ? parts[0] : ''
  const state = parts.length ? parts[parts.length - 1] : ''
  const [data, setData] = useState(null)
  const [err, setErr] = useState(false)

  useEffect(() => {
    let live = true
    setData(null); setErr(false)
    getPrices(item, state, district, place?.lat, place?.lon).then(d => live && setData(d)).catch(() => live && setErr(true))
    return () => { live = false }
  }, [item, state, district, place?.lat, place?.lon])

  return (
    <div className="panel mandi">
      <div className="panel-h"><IndianRupee size={14} /> {t('mandi_title')}</div>
      {!data && !err && <div className="muted" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Dots color="var(--tx3)" /> {t('mandi_loading')}</div>}
      {(err || (data && !data.found)) && <p className="muted">{data?.error || t('mandi_none')}</p>}
      {data?.found && (
        <>
          <div className="mandi-top">
            <div>
              <div className="mandi-big">{perKg(data.median)}</div>
              <div className="muted">{t('mandi_typical')} · {data.scope === 'state' ? data.state : 'India'} · {data.date}</div>
            </div>
            {data.best && (
              <div className="mandi-best">
                <TrendingUp size={14} />
                <div><b>{perKg(data.best.modal)}</b><span>{data.best.market.replace(/\s*APMC\s*/i, ' ').trim()}</span></div>
              </div>
            )}
          </div>
          <div className="mandi-list" role="table" aria-label={t('mandi_title')}>
            {data.markets.slice(0, 4).map((m, i) => (
              <motion.div key={m.market + i} role="row" className={`mandi-row${m.near ? ' near' : ''}`}
                initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                <span role="cell" className="mandi-m">{m.near && <MapPin size={12} />}{m.market}<small>{m.district}</small></span>
                <span role="cell" className="mandi-p"><b>{rs(m.modal)}</b><small>{rs(m.min)}–{rs(m.max)}</small></span>
              </motion.div>
            ))}
          </div>
          <a className="fine mandi-src" href={data.source_url} target="_blank" rel="noreferrer">
            {t('mandi_unit')} · {data.source} <ExternalLink size={11} />
          </a>
        </>
      )}
    </div>
  )
}
