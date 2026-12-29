import React, { useContext, useRef, useState } from 'react'
import { useT, LangCtx, makeT, loadLang } from '../i18n.js'
import { LANGUAGES } from '../constants.js'
import { weather, whereAmI, priceFacts } from '../api.js'
import { locate, span } from './WeatherCard.jsx'
import { LS } from '../useStore.js'
import { localDay } from '../day.js'
import { activePlotId } from '../plots.js'
import { missing, merge, sowingDay, plainKey } from '../askFlow.mjs'
import { FARM_CROPS } from './FarmBrief.jsx'
import { makePlan, predict, pricesToday, issueOf, FORECAST_CROPS, rs, num, monthText, dayText, profitSaid, lossText, planFacts, say, talkOn } from '../forecast.js'
import { saveFarm } from '../plots.js'
import { subsOf, harvestSteps, stepText, needsOf } from './AnnaCards.jsx'
import { WATER_CROPS, waterHead } from './WaterCard.jsx'
import Talk from './Talk.jsx'

const ASK = { sow: 'as_sow', harvest: 'as_harvest', price: 'as_price' }
const Q = { district: 'as_d', crop: 'as_crop', sell: 'as_m3', water: 'as_w', acres: 'la_acres', soil: 'la_soil', sown: 'as_m2', when: 'hv_when', last: 'wa_ask_last', pest: 'pe_ask' }
const SOILS = ['red', 'black', 'loam', 'sandy', 'clay'], PESTS = ['worm', 'sucking', 'whitefly', 'thrips', 'mites', 'fruit_fly']
// What to ask on the other two pages: Harvest Grade and Food Saver
const MODE_ASK = { produce: ['an_g1', 'an_g2', 'an_g3'], food: ['an_f1', 'an_f2', 'an_f3'] }
const MODE_FACT = { produce: 'Harvest Grade: they want to pick, sort, pack, store or sell a harvest', food: 'Food Saver: they ask about leftover or old food: whether it is safe, giving it to people or animals, compost, biogas' }
// "Here", as the answer to "where is your farm?": the phone knows where that is
const HERE = /^(i ?'?a?m |my farm is |it'?s )?(right )?(here|near ?by|(my )?current location|my location|ing(a|e|aye|eye)|yaha?n?|yahin|ikkad[ae]|illi|ille|ivide|இங்க\S*|यहाँ|यहां|यहीं|यहा|इथे|इथेच|इकडे|ఇక్కడ\S*|ಇಲ್ಲಿ\S*|ಇಲ್ಲೇ|ഇവിടെ\S*|અહીં\S*|এখানে\S*|ਇੱਥੇ|ਇਥੇ|ଏଠି\S*|ଏଠାରେ)( hi| only| itself| tha+n| தான்| ही)?[\s.!,।]*$/i
const plain = (x) => x.replace(/ ?\([^)]*\)/g, '').replace(/ ?\d[\d.]* ?%( ?[A-Z]{2})?/g, '').trim()
const NO = { no_history: 'hf_no_hist', not_season: 'hf_no_season', wrong_record: 'pl_l_wrong', offline: 'hf_offline', busy: 'pl_e_busy' }

// "Anna, what should I sow?" by voice, typing or tapping. A forecast is said in our own sentences, filled in from the data.
// Everything else is the AI's free talk, also where we have no forecast; the server removes prices, harvests and doses it made up.
const SOON = 3000      // ms a talk waits for today's mandi prices: the government server can take nine seconds

