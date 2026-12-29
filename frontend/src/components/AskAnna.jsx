import React, { useContext, useRef, useState } from 'react'
import { useT, LangCtx, makeT, loadLang } from '../i18n.js'
import { LANGUAGES } from '../constants.js'
import { weather, whereAmI, priceFacts } from '../api.js'
import { locate, span } from './WeatherCard.jsx'
import { LS } from '../useStore.js'
import { localDay } from '../day.js'
import { activePlotId } from '../plots.js'
import { missing, merge, sowingDay, plainKey } from '../askFlow.mjs'
import { makePlan, predict, pricesToday, issueOf, FORECAST_CROPS, rs, num, monthText, dayText, profitSaid, lossText, planFacts, say, talkOn } from '../forecast.js'
import { saveFarm } from '../plots.js'
import { stepText, needsOf } from './AnnaCards.jsx'
import Talk from './Talk.jsx'

const ASK = { sow: 'as_sow', harvest: 'as_harvest', price: 'as_price' }
const Q = { district: 'as_d', crop: 'as_crop', sell: 'as_m3', water: 'as_w' }
const NO = { no_history: 'hf_no_hist', not_season: 'hf_no_season', wrong_record: 'pl_l_wrong', offline: 'hf_offline', busy: 'pl_e_busy' }

// "Anna, what should I sow?" by voice, typing or tapping. A forecast is said in our own sentences, filled in from the data.
// Everything else is the AI's free talk, also where we have no forecast; the server removes prices, harvests and doses it made up.
const SOON = 3000      // ms a talk waits for today's mandi prices: the government server can take nine seconds

