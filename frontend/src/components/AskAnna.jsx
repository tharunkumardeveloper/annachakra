import React, { useContext, useRef, useState } from 'react'
import { useT, LangCtx, makeT, loadLang } from '../i18n.js'
import { LANGUAGES } from '../constants.js'
import { weather, whereAmI, priceFacts } from '../api.js'
import { locate, span } from './WeatherCard.jsx'
import { LS } from '../useStore.js'
import { localDay } from '../day.js'
import { activePlotId } from '../plots.js'
import { missing, merge, sowingDay, plainKey } from '../askFlow.mjs'
import { makePlan, predict, pricesToday, issueOf, FORECAST_CROPS, rs, num, monthText, dayText, profitText, profitSaid, lossText, planFacts, say, talkOn } from '../forecast.js'
import Talk from './Talk.jsx'

const ASK = { sow: 'as_sow', harvest: 'as_harvest', price: 'as_price' }
const Q = { district: 'as_d', crop: 'as_crop', sell: 'as_m3', water: 'as_w' }
const NO = { no_history: 'hf_no_hist', not_season: 'hf_no_season', wrong_record: 'pl_l_wrong', offline: 'hf_offline', busy: 'pl_e_busy' }

// "Anna, what should I sow?" by voice, typing or tapping. A forecast is said in our own sentences, filled in from the data.
// Everything else is the AI's free talk, also where we have no forecast; the server removes prices, harvests and doses it made up.
const SOON = 3000      // ms a talk waits for today's mandi prices: the government server can take nine seconds

