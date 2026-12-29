import React from 'react'
import { photoOf, stockPhoto } from './CropPhoto.jsx'

// The step of the season as a real photograph that moves slowly, with a drawn guide over it: how far apart to plant this crop,
// on which days to water it, how many days it has to go. Every number is this crop's own.
const KIND = { nursery: 'seed', transplant: 'young', sow: 'seed', plant: 'seed', water: 'field', watch: 'field', harvest: 'harvest' }
export const stepPhoto = (crop, k) => (k === 'field' ? stockPhoto('plough') : null) || photoOf(crop, KIND[k] || 'field')

function Spacing({ row, gap }) {
  // To scale: rows across, plants down
  const W = 150, H = 92, k = Math.min(W / (row * 2.4), H / (gap * 2.4)), dx = Math.max(16, row * k), dy = Math.max(12, gap * k)
  const xs = [0, 1, 2].map(i => 22 + i * Math.min(dx, 62)), ys = [0, 1, 2].map(i => 34 + i * Math.min(dy, 36))
  return (
    <svg viewBox="0 0 176 124" className="fp-svg" aria-hidden="true">
      {ys.map((y, j) => xs.map((x, i) => (
        <g key={`${i}${j}`} transform={`translate(${x} ${y})`}><g className="fp-pop" style={{ animationDelay: `${(i * 3 + j) * 110}ms` }}>
          <ellipse cy="5" rx="7" ry="2.6" fill="#5b3a1e" /><path d="M0 4C0 -3 -1 -5 -8 -8C-8 -1 -4 2 0 4C0 -5 3 -9 9 -10C9 -3 5 2 0 4Z" fill="#4ade80" /></g></g>)))}
      <g className="fp-dim" stroke="#fde047" strokeWidth="1.8" fill="#fde047"><path d={`M${xs[0]} 17H${xs[1]}M${xs[0]} 13v8M${xs[1]} 13v8`} fill="none" /><text x={(xs[0] + xs[1]) / 2} y="11" textAnchor="middle" stroke="none">{row} cm</text>
        <path d={`M${xs[2] + 15} ${ys[0]}V${ys[1]}M${xs[2] + 11} ${ys[0]}h8M${xs[2] + 11} ${ys[1]}h8`} fill="none" /><text x={xs[2] + 21} y={(ys[0] + ys[1]) / 2 + 4} stroke="none">{gap}</text></g>
    </svg>)
}
function Watering({ first, every }) {
  const on = (d) => d === (first || 1) || (d > (first || 1) && (d - (first || 1)) % every === 0)
  return <div className="fp-days" aria-hidden="true">{[...Array(21)].map((_, i) => <span key={i} className={on(i + 1) ? 'on' : ''} style={{ animationDelay: `${i * 70}ms` }}>{on(i + 1) ? <svg viewBox="0 0 12 14"><path d="M6 0C8 4 11 6 11 9A5 5 0 0 1 1 9C1 6 4 4 6 0Z" /></svg> : i + 1}</span>)}</div>
}
function Ring({ days, t }) {
  return <div className="fp-ring" aria-hidden="true"><svg viewBox="0 0 72 72"><circle cx="36" cy="36" r="30" /><circle className="go" cx="36" cy="36" r="30" pathLength="100" /></svg><b>{days}<small>{t}</small></b></div>
}

export default function FieldPhoto({ crop, step: s, steps, dayWord, photo, sub = 0, spaced = true }) {
  const p = photo || stepPhoto(crop, s.k), start = steps[0]?.from
  const days = s.left || (s.k === 'harvest' && s.from && start ? Math.round((Date.parse(s.from) - Date.parse(start)) / 864e5) : 0)
  return (
    <div className="fp" key={s.k}>
      {p ? <img key={p.src} src={p.src} alt="" className={`fp-img m${steps.indexOf(s) % 3}`} /> : <span className="fp-img fp-blank" />}
      <span className="fp-shade" />
      {s.row > 0 && spaced && <Spacing row={s.row} gap={s.gap} />}
      {s.k === 'water' && !sub && s.a > 0 && <Watering first={s.first} every={s.b} />}
      {s.k === 'watch' && <span className="fp-scan" aria-hidden="true"><i /></span>}
      {days > 0 && !sub && <Ring days={days} t={dayWord} />}
    </div>)
}
