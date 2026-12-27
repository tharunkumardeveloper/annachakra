// "Ask Anna": which question comes next, and what a reply fills in. Plain functions with no imports, so
// tests/test_ask.py runs this same file. No figure is made here.
// slots: { intent: 'sow' | 'harvest' | 'price', crop, district, month (sowing), sell (selling month), water }
const NEEDS = { sow: ['district', 'month', 'water'], harvest: ['crop', 'district', 'month'], price: ['crop', 'district', 'sell'] }

// The first thing still missing, asked one at a time. A price needs no selling month when the sowing month is known.
export function missing(s) {
  if (s.crop === 'other') return null
  return (NEEDS[s.intent] || []).find(k => !s[k] && !(k === 'sell' && s.month)) || null
}

// heard: what the server understood, or what a tapped answer stands for. asking: the question that was open.
export function merge(s, heard, asking, farm) {
  const next = { ...s }
  if (heard.intent && heard.intent !== s.intent) {
    next.intent = heard.intent
    delete next.sell
    if (heard.intent === 'sow') { delete next.crop; delete next.month; delete next.sown }
  } else if (heard.intent && !asking) { delete next.sell; if (heard.intent === 'sow') delete next.month }
  if (!next.intent) return next
  if (heard.crop) { if (heard.crop !== next.crop) { delete next.month; delete next.sown } next.crop = heard.crop }
  if (heard.district) next.district = heard.district
  if (heard.water) next.water = heard.water
  if (heard.month) {
    if (next.intent === 'price') { next.sell = heard.month; delete next.month; delete next.sown } else { next.month = heard.month; delete next.sown }
  }
  // What My farm already knows is not asked again
  if (farm && !farm.demo) {
    if (!next.district && farm.district) next.district = farm.district
    if (!next.water && farm.water) next.water = farm.water
    if (!next.crop && next.intent !== 'sow') next.crop = farm.crop
    if (!next.month && !next.sell && next.intent !== 'sow' && next.crop === farm.crop && farm.sown) { next.month = +farm.sown.slice(5, 7); next.sown = farm.sown }
  }
  return next
}

// A sowing month without a year means the nearest one: "I sowed in November" in December is last month
export function sowingDay(month, today) {
  const y = +today.slice(0, 4), t = Date.parse(today)
  return [y - 1, y, y + 1].map(k => `${k}-${String(month).padStart(2, '0')}-15`).sort((a, b) => Math.abs(Date.parse(a) - t) - Math.abs(Date.parse(b) - t))[0]
}

// A profit range in words. A minus sign is easily lost when read aloud, so a loss is always called a loss.
export function profitKey(low, high) { return low >= 0 ? 'pl_say1' : high > 0 ? 'as_loss' : 'as_loss2' }