export default function AskAnna({ place, onPlace, onLang, away }) {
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
  const slots = useRef({}), asking = useRef(null), taps = useRef({}), near = useRef(null)

  const own = () => { if (toldOwn.current) return ''; toldOwn.current = true; return t('sp_own') }

  // A list is an answer in parts (place, answer, details…), shown line by line. more.voice: how she says it, when that differs
  const reply = (said, { voice, ...more } = {}) => {
    const lines = Array.isArray(said) ? said.filter(Boolean) : null, pre = note.current
    note.current = ''
    if (pre && lines) lines[0] = `${pre} ${lines[0]}`
    const content = [!lines && pre, lines ? lines.join(' ') : said].filter(Boolean).join(' ')
    const spoken = voice ? [pre, ...voice].filter(Boolean).join(' ') : content
    setHist(h => [...h, { role: 'assistant', content, lines, spoken, ...more }])
    if (talkOn() && !more.quiet) say(spoken, L.current.lang)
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
    const talk = histRef.current.filter(m => !m.failed).slice(-8).map(({ role, content }) => ({ role, content }))
    const r = await predict({ action: 'advise', why, text: said.current, crop, month: s.month || s.sell || undefined, water: s.water, district: s.district?.id, at: at(), lang: L.current.lang, history: talk, facts: { ...(await facts()), ...more } }, 14000)
    asking.current = null
    const list = later.map(x => `${monthText(x.month, L.current.lang)}: ${x.crops.map(c => t(`cn_${c}`)).join(', ')}`).join('; ')
    reply([pre, r.available ? r.reply : list ? t('as_later', { d: s.district.name, list }) : pre ? '' : t('pl_e_busy')].filter(Boolean).join(' '), { act, note: r.available && t('as_general'), next: chips(next.length ? next : starters()) })
  }
  const at = () => place?.lat != null && !place.approx ? { lat: +(+place.lat).toFixed(1), lon: +(+place.lon).toFixed(1) } : undefined

  // "I didn't understand", or "speak Tamil": the last answer once more, in simple words and in the farmer's language. Never "what did you not understand?"
  const again = async () => {
    const last = [...histRef.current].reverse().find(m => m.role === 'assistant' && !m.failed)
    if (!last) return reply(t('as_okmore'), { next: chips(starters()) })
    const r = await predict({ action: 'advise', why: 'again', text: said.current, lang: L.current.lang, at: at(), history: histRef.current.filter(m => !m.failed).slice(-6).map(({ role, content }) => ({ role, content })) }, 14000)
    if (r.available) return reply(r.reply, { act: last.act && { ...last.act, label: t(last.act.href === '/plan#last' ? 'as_open' : 'pl_go') }, facts: last.facts, next: chips(starters()) })
    const s = slots.current, redo = { sow, harvest, price }[s.intent]        // the AI is busy: our own sentences, in the new language
    return last.lines && redo && !missing(s) ? redo(s) : reply(t('pl_e_busy'), { failed: true, retry: said.current, next: [] })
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
      return advise('nothing_fits', s, { later: res.later || [], next: [...(res.later || []).map(x => [monthText(x.month, L.current.lang), { intent: 'sow', month: x.month }]), ...(s.water === 'rainfed' ? [[t('fw_irrigated'), { intent: 'sow', water: 'irrigated', month: s.month }]] : [])] })
    }
    LS.set('lastPlan', { at: localDay(), res })
    const [c, b] = res.crops, name = t(`cn_${c.crop}`)
    slots.current = { ...slots.current, crop: c.crop, month: s.month, sown: c.sow }
    if (c.likely < 0) return advise('all_lose', s, { pre: t('pl_none'), act: { label: t('as_open'), href: '/plan#last' }, next: starters('sow') })
    const text = [`${res.district.name}, ${monthText(res.month, L.current.lang)}, ${t(`fw_${res.water}`)}.`,
      c.poor < 0 ? t('pl_all_risky') : t('as_best', { crop: name }),
      profitText(t, name, c), `${lossText(t, c.loss_in_10)}.`,
      res.nearly_equal && t('pl_equal', { a: name, b: t(`cn_${b.crop}`) }),
      c.yield.sure === 'low' && `${t('pl_h_weak')}.`, c.price.weak && `${t('pl_weak')}.`, t('pl_say4')]
    const voice = [t(c.poor < 0 ? 'sp_risky' : 'sp_best', { d: res.district.name, m: monthText(res.month, L.current.lang), crop: name }), profitSaid(t, c),
      (c.yield.sure === 'low' || c.price.weak) && t('sp_unsure'), own()]
    reply(text, { voice, act: { label: t('as_open'), href: '/plan#last' }, facts: planFacts(name, c, res), next: chips(starters('sow')) })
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
      mine && issueOf(activePlotId()) && t('hf_lower'), t('pl_say4')], { voice: [t('sp_har', { crop: t(`cn_${s.crop}`), n: num(h.likely), a: num(h.low), b: num(h.high) }), mine && issueOf(activePlotId()) && t('hf_lower'), h.sure === 'low' && t('sp_unsure'), own()], act: { label: t('pl_go'), href: '/plan' }, next: chips(starters('harvest')) })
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
      `${t(p.now_scope === 'india' ? 'pl_now_ind' : 'pl_now_old', { p: rs(p.now), d: day })}.`, t('hf_msp', { p: rs(p.msp) })], { voice: [t('sp_price', { m: monthText(m, L.current.lang), crop: t(`cn_${s.crop}`), a: rs(p.low), b: rs(p.high) }), p.now_scope === 'india' ? `${t('pl_now_ind', { p: rs(p.now), d: day })}.` : p.now_date === 'today' ? t('sp_now', { p: rs(p.now) }) : `${t('pl_now_old', { p: rs(p.now), d: day })}.`, t('hf_msp', { p: rs(p.msp) }), p.weak && t('sp_unsure')], act: { label: t('pl_go'), href: '/plan' }, next: chips(starters('price')) })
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
    const tapped = taps.current[plainKey(text)], talk = histRef.current.filter(m => !m.failed).slice(-8).map(({ role, content }) => ({ role, content }))
    setHist(h => [...(opts?.retry ? h.slice(0, -2) : h), { role: 'user', content: text }])
    if (!navigator.onLine) return fail('offline')
    setBusy(true); note.current = ''; said.current = text
    try {
      const heard = tapped || await predict({ action: 'understand', text, asking: asking.current, about: slots.current.intent, lang: opts?.lang || L.current.lang,
        history: talk, facts: await facts(), district: slots.current.district?.id, at: at(), month_now: new Date().getMonth() + 1 }, 12000)
      if (heard.available === false) return reply(t(heard.reason === 'offline' ? 'pl_e_offline' : 'pl_e_busy'), { failed: true, retry: text, next: [] })
      if (heard.lang) await follow(heard.lang)
      if (heard.other_place) { delete slots.current.district; delete slots.current.auto; return await question('district') }
      const open = asking.current
      if (heard.kind === 'language' || heard.kind === 'again') return open ? reply(words(open), { next: chips(await options(open)) }) : await again()
      // "I don't know": this month, the careful choice for water, and where the phone is. The answer says what was used
      if (heard.kind === 'unsure' && ['month', 'sell'].includes(open)) heard.month = new Date().getMonth() + 1
      else if (heard.kind === 'unsure' && open === 'water') heard.water = 'rainfed'
      const about = ['crop', 'district', 'month', 'water'].some(k => heard[k]) || heard.choices?.length || heard.unknown_place
      if (heard.kind === 'bye') { asking.current = null; return reply(heard.reply || t('as_bye'), { end: true, next: [] }) }
      if (heard.kind === 'cancel') { slots.current = {}; asking.current = null; return reply(t('as_okmore'), { next: chips(starters()) }) }
      if (heard.kind === 'spray') { heard.kind = 'chat'; heard.reply = await spray() }
      // "How much water does wheat need?" names a crop, but it is a question of its own and not the answer to ours
      const aside = heard.kind === 'chat' && heard.reply && !tapped && !heard.district && !heard.water && text.trim().split(/\s+/).length > 4
      if (heard.kind === 'chat' && (!(open && about) || aside)) {
        // Free talk. An open question stays open, with its buttons, but she does not read it out again after every answer
        if (!heard.reply) return await advise('open', slots.current)
        if (!open) return reply(heard.reply, { next: chips(starters()) })
        return reply(heard.reply, { next: chips(await options(open)) })
      }
      // "I sowed in January": a month plainly said is never asked for again (the word "may" is not always a month)
      if (!heard.month) heard.month = [...Array(12)].map((_, i) => i + 1).filter(m => [L.current.lang, 'en-IN'].some(l => (m !== 5 || l !== 'en-IN') && ` ${plainKey(text)} `.includes(` ${plainKey(monthText(m, l))}`))).at(0) || null
      const s = slots.current = merge(slots.current, heard, open, LS.get('farm', null))
      if (heard.district) { delete s.auto; if (heard.nearest) note.current = t('as_near', { x: heard.place, d: heard.district.name }) }
      if (!s.intent) return reply(heard.reply || t('as_other'), { next: chips(starters()) })
      if (s.crop === 'other') {
        // Onion, tomato, banana: no forecast, but today's mandi price where there is one, and what she knows about it
        delete slots.current.crop
        const d = s.district || (await here())?.[0], name = heard.crop_name || ''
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
  return <Talk history={hist} loading={busy} starters={first} lang={lang} onSend={send} onListen={(x) => say(x, L.current.lang)} onExplain={explain} onStart={facts} away={away} plain />
}
