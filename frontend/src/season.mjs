// After the harvest: the farmer's real figure beside our forecast, and how it is used next season.
// Plain functions with no imports, so tests/test_season.py runs this same file. Kept on the phone, never sent anywhere
// except as "my last harvest" in the farmer's own next forecast.

// total quintals from the acres harvested, against the forecast of this plot
export function record({ crop, district, sown, h, total, acres, at }) {
  const q = total / acres
  if (!(total >= 0) || !(acres > 0) || acres > 1000 || !isFinite(q)) return { error: 'number' }
  if (q > h.likely * 4) return { error: 'high' }                      // same limit as the server: kilograms typed as quintals
  const actual = Math.round(q * 10) / 10
  return { crop, district, sown, at, acres, total, actual, low: h.low, likely: h.likely, high: h.high, fit: actual < h.low ? 'below' : actual > h.high ? 'above' : 'inside' }
}

// One entry per crop and sowing: saving again corrects it
export const keep = (all, r) => [r, ...(all || []).filter(x => !(x.crop === r.crop && x.sown === r.sown && x.district === r.district))].slice(0, 40)
export const find = (all, f) => (all || []).find(x => x.crop === f?.crop && x.sown === f?.sown && x.district === f?.district?.id) || null
export const tally = (all) => ({ m: (all || []).length, n: (all || []).filter(x => x.fit === 'inside').length })

// The newest earlier harvest of the same crop in the same district. A failed crop (0) says nothing about the next one.
export const lastYield = (all, crop, district, before = '9') =>
  (all || []).filter(x => x.crop === crop && x.district === district && x.sown < before && x.actual >= 0.1).sort((a, b) => (a.sown < b.sown ? 1 : -1))[0]?.actual
