// "Ask Anna": which question comes next, and what a reply fills in. Plain functions with no imports, so
// tests/test_ask.py runs this same file. No figure is made here.
// slots: { intent: 'sow' | 'harvest' | 'price', crop, district, month (sowing), sell (selling month), water, acres, soil ('any' = not sure) }
// Before she suggests a crop she asks about the land itself. "What should I sow?" means now, so the month is not asked.
const NEEDS = { sow: ['district', 'acres', 'soil', 'water'], harvest: ['crop', 'district', 'month'], price: ['crop', 'district', 'sell'] }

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
  } else if (heard.intent && !asking && !heard.crop && !heard.district && !heard.water) { delete next.sell; if (heard.intent === 'sow') delete next.month }      // "and for mustard?" keeps the month; the bare question starts afresh
  if (!next.intent) return next
  if (heard.crop) { if (heard.crop !== next.crop) { delete next.month; delete next.sown } next.crop = heard.crop }
  if (heard.district) next.district = heard.district
  if (heard.water) next.water = heard.water
  if (heard.acres) next.acres = heard.acres
  if (heard.soil) next.soil = heard.soil
  if (heard.month) {
    if (next.intent === 'price') { next.sell = heard.month; delete next.month; delete next.sown } else { next.month = heard.month; delete next.sown }
  }
  // What My farm already knows is not asked again
  if (farm && !farm.demo) {
    if (!next.district && farm.district) next.district = farm.district
    if (!next.water && farm.water) next.water = farm.water
    if (!next.acres && farm.acres) next.acres = farm.acres
    if (!next.soil && farm.soil) next.soil = farm.soil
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

// The language of a message: its script decides; Latin letters only count when the voice service heard a whole sentence of it
const SCRIPTS = { 'ta-IN': /[\u0b80-\u0bff]/g, 'te-IN': /[\u0c00-\u0c7f]/g, 'kn-IN': /[\u0c80-\u0cff]/g, 'ml-IN': /[\u0d00-\u0d7f]/g, 'gu-IN': /[\u0a80-\u0aff]/g, 'bn-IN': /[\u0980-\u09ff]/g, 'pa-IN': /[\u0a00-\u0a7f]/g, 'od-IN': /[\u0b00-\u0b7f]/g, 'hi-IN': /[\u0900-\u097f]/g }
const ENGLISH = new Set('what how should the can when why which will does are this it my have spread leaves today i'.split(' '))
// Words only Marathi uses; Hindi shares the script. (No lookbehind: older iPhones cannot read it)
const MARATHI = new Set('आहे आहेत काय करू पेरू पेरावे माझ्या माझे मला नाही पडेल पाऊस कधी किती मिळेल बोलू'.split(' '))
const isMarathi = (x) => x.includes('\u0933') || (x.match(/[\u0900-\u097f]+/g) || []).some(w => MARATHI.has(w) || w.endsWith('मध्ये'))
// A spoken "March." is the same answer as the March button: no AI is needed
export const plainKey = (x) => String(x || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()
export function langOf(text, heard, now) {
  const [top, n] = Object.entries(SCRIPTS).map(([k, r]) => [k, (text.match(r) || []).length]).sort((a, b) => b[1] - a[1])[0]
  if (n >= 2 && top === 'hi-IN' && isMarathi(text)) return 'mr-IN'
  if (n >= 2) return top === 'hi-IN' ? (['hi-IN', 'mr-IN'].includes(heard) ? heard : ['hi-IN', 'mr-IN'].includes(now) ? now : 'hi-IN') : top
  const w = text.toLowerCase().match(/[a-z']+/g) || []
  // Typed: "what should I do" is English, "kya karna chahiye" is Hindi in English letters and changes nothing
  const english = heard === 'en-IN' || w.filter(x => ENGLISH.has(x)).length >= 2
  return english && w.length >= 3 ? 'en-IN' : now
}
