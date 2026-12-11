import React, { useEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import Logo from './Logo.jsx'

// The loop: seed (green), harvest (turmeric), plate (chilli), soil (earth)
const ORBS = [
  { color: '#22c55e', from: [-170, -230], angle: -45 },
  { color: '#eab308', from: [170, -230],  angle: 45 },
  { color: '#f97316', from: [170, 230],   angle: 135 },
  { color: '#a16207', from: [-170, 230],  angle: 225 },
]
const ORBIT_R  = 64
const DURATION = 2600   // ms until the splash exits
const EASE     = [0.22, 1, 0.36, 1]

// Three chasing arrows on a circle (r=38 in a 100×100 box)
const R = 38, C = 50
const pt = (deg) => {
  const r = (deg - 90) * Math.PI / 180
  return [C + R * Math.cos(r), C + R * Math.sin(r)]
}
const ARROWS = [0, 120, 240].map(start => {
  const a0 = start + 12, a1 = start + 102
  const [x0, y0] = pt(a0), [x1, y1] = pt(a1)
  const t = (a1 - 90) * Math.PI / 180
  const tx = -Math.sin(t), ty = Math.cos(t)     // clockwise tangent
  const nx = Math.cos(t),  ny = Math.sin(t)     // outward normal
  const tip = [x1 + tx * 7, y1 + ty * 7]
  const l = [x1 + nx * 5.5, y1 + ny * 5.5], r = [x1 - nx * 5.5, y1 - ny * 5.5]
  return {
    d: `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${R} ${R} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`,
    head: `${tip[0].toFixed(2)},${tip[1].toFixed(2)} ${l[0].toFixed(2)},${l[1].toFixed(2)} ${r[0].toFixed(2)},${r[1].toFixed(2)}`,
  }
})

const SPARKS = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2
  const d = 110 + (i % 3) * 26
  return { x: Math.cos(a) * d, y: Math.sin(a) * d, color: ORBS[i % 4].color, s: 3 + (i % 3) }
})

const RAMP = ['#86efac', '#4ade80', '#a3e635', '#facc15', '#eab308', '#f59e0b']
const TITLE = ['A', 'n', 'n', 'a', 'C', 'h', 'a', 'k', 'r', 'a']

