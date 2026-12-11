import React, { useId } from 'react'

// Brand mark: a sprout inside a three-arrow cycle — food that comes back to the soil.
// Same artwork as /public/logo.svg; ids are unique so several can render at once.
export default function Logo({ size = 36, style }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" role="img" aria-label="AnnaChakra logo" style={{ flexShrink: 0, ...style }}>
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#15803d" />
          <stop offset=".55" stopColor="#4d7c0f" />
          <stop offset="1" stopColor="#ca8a04" />
        </linearGradient>
        <linearGradient id={`${id}sh`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".22" />
          <stop offset=".55" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="118" fill={`url(#${id}bg)`} />
      <rect width="512" height="512" rx="118" fill={`url(#${id}sh)`} />
      <g fill="none" stroke="#fff" strokeWidth="26" strokeLinecap="round">
        <path d="M 294.2 102.7 A 158 158 0 0 1 411.6 283.4" />
        <path d="M 369.7 365.8 A 158 158 0 0 1 154.4 377.0" />
        <path d="M 104.1 299.6 A 158 158 0 0 1 202.0 107.5" />
      </g>
      <g fill="#fff" stroke="#fff" strokeWidth="10" strokeLinejoin="round">
        <polygon points="406.4,313.0 435.2,287.6 388.0,279.3" />
        <polygon points="131.5,357.8 139.0,395.4 169.9,358.6" />
        <polygon points="230.2,97.3 193.8,85.0 210.2,130.1" />
      </g>
      <path d="M256 338 V236" stroke="#fff" strokeWidth="20" strokeLinecap="round" fill="none" />
      <path d="M256 262 C 214 262 182 236 176 192 C 220 190 252 214 256 262 Z" fill="#fff" />
      <path d="M256 238 C 262 192 296 164 344 166 C 338 214 302 238 256 238 Z" fill="#fde68a" />
      <ellipse cx="256" cy="344" rx="46" ry="14" fill="#fff" opacity=".9" />
    </svg>
  )
}