export default function AskAnna({ place, onPlace, onLang, away, onShow }) {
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
  const [hist, setHist] = useState([])
  const [busy, setBusy] = useState(false)
  const note = useRef(''), sky = useRef(null), histRef = useRef([])
  histRef.current = hist
  const noPlace = useRef(0)
  const toldOwn = useRef(false)      // "your own field may differ" is always on the screen; aloud, once a talk is enough
  const season = useRef(null)       // the crop whose season plan is on the screen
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
    setHist(h => [...h, { role: 'assistant', content, lines, spoken, ...more }])
    if (talkOn() && !more.quiet) say(parts || spoken, L.current.lang)
  }
  // Tapping an answer fills it in directly: no AI, and it works when the AI is busy
  // The buttons, and the same words when spoken or typed. Every month counts as an answer, not only the four shown
  const chips = (pairs) => {
    const months = ['month', 'sell'].includes(asking.current) ? [L.current.lang, 'en-IN'].flatMap(l => [...Array(12)].map((_, i) => [monthText(i + 1, l), { month: i + 1 }])) : []
    taps.current = Object.fromEntries([...months, ...pairs].map(([k, v]) => [plainKey(k), v]))
    return pairs.map(p => p[0])
  }
  const starters = (not) => Object.entries(ASK).filter(([k]) => k !== not).map(([k, l]) => [t(l), { intent: k }])

  // Where the farm is, without asking: GPS when it is allowed, otherwise the network's city. The nearest districts on our list.
  const here = async () => {
    if (near.current) return near.current
    if (Date.now() - noPlace.current < 20000) return null                // it just failed: ask, do not make them wait twice
    let p = place
    if (!p || p.approx) {
      const gps = await Promise.race([locate().catch(() => null), new Promise(r => setTimeout(r, 6000, null))])
      if (gps) { p = gps; onPlace?.(gps) }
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
    if (k === 'crop') return [...FORECAST_CROPS.map(x => [t(`cn_${x}`), { crop: x }]), ...else_]
    if (k === 'water') return [...['irrigated', 'rainfed'].map(x => [t(`fw_${x}`), { water: x }]), ...else_]
    if (k === 'district') return ((await here()) || []).slice(0, 4).map(d => [`${d.name}, ${d.state}`, { district: d }])
    return [...(k === 'month' && slots.current.intent === 'harvest' ? [0, 11, 10, 9, 8] : [0, 1, 2, 3]).map(i => { const m = (now + i) % 12 + 1; return [monthText(m, L.current.lang), { month: m }] }), ...else_]
  }
  const words = (k) => t(k === 'month' ? (slots.current.intent === 'sow' ? 'as_m' : 'as_m2') : Q[k])
  // got: what she just understood, said back first ("Okay, Latur."), so a wrong word is noticed at once
  const question = async (k, got = '') => {
    asking.current = k
    const c = await options(k)
    reply([got && t('as_got', { x: got }), words(k)].filter(Boolean).join(' '), { next: chips(c) })
  }

  // Today's facts she may use in general talk. Nothing else may put a number in her mouth (the server checks).
  const facts = async () => {
    const p = place, farm = LS.get('farm', null), f = { today: new Date().toDateString() }
    if (p?.name) f.near = p.name
    if (farm && !farm.demo) f.my_farm = [farm.crop, farm.sown && `${farm.planned ? 'to be sown' : 'sown'} ${farm.sown}`, farm.water, farm.type].filter(Boolean).join(', ')
    if (p?.lat != null) {
      sky.current ||= weather(p.lat, p.lon).catch(() => { sky.current = null })
      const w = await Promise.race([sky.current, new Promise(r => setTimeout(r, 1500, null))])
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
  const at = () => place?.lat != null && !place.approx ? { lat: +(+place.lat).toFixed(1), lon: +(+place.lon).toFixed(1) } : undefined

  // "I didn't understand", or "speak Tamil": the last answer once more, in simple words and in the farmer's language. Never "what did you not understand?"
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
  const seasonChips = (tab, r) => chips([...[['needs', 'se_need_q'], ['buy', 'se_buy_q'], ['money', 'se_money_q'], ['plan', 'se_show_q']].filter(([k]) => k !== tab).map(([k, l]) => [t(l), { kind: k === 'plan' ? 'grow' : k, crop_name: r.crop }]), ...(r.farm_crop ? [[t('se_save'), { kind: 'save' }]] : [])])
  const grow = async (name, tab = 'plan') => {
    const d = slots.current.district || (await here())?.[0]
    const old = season.current, same = old && old.crop === name && old.lang === L.current.lang && old.acres === (slots.current.acres || 1)
    const r = same ? old : await predict({ action: 'season', crop: name, district: d?.id, at: at(), acres: slots.current.acres || 1, lang: L.current.lang })
    if (!r.available) return r.reason === 'no_guide' ? advise('other_crop', { ...slots.current, district: d }, { crop: name }) : fail(r.reason)
    r.lang = L.current.lang; r.district ||= d
    season.current = r; asking.current = null
    slots.current = { ...slots.current, grow: r.crop }
    const lang = L.current.lang, crop = lang === 'en-IN' ? r.name.toLowerCase() : r.name, redo = () => grow(r.crop, tab)
    const show = (text, card = {}, more = {}) => reply(text, { card: { type: 'season', tab, r, ...card }, redo, next: seasonChips(tab, r), ...more })
    if (tab === 'needs') return show(t('ne_say', { crop, list: needsOf(r).map(k => t(`ne_${k}`)).join(', ') }).replace(/([:,] )([A-Z])/g, (_, a, b) => a + b.toLowerCase()))
    if (tab === 'buy') return show(t('bu_say'))
    if (tab === 'money') {
      const days = {}, india = {}, now = r.district ? await pricesToday([r.crop], r.district.state, days, india, 5000) : {}
      const p = now[r.crop] || india[r.crop] || null, q = r.typical
      return show(t('mo_say1', { crop }), { price: p }, { parts: [[t('mo_say1', { crop }), q && t('mo_typ', { a: q.low, b: q.high }), p ? t('mo_price', { p: rs(p) }) : t('mo_noprice'), q && p && t('mo_sale', { n: q.low, v: rs(Math.round(q.low * p / 1000) * 1000) })].filter(Boolean).join(' ')] })
    }
    const intro = `${t('se_say', { crop })} ${r.now ? t('se_now') : t('se_wait', { m: monthText(+r.start.slice(5, 7), lang) })}`
    const told = r.steps.map(s => `${t(`se_${s.k}`)}. ${stepText(t, s, lang)}`), end = r.steps.length - 1
    show(intro, { follow: r.steps.map((_, i) => i) }, { parts: [`${intro} ${told[0]}`, ...told.slice(1, end), `${told[end]} ${t('se_ask')}`] })
  }
  // What farmers in this part of India sow now, to look at and choose from
  const picks = async (s, more = {}) => {
    const r = await predict({ action: 'season', month: s.month || undefined, water: s.water, district: s.district?.id, at: at(), lang: L.current.lang }, 8000)
    if (!r.available) return false
    asking.current = null
    reply([more.pre, t('pk_say', { m: monthText(r.month, L.current.lang), list: r.crops.slice(0, 4).map(c => (L.current.lang === 'en-IN' ? c.name.toLowerCase() : c.name)).join(', ') })].filter(Boolean).join(' '),
      { card: { type: 'crops', crops: r.crops, month: r.month }, redo: () => picks(s, more), act: more.act, next: chips([...r.crops.map(c => [c.name, { kind: 'grow', crop_name: c.crop }]), ...(more.next || [])]).slice(r.crops.length) })
    return true
  }
  const save = () => {
    const r = season.current, farm = LS.get('farm', null)
    if (!r?.farm_crop) return reply(t('as_okmore'), { next: chips(starters()) })
    const planted = (r.steps.find(x => ['transplant', 'sow', 'plant'].includes(x.k)) || {}).from || r.start
    saveFarm({ crop: r.farm_crop, sown: planted, type: farm?.type || 'chemical', water: slots.current.water || 'irrigated', acres: r.acres, district: r.district, planned: true }, !!farm)
    reply(t('sh_saved', { crop: r.name }), { nav: true, next: chips(starters()) })
    onShow?.('farm')
  }
  // "Show me the weather": that part of the app comes to the front and she goes on talking over it
  const open = async (screen) => {
    const next = chips(starters())
    if (screen === 'home') { onShow?.('anna'); return reply(t('as_okmore'), { next }) }
    if (screen === 'weather') {
      const text = `${t('sh_weather')} ${await spray()}`
      onShow?.('weather')
      return reply(text, { nav: true, card: { type: 'weather' }, next })
    }
    if (screen === 'compare') {
      if (!LS.get('lastPlan', null)) return sowNow()
      onShow?.('plan'); return reply(t('sh_compare'), { nav: true, next })
    }
    if (['camera', 'grade', 'food'].includes(screen)) { onShow?.(screen); return reply(t({ camera: 'sh_camera', grade: 'sh_crate', food: 'sh_food' }[screen]), { next }) }
    onShow?.(screen)
    reply(t(screen === 'farm' ? (LS.get('farm', null) ? 'sh_farm' : 'sh_farm_no') : 'sh_samples'), { nav: true, next })
  }
  const sowNow = async () => {
    slots.current = { ...merge(slots.current, { intent: 'sow' }, null, LS.get('farm', null)), month: new Date().getMonth() + 1 }
    if (!slots.current.district) slots.current.district = (await here())?.[0]
    return missing(slots.current) ? question(missing(slots.current)) : sow(slots.current)
  }

  const fail = (reason) => {
    const last = reason === 'offline' && LS.get('lastPlan', null)
    reply(t(reason === 'offline' ? 'pl_e_offline' : NO[reason] || 'hf_no_crop'), { quiet: reason === 'offline', next: chips(starters()), ...(last ? { act: { label: t('pl_open_last'), href: '/plan#last' } } : {}) })
  }

  const sow = async (s) => {
    const card = LS.get('soilCard', null)
    const res = await makePlan({ district: s.district.id, month: s.month, acres: 1, water: s.water, last_crop: '', soil_low: card?.low || [] }, SOON)
    if (!res.available) {
      if (res.reason !== 'nothing_fits') return fail(res.reason)
      const more = [...(res.later || []).slice(0, 2).map(x => [monthText(x.month, L.current.lang), { intent: 'sow', month: x.month }])]
      if (await picks(s, { next: more })) return
      return advise('nothing_fits', s, { later: res.later || [], next: [...(res.later || []).map(x => [monthText(x.month, L.current.lang), { intent: 'sow', month: x.month }]), ...(s.water === 'rainfed' ? [[t('fw_irrigated'), { intent: 'sow', water: 'irrigated', month: s.month }]] : [])] })
    }
    LS.set('lastPlan', { at: localDay(), res })
    const [c, b] = res.crops, name = t(`cn_${c.crop}`)
    slots.current = { ...slots.current, crop: c.crop, month: s.month, sown: c.sow }
    if (c.likely < 0 && await picks(s, { pre: t('pl_none'), act: { label: t('as_open'), href: '/plan#last' } })) return
    if (c.likely < 0) return advise('all_lose', s, { pre: t('pl_none'), act: { label: t('as_open'), href: '/plan#last' }, next: starters('sow') })
    const text = [`${res.district.name}, ${monthText(res.month, L.current.lang)}, ${t(`fw_${res.water}`)}.`,
      c.poor < 0 ? t('pl_all_risky') : t('as_best', { crop: name }),
      `${lossText(t, c.loss_in_10)}.`,
      res.nearly_equal && t('pl_equal', { a: name, b: t(`cn_${b.crop}`) }),
      c.yield.sure === 'low' && `${t('pl_h_weak')}.`, c.price.weak && `${t('pl_weak')}.`, t('pl_say4')]
    const voice = [t(c.poor < 0 ? 'sp_risky' : 'sp_best', { d: res.district.name, m: monthText(res.month, L.current.lang), crop: name }), profitSaid(t, c),
      (c.yield.sure === 'low' || c.price.weak) && t('sp_unsure'), own()]
    reply(text, { voice, card: { type: 'rank', crops: res.crops.slice(0, 3).map(x => ({ crop: x.crop, low: x.low, likely: x.likely, high: x.high })) }, redo: () => sow(s), act: { label: t('as_open'), href: '/plan#last' }, facts: planFacts(name, c, res), next: chips(starters('sow')) })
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
    const p = place || await whereAmI().catch(() => null)
    const w = p?.lat != null && (await sky.current || await weather(p.lat, p.lon).catch(() => null))
    if (!w?.spray) return t(p ? 'wx_err' : 'wx_ask')
    const s = w.spray
    if (s.ok_now) return `${t('spray_ok')}. ${t('wx_go')}`
    return `${t('spray_wait')}. ${t('wx_because')} ${s.reason_id ? t(`wr_${s.reason_id}`) : s.reason}. ${s.window ? `${t('next_window')}: ${span(s.window.start, s.window.end, t, L.current.lang)}.` : t('wx_no_window')}`
  }

  const send = async (text, opts) => {
    const tapped = opts?.means || taps.current[plainKey(text)], talk = histRef.current.filter(m => !m.failed).slice(-8).map(({ role, content, spoken }) => ({ role, content: spoken || content }))
    setHist(h => [...(opts?.retry ? h.slice(0, -2) : h), { role: 'user', content: text }])
    if (!navigator.onLine) return fail('offline')
    setBusy(true); note.current = ''; said.current = text
    try {
      const heard = tapped || await predict({ action: 'understand', text, asking: asking.current, about: slots.current.intent, lang: opts?.lang || L.current.lang,
        history: talk, facts: await facts(), district: slots.current.district?.id, at: at(), month_now: new Date().getMonth() + 1 }, 12000)
      if (heard.available === false) return reply(t(heard.reason === 'offline' ? 'pl_e_offline' : 'pl_e_busy'), { failed: true, retry: text, next: [] })
      if (heard.lang) await follow(heard.lang)
      if (heard.other_place) { delete slots.current.district; delete slots.current.auto; return await question('district') }
      const open_ = asking.current
      if (heard.kind === 'language' || heard.kind === 'again') return open_ ? reply(words(open_), { next: chips(await options(open_)) }) : await again(heard.kind)
      if (heard.acres) slots.current.acres = heard.acres
      if (heard.district && ['grow', 'needs', 'buy'].includes(heard.kind)) slots.current.district = heard.district
      if (heard.kind === 'open') { asking.current = null; return await open(heard.screen || 'home') }
      if (heard.kind === 'save') return save()
      // The crop they are talking about: named now, or the one whose plan is on the screen
      const about_ = heard.crop_name || slots.current.grow || (heard.kind !== 'grow' && slots.current.crop !== 'other' && slots.current.crop)
      if (['grow', 'needs', 'buy', 'money'].includes(heard.kind)) return about_ ? await grow(about_, heard.kind === 'grow' ? 'plan' : heard.kind) : (await picks(slots.current)) || await advise('open', slots.current)
      if (['harvest', 'price'].includes(heard.intent) && !open_ && !heard.crop && slots.current.grow) {
        if (!FORECAST_CROPS.includes(slots.current.grow)) return await grow(slots.current.grow, 'money')
        heard.crop = slots.current.grow
      }
      // "I don't know": this month, the careful choice for water, and where the phone is. The answer says what was used
      if (heard.kind === 'unsure' && ['month', 'sell'].includes(open_)) heard.month = new Date().getMonth() + 1
      else if (heard.kind === 'unsure' && open_ === 'water') heard.water = 'rainfed'
      const about = ['crop', 'district', 'month', 'water'].some(k => heard[k]) || heard.choices?.length || heard.unknown_place
      if (heard.kind === 'bye') { asking.current = null; return reply(heard.reply || t('as_bye'), { end: true, next: [] }) }
      if (heard.kind === 'cancel') { slots.current = {}; asking.current = null; return reply(t('as_okmore'), { next: chips(starters()) }) }
      if (heard.kind === 'spray') { const said_ = await spray(); return reply(said_, { card: { type: 'weather' }, next: chips(open_ ? await options(open_) : starters()) }) }
      // "How much water does wheat need?" names a crop, but it is a question of its own and not the answer to ours
      const aside = heard.kind === 'chat' && heard.reply && !tapped && !heard.district && !heard.water && text.trim().split(/\s+/).length > 4
      if (heard.kind === 'chat' && (!(open_ && about) || aside)) {
        // Free talk. An open question stays open, with its buttons, but she does not read it out again after every answer
        if (!heard.reply) return await advise('open', slots.current)
        if (!open_) return reply(heard.reply, { card: heard.screen === 'weather' ? { type: 'weather' } : undefined, next: chips(starters()) })
        return reply(heard.reply, { next: chips(await options(open_)) })
      }
      // "I sowed in January": a month plainly said is never asked for again (the word "may" is not always a month)
      if (!heard.month) heard.month = [...Array(12)].map((_, i) => i + 1).filter(m => [L.current.lang, 'en-IN'].some(l => (m !== 5 || l !== 'en-IN') && ` ${plainKey(text)} `.includes(` ${plainKey(monthText(m, l))}`))).at(0) || null
      const s = slots.current = merge(slots.current, heard, open_, LS.get('farm', null))
      if (heard.district) { delete s.auto; if (heard.nearest) note.current = t('as_near', { x: heard.place, d: heard.district.name }) }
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
        if (d) { s.district = d; s.auto = true; note.current = heard.unknown_place && heard.place ? t('as_nop', { x: heard.place, d: d.name }) : t('as_here', { d: d.name }) }
        else if (heard.unknown_place) { asking.current = 'district'; return reply(t('as_no_d'), { act: { label: t('pl_go'), href: '/plan' }, next: chips([]) }) }
      }
      // "What should I sow?" means now, unless they say when. The answer names the month
      if (s.intent === 'sow' && !s.month) s.month = new Date().getMonth() + 1
      const k = missing(s)
      // Fetch today's prices while they answer, so the last reply comes quickly
      if (s.intent === 'price' && s.crop) pricesToday([s.crop], s.district.state)
      else if (k === 'water') makePlan({ district: s.district.id, month: s.month, acres: 1, water: 'irrigated', last_crop: '', soil_low: [] }).catch(() => {})
      if (k) return await question(k, [heard.crop && t(`cn_${heard.crop}`), !heard.nearest && heard.district?.name, heard.month && monthText(heard.month, L.current.lang), heard.water && t(`fw_${heard.water}`)].filter(Boolean).join(', '))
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
  return <Talk history={hist} loading={busy} starters={first} lang={lang} onSend={send} onListen={(x) => say(x, L.current.lang)} onExplain={explain} onStart={facts} away={away} onShow={onShow} place={place} onPlace={onPlace}
    onPick={(text, means) => send(text, { means })} onAsk={(tab, crop) => send(t({ plan: 'se_show_q', needs: 'se_need_q', buy: 'se_buy_q', money: 'se_money_q' }[tab]), { means: { kind: tab === 'plan' ? 'grow' : tab, crop_name: crop } })} plain />
}
