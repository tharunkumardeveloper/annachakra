import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { IndianRupee, MapPin, TrendingUp, ExternalLink, History } from 'lucide-react'
import { getPrices } from '../api.js'
import { useT } from '../i18n.js'
import { localDay } from '../day.js'

const rs = (n) => n == null || !Number.isFinite(+n) ? '—' : `₹${Math.round(n).toLocaleString('en-IN')}`
export const perKg = (q) => `₹${(q / 100).toFixed(q < 1000 ? 1 : 0)}/kg`

const where = (place) => {
  const parts = String(place?.name || '').split(',').map(s => s.trim()).filter(Boolean)
  return { district: parts.length > 1 ? parts[0] : '', state: parts.length ? parts[parts.length - 1] : '' }
}
const cacheKey = (item, state) => `prices:${String(item).toLowerCase()}:${state.toLowerCase()}`

// One fetch for the Market tab. The last good answer is kept on the phone, so when Agmarknet
// is down the farmer still sees real prices, clearly dated, instead of an empty panel.
export function usePrices(item, place) {
  const { district, state } = where(place)
  const [res, setRes] = useState({ loading: true, data: null, cached: null })
  useEffect(() => {
    if (!item) { setRes({ loading: false, data: null, cached: null }); return }
    let live = true
    const key = cacheKey(item, state)
    const saved = (() => { try { return JSON.parse(localStorage.getItem(key) || 'null') } catch { return null } })()
    const fallback = () => live && setRes({ loading: false, data: saved?.data || null, cached: saved ? (saved.data.date || saved.at) : null })
    setRes({ loading: true, data: null, cached: null })
    getPrices(item, state, district, place?.lat, place?.lon)
      .then(d => {
        if (!live) return
        if (!d?.found) return fallback()
        try { localStorage.setItem(key, JSON.stringify({ data: d, at: localDay() })) } catch {}
        setRes({ loading: false, data: d, cached: null })
      })
      .catch(fallback)
    return () => { live = false }
  }, [item, state, district, place?.lat, place?.lon])
  return res
}

// Wholesale prices from Agmarknet (Govt. of India) for the item that was just graded
export default function MandiPrices({ data, cached }) {
  const t = useT()
  if (!data?.found) return null
  return (
    <div className="panel mandi">
      <div className="panel-h"><IndianRupee size={14} /> {t('mandi_title')}</div>
      {cached && <p className="src-line" style={{ marginTop: 0, display: 'flex', gap: 6, alignItems: 'center' }}><History size={12} /> {t('mandi_saved')} {cached}</p>}
      <div className="mandi-top">
        <div>
          <div className="mandi-big">{perKg(data.median)}</div>
          <div className="muted">{t('mandi_typical')} · {t('mandi_across', { n: data.count || data.markets.length })} · {data.scope === 'state' ? data.state : t('india')} · {data.date}</div>
        </div>
        {data.best && data.best.modal > data.median && perKg(data.best.modal) !== perKg(data.median) && (
          <div className="mandi-best">
            <TrendingUp size={14} />
            <div><b>{perKg(data.best.modal)}</b><span>{data.best.market.replace(/\s*APMC\s*/i, ' ').trim()}{data.best.km > 4 && ` · ${data.best.km} km`}</span></div>
          </div>
        )}
      </div>
      <div className="mandi-sub">{t('mandi_highest')}</div>
      <div className="mandi-list" role="table" aria-label={t('mandi_highest')}>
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
    </div>
  )
}
