import React, { useMemo, useState } from 'react'
import { Scale, Plus, TrendingDown, TrendingUp, Trash2 } from 'lucide-react'
import { useT } from '../i18n.js'
import { LS } from '../useStore.js'
import { localDay, fromDay } from '../day.js'

// A hostel, canteen or home weighs what it throws away each day and sees the week.
// Food Saver then has a number to improve, not just a verdict on one plate.
const KINDS = ['plate', 'kitchen', 'spoiled']
const DAY = 864e5
const kg = (x) => +(+x).toFixed(1)

function Week({ days, t }) {
  const [hover, setHover] = useState(null)
  const max = Math.max(1, ...days.map(d => d.kg))
  const W = 280, H = 96, bw = 22, gap = (W - bw * 7) / 6
  return (
    <div className="wl-chart">
      <svg viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={t('wlog_chart')}>
        <line x1="0" x2={W} y1={H} y2={H} className="wl-base" />
        {days.map((d, i) => {
          const h = d.kg ? Math.max(3, (d.kg / max) * (H - 16)) : 0, x = i * (bw + gap), y = H - h
          const show = hover === i || (hover == null && i === 6 && d.kg > 0)
          return (
            <g key={d.d} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => setHover(hover === i ? null : i)}>
              <rect x={x - gap / 2} y="0" width={bw + gap} height={H + 18} fill="transparent" />
              {h > 0 && <path d={`M${x},${H} V${y + 4} q0,-4 4,-4 h${bw - 8} q4,0 4,4 V${H} Z`} className={`wl-bar${i === 6 ? ' today' : ''}`} />}
              {show && <text x={x + bw / 2} y={Math.max(10, y - 4)} textAnchor="middle" className="wl-val">{kg(d.kg)}</text>}
              <text x={x + bw / 2} y={H + 13} textAnchor="middle" className="wl-day">{d.label}</text>
              <title>{`${d.d}: ${kg(d.kg)} kg`}</title>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export default function WasteLog() {
  const t = useT()
  const [log, setLog] = useState(() => LS.get('wasteLog', []))
  const [val, setVal] = useState('')
  const [kind, setKind] = useState('plate')
  const save = (next) => { setLog(next); LS.set('wasteLog', next) }

  const add = (e) => {
    e.preventDefault()
    const x = parseFloat(val)
    if (!(x > 0 && x < 1000)) return
    save([...log, { d: localDay(), kg: kg(x), kind }].slice(-400)); setVal('')
  }

  const { days, week, last } = useMemo(() => {
    const sum = (from, to) => log.filter(e => e.d >= from && e.d <= to).reduce((a, e) => a + e.kg, 0)
    const now = Date.now()
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = localDay(now - (6 - i) * DAY)
      return { d, kg: sum(d, d), label: fromDay(d).toLocaleDateString(undefined, { weekday: 'narrow' }) }
    })
    return { days, week: sum(localDay(now - 6 * DAY), localDay(now)), last: sum(localDay(now - 13 * DAY), localDay(now - 7 * DAY)) }
  }, [log])
  const today = log.filter(e => e.d === localDay())
  const change = last > 0 ? Math.round(((week - last) / last) * 100) : null

  return (
    <div className="card wastelog">
      <div className="samples-h"><Scale size={15} /> {t('wlog_title')}</div>
      <p className="muted" style={{ fontSize: 13, lineHeight: 1.45, margin: '2px 0 10px' }}>{t('wlog_sub')}</p>
      <form className="wl-form" onSubmit={add}>
        <div className="wl-kinds" role="radiogroup" aria-label={t('wlog_kind')}>
          {KINDS.map(k => <button type="button" key={k} role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{t(`wlog_${k}`)}</button>)}
        </div>
        <label className="wl-in"><input inputMode="decimal" value={val} onChange={e => setVal(e.target.value.replace(/[^\d.]/g, ''))} placeholder="0.0" maxLength={6} aria-label={t('wlog_kg')} /><span>kg</span></label>
        <button className="btn btn-primary btn-sm" disabled={!(parseFloat(val) > 0)}><Plus size={15} /> {t('wlog_add')}</button>
      </form>
      {log.length > 0 && (
        <>
          <div className="wl-sum">
            <div><b>{kg(week)} kg</b><span>{t('wlog_week')}</span></div>
            {change != null && <div className={change <= 0 ? 'down' : 'up'}><b>{change <= 0 ? <TrendingDown size={15} /> : <TrendingUp size={15} />} {change > 0 ? '+' : ''}{change}%</b><span>{t('wlog_vs_last')}</span></div>}
            <div><b>{kg(today.reduce((a, e) => a + e.kg, 0))} kg</b><span>{t('wlog_today')}</span></div>
          </div>
          <Week days={days} t={t} />
          {today.length > 0 && <button className="wl-undo" onClick={() => save(log.slice(0, -1))}><Trash2 size={12} /> {t('wlog_undo')}</button>}
        </>
      )}
    </div>
  )
}