export default function AskAnna({ place, onPlace, onLang, away, onShow, mode = 'crop' }) {
  const appT = useT(), appLang = useContext(LangCtx)
  // The talk's language: the app's, until the farmer speaks another one; then the app follows
  const L = useRef({}), was = useRef('')
  if (was.current !== appLang) { was.current = appLang; L.current = { t: appT, lang: appLang } }
  const t = (...a) => L.current.t(...a), lang = L.current.lang
  const follow = async (code) => {
    const to = code !== L.current.lang && LANGUAGES.find(l => l.code === code)
    if (!to) return
    await loadLang(code)
    L.current = { t: makeT(code), lang: code }
    onLang?.(to)
  }
  // Where the farm is. A place the farmer says counts at once, for the weather too, and beats what the phone guesses
  const spot = useRef(place), was_ = useRef(place)
  if (was_.current !== place) { was_.current = place; spot.current = place }
  const land = () => LS.get('land', null) || {}
  const remember = (o) => LS.set('land', { ...land(), ...o })
  const mem = () => { const f = LS.get('farm', null), l = land(), own_ = f && !f.demo ? { ...f, ...(f.water_guess ? { water: undefined } : {}) } : {}; return { ...own_, ...l } }
  const settle = (heard) => {
    slots.current.district = heard.district; delete slots.current.auto
    remember({ district: heard.district, place: heard.place || heard.district.name })
    if (heard.at) { heard.at = { ...heard.at, said: true }; spot.current = heard.at; sky.current = null; near.current = null; onPlace?.(heard.at) }
  }
  const [hist, setHist] = useState([])
  const [busy, setBusy] = useState(false)
  const note = useRef(''), sky = useRef(null), histRef = useRef([])
  histRef.current = hist
  const noPlace = useRef(0)
  const toldOwn = useRef(false)      // "your own field may differ" is always on the screen; aloud, once a talk is enough
  const season = useRef(null)       // the crop whose season plan is on the screen
  const shown = useRef(null)        // the crops put side by side last
  const grown = useRef({})          // crop -> { sown, last }: the days they told us, never asked for twice
  const slots = useRef({}), asking = useRef(null), taps = useRef({}), near = useRef(null)

  const own = () => { if (toldOwn.current) return ''; toldOwn.current = true; return t('sp_own') }

  // A list is an answer in parts (place, answer, details…), shown line by line. more.voice: how she says it, when that differs
  const reply = (said, { voice, ...more } = {}) => {
    const lines = Array.isArray(said) ? said.filter(Boolean) : null, pre = note.current
    note.current = ''
    if (pre && lines) lines[0] = `${pre} ${lines[0]}`
    const content = [!lines && pre, lines ? lines.join(' ') : said].filter(Boolean).join(' ')
    // more.parts: her words in pieces, so the picture can follow them
    const parts = more.parts && [[pre, more.parts[0]].filter(Boolean).join(' '), ...more.parts.slice(1)]
    const spoken = parts ? parts.join(' ') : voice ? [pre, ...voice].filter(Boolean).join(' ') : content
    setHist(h => [...h, { role: 'assistant', content, lines, spoken, lang: L.current.lang, ...more }])
    if (talkOn() && !more.quiet) say(parts || spoken, L.current.lang)
  }
  // Tapping an answer fills it in directly: no AI, and it works when the AI is busy
  // The buttons, and the same words when spoken or typed. Every month counts as an answer, not only the four shown
  const chips = (pairs) => {
    const months = ['month', 'sell', 'sown', 'when'].includes(asking.current) ? [L.current.lang, 'en-IN'].flatMap(l => [...Array(12)].map((_, i) => [monthText(i + 1, l), { month: i + 1 }])) : []
    taps.current = Object.fromEntries([...months, ...pairs].map(([k, v]) => [plainKey(k), v]))
    return pairs.map(p => p[0])
  }
  const starters = (not) => MODE_ASK[mode] ? MODE_ASK[mode].map(k => [t(k)]) : Object.entries(ASK).filter(([k]) => k !== not).map(([k, l]) => [t(l), { intent: k }])

  // Where the farm is, without asking: GPS when it is allowed, otherwise the network's city. The nearest districts on our list.
  const here = async () => {
    if (near.current) return near.current
    if (Date.now() - noPlace.current < 20000) return null                // it just failed: ask, do not make them wait twice
    if (land().district) return [land().district]
    let p = spot.current
    if (!p || p.approx) {
      const gps = await Promise.race([locate().catch(() => null), new Promise(r => setTimeout(r, 6000, null))])
      if (gps) { p = gps; spot.current = gps; onPlace?.(gps) }
    }
    p ||= await whereAmI().catch(() => null)
    if (p?.lat == null) return null
    const r = await predict({ action: 'districts', lat: p.lat, lon: p.lon }, 7000)
    if (!r.available) noPlace.current = Date.now()
    return (near.current = r.available && r.districts.length ? r.districts.map(d => ({ id: d.id, name: d.name, state: d.state })) : null)
  }

  // The answers to an open question that can be tapped
  const options = async (k) => {
    const now = new Date().getMonth(), else_ = slots.current.auto && k !== 'district' ? [[t('as_else'), { other_place: true }]] : []
    if (k === 'last') return [...[0, 3, 7, 14].map(n => [n ? t('wa_ago', { n }) : t('today_l'), { watered_ago: n }]), [t('wa_never'), { kind: 'unsure' }]]
    if (k === 'when') return [...[0, 11, 10, 9, 8].map(i => { const m = (now + i) % 12 + 1; return [monthText(m, L.current.lang), { month: m }] }), [t('hv_notyet'), { kind: 'grow', crop_name: slots.current.wa || slots.current.hv }]]
    if (k === 'step') return seasonPairs('plan', season.current)
    if (k === 'crop') return [...FORECAST_CROPS.map(x => [t(`cn_${x}`), { crop: x }]), ...else_]
    if (k === 'acres') return [...[1, 2, 3, 5].map(n => [String(n), { acres: n }]), [t('la_skip'), { acres: 1 }]]
    if (k === 'soil') return [...SOILS.map(x => [t(`so_${x}`), { soil: x }]), [t('la_skip'), { soil: 'any' }]]
    if (k === 'pest') return [...PESTS.map(x => [t(`pe_${x}`), { kind: 'pest', pest: x }]), [t('pe_none'), { kind: 'open', screen: 'camera' }]]
    if (k === 'water') return [...['irrigated', 'rainfed'].map(x => [t(`fw_${x}`), { water: x }]), ...else_]
    if (k === 'district') return ((await here()) || []).slice(0, 4).map(d => [`${d.name}, ${d.state}`, { district: d }])
    return [...(k === 'sown' || k === 'month' && slots.current.intent === 'harvest' ? [0, 11, 10, 9, 8] : [0, 1, 2, 3]).map(i => { const m = (now + i) % 12 + 1; return [monthText(m, L.current.lang), { month: m }] }), ...else_]
  }
  const words = (k) => k === 'when' ? t('hv_when', { crop: slots.current.hvName || '' }) : t(k === 'month' ? (slots.current.intent === 'sow' ? 'as_m' : 'as_m2') : Q[k])
  // got: what she just understood, said back first ("Okay, Latur."), so a wrong word is noticed at once
  // fresh: her own words for it, when they did not answer: the same sentence is never said twice
  const question = async (k, got = '', fresh = '') => {
    asking.current = k; slots.current.lastQ = k
    const c = await options(k)
    const guess = k === 'district' && spot.current?.name && c[0]?.[1].district.name
    reply(fresh || [got && t('as_got', { x: got }), guess ? t('la_where', { d: guess }) : words(k)].filter(Boolean).join(' '), { next: chips(c), ...(k === 'soil' ? { card: { type: 'pick', kind: 'soil', items: SOILS.map(x => ({ id: x, name: t(`so_${x}`), means: { soil: x } })) } } : {}) })
  }

  // Today's facts she may use in general talk. Nothing else may put a number in her mouth (the server checks).
  const seen = useRef(false)      // did the weather arrive in time for her answer?
  const facts = async () => {
    seen.current = false
    const p = spot.current, farm = LS.get('farm', null), f = { today: new Date().toDateString() }, l = { ...land(), ...slots.current }
    if (MODE_FACT[mode]) f.page_open_now = MODE_FACT[mode]
    if (land().name) f.farmer_name = land().name
    const mine = [land().place && `place ${land().place}`, l.acres && `${l.acres} acres`, l.soil && l.soil !== 'any' && `${l.soil} soil`, l.water && (l.water === 'rainfed' ? 'only rain' : 'has a well, canal or pump')].filter(Boolean).join(', ')
    if (mine) f.my_land = mine
    if (season.current) f.crop_plan = `${season.current.crop}: ${season.current.hv ? `harvest talk, sown ${season.current.sown || 'not known'}, ` : ''}${season.current.steps.map(s => `${s.k}${s.from ? ` ${s.from}` : ''}`).join(', ')}; now at step ${season.current.steps[season.current.at || 0].k}`
    else if (shown.current) f.crops_shown = shown.current.map(c => `${c.crop}${c.days ? ` ${c.days[0]}-${c.days[1]} days` : ''}${c.low != null ? ` Rs ${c.low} to ${c.high}` : ''}`).join('; ').slice(0, 255)
    if (p?.name) f.near = p.name
    if (farm && !farm.demo) f.my_farm = [farm.crop, farm.sown && `${farm.planned ? 'to be sown' : 'sown'} ${farm.sown}`, farm.water, farm.type].filter(Boolean).join(', ')
    if (p?.lat != null) {
      sky.current ||= weather(p.lat, p.lon).catch(() => { sky.current = null })
      const w = await Promise.race([sky.current, new Promise(r => setTimeout(r, 1500, null))])
      seen.current = !!w?.now
      if (w?.now) {
        f.weather_now = `${Math.round(w.now.temp)} degrees C, humidity ${w.now.humidity} percent, wind ${Math.round(w.now.wind)} km per hour`
        f.rain_next_24_hours = `${Math.round(w.rain_24h_mm || 0)} mm, chance ${w.max_rain_chance_24h} percent`
        const s = w.spray, at = (x) => new Date(x).toLocaleString('en-IN', { weekday: 'long', hour: 'numeric' })
        f.spraying = s.ok_now ? 'good time to spray now' : `do not spray now: ${s.reason}${s.window ? `; next good time ${at(s.window.start)} to ${at(s.window.end)}` : ''}`
      }
    }
    return f
  }

  // No forecast for this? Then she talks from what she knows, instead of a "no". The screen says it is general advice
  const said = useRef('')
  const advise = async (why, s, { crop = '', next = [], later = [], more = {}, pre = '', act } = {}) => {
    const talk = histRef.current.filter(m => !m.failed).slice(-8).map(({ role, content, spoken }) => ({ role, content: spoken || content }))
    const r = await predict({ action: 'advise', why, text: said.current, crop, month: s.month || s.sell || undefined, water: s.water, district: s.district?.id, at: at(), lang: L.current.lang, history: talk, facts: { ...(await facts()), ...more } }, 14000)
    asking.current = null
    const list = later.map(x => `${monthText(x.month, L.current.lang)}: ${x.crops.map(c => t(`cn_${c}`)).join(', ')}`).join('; ')
    reply([pre, r.available ? r.reply : list ? t('as_later', { d: s.district.name, list }) : pre ? '' : t('pl_e_busy')].filter(Boolean).join(' '), { act, note: r.available && t('as_general'), next: chips(next.length ? next : starters()) })
  }
  const at = () => spot.current?.lat != null && !spot.current.approx ? { lat: +(+spot.current.lat).toFixed(1), lon: +(+spot.current.lon).toFixed(1) } : undefined

  // "I didn't understand", or "speak Tamil": the last answer once more, in simple words and in the farmer's language. Never "what did you not understand?"
  const pestOn = useRef(null)
  const again = async (kind) => {
    const last = [...histRef.current].reverse().find(m => m.role === 'assistant' && !m.failed)
    if (!last) return reply(t('as_okmore'), { next: chips(starters()) })
    if (kind === 'language' && last.redo) return last.redo()              // a plan or a list: the same one, in the new language
    const r = await predict({ action: 'advise', why: 'again', text: said.current, lang: L.current.lang, at: at(), history: histRef.current.filter(m => !m.failed).slice(-6).map(({ role, content, spoken }) => ({ role, content: spoken || content })) }, 14000)
    if (r.available) return reply(r.reply, { act: last.act && { ...last.act, label: t(last.act.href === '/plan#last' ? 'as_open' : 'pl_go') }, facts: last.facts, card: last.card, redo: last.redo, next: chips(starters()) })
    if (last.redo) return last.redo()
    const s = slots.current, redo = { sow, harvest, price }[s.intent]        // the AI is busy: our own sentences, in the new language
    return last.lines && redo && !missing(s) ? redo(s) : reply(t('pl_e_busy'), { failed: true, retry: said.current, next: [] })
  }

  // ── One crop from seed to sale: drawn on the screen while she tells it ──
  const seasonPairs = (tab, r) => {
    if (r.hv) return (r.at || 0) < r.steps.length - 1 ? [[t('st_next'), { kind: 'next' }], [t('st_all'), { kind: 'all' }]] : [[t('se_money_q'), { kind: 'money', crop_name: r.crop }], ...(r.farm_crop && r.sown ? [[t('se_save'), { kind: 'save' }]] : [])]
    const last = (r.at || 0) >= r.steps.length - 1, save = r.farm_crop ? [[t('se_save'), { kind: 'save' }]] : []
    const more = [['needs', 'se_need_q'], ['buy', 'se_buy_q'], ['money', 'se_money_q'], ['plan', 'se_show_q']].filter(([k]) => k !== tab).map(([k, l]) => [t(l), { kind: k === 'plan' ? 'grow' : k, crop_name: r.crop }])
    return tab !== 'plan' ? [...more, ...save] : last ? [...save, more[2], more[1]] : [[t('st_next'), { kind: 'next' }], more[0], more[1], [t('st_all'), { kind: 'all' }]]
  }
  const seasonChips = (tab, r) => chips(seasonPairs(tab, r))
  // "When do I harvest?": which crop, when it was sown, and then the harvest itself, one step at a time
  const harvestTalk = async (name, sown, { at: step = 0, all, fixed } = {}) => {
    delete slots.current.wa
    if (!name) { slots.current.hv = true; return await question('crop') }
    const d = slots.current.district || land().district || near.current?.[0], farm = LS.get('farm', null)
    const r0 = await predict({ action: 'season', crop: name, district: d?.id, at: at(), acres: slots.current.acres || 1, lang: L.current.lang, sown: typeof sown === 'string' ? sown : undefined })
    if (!r0.available) return r0.reason === 'no_guide' ? advise('other_crop', slots.current, { crop: name }) : fail(r0.reason)
    Object.assign(slots.current, { hv: r0.crop, hvName: r0.name, grow: r0.crop })
    if (!sown && farm && !farm.demo && !farm.planned && farm.sown && farm.crop === r0.farm_crop) return harvestTalk(r0.crop, farm.sown)      // My farm already knows the day
    if (!sown) return await question('when')
    const { left, month, steps } = sown === 'unsure' ? { left: null, steps: harvestSteps({ steps: [] }, localDay()).steps } : harvestSteps(r0, localDay())
    const r = { ...r0, hv: true, sown: sown === 'unsure' ? '' : sown, steps, at: Math.min(step, steps.length - 1), lang: L.current.lang, district: r0.district || d }
    season.current = r; asking.current = all ? null : 'step'
    if (r.sown) grown.current[r.crop] = { ...grown.current[r.crop], sown: r.sown }
    const intro = step && !all ? '' : [fixed && t('hv_fix'), left == null ? t('hv_no') : left > 7 ? t('hv_left', { crop: r.name, w: Math.round(left / 7), m: monthText(month, L.current.lang) }) : t('hv_now', { crop: r.name })].filter(Boolean).join(' ')
    const redo = () => harvestTalk(r.crop, sown, { at: r.at, all }), last = r.at === steps.length - 1
    const tell = (s) => subsOf(t, r, s, L.current.lang).map((x, i) => (i ? x.text : `${t(`se_${s.k}`)}. ${x.text}`))
    const parts = all ? steps.map(s => tell(s).join(' ')) : tell(steps[r.at]), ask = t(all || last ? 'hv_end' : r.at % 2 ? 'st_ask2' : 'st_ask1')
    parts[0] = `${intro} ${parts[0]}`.trim(); parts[parts.length - 1] += ` ${ask}`
    reply([intro, ask].filter(Boolean).join(' '), { card: { type: 'season', tab: 'plan', r, step: all ? 0 : r.at, all, follow: parts.map((_, i) => i) }, redo, next: seasonChips('plan', r), parts })
  }
  const sownOf = (h) => {
    if (h.days_ago != null) { const d = new Date(`${localDay()}T12:00`); d.setDate(d.getDate() - h.days_ago); return d.toISOString().slice(0, 10) }
    if (!h.month) return null
    const day = sowingDay(h.month, localDay()), exact = h.day ? `${day.slice(0, 8)}${String(h.day).padStart(2, '0')}` : day
    return exact > localDay() ? localDay() : exact
  }

  // "When do I water?": the day they sowed, the last watering, and then the answer from the soil and the weather. After it the plan goes on where it was
  const waterTalk = async (name, told = {}) => {
    if (!name) { slots.current.wa = true; return await question('crop') }
    const d = slots.current.district || land().district || (await here())?.[0], cur = season.current?.crop === name ? season.current : null, farm = LS.get('farm', null)
    const get = (sown) => predict({ action: 'season', crop: name, district: d?.id, at: at(), acres: slots.current.acres || 1, lang: L.current.lang, sown })
    const know = { ...grown.current[name], ...told }
    let r = await get(know.sown || undefined)
    if (!r.available) return r.reason === 'no_guide' ? advise('other_crop', slots.current, { crop: name }) : fail(r.reason)
    if (!know.sown && farm && !farm.demo && !farm.planned && farm.sown && farm.crop === r.farm_crop) know.sown = farm.sown
    if (know.last == null && farm && !farm.demo && farm.crop === r.farm_crop && farm.watered && farm.watered !== 'never') know.last = farm.watered
    grown.current[r.crop] = know
    const wet = r.steps.findIndex(s => s.k === 'water'), before = cur && !cur.hv && (cur.at || 0) < wet - 1
    Object.assign(slots.current, { wa: r.crop, hvName: r.name, grow: r.crop })
    // Not in the ground yet: only what to do about water later
    if (told.no || (!know.sown && (before || cur?.hv))) return cur?.hv ? await harvestTalk(r.crop, cur.sown || 'unsure', { at: 0 }) : await grow(r.crop, 'plan', { at: wet })
    if (!know.sown) return await question('when')
    if (know.last === undefined && WATER_CROPS.includes(r.farm_crop)) return await question('last')
    const soil = ['loam', 'black', 'clay'].includes(slots.current.soil || land().soil) ? 'loam' : 'sandy'          // red or not said: dries sooner, so she says to look sooner
    const p = spot.current, last = know.last === 'never' || know.last < know.sown ? null : know.last
    const w = WATER_CROPS.includes(r.farm_crop) ? await predict({ action: 'water', crop: r.farm_crop, sown: know.sown, last, soil, ...(p?.lat != null && (!p.approx || !d) ? { lat: p.lat, lon: p.lon } : { district: d?.id }) }) : {}
    if (!cur?.hv) { r = { ...r, sown: know.sown, at: wet, lang: L.current.lang, district: r.district || d }; season.current = r } else r = cur
    asking.current = 'step'
    const at_ = r.hv ? Math.max(0, r.steps.findIndex(s => s.k === 'h_wait')) : wet, s = r.steps[at_]
    const head = w.available ? `${waterHead(t, w)}.` : w.reason === 'near_harvest' ? t('wa_late') : '', rule = s.k === 'water' ? stepText(t, s, L.current.lang) : ''
    const parts = [head || rule || t('wa_feel'), head && t('wa_feel'), t('st_ask1')].filter(Boolean)
    reply(parts.join(' '), { card: { type: 'season', tab: 'plan', r, step: at_, follow: [0, 0, 0] }, redo: () => waterTalk(r.crop), next: seasonChips('plan', r), parts })
  }
  const dayAgo = (n) => localDay(Date.now() - n * 864e5)
  // The place of a step in the plan on the screen, by the name the server gave it
  const stepAt = (k) => {
    const same = { sow: ['sow', 'nursery', 'plant'], plant: ['plant', 'sow', 'transplant'], nursery: ['nursery', 'sow'], transplant: ['transplant', 'sow', 'plant'], harvest: ['harvest', 'h_pick'] }[k] || [k]
    return same.map(x => season.current.steps.findIndex(s => s.k === x)).find(i => i >= 0) ?? -1
  }

  // One step at a time: two or three small things to do, each with its picture, and then it is the farmer's turn
  const grow = async (name, tab = 'plan', { at: step, all, got } = {}) => {
    const d = slots.current.district || (await here())?.[0]
    const hvNow = tab !== 'plan' && season.current?.hv && season.current.crop === name ? season.current : null       // a side question in the harvest talk: that talk goes on after it
    const old = season.current?.hv ? null : season.current, same = old && old.crop === name && old.lang === L.current.lang && old.acres === (slots.current.acres || 1)
    const r = same ? old : await predict({ action: 'season', crop: name, district: d?.id, at: at(), acres: slots.current.acres || 1, lang: L.current.lang, sown: grown.current[name]?.sown })
    if (!r.available) return r.reason === 'no_guide' ? advise('other_crop', { ...slots.current, district: d }, { crop: name }) : fail(r.reason)
    r.lang = L.current.lang; r.district ||= d
    const begun = old?.crop === r.crop && old.at != null
    r.sown ||= grown.current[r.crop]?.sown || ''
    r.at = Math.min(step ?? (begun ? old.at : r.sown ? r.steps.findIndex(s => s.k === 'water') : 0), r.steps.length - 1)
    season.current = hvNow || r
    // After "where do I buy it?" the plan goes on: she asks for the next step, and "ok" is understood
    const talk_ = hvNow || (begun ? r : null), more_ = talk_ && (talk_.at || 0) < talk_.steps.length - 1, back = more_ ? t('st_ask1') : talk_ && !hvNow ? t('st_end') : ''
    asking.current = tab === 'plan' ? (all ? null : 'step') : back ? 'step' : null
    slots.current = { ...slots.current, grow: r.crop }
    const lang = L.current.lang, crop = lang === 'en-IN' ? r.name.toLowerCase() : r.name, redo = () => grow(r.crop, tab, { at: r.at, all })
    const show = (text, card = {}, more = {}) => reply(text, { card: { type: 'season', tab, r, ...card }, redo, next: chips([...(tab !== 'plan' && more_ ? [[t('st_next'), { kind: 'next' }]] : []), ...seasonPairs(tab, r)]), ...more })
    pestOn.current = null
    if (tab === 'needs') return show(t('ne_say', { crop, list: needsOf(r).slice(0, 3).map(k => t(`ne_${k}`)).join(', ') }).replace(/([:,] )([A-Z])/g, (_, a, b) => a + b.toLowerCase()) + (back && ` ${back}`))
    if (tab === 'buy') return show([t('bu_say'), back].filter(Boolean).join(' '))
    if (tab === 'money') {
      const days = {}, india = {}, now = r.district ? await pricesToday([r.crop], r.district.state, days, india, 5000) : {}
      const p = now[r.crop] || india[r.crop] || null, q = r.typical
      return show([t('mo_say1', { crop }), back].filter(Boolean).join(' '), { price: p }, { parts: [[t('mo_say1', { crop }), q && t('mo_typ', { a: q.low, b: q.high }), p ? t('mo_price', { p: rs(p) }) : t('mo_noprice'), q && p && t('mo_sale', { n: q.low, v: rs(Math.round(q.low * p / 1000) * 1000) }), back].filter(Boolean).join(' ')] })
    }
    const intro = [got && t('st_got'), !begun && t('st_intro', { crop: r.name }), !begun && (r.now ? t('se_now') : t('se_wait', { m: monthText(+r.start.slice(5, 7), lang) }))].filter(Boolean).join(' ')
    if (all) {
      const told = r.steps.map(s => `${t(`se_${s.k}`)}. ${stepText(t, s, lang)}`), end = r.steps.length - 1
      return show(t('se_say', { crop }), { all: true, follow: r.steps.map((_, i) => i) }, { parts: [`${t('se_say', { crop })} ${told[0]}`, ...told.slice(1, end), `${told[end]} ${t('se_ask')}`] })
    }
    const s = r.steps[r.at], subs = subsOf(t, r, s, lang).map(x => x.text), end = subs.length - 1
    const ask = t(r.at === r.steps.length - 1 ? 'st_end' : r.at % 2 ? 'st_ask2' : 'st_ask1')
    show([intro, ask].filter(Boolean).join(' '), { step: r.at, follow: subs.map((_, i) => i) }, { parts: subs.map((x, i) => [!i && intro, !i && `${t(`se_${s.k}`)}.`, x, i === end && ask].filter(Boolean).join(' ')) })
  }
  // Several crops side by side: photos, how long, how much water, whether the soil suits, and the income where our records know it
  const listOf = (crops) => crops.slice(0, 4).map(c => (L.current.lang === 'en-IN' ? c.name.toLowerCase() : c.name)).join(', ')
  const cropList = (s, also) => predict({ action: 'season', month: s.month || undefined, water: s.water, soil: s.soil, also, district: s.district?.id, at: at(), lang: L.current.lang }, 8000)
  const compare = (text, crops, month, redo, more = {}) => {
    asking.current = null; shown.current = crops; season.current = null
    reply(text, { card: { type: 'compare', crops, month }, redo, next: chips(crops.map(c => [c.name, { kind: 'grow', crop_name: c.crop }])), ...more })
  }
  const picks = async (s, more = {}) => {
    const r = await cropList(s)
    if (!r.available) return false
    compare([more.pre, t('pk_say', { m: monthText(r.month, L.current.lang), list: listOf(r.crops) })].filter(Boolean).join(' '), r.crops, r.month, () => picks(s, more))
    return true
  }
  // Worms or insects on the plant: which one is it, by photo; then what helps, and where to get it
  const pest = async (kind, name, shops) => {
    if (!kind || kind === 'unknown') {
      asking.current = 'pest'
      return reply(t('pe_ask'), { card: { type: 'pick', kind: 'pest', items: PESTS.map(x => ({ id: x, name: t(`pe_${x}`), means: { kind: 'pest', pest: x } })) }, redo: () => pest(), next: chips(await options('pest')) })
    }
    const crop = name || season.current?.crop || slots.current.grow || mem().crop || ''
    const r = await predict({ action: 'pest', pest: kind, crop, lang: L.current.lang }, 8000)
    if (!r.available) return fail(r.reason)
    asking.current = null; pestOn.current = kind
    const buy = r.items.filter(x => x.kind !== 'hand').map(x => plain(x.name)), first = plain(r.items[0].name), rest = buy.filter(x => x !== first).slice(0, 2)
    const text = shops ? `${t('pe_shop')}: ${buy.slice(0, 2).join(', ')}. ${t('pe_photo')}` : `${t(rest.length ? 'pe_say' : 'pe_say1', { a: first, b: rest.join(', ') })} ${t('pe_photo')}`
    reply(text, { card: { type: 'pest', pest: kind, items: r.items, district: slots.current.district || mem().district }, redo: () => pest(kind, name, shops), next: chips([[t('pe_cam'), { kind: 'open', screen: 'camera' }], ...starters()]) })
  }
  // My farm, filled in by talking: the crop, then the month it was sown
  const myFarm = async () => {
    const farm = LS.get('farm', null)
    asking.current = null
    if (farm && !farm.demo) return reply(t('sh_farm'), { card: { type: 'farm' }, redo: myFarm, next: chips(starters()) })
    asking.current = 'mine'
    reply(t('sh_farm_no'), { card: { type: 'pick', kind: 'crop', items: FARM_CROPS.map(x => ({ id: x, name: t(`cn_${x}`), means: { kind: 'mine', crop_name: x } })) }, redo: myFarm, next: chips([]) })
  }
  const newFarm = (crop, month) => {
    const l = { ...land(), ...slots.current }
    saveFarm({ crop, sown: month ? sowingDay(month, localDay()) : '', type: 'chemical', water: l.water || 'irrigated', water_guess: !l.water, acres: l.acres, district: l.district }, false)
    slots.current = { ...slots.current, crop }; delete slots.current.mine
    asking.current = null
    reply(t('sh_saved', { crop: t(`cn_${crop}`) }), { card: { type: 'farm' }, redo: myFarm, next: chips(starters()) })
  }
  const save = () => {
    const r = season.current, farm = LS.get('farm', null)
    if (!r?.farm_crop) return reply(t('as_okmore'), { next: chips(starters()) })
    const planted = r.sown || (r.steps.find(x => ['transplant', 'sow', 'plant'].includes(x.k)) || {}).from || r.start
    asking.current = null
    saveFarm({ crop: r.farm_crop, sown: planted, type: farm?.type || 'chemical', water: slots.current.water || 'irrigated', acres: r.acres, district: r.district, planned: !r.sown }, !!farm)
    reply(t('sh_saved', { crop: r.name }), { card: { type: 'farm' }, redo: myFarm, next: chips(starters()) })
  }
  // "Show me the weather": that part of the app comes to the front and she goes on talking over it
  const open = async (screen) => {
    const next = chips(starters())
    if (screen === 'home') { onShow?.('anna'); return reply(t('as_okmore'), { next }) }
    // These come into the talk itself: another page would take the farmer away from her
    if (screen === 'weather') return reply(`${t('sh_weather')} ${await spray()}`, { card: { type: 'weather' }, next })
    if (screen === 'compare') return sowNow()
    if (screen === 'farm') return myFarm()
    if (['camera', 'grade', 'food'].includes(screen)) { onShow?.(screen); return reply(t({ camera: 'sh_camera', grade: 'sh_crate', food: 'sh_food' }[screen]), { next }) }
    onShow?.(screen)
    reply(t('sh_samples'), { nav: true, next })
  }
  const sowNow = async () => {
    slots.current = { ...merge(slots.current, { intent: 'sow' }, null, mem()), month: new Date().getMonth() + 1 }
    if (!slots.current.district && spot.current && !spot.current.approx) slots.current.district = (await here())?.[0]
    return missing(slots.current) ? question(missing(slots.current)) : sow(slots.current)
  }

  const fail = (reason) => {
    const last = reason === 'offline' && LS.get('lastPlan', null)
    reply(t(reason === 'offline' ? 'pl_e_offline' : NO[reason] || 'hf_no_crop'), { quiet: reason === 'offline', next: chips(starters()), ...(last ? { act: { label: t('pl_open_last'), href: '/plan#last' } } : {}) })
  }

  const sow = async (s) => {
    const card = LS.get('soilCard', null)
    const res = await makePlan({ district: s.district.id, month: s.month, acres: 1, water: s.water, last_crop: '', soil_low: card?.low || [] }, SOON)
    if (['offline', 'busy'].includes(res.reason)) return fail(res.reason)
    const known = res.available ? res.crops.slice(0, 5) : []
    if (res.available) LS.set('lastPlan', { at: localDay(), res })
    const r = await cropList(s, known.map(c => c.crop))
    const guide_ = r.available ? r.crops : [], cards = [...(r.also || []), ...guide_]
    const ours = known.map(c => ({ month: s.month, ...cards.find(x => x.crop === c.crop), crop: c.crop, name: t(`cn_${c.crop}`), low: c.low, likely: c.likely, high: c.high }))
    const gains = ours.filter(c => c.likely >= 0), all = [...gains, ...guide_.filter(x => !ours.some(o => o.crop === x.crop)), ...ours.filter(c => c.likely < 0)].slice(0, 8)
    if (!all.length) return advise('nothing_fits', s, { later: res.later || [] })
    const redo = () => sow(s), list = t('pk_say', { m: monthText(s.month, L.current.lang), list: listOf(all) })
    if (!gains.length) return compare(list, all, s.month, redo)
    const c = known.find(x => x.crop === gains[0].crop), name = gains[0].name, place_ = res.district.name, m = monthText(res.month, L.current.lang)
    slots.current = { ...slots.current, crop: c.crop, month: s.month, sown: c.sow }
    compare([`${place_}, ${m}, ${t(`fw_${res.water}`)}.`, c.poor < 0 ? t('pl_all_risky') : t('as_best', { crop: name }), `${lossText(t, c.loss_in_10)}.`, c.yield.sure === 'low' && `${t('pl_h_weak')}.`, c.price.weak && `${t('pl_weak')}.`, t('pl_say4')], all, s.month, redo,
      { voice: [t(c.poor < 0 ? 'sp_risky' : 'sp_best', { d: place_, m, crop: name }), profitSaid(t, c), (c.yield.sure === 'low' || c.price.weak) && t('sp_unsure'), own(), all.length > 1 && list], facts: planFacts(name, c, res) })
  }

  const ask = (s) => {
    const farm = LS.get('farm', null)
    const mine = farm && !farm.demo && farm.crop === s.crop && farm.district?.id === s.district.id && farm.sown === s.sown
    return { mine, body: { action: 'harvest', district: s.district.id, crop: s.crop, sown: s.sown || sowingDay(s.month, localDay()), last_yield: (mine && farm.lastYield) || null } }
  }
  const weakest = (h) => h.sure === 'low' && `${t('pl_h_weak')}.`

  const harvest = async (s) => {
    const { mine, body } = ask(s)
    const h = await predict(body)
    if (['no_history', 'not_season', 'wrong_record'].includes(h.reason)) return advise(h.reason === 'not_season' ? 'not_season' : 'no_history', s, { crop: s.crop, next: starters('harvest') })
    if (!h.available) return fail(h.reason)
    slots.current = { ...slots.current, sown: body.sown }
    reply([`${s.district.name}, ${monthText(s.month, L.current.lang)}.`, t('hf_say1', { crop: t(`cn_${s.crop}`), n: num(h.likely), a: num(h.low), b: num(h.high) }), weakest(h),
      mine && issueOf(activePlotId()) && t('hf_lower'), t('pl_say4')], { voice: [t('sp_har', { crop: t(`cn_${s.crop}`), n: num(h.likely), a: num(h.low), b: num(h.high) }), mine && issueOf(activePlotId()) && t('hf_lower'), h.sure === 'low' && t('sp_unsure'), own()], card: { type: 'range', what: 'harvest', crop: s.crop, low: h.low, likely: h.likely, high: h.high, fmt: num }, redo: () => harvest(s), next: chips(starters('harvest')) })
  }

  const price = async (s) => {
    let m = s.sell
    if (!m) {
      const h = await predict(ask(s).body)
      if (h.available) m = +h.harvest_on.slice(5, 7)
      else if (['offline', 'busy'].includes(h.reason)) return fail(h.reason)
      else { delete slots.current.month; delete slots.current.sown; return question('sell') }
    }
    const days = {}, india = {}, now = await pricesToday([s.crop], s.district.state, days, india, SOON)
    const p = await predict({ action: 'price', crop: s.crop, state: s.district.state, month: m, price: now[s.crop] || null, price_india: india[s.crop] || null })
    if (!p.available) return fail(p.reason)
    const day = p.now_date === 'today' ? dayText(days[s.crop], L.current.lang) : `${monthText(+p.now_date.slice(5), L.current.lang)} ${p.now_date.slice(0, 4)}`
    reply([`${t(`cn_${s.crop}`)}, ${s.district.state}.`, t('hf_price', { m: monthText(m, L.current.lang), a: rs(p.low), b: rs(p.high) }), p.weak && `${t('pl_weak')}.`,
      `${t(p.now_scope === 'india' ? 'pl_now_ind' : 'pl_now_old', { p: rs(p.now), d: day })}.`, t('hf_msp', { p: rs(p.msp) })], { voice: [t('sp_price', { m: monthText(m, L.current.lang), crop: t(`cn_${s.crop}`), a: rs(p.low), b: rs(p.high) }), p.now_scope === 'india' ? `${t('pl_now_ind', { p: rs(p.now), d: day })}.` : p.now_date === 'today' ? t('sp_now', { p: rs(p.now) }) : `${t('pl_now_old', { p: rs(p.now), d: day })}.`, t('hf_msp', { p: rs(p.msp) }), p.weak && t('sp_unsure')], card: { type: 'range', what: 'price', crop: s.crop, low: p.low, likely: p.likely ?? (p.low + p.high) / 2, high: p.high, fmt: rs }, redo: () => price(s), next: chips(starters('price')) })
  }

  // Whether to spray is never left to the AI: this is the weather check of the home screen, in words
  const spray = async () => {
    const p = spot.current || await whereAmI().catch(() => null)
    const w = p?.lat != null && (await sky.current || await weather(p.lat, p.lon).catch(() => null))
    if (!w?.spray) return t(p ? 'wx_err' : 'wx_ask')
    const s = w.spray
    if (s.ok_now) return `${t('spray_ok')}. ${t('wx_go')}`
    return `${t('spray_wait')}. ${t('wx_because')} ${s.reason_id ? t(`wr_${s.reason_id}`) : s.reason}. ${s.window ? `${t('next_window')}: ${span(s.window.start, s.window.end, t, L.current.lang)}.` : t('wx_no_window')}`
  }

  // No crop named yet: their land comes first, one question at a time, and only then the crops
  const landFirst = async () => {
    slots.current.intent = 'sow'
    const s = slots.current = merge({ ...slots.current }, {}, null, mem()); delete s.crop; s.month ||= new Date().getMonth() + 1
    const k = missing(s)
    return k ? question(k) : sow(s)
  }
  // Her own free words, with the buttons and pictures for what she just asked
  const talkOnWith = async (heard) => {
    const k = heard.ask
    if (k === 'name') { asking.current = 'name'; return reply(heard.reply, { next: chips([]) }) }
    if (['district', 'acres', 'soil', 'water'].includes(k)) { if (k !== 'district') slots.current.intent ||= 'sow'; if (k === 'district' && heard.crop_name) slots.current.wish = heard.crop_name; if (k === 'district' && land().district) return reply(heard.reply, { next: chips(starters()) }); return await question(k, '', heard.reply) }
    return reply(heard.reply, { card: heard.screen === 'weather' ? { type: 'weather' } : undefined, next: chips(asking.current === 'step' && season.current ? seasonPairs('plan', season.current) : shown.current && !season.current ? shown.current.slice(0, 4).map(c => [c.name, { kind: 'grow', crop_name: c.crop }]) : starters()) })
  }

  const send = async (text, opts) => {
    const tapped = opts?.means || taps.current[plainKey(text)], talk = histRef.current.filter(m => !m.failed).slice(-8).map(({ role, content, spoken }) => ({ role, content: spoken || content }))
    setHist(h => [...(opts?.retry ? h.slice(0, -2) : h), { role: 'user', content: text }])
    if (!navigator.onLine) return fail('offline')
    setBusy(true); note.current = ''; said.current = text
    try {
      const at_here = !tapped && HERE.test(text.trim()) && (await here())?.[0]
      const heard = tapped || (at_here ? { available: true, district: at_here, place: at_here.name, mine: true } : 0) || await predict({ action: 'understand', text, asking: asking.current === 'name' ? null : asking.current, about: slots.current.intent, lang: L.current.lang,
        history: talk, facts: await facts(), district: slots.current.district?.id, at: at(), month_now: new Date().getMonth() + 1 }, 12000)
      if (heard.available === false) return reply(t(heard.reason === 'offline' ? 'pl_e_offline' : 'pl_e_busy'), { failed: true, retry: text, next: [] })
      if (heard.lang) await follow(heard.lang)
      if (heard.other_place) { delete slots.current.district; delete slots.current.auto; return await question('district') }
      const open_ = asking.current
      if (heard.kind === 'language' || heard.kind === 'again') {
        // Another language: a short yes, then the same question in that language
        const yes = heard.kind === 'language' ? (heard.reply || '').match(/^[^?]*?[.!।](?=\s|$)/)?.[0] || '' : ''
        if (open_ && Q[open_]) return await question(open_, '', heard.kind === 'language' ? (yes && open_ !== 'district' ? `${yes} ${words(open_)}` : '') : heard.reply)
        if (open_ === 'pest') return await pest()
        if (heard.kind === 'language' && heard.reply && !histRef.current.some(m => m.redo)) return reply(heard.reply, { next: chips(starters()) })
        return await again(heard.kind)
      }
      // "I haven't chosen the soil yet": back to that question
      if (heard.back && !heard[heard.back]) {
        delete slots.current[heard.back]; if (heard.back === 'district') { delete slots.current.auto; near.current = null }
        remember({ [heard.back]: null }); slots.current.intent ||= 'sow'
        return await question(heard.back, '', heard.back === open_ ? heard.reply : '')
      }
      // What they tell about themselves and the land is kept, whatever else the sentence was about
      for (const k of ['acres', 'soil', 'water']) if (heard[k]) { slots.current[k] = heard[k]; remember({ [k]: heard[k] }) }
      if (heard.farmer_name) remember({ name: heard.farmer_name })
      // Said once more is not news: only a new place is said back
      const moved = heard.district && (heard.mine || open_ === 'district') && (land().district?.id !== heard.district.id || (heard.place && ![land().place, land().district.name].some(x => plainKey(x || '') === plainKey(heard.place))))
      const news = moved && slots.current.district?.id !== heard.district.id
      // Asked where they are in the middle of a wish for a crop: the wish is taken up again, never forgotten
      const wish = slots.current.wish
      if (heard.district || heard.crop_name) delete slots.current.wish
      if (moved && wish && !heard.crop_name && !heard.intent) { settle(heard); return await grow(wish) }
      if (moved) { settle(heard); if (heard.nearest && news) note.current = t('as_near', { x: heard.place, d: heard.district.name }) }
      else if (heard.district && !heard.mine && ['grow', 'needs', 'buy'].includes(heard.kind)) slots.current.district = heard.district
      if (heard.kind === 'hello') { if (land().name) return reply(t('as_back', { n: land().name }), { next: chips(starters()) }); asking.current = 'name'; return reply(t('as_name'), { next: chips([]) }) }
      // A bare name after "what is your name?" is a name, whatever the AI makes of it
      const called = heard.farmer_name || (open_ === 'name' && !heard.intent && !heard.district && text.trim().split(/\s+/).length <= 2 && !/\d/.test(text) && text.trim())
      if (called && (open_ === 'name' || open_ === 'district' && heard.farmer_name && !heard.district && !heard.unknown_place)) {
        remember({ name: called }); asking.current = null
        if (heard.district) return reply(t('as_what'), { next: chips(starters()) })
        if (land().district || MODE_ASK[mode]) return reply(t('as_back', { n: called }), { next: chips(starters()) })
        asking.current = 'district'
        return reply(t('as_name2', { n: called }), { next: chips(await options('district')) })
      }
      // Only where they live, and nothing open: said back clearly, then on to what they need
      if (moved && !slots.current.intent && !heard.intent && !heard.crop && text.trim().split(/\s+/).length <= 7) {
        asking.current = null
        return reply([!note.current && t('as_got', { x: /^[\x00-\x7f]*$/.test(text) || text.trim().split(/\s+/).length > 2 ? heard.district.name : text.trim().replace(/[.,!?।]+$/, '') }), t('as_what')].filter(Boolean).join(' '), { next: chips(starters()) })
      }
      if (open_ === 'mine') asking.current = null
      if (heard.kind === 'pest') return await pest(heard.pest, heard.crop_name)
      if (pestOn.current && !heard.crop_name && ['buy', 'needs'].includes(heard.kind)) return await pest(pestOn.current, '', true)
      if (open_ === 'mine' && heard.crop_name && FARM_CROPS.includes(heard.crop_name) && text.trim().split(/\s+/).length <= 4) heard.kind = 'mine'
      if (heard.kind === 'mine') { slots.current.mine = heard.crop_name; return ['mango', 'grape'].includes(heard.crop_name) ? newFarm(heard.crop_name) : await question('sown', t(`cn_${heard.crop_name}`)) }
      if (open_ === 'sown' && (heard.month || heard.kind === 'unsure')) return newFarm(slots.current.mine, heard.month || new Date().getMonth() + 1)
      if (heard.kind === 'open') { asking.current = null; return await open(heard.screen || 'compare') }
      if (heard.kind === 'save') return save()
      // The crop they are talking about: named now, or the one whose plan is on the screen
      // "When do I harvest?", and the answers to what she asks for it; "sorry, it was October" corrects the day
      const inHv = slots.current.hv && ['crop', 'when'].includes(open_), named_ = [...Array(12)].some((_, i) => [L.current.lang, 'en-IN'].some(l => ` ${plainKey(text)} `.includes(` ${plainKey(monthText(i + 1, l))}`))),
        day = open_ === 'when' || named_ || heard.days_ago > 0 ? sownOf(open_ === 'when' || named_ ? heard : { days_ago: heard.days_ago }) : null, hvNow = season.current?.hv && open_ === 'step'
      // When to water, and the answers to what she asks for it
      const wa = slots.current.wa, plan_ = season.current?.crop
      if (wa === true && open_ === 'crop' && (heard.crop_name || heard.crop)) return await waterTalk(heard.crop_name || heard.crop)
      if (typeof wa === 'string' && open_ === 'when') {
        const on = sownOf(heard)
        if (on || heard.kind === 'unsure' || heard.kind === 'grow') return await waterTalk(wa, on ? { sown: on } : { no: true })
      }
      if (typeof wa === 'string' && open_ === 'last' && (heard.watered_ago != null || heard.kind === 'unsure')) return await waterTalk(wa, { last: heard.watered_ago != null ? dayAgo(heard.watered_ago) : 'never' })
      if (plan_ && !season.current.hv && heard.days_ago > 0 && heard.kind !== 'ripe') grown.current[plan_] = { ...grown.current[plan_], sown: dayAgo(heard.days_ago) }
      if (heard.kind === 'irrigate') return await waterTalk(heard.crop_name || plan_ || slots.current.grow || '', heard.watered_ago != null ? { last: dayAgo(heard.watered_ago) } : {})
      // "How do I put it in the soil?", "I bought it, now how do I sow?": that very step
      if (plan_ && heard.step && (heard.kind === 'step' || heard.bought || season.current.hv && heard.kind === 'ripe' && !heard.days_ago && !heard.crop_name && ['h_pick', 'h_after', 'harvest'].includes(heard.step) && open_ === 'step') && stepAt(heard.step) >= 0) {
        const i = stepAt(heard.step)
        return season.current.hv ? await harvestTalk(plan_, season.current.sown || 'unsure', { at: i }) : await grow(plan_, 'plan', { at: i, got: heard.bought })
      }
      // "I sowed two weeks ago, what now?": the plan moves on to a growing crop
      if (plan_ && !season.current.hv && heard.days_ago > 0 && heard.kind !== 'ripe' && heard.kind !== 'pest') return await grow(plan_, 'plan', { at: season.current.steps.findIndex(s => s.k === 'water') })
      if (heard.kind === 'step') return await advise('open', slots.current)
      if (heard.kind === 'ripe') return await harvestTalk(heard.crop_name || season.current?.crop || slots.current.grow || (typeof slots.current.hv === 'string' && slots.current.hv) || '', day || (hvNow && !heard.crop_name && season.current.sown) || null)
      if (inHv && open_ === 'crop' && heard.crop_name) return await harvestTalk(heard.crop_name, day)
      if (inHv && open_ === 'crop' && heard.crop) return await harvestTalk(heard.crop, day)
      if (inHv && open_ === 'when' && (day || heard.kind === 'unsure')) return await harvestTalk(slots.current.hv, day || 'unsure')
      if (hvNow && day && (heard.kind === 'fix' || text.trim().split(/\s+/).length <= 8)) return await harvestTalk(heard.crop_name || season.current.crop, day, { fixed: true })
      // "Sorry, I said it wrong": the last answer is asked for again, or taken from what they just said
      if (heard.kind === 'fix') {
        const said_ = ['acres', 'soil', 'water', 'district'].find(k => heard[k]), k = heard.back || slots.current.lastQ
        if (hvNow && heard.crop_name && heard.crop_name !== season.current.crop) return await harvestTalk(heard.crop_name)
        if (hvNow) return await question('when', '', `${t('hv_fix')} ${words('when')}`)
        if (said_ && season.current && open_ === 'step') return await grow(season.current.crop)
        if (!said_ && k && Q[k] && k !== 'district') { delete slots.current[k]; remember({ [k]: null }); if (k !== 'crop' && k !== 'when') slots.current.intent ||= 'sow'; return await question(k, '', `${t('hv_fix')} ${words(k)}`) }
        if (!said_ && k === 'district') return await question(k)
        if (!said_) return reply(heard.reply || t('hv_fix'), { next: chips(starters()) })
      }
      // "Next", "done", "ok": on to the next step of the plan
      if (['next', 'all'].includes(heard.kind) && season.current) {
        const r = season.current
        if (r.hv) return heard.kind === 'next' && (r.at || 0) >= r.steps.length - 1 ? await grow(r.crop, 'money') : await harvestTalk(r.crop, r.sown || 'unsure', heard.kind === 'all' ? { all: true } : { at: (r.at || 0) + 1 })
        if (heard.kind === 'all') return await grow(r.crop, 'plan', { all: true })
        return (r.at || 0) >= r.steps.length - 1 ? save() : await grow(r.crop, 'plan', { at: (r.at || 0) + 1 })
      }
      const about_ = heard.crop_name || slots.current.grow || (heard.kind !== 'grow' && slots.current.crop !== 'other' && slots.current.crop)
      if (['grow', 'needs', 'buy', 'money'].includes(heard.kind)) return !heard.crop_name && open_ && Q[open_] ? await question(open_, '', heard.reply) : about_ ? await grow(about_, heard.kind === 'grow' ? 'plan' : heard.kind, { got: heard.bought }) : await landFirst()
      if (['harvest', 'price'].includes(heard.intent) && !open_ && !heard.crop && slots.current.grow) {
        if (!FORECAST_CROPS.includes(slots.current.grow)) return await grow(slots.current.grow, 'money')
        heard.crop = slots.current.grow
      }
      // "I don't know": this month, the careful choice for water, and where the phone is. The answer says what was used
      if (heard.kind === 'unsure' && ['month', 'sell'].includes(open_)) heard.month = new Date().getMonth() + 1
      else if (heard.kind === 'unsure' && open_ === 'water') heard.water = 'rainfed'
      else if (heard.kind === 'unsure' && open_ === 'acres') heard.acres = 1
      else if (heard.kind === 'unsure' && open_ === 'soil') heard.soil = 'any'
      if (heard.kind === 'unsure' && open_ === 'pest') return await open('camera')
      const about = ['crop', 'district', 'month', 'water', 'acres', 'soil'].some(k => heard[k]) || heard.choices?.length || heard.unknown_place
      if (heard.kind === 'bye') { asking.current = null; return reply(heard.reply || t('as_bye'), { end: true, next: [] }) }
      if (heard.kind === 'cancel') { slots.current = {}; asking.current = null; return reply(t('as_okmore'), { next: chips(starters()) }) }
      if (heard.kind === 'spray') { const said_ = await spray(); return reply(said_, { card: { type: 'weather' }, next: chips(open_ ? await options(open_) : starters()) }) }
      // "How much water does wheat need?" names a crop, but it is a question of its own and not the answer to ours
      const aside = heard.kind === 'chat' && heard.reply && !tapped && !heard.district && !heard.water && !heard.acres && !heard.soil && text.trim().split(/\s+/).length > 4
      if (heard.kind === 'chat' && (!(open_ && about) || aside)) {
        // Free talk. An open question stays open, with its buttons, but she does not read it out again after every answer
        // The forecast came after her answer: the words come from the forecast itself, so they agree with the picture
        if (heard.screen === 'weather' && (!seen.current || !heard.reply) && spot.current?.lat != null) { const said_ = await spray(); return reply(said_, { card: { type: 'weather' }, next: chips(open_ ? await options(open_) : starters()) }) }
        if (!heard.reply) return open_ && Q[open_] && text.trim().split(/\s+/).length <= 2 ? await question(open_) : await advise('open', slots.current)
        if (open_ === 'soil') return await question('soil', '', heard.reply)
        if (!open_ || !Q[open_] || (heard.ask && heard.ask !== open_)) return await talkOnWith(heard)
        return reply(heard.reply, { card: heard.screen === 'weather' ? { type: 'weather' } : undefined, next: chips(await options(open_)) })
      }
      // "I sowed in January": a month plainly said is never asked for again (the word "may" is not always a month)
      if (!heard.month) heard.month = [...Array(12)].map((_, i) => i + 1).filter(m => [L.current.lang, 'en-IN'].some(l => (m !== 5 || l !== 'en-IN') && ` ${plainKey(text)} `.includes(` ${plainKey(monthText(m, l))}`))).at(0) || null
      // A month told for the crop already growing is not the month for the next one
      if (heard.intent === 'sow' && heard.month && open_ !== 'month') {
        const named = (x) => [L.current.lang, 'en-IN'].some(l => ` ${plainKey(x)} `.includes(` ${plainKey(monthText(heard.month, l))}`))
        if (!named(text) && talk.some(m => m.role === 'user' && named(m.content))) heard.month = null
      }
      const s = slots.current = merge(slots.current, heard, open_, mem())
      if (heard.district) { delete s.auto; if (heard.nearest && !note.current && !heard.mine && open_ !== 'district') note.current = t('as_near', { x: heard.place, d: heard.district.name }) }
      if (!s.intent) return reply(heard.reply || t('as_other'), { next: chips(starters()) })
      if (s.crop === 'other') {
        // Onion, tomato, banana: no forecast, but today's mandi price where there is one, and what she knows about it
        delete slots.current.crop
        const d = s.district || (await here())?.[0], name = heard.crop_name || ''
        if (['harvest', 'price'].includes(s.intent) && name) { slots.current.district = d; return await grow(name, 'money') }
        const today = s.intent === 'price' && name && await Promise.race([priceFacts(name, d ? `${d.name}, ${d.state}` : ''), new Promise(r => setTimeout(r, 5000, ''))])
        return await advise('other_crop', { ...s, district: d }, { crop: name, more: today ? { mandi_price: today } : {} })
      }
      if (heard.choices?.length) { asking.current = 'district'; return reply(t('as_d'), { next: chips(heard.choices.map(d => [`${d.name}, ${d.state}`, { district: d }])) }) }
      // No place said, or one we cannot find: the phone knows where it is
      if (!s.district || heard.unknown_place) {
        const d = (await here())?.[0]
        // Only a guess from the network? Then the farmer is asked: a wrong place makes every answer after it wrong
        // A place we do not know: asked once more with the districts nearby, never a guess straight away
        if (d && heard.unknown_place && open_ === 'district' && !s.askedTwice) { s.askedTwice = true; return await question('district') }
        if (d && s.intent === 'sow' && !heard.unknown_place && (!spot.current || spot.current.approx)) return await question('district')
        if (d) { s.district = d; s.auto = true; note.current = heard.unknown_place && heard.place ? t('as_nop', { x: heard.place, d: d.name }) : t('as_here', { d: d.name }) }
        else if (heard.unknown_place) { asking.current = 'district'; return reply(t('as_no_d'), { act: { label: t('pl_go'), href: '/plan' }, next: chips([]) }) }
      }
      // "What should I sow?" means now, unless they say when. The answer names the month
      if (s.intent === 'sow' && !s.month) s.month = new Date().getMonth() + 1
      const k = missing(s)
      // Fetch today's prices while they answer, so the last reply comes quickly
      if (s.intent === 'price' && s.crop) pricesToday([s.crop], s.district.state)
      else if (k === 'water') makePlan({ district: s.district.id, month: s.month, acres: 1, water: 'irrigated', last_crop: '', soil_low: [] }).catch(() => {})
      if (k) return await question(k, [s.intent !== 'sow' && heard.crop && t(`cn_${heard.crop}`), news && !heard.nearest && heard.district.name, s.intent !== 'sow' && heard.month && monthText(heard.month, L.current.lang), heard.water && t(`fw_${heard.water}`)].filter(Boolean).join(', '))
      asking.current = null
      await { sow, harvest, price }[s.intent](s)
    } catch (e) { console.error(e); fail('busy') } finally { setBusy(false) }
  }

  // The AI may reword a plan. The server throws its answer away if it holds a number that is not in the forecast.
  const explain = async (msg) => {
    setBusy(true)
    const r = await predict({ action: 'explain', facts: msg.facts, lang: L.current.lang })
    setBusy(false)
    reply(r.available ? r.text : msg.content, { next: msg.next, act: msg.act })
  }

  // onStart: the weather is fetched while the farmer is still talking
  const first = hist.length ? [] : chips(starters())
  return <Talk history={hist} loading={busy} starters={first} lang={lang} greet={mode === 'produce' ? t('as_hi_g') : mode === 'food' ? t('as_hi_f') : undefined} onSend={send} onListen={(x) => say(x, L.current.lang)} onExplain={explain} onStart={facts} away={away} onShow={onShow} place={place} onPlace={(p) => { near.current = null; onPlace?.(p) }}
    onPick={(text, means) => send(text, { means })} onAsk={(tab, crop) => send(t({ plan: 'se_show_q', needs: 'se_need_q', buy: 'se_buy_q', money: 'se_money_q' }[tab]), { means: { kind: tab === 'plan' ? 'grow' : tab, crop_name: crop } })} plain />
}
