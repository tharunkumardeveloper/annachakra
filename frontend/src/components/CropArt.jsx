import React from 'react'

// Drawn crops and a drawn field. No photos to load, so they work offline, and every crop looks like itself.
const LOOK = {
  tomato: ['round', '#ef4444'], brinjal: ['egg', '#7e3fb0'], chilli: ['pod', '#e11d2e'], onion: ['bulb', '#d05a86'], potato: ['tuber', '#c89150'], okra: ['pod', '#5fae3a'],
  cucumber: ['gourd', '#3f8f36'], 'bottle gourd': ['gourd', '#a5d27a'], cucurbit: ['gourd', '#3f8f36'], watermelon: ['melon', '#2f7d3b'], cowpea: ['pod', '#86b84a'], 'cluster bean': ['pod', '#5f9f3a'],
  'green gram': ['pod', '#6f9a35'], 'black gram': ['pod', '#55503f'], sesame: ['flower', '#f3e3f0'], sunflower: ['sun', '#facc15'], 'pearl millet': ['spike', '#b9a06a'], sorghum: ['spike', '#c26a35'],
  'finger millet': ['spike', '#8a4b2c'], groundnut: ['tuber', '#d1a566'], sugarcane: ['cane', '#8bb04a'], turmeric: ['tuber', '#e69a1c'], banana: ['banana', '#facc15'], coriander: ['leaf', '#3f9b45'],
  'fodder maize': ['corn', '#f6c52d'], rice: ['grain', '#d9b24a'], wheat: ['grain', '#e0a92f'], maize: ['corn', '#f6c52d'], cotton: ['cotton', '#f8fafc'], soybean: ['pod', '#9bbf55'], gram: ['pod', '#c79a55'],
  mustard: ['flower', '#facc15'], tur: ['pod', '#8aa548'],
}
export const cropColor = (c) => (LOOK[c] || ['', '#22c55e'])[1]
const G = '#3f9b45', D = '#2b6e33'
const pod = (c, x, r) => <path key={x} d="M0 -20C9 -12 8 8 1 21C-6 9 -8 -10 0 -20Z" transform={`translate(${x} 33) rotate(${r})`} fill={c} />
const FORM = {
  round: (c) => <><circle cx="32" cy="36" r="21" fill={c} /><ellipse cx="25" cy="29" rx="6" ry="4" fill="#fff" opacity=".35" transform="rotate(-30 25 29)" /><path d="M32 17l4 5 7-2-4 6 5 4-8 0-4 6-4-6-8 0 5-4-4-6 7 2Z" fill={G} /><path d="M32 18q0-6 4-9" stroke={D} strokeWidth="3" fill="none" strokeLinecap="round" /></>,
  egg: (c) => <><path d="M37 17c14 6 16 22 9 32-7 9-22 9-28 0-6-10 3-15 9-22 3-4 4-9 10-10Z" fill={c} /><ellipse cx="27" cy="42" rx="4" ry="8" fill="#fff" opacity=".25" transform="rotate(25 27 42)" /><path d="M28 21q8-9 17 1-3 6-8 3-5 4-9-4Z" fill={G} /><path d="M38 17q1-6 5-8" stroke={D} strokeWidth="3.4" fill="none" strokeLinecap="round" /></>,
  pod: (c) => <>{pod(c, 20, 18)}{pod(c, 33, -4)}{pod(c, 46, -22)}<path d="M18 13q15-7 32 0" stroke={D} strokeWidth="3" fill="none" strokeLinecap="round" /></>,
  bulb: (c) => <><path d="M32 18c3 7 20 10 20 23 0 11-10 15-20 15s-20-4-20-15c0-13 17-16 20-23Z" fill={c} /><path d="M32 20c-4 12-9 16-9 34M32 20c4 12 9 16 9 34M32 22v33" stroke="#fff" strokeWidth="1.4" opacity=".45" fill="none" /><path d="M30 19q-4-8-9-11M32 19V5M34 19q4-8 9-11" stroke={G} strokeWidth="3" fill="none" strokeLinecap="round" /></>,
  tuber: (c) => <><ellipse cx="25" cy="39" rx="17" ry="12" fill={c} transform="rotate(-14 25 39)" /><ellipse cx="43" cy="27" rx="13" ry="9.5" fill={c} transform="rotate(22 43 27)" /><g fill="#000" opacity=".22"><circle cx="20" cy="37" r="1.6" /><circle cx="29" cy="42" r="1.6" /><circle cx="31" cy="34" r="1.4" /><circle cx="45" cy="25" r="1.4" /><circle cx="39" cy="28" r="1.3" /></g></>,
  gourd: (c) => <><rect x="12" y="24" width="42" height="17" rx="8.5" fill={c} transform="rotate(-32 33 32)" /><rect x="17" y="28" width="28" height="3.6" rx="1.8" fill="#fff" opacity=".28" transform="rotate(-32 33 32)" /><path d="M49 19q3-6 8-7" stroke={D} strokeWidth="3.4" fill="none" strokeLinecap="round" /></>,
  melon: (c) => <><circle cx="32" cy="34" r="22" fill={c} /><path d="M32 12c-14 12-14 32 0 44M32 12c14 12 14 32 0 44M32 12v44M14 22c-3 9-3 15 0 24M50 22c3 9 3 15 0 24" stroke="#a7d98b" strokeWidth="2.6" fill="none" opacity=".8" /></>,
  flower: (c) => <>{[[20, 40], [32, 24], [45, 38], [33, 45]].map(([x, y], i) => <g key={i} transform={`translate(${x} ${y})`}>{[0, 90, 180, 270].map(a => <ellipse key={a} cx="0" cy="-6" rx="4.4" ry="6" fill={c} transform={`rotate(${a})`} />)}<circle r="2.6" fill="#a16207" /></g>)}</>,
  sun: (c) => <>{[...Array(14)].map((_, i) => <ellipse key={i} cx="32" cy="12" rx="4.6" ry="10" fill={c} transform={`rotate(${i * 360 / 14} 32 33)`} />)}<circle cx="32" cy="33" r="12" fill="#6b3f16" /><circle cx="32" cy="33" r="7" fill="#8a5521" /></>,
  spike: (c) => <><path d="M32 60V44" stroke={D} strokeWidth="4" /><rect x="23" y="7" width="18" height="40" rx="9" fill={c} />{[...Array(15)].map((_, i) => <circle key={i} cx={27 + (i % 3) * 5} cy={12 + Math.floor(i / 3) * 7} r="1.9" fill="#fff" opacity=".4" />)}</>,
  grain: (c) => <>{[-14, 0, 14].map(a => <g key={a} transform={`rotate(${a} 32 62)`}><path d="M32 60V16" stroke="#b08a2e" strokeWidth="2" />{[14, 21, 28, 35].map(y => <g key={y} fill={c}><ellipse cx="28.6" cy={y} rx="2.8" ry="5" transform={`rotate(-24 28.6 ${y})`} /><ellipse cx="35.4" cy={y} rx="2.8" ry="5" transform={`rotate(24 35.4 ${y})`} /></g>)}</g>)}</>,
  corn: (c) => <><rect x="22" y="7" width="20" height="44" rx="10" fill={c} />{[...Array(18)].map((_, i) => <circle key={i} cx={26.5 + (i % 3) * 5.5} cy={13 + Math.floor(i / 3) * 6} r="2" fill="#b7791f" opacity=".5" />)}<path d="M32 60C12 54 13 34 18 25c2 12 6 20 14 26 8-6 12-14 14-26 5 9 6 29-14 35Z" fill={G} /></>,
  cane: (c) => <>{[18, 31, 44].map((x, i) => <g key={x}><rect x={x - 4.5} y={16 - i * 3} width="9" height="44" rx="3" fill={c} />{[0, 1, 2].map(k => <path key={k} d={`M${x - 4.5} ${27 - i * 3 + k * 11}h9`} stroke={D} strokeWidth="1.8" />)}<path d={`M${x} ${16 - i * 3}q-8-8-14-5M${x} ${16 - i * 3}q7-9 13-6`} stroke={G} strokeWidth="3" fill="none" strokeLinecap="round" /></g>)}</>,
  banana: (c) => <>{[0, 1, 2].map(i => <path key={i} d="M18 12c-2 22 10 38 32 38 3-1 3-4 0-5-14-3-22-14-25-33-1-3-6-3-7 0Z" fill={c} stroke="#b98a12" strokeWidth="1.2" transform={`rotate(${i * -17} 21 12)`} />)}<circle cx="21" cy="11" r="4" fill="#7a5a14" /></>,
  leaf: (c) => <>{[[-32, 20, 34], [0, 32, 24], [32, 44, 34]].map(([a, x, y]) => <g key={a} transform={`translate(${x} ${y}) rotate(${a})`} fill={c}><circle cx="0" cy="-7" r="7" /><circle cx="-6" cy="1" r="6" /><circle cx="6" cy="1" r="6" /></g>)}<path d="M20 38l12 20 12-20M32 30v28" stroke={D} strokeWidth="2.4" fill="none" /></>,
  cotton: (c) => <><path d="M32 58V46" stroke="#7a5a2b" strokeWidth="4" /><path d="M12 38q20 18 40 0-6 14-20 14T12 38Z" fill="#8a6a35" /><g fill={c}><circle cx="23" cy="33" r="11" /><circle cx="41" cy="33" r="11" /><circle cx="32" cy="23" r="11" /><circle cx="32" cy="38" r="10" /></g><path d="M32 16v25M20 33h24" stroke="#cbd5e1" strokeWidth="1.6" /></>,
}
export function CropArt({ crop, size = 44, className = '' }) {
  const [f, c] = LOOK[crop] || ['leaf', '#22c55e']
  return <svg className={`crop-art ${className}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">{FORM[f](c)}</svg>
}

const GROUND = new Set(['bulb', 'tuber', 'melon', 'gourd']), GRASS = new Set(['grain', 'spike', 'corn', 'cane'])
// A full-grown plant standing on (0, 0); the field scales it from a seedling to the harvest
function Plant({ crop, ripe, bloom }) {
  const [f, c] = LOOK[crop] || ['leaf', '#22c55e']
  const fruit = (x, y, s) => <g className="sc-fruit" style={{ opacity: ripe ? 1 : 0 }}><svg x={x - s / 2} y={y - s / 2} width={s} height={s} viewBox="0 0 64 64">{FORM[f](c)}</svg></g>
  if (GRASS.has(f)) return <g>
    {[-22, -9, 8, 21].map(a => <path key={a} d={`M0 0Q${a / 3} -45 ${a * 1.5} ${-76 + Math.abs(a)}`} stroke={a % 2 ? G : '#5bb35a'} strokeWidth={f === 'corn' ? 7 : 4} fill="none" strokeLinecap="round" />)}
    <path d="M0 0V-78" stroke={D} strokeWidth="4" />{fruit(0, f === 'corn' ? -46 : -84, f === 'corn' ? 34 : 44)}</g>
  return <g>
    <path d="M0 0C-3 -26 3 -42 0 -70" stroke={D} strokeWidth="5" fill="none" strokeLinecap="round" />
    {[[-14, 1], [-32, -1], [-48, 1], [-62, -1]].map(([y, d], i) => <g key={i} fill={i % 2 ? G : '#57ad55'}><ellipse cx={d * 17} cy={y - 5} rx="16" ry="7.5" transform={`rotate(${d * -24} ${d * 17} ${y - 5})`} /><ellipse cx={d * -15} cy={y - 9} rx="14" ry="6.5" transform={`rotate(${d * 26} ${d * -15} ${y - 9})`} /></g>)}
    <ellipse cx="0" cy="-76" rx="8" ry="11" fill="#6cc26a" />
    {bloom && [[-20, -34], [18, -52], [3, -80]].map(([x, y]) => <circle key={y} cx={x} cy={y} r="4.4" fill="#fde047" stroke="#fff" strokeWidth="1.4" />)}
    {GROUND.has(f) ? <>{fruit(-20, 1, 32)}{fruit(17, 3, 32)}</> : <>{fruit(-20, -22, 27)}{fruit(20, -38, 27)}{fruit(-9, -58, 23)}</>}</g>
}

const GROW = { field: 0, nursery: .16, sow: .07, plant: .12, transplant: .3, water: .58, watch: .8, harvest: 1 }
// The farmer in her field. The picture follows the step she is telling about.
export function FieldScene({ crop, step }) {
  const g = GROW[step] ?? .5, hot = step === 'harvest'
  return (
    <svg className={`scene is-${step}`} viewBox="0 0 640 230" preserveAspectRatio="xMinYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="sc-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={hot ? '#f9c97a' : '#8fd0ee'} /><stop offset="1" stopColor={hot ? '#fdeac0' : '#e4f5ea'} /></linearGradient>
        <linearGradient id="sc-soil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8a5a35" /><stop offset="1" stopColor="#5b371f" /></linearGradient>
      </defs>
      <rect width="640" height="230" fill="url(#sc-sky)" />
      <circle className="sc-sun" cx={hot ? 505 : 560} cy={hot ? 88 : 44} r="25" fill="#ffd34d" />
      <path d="M0 150Q110 96 230 138T470 126T640 142V230H0Z" fill="#9ccf86" /><path d="M0 162Q170 126 340 156T640 152V230H0Z" fill="#7cba6b" />
      <path d="M0 176Q320 164 640 176V230H0Z" fill="url(#sc-soil)" />
      {[190, 204, 219].map(y => <path key={y} d={`M0 ${y}Q320 ${y - 9} 640 ${y}`} stroke="#4a2c18" strokeWidth="2.4" opacity=".5" fill="none" />)}
      {step === 'nursery' && <g><path d="M205 128Q395 74 585 128" stroke="#e2e8f0" strokeWidth="5" fill="none" /><path d="M205 128Q395 74 585 128V176H205Z" fill="#fff" opacity=".28" /><rect x="208" y="172" width="374" height="15" rx="4" fill="#4a2c18" /></g>}
      {step === 'field' && <g>{[235, 330, 425, 520].map((x, i) => <path key={x} d={`M${x - 34} 184q34 -${26 + i % 2 * 5} 68 0Z`} fill="#3f2715" />)}</g>}
      {(step === 'nursery' ? [230, 270, 310, 350, 390, 430, 470, 510, 550] : [225, 300, 375, 450, 525, 595]).map((x, i) => (
        <g key={`${step === 'nursery'}${i}`} transform={`translate(${x} ${step === 'nursery' ? 173 : 184 + (i % 2) * 7})`}><g className="sc-plant" style={{ transform: `scale(${g * (1 - (i % 3) * .05)})` }}><Plant crop={crop} ripe={g >= 1} bloom={g === .8} /></g></g>
      ))}
      {step === 'sow' && [0, 1, 2, 3, 4, 5].map(i => <ellipse key={i} className="sc-drop seed" cx={190 + i * 70} cy="176" rx="3.6" ry="5" fill="#f6d58a" style={{ animationDelay: `${i * .22}s` }} />)}
      {step === 'water' && [...Array(16)].map((_, i) => <path key={i} className="sc-drop" d={`M${170 + i * 29} 100q-5 9 0 12 5-3 0-12Z`} fill="#38a3e6" style={{ animationDelay: `${(i * 7 % 16) * .09}s` }} />)}
      <g transform="translate(92 192)">
        <ellipse cx="0" cy="4" rx="38" ry="7" fill="#000" opacity=".18" />
        <path d="M-25 4C-30 -40 -21 -76 0 -78 21 -76 30 -40 25 4Z" fill="#c2410c" /><path d="M-17 -68C-4 -44 14 -28 25 -8L25 4 8 4C6 -26 -10 -48 -22 -54Z" fill="#facc15" opacity=".9" />
        <path d="M16 -62Q44 -58 54 -40" stroke="#c68456" strokeWidth="9" fill="none" strokeLinecap="round" />
        <path d="M0 -128C-19 -128 -25 -110 -23 -92-22 -78 -13 -69 0 -69S22 -78 23 -92C25 -110 19 -128 0 -128Z" fill="#15803d" /><ellipse cx="3" cy="-96" rx="15.5" ry="18.5" fill="#c68456" />
        <path d="M-12 -98C-12 -116 17 -119 19 -97 12 -108 -2 -110 -12 -98Z" fill="#2b1a12" /><circle cx="-2" cy="-95" r="2" fill="#23150e" /><circle cx="10" cy="-95" r="2" fill="#23150e" /><circle cx="4" cy="-103" r="1.7" fill="#b91c1c" /><path d="M-2 -86q6 5 11 0" stroke="#7f1d1d" strokeWidth="2" fill="none" strokeLinecap="round" />
        {step === 'water' && <g><path d="M46 -44h26v20h-26Z" fill="#64748b" /><path d="M72 -38l18 -12" stroke="#64748b" strokeWidth="6" strokeLinecap="round" /></g>}
        {step === 'watch' && <g><circle cx="66" cy="-52" r="15" fill="#fff" fillOpacity=".35" stroke="#334155" strokeWidth="5" /><path d="M56 -40l-8 10" stroke="#334155" strokeWidth="6" strokeLinecap="round" /></g>}
        {hot && <g><path d="M36 -30h50l-7 30H43Z" fill="#b7833c" /><path d="M38 -20h46M41 -10h40" stroke="#855a22" strokeWidth="2.4" />{[42, 54, 66].map(x => <svg key={x} x={x - 4} y="-48" width="25" height="25" viewBox="0 0 64 64">{FORM[(LOOK[crop] || ['leaf'])[0]](cropColor(crop))}</svg>)}</g>}
        {['nursery', 'transplant', 'plant'].includes(step) && <g transform="translate(58 -40) scale(.34)"><Plant crop={crop} /></g>}
      </g>
    </svg>
  )
}
