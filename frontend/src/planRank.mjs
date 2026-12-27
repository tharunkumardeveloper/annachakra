// Order, badges and "nearly equal" of a plan. Plain functions with no imports: the screen uses them after a cost
// edit, and tests/test_plan_rules.py runs this same file. The server ranks by the same rules (rank_crops in predict.py).

// The farmer's own cost: sales stay as forecast, only the cost line changes (41 sales points, worst to best)
export function withCost(c, cost) {
  const p = c.revenue.map(r => r - cost)
  return { ...c, cost, own: cost !== c.cost || c.own, low: p[4], poor: p[10], likely: p[20], high: p[36],
    loss_in_10: Math.round(10 * p.filter(v => v < 0).length / p.length) }
}

// A crop that will likely lose money never stands above one that will likely earn; after that, most left in a poor year first
export function rank(res) {
  const crops = [...res.crops].sort((a, b) => (a.likely < 0) - (b.likely < 0) || b.poor - a.poor)
  const [a, b] = crops
  const top = crops.reduce((x, c) => (c.likely > x.likely ? c : x), a)
  return { ...res, crops, highest_likely: top.crop, nearly_equal: !!b && a.likely >= 0 && b.likely >= 0 && a.poor - b.poor < Math.max(500, 0.03 * a.revenue[20]) }
}

export const setCostAndRank = (res, crop, cost) => rank({ ...res, crops: res.crops.map(c => (c.crop === crop ? withCost(c, cost) : c)) })

// 'safer' | 'least' | 'risky' | null. No crop likely to earn: no badge at all. A price or harvest we are not sure of: never "safer".
export function badgeOf(res, i) {
  const c = res.crops[i], best = res.crops[0]
  if (best.likely < 0) return null
  if (i === 0) return c.price.weak || c.yield.sure === 'low' ? null : c.poor > 0 ? 'safer' : 'least'
  return c.crop === res.highest_likely && c.likely > best.likely ? 'risky' : null
}

export const recommends = (c) => c.likely >= 0          // otherwise "Grow this" is a plain button
