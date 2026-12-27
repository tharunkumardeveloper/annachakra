import React from 'react'

// Anna, drawn: a farmer in a green headscarf. She blinks, leans in while listening and moves her lips while speaking.
export default function AnnaFace({ size = 56, state = '' }) {
  return (
    <span className={`anna ${state}`} style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 100 100">
        <defs><clipPath id="anna-c"><circle cx="50" cy="50" r="50" /></clipPath></defs>
        <g clipPath="url(#anna-c)">
          <rect width="100" height="100" fill="#fcd77f" />
          <path d="M0 78Q24 62 50 70T100 74V100H0Z" fill="#7cc46b" />
          <g className="anna-head">
            <path d="M10 104C12 84 28 77 50 77s38 7 40 27Z" fill="#c2410c" />
            <path d="M50 11C28 11 19 29 20 49c1 17-5 27-8 35 12 8 25 7 38 7s26 1 38-7c-3-8-9-18-8-35 1-20-8-38-30-38Z" fill="#15803d" />
            <path d="M42 66h16v14c0 5-16 5-16 0Z" fill="#a8693f" />
            <path d="M29 46c0-16 8-25 21-25s21 9 21 25c0 17-10 28-21 28S29 63 29 46Z" fill="#c68456" />
            <path d="M28 47c-1-18 9-28 22-28s23 10 22 28c-3-11-10-18-22-21-12 3-19 10-22 21Z" fill="#2b1a12" />
            <path d="M24 48C23 27 34 15 50 15s27 12 26 33" fill="none" stroke="#facc15" strokeWidth="2.6" strokeDasharray="3 3.4" />
            <circle cx="50" cy="35.5" r="2.1" fill="#b91c1c" />
            <g className="anna-eyes" fill="#23150e"><ellipse cx="41.5" cy="47" rx="2.7" ry="3.3" /><ellipse cx="58.5" cy="47" rx="2.7" ry="3.3" /></g>
            <path d="M36.5 41q5-3.4 9 0M54.5 41q4-3.4 9 0" fill="none" stroke="#2b1a12" strokeWidth="1.9" strokeLinecap="round" />
            <path d="M49 50q-2 5 1.5 5.6" fill="none" stroke="#8f5430" strokeWidth="1.6" strokeLinecap="round" />
            <path className="anna-smile" d="M42.5 61q7.5 6.5 15 0" fill="none" stroke="#7f1d1d" strokeWidth="2.4" strokeLinecap="round" />
            <ellipse className="anna-lips" cx="50" cy="62.5" rx="5.4" ry="3.6" fill="#7f1d1d" />
          </g>
        </g>
      </svg>
    </span>
  )
}
