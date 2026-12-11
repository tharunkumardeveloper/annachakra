import React from 'react'

// Brand mark: a sprout inside a three-part wheel (chakra).
// Arcs, clockwise from the top: field (green), market (turmeric), plate (chilli);
// the stem roots through the open gap at the bottom, back into the soil.
// Same artwork as /public/logo.svg. Geometry is shared with the intro (Splash.jsx).
export const MARK = {
  bg: '#0f2a1c',
  ink: '#fef3c7',
  arcs: [
    { d: 'M147.6 135.6 A162 162 0 0 1 364.4 135.6', color: '#22c55e' },
    { d: 'M414.5 222.3 A162 162 0 0 1 306.1 410.1', color: '#eab308' },
    { d: 'M205.9 410.1 A162 162 0 0 1 97.5 222.3', color: '#f97316' },
  ],
  stem: 'M256 327.8 V252.3',
  leafR: 'M256 256 C259.7 204.5 294.6 175 346.2 176.9 C342.5 228.4 307.5 256 256 256 Z',
  leafL: 'M256 278.1 C215.5 279.9 182.4 256 175 213.7 C219.2 210 252.3 233.9 256 278.1 Z',
}

export default function Logo({ size = 36, style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" role="img" aria-label="AnnaChakra logo" style={{ flexShrink: 0, ...style }}>
      <rect width="512" height="512" rx="116" fill={MARK.bg} />
      <g fill="none" strokeWidth="42" strokeLinecap="round">
        {MARK.arcs.map((a) => <path key={a.color} d={a.d} stroke={a.color} />)}
      </g>
      <path d={MARK.stem} stroke={MARK.ink} strokeWidth="20" strokeLinecap="round" fill="none" />
      <path d={MARK.leafR} fill={MARK.ink} />
      <path d={MARK.leafL} fill={MARK.ink} />
    </svg>
  )
}
