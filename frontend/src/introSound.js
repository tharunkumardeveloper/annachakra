// The sound of the intro, played by the browser itself: no file to load, works offline.
// Every note sits on a moment of the picture (seconds from the start, see Splash.jsx). Scale: Mohanam / Bhupali.
const SA = 293.66, N = { sa: 1, re: 9 / 8, ga: 5 / 4, pa: 3 / 2, dha: 5 / 3 }
const hz = (n, oct = 0) => SA * N[n] * 2 ** oct
export const NOTES = [
  { at: 0.48, kind: 'drop' },                                                                       // the seed lands in the soil
  { at: 0.6, f: hz('sa'), v: .3 }, { at: 0.76, f: hz('ga'), v: .3 }, { at: 0.94, f: hz('pa'), v: .34 },   // stem and leaves
  { at: 1.1, f: hz('sa', 1), v: .36 }, { at: 1.26, f: hz('re', 1), v: .36 }, { at: 1.42, f: hz('ga', 1), v: .38 },   // field, market, plate
  { at: 1.75, kind: 'drone' },                                                                      // the icon settles
  { at: 1.78, f: hz('sa'), v: .3 }, { at: 1.8, f: hz('pa'), v: .26 }, { at: 1.84, f: hz('sa', 1), v: .3 },
  { at: 2.3, f: hz('ga', 1), v: .2 }, { at: 2.42, f: hz('pa', 1), v: .2 }, { at: 2.54, f: hz('dha', 1), v: .18 }, { at: 2.66, f: hz('sa', 2), v: .24 },   // seed, harvest, plate, soil
]

function tone(ctx, to, { type = 'sine', f, f2, t, len, v, rise = .006 }) {
  const o = ctx.createOscillator(), g = ctx.createGain()
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len * .6)
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + rise); g.gain.exponentialRampToValueAtTime(.0001, t + len)
  o.connect(g).connect(to); o.start(t); o.stop(t + len + .02)
}

// Writes the notes that are still to come: `from` = how far the picture is already. Returns a function that fades it out
export function score(ctx, from = 0, volume = .5) {
  const t0 = ctx.currentTime + .02 - from, all = ctx.createGain(), dry = ctx.createGain()
  const echo = ctx.createDelay(1), back = ctx.createGain(), soft = ctx.createBiquadFilter()
  all.gain.value = volume; echo.delayTime.value = .19; back.gain.value = .28; soft.type = 'lowpass'; soft.frequency.value = 2400
  dry.connect(all); dry.connect(echo); echo.connect(soft).connect(back); back.connect(echo); back.connect(all); all.connect(ctx.destination)
  for (const n of NOTES) {
    if (n.at < from) continue
    const t = t0 + n.at
    if (n.kind === 'drop') { tone(ctx, dry, { f: 170, f2: 58, t, len: .32, v: .6 }); continue }
    if (n.kind === 'drone') { for (const [f, v] of [[hz('sa', -1), .16], [hz('pa', -1), .1], [hz('sa', -1) * 1.003, .1]]) tone(ctx, dry, { type: 'triangle', f, t, len: 2.4, v, rise: .3 }); continue }
    // A plucked string: the note, and two quieter ones above it that die sooner
    tone(ctx, dry, { type: 'triangle', f: n.f, t, len: 1.1, v: n.v })
    tone(ctx, dry, { f: n.f * 2, t, len: .5, v: n.v * .35 }); tone(ctx, dry, { f: n.f * 3.01, t, len: .22, v: n.v * .16 })
  }
  return (sec) => { try { const g = all.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + sec); setTimeout(() => all.disconnect(), sec * 1000 + 100) } catch { /* already gone */ } }
}
