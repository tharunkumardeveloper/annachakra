import React, { useEffect, useState } from 'react'
import { HandCoins, Truck, Store, ShieldAlert, CheckCircle2 } from 'lucide-react'
import { getPrices } from '../api.js'
import { useT } from '../i18n.js'
import Dots from './Dots.jsx'

const kg = (v) => `₹${v >= 100 ? Math.round(v) : v.toFixed(1)}`

// Before a farmer says yes to a trader: is the offer fair, which mandi pays most after transport,
// and how much of the shop price actually reaches the farm?
export default function SellCheck({ item, place }) {
  const t = useT()
  const parts = String(place?.name || '').split(',').map(s => s.trim()).filter(Boolean)
  const [data, setData] = useState(null)
  const [offer, setOffer] = useState('')
  const [retail, setRetail] = useState('')
  const [rate, setRate] = useState(0.04)          // ₹ per kg per km: a shared pickup/tempo, roughly
  useEffect(() => {
    let live = true
    getPrices(item, parts.at(-1) || '', parts.length > 1 ? parts[0] : '', place?.lat, place?.lon).then(d => live && setData(d)).catch(() => live && setData({ found: false }))
    return () => { live = false }
  }, [item, place?.name])

  if (!data) return <div className="panel"><div className="muted" style={{ display: 'flex', gap: 8 }}><Dots color="var(--tx3)" /> {t('mandi_loading')}</div></div>
  if (!data.found) return <div className="panel"><p className="muted">{t('mandi_none')}</p></div>

  const floor = data.floor_per_kg
  const typical = data.median_per_kg
  const o = parseFloat(offer)
  const r = parseFloat(retail)
  const withKm = (data.all || []).filter(m => m.km != null && m.km <= 250)   // a farmer won't truck produce across India
  const net = withKm.map(m => ({ ...m, net: m.modal / 100 - m.km * rate })).sort((a, b) => b.net - a.net).slice(0, 3)

  return (
    <div className="panel sell">
      <div className="panel-h"><HandCoins size={14} /> {t('sell_title')}</div>
      <div className="sell-floor"><ShieldAlert size={15} /><span>{t('sell_floor')} <b>{kg(floor)}/kg</b></span></div>

      <label className="sell-in">{t('sell_offer')}
        <span><i>₹</i><input inputMode="decimal" value={offer} onChange={e => setOffer(e.target.value.replace(/[^\d.]/g, ''))} placeholder={String(typical)} /><i>/kg</i></span>
      </label>
      {o > 0 && (
        <div className={`sell-verdict ${o < floor ? 'bad' : o < typical ? 'mid' : 'ok'}`}>
          {o < floor ? <ShieldAlert size={14} /> : <CheckCircle2 size={14} />}
          <span>{o < floor ? t('sell_low') : o < typical ? t('sell_mid') : t('sell_ok')} ({kg(typical)} {t('mandi_typical').toLowerCase()})</span>
        </div>
      )}

      {net.length === 0 && place?.lat != null && <p className="src-line">{t('sell_far')}</p>}
      {net.length > 0 && (
        <>
          <div className="sell-h"><Truck size={13} /> {t('sell_net')}
            <select value={rate} onChange={e => setRate(+e.target.value)} aria-label={t('sell_rate')}>
              {[0.02, 0.04, 0.06, 0.1].map(v => <option key={v} value={v}>₹{v}/kg/km</option>)}
            </select>
          </div>
          {net.map((m, i) => (
            <div key={m.market + i} className="sell-row">
              <span>{m.market}<small>{m.km} km · {kg(m.modal / 100)} − {kg(m.km * rate)}</small></span>
              <b>{kg(m.net)}</b>
            </div>
          ))}
        </>
      )}

      <label className="sell-in" style={{ marginTop: 10 }}><span className="sell-lbl"><Store size={13} /> {t('sell_retail')}</span>
        <span><i>₹</i><input inputMode="decimal" value={retail} onChange={e => setRetail(e.target.value.replace(/[^\d.]/g, ''))} placeholder="—" /><i>/kg</i></span>
      </label>
      {r > 0 && <p className="sell-share">{t('sell_share_a')} <b>{Math.min(100, Math.round(((o > 0 ? o : typical) / r) * 100))}%</b> {t('sell_share_b')}</p>}
      <p className="src-line">{data.source} · {data.date}{net.length ? ` · ${t('sell_km_note')}` : ''}</p>
    </div>
  )
}