export default function Splash({ onDone }) {
  const reduce = useReducedMotion()
  const doneRef = useRef(onDone)
  doneRef.current = onDone

  useEffect(() => {
    const t = setTimeout(() => doneRef.current(), reduce ? 700 : DURATION)
    return () => clearTimeout(t)
  }, [reduce])

  return (
    <motion.div
      onClick={() => doneRef.current()}
      role="presentation"
      initial={{ opacity: 1 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.12, filter: 'blur(10px)' }}
      transition={{ duration: 0.55, ease: EASE }}
      style={{
        position: 'fixed', inset: 0, zIndex: 200, overflow: 'hidden',
        background: 'radial-gradient(ellipse at 50% 40%, #10221a 0%, #070d0a 65%)',
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        cursor: 'pointer', userSelect: 'none',
      }}
    >
      {/* Emblem */}
      <div style={{ position: 'relative', width: 200, height: 200 }}>
        {/* Pulse glow */}
        <motion.div
          initial={{ scale: 0, opacity: 0 }}
          animate={reduce ? { opacity: 0.6, scale: 1 } : { scale: [0, 1.5, 1], opacity: [0, 0.9, 0.55] }}
          transition={{ delay: reduce ? 0 : 0.75, duration: 0.9, ease: EASE }}
          style={{
            position: 'absolute', inset: 30, borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(34,197,94,.45) 0%, rgba(234,179,8,.14) 45%, transparent 70%)',
            filter: 'blur(14px)',
          }}
        />

        {/* Particle burst when the orbs lock in */}
        {!reduce && SPARKS.map((p, i) => (
          <motion.span
            key={i}
            initial={{ x: 0, y: 0, opacity: 0, scale: 0 }}
            animate={{ x: p.x, y: p.y, opacity: [0, 1, 0], scale: [0, 1, 0.4] }}
            transition={{ delay: 0.85 + (i % 4) * 0.03, duration: 0.9, ease: 'easeOut' }}
            style={{
              position: 'absolute', left: 100 - p.s / 2, top: 100 - p.s / 2,
              width: p.s, height: p.s, borderRadius: '50%',
              background: p.color, boxShadow: `0 0 10px ${p.color}`,
            }}
          />
        ))}

        {/* The cycle ring — draws itself, then keeps spinning */}
        <motion.svg
          viewBox="0 0 100 100" width={200} height={200}
          style={{ position: 'absolute', inset: 0, overflow: 'visible' }}
          initial={{ rotate: -120, opacity: 0 }}
          animate={reduce ? { rotate: 0, opacity: 1 } : { rotate: [-120, 0, 360], opacity: 1 }}
          transition={reduce ? { duration: 0.3 } : {
            rotate:  { duration: 6, times: [0, 0.2, 1], ease: 'linear' },
            opacity: { duration: 0.3, delay: 0.45 },
          }}
        >
          <defs>
            <linearGradient id="splash-ring" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%"   stopColor="#86efac" />
              <stop offset="55%"  stopColor="#22c55e" />
              <stop offset="100%" stopColor="#eab308" />
            </linearGradient>
          </defs>
          {ARROWS.map((a, i) => (
            <g key={i}>
              <motion.path
                d={a.d} fill="none" stroke="url(#splash-ring)" strokeWidth={5} strokeLinecap="round"
                initial={{ pathLength: reduce ? 1 : 0 }}
                animate={{ pathLength: 1 }}
                transition={{ delay: 0.5 + i * 0.12, duration: 0.55, ease: EASE }}
              />
              <motion.polygon
                points={a.head} fill="#86efac"
                initial={{ opacity: reduce ? 1 : 0, scale: 0.4 }}
                animate={{ opacity: 1, scale: 1 }}
                style={{ transformOrigin: 'center', transformBox: 'fill-box' }}
                transition={{ delay: 0.95 + i * 0.12, duration: 0.3, ease: EASE }}
              />
            </g>
          ))}
        </motion.svg>

        {/* Logo pops into the centre of the ring */}
        <motion.div
          initial={reduce ? { opacity: 0 } : { scale: 0, rotate: -25, opacity: 0 }}
          animate={reduce ? { opacity: 1 } : { scale: [0, 1.18, 1], rotate: 0, opacity: 1 }}
          transition={{ delay: reduce ? 0 : 0.9, duration: 0.6, ease: EASE }}
          style={{ position: 'absolute', left: 62, top: 62, width: 76, height: 76, filter: 'drop-shadow(0 8px 28px rgba(34,197,94,.55))' }}
        >
          <Logo size={76} />
        </motion.div>

        {/* Loop-coloured orbs swirl in from the corners and lock onto the ring */}
        <motion.div
          style={{ position: 'absolute', inset: 0 }}
          initial={{ rotate: reduce ? 0 : -200 }}
          animate={{ rotate: reduce ? 0 : [-200, 0, 90] }}
          transition={reduce ? {} : { duration: 4, times: [0, 0.25, 1], ease: ['easeOut', 'linear'] }}
        >
          {ORBS.map((o, i) => {
            const r = o.angle * Math.PI / 180
            const x = Math.cos(r) * ORBIT_R, y = Math.sin(r) * ORBIT_R
            return (
              <motion.span
                key={i}
                initial={reduce ? { x, y, opacity: 1, scale: 1 } : { x: o.from[0], y: o.from[1], opacity: 0, scale: 0.3 }}
                animate={{ x, y, opacity: 1, scale: reduce ? 1 : [0.3, 1.35, 1] }}
                transition={{ delay: i * 0.07, duration: 0.95, ease: EASE }}
                style={{
                  position: 'absolute', left: 91, top: 91, width: 18, height: 18, borderRadius: '50%',
                  background: `radial-gradient(circle at 35% 35%, #fff 0%, ${o.color} 45%, ${o.color}aa 100%)`,
                  boxShadow: `0 0 18px ${o.color}, 0 0 38px ${o.color}88`,
                }}
              />
            )
          })}
        </motion.div>
      </div>

      {/* Title */}
      <div style={{ marginTop: 34, display: 'flex', fontFamily: 'var(--fh)', fontWeight: 800, fontSize: 40, letterSpacing: '-.04em', lineHeight: 1 }}>
        {TITLE.map((ch, i) => (
          <motion.span
            key={i}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 26, filter: 'blur(8px)', rotateX: 80 }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)', rotateX: 0 }}
            transition={{ delay: (reduce ? 0 : 1.0) + i * 0.045, duration: 0.5, ease: EASE }}
            style={{
              display: 'inline-block', whiteSpace: 'pre',
              // Solid per-letter colours (green → turmeric): background-clip:text on
              // blurred/transformed spans renders invisible in Safari/iOS.
              color: i >= 4 ? RAMP[(i - 4) % RAMP.length] : '#eaf3ec',
              textShadow: i >= 4 ? '0 0 22px rgba(34,197,94,.25)' : 'none',
            }}
          >{ch}</motion.span>
        ))}
      </div>

      {/* Tagline */}
      <motion.div
        initial={{ opacity: 0, letterSpacing: '.6em' }}
        animate={{ opacity: 1, letterSpacing: '.32em' }}
        transition={{ delay: reduce ? 0.1 : 1.5, duration: 0.7, ease: EASE }}
        style={{ marginTop: 14, fontSize: 11, fontWeight: 600, color: '#93ab9c', textTransform: 'uppercase' }}
      >
        Seed · Harvest · Plate · Soil
      </motion.div>

      {/* Progress line + skip hint */}
      {!reduce && (
        <div style={{ position: 'absolute', bottom: 'calc(42px + env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 120, height: 2, borderRadius: 2, background: '#1e2235', overflow: 'hidden' }}>
            <motion.div
              initial={{ scaleX: 0 }} animate={{ scaleX: 1 }}
              transition={{ duration: DURATION / 1000, ease: 'linear' }}
              style={{ height: '100%', transformOrigin: 'left', background: 'linear-gradient(90deg, #22c55e, #eab308)' }}
            />
          </div>
          <motion.span
            initial={{ opacity: 0 }} animate={{ opacity: 0.5 }} transition={{ delay: 1.2 }}
            style={{ fontSize: 10.5, color: '#587463' }}
          >tap to skip</motion.span>
        </div>
      )}

    </motion.div>
  )
}
