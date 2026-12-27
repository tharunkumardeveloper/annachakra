import React, { useContext, useRef, useState } from 'react'
import { useT, LangCtx } from '../i18n.js'
import { LS } from '../useStore.js'
import { localDay } from '../day.js'
import { activePlotId } from '../plots.js'
import { missing, merge, sowingDay } from '../askFlow.mjs'
import { makePlan, predict, pricesToday, issueOf, FORECAST_CROPS, rs, num, monthText, dayText, profitText, lossText, planFacts, say } from '../forecast.js'
import Talk from './Talk.jsx'

const ASK = { sow: 'as_sow', harvest: 'as_harvest', price: 'as_price' }
const Q = { district: 'as_d', crop: 'as_crop', sell: 'as_m3', water: 'as_w' }
const NO = { no_history: 'hf_no_hist', not_season: 'hf_no_season', wrong_record: 'pl_l_wrong', offline: 'hf_offline', busy: 'pl_e_busy' }

// "Anna, what should I sow?" by voice, typing or tapping. The AI only works out what was asked; every answer is one
// of our own sentences, filled in from the forecast, so it cannot contain a number of its own.
export default function AskAnna({ place, autoRead }) {
  const t = useT(), lang = useContext(LangCtx)
  const [hist, setHist] = useState([])
  const [busy, setBusy] = useState(false)
  const slots = useRef({}), asking = useRef(null), taps = useRef({}), near = useRef(null)

  // A list is an answer in parts (place, answer, details…): shown line by line, spoken as one
  const reply = (said, more = {}) => {
    const lines = Array.isArray(said) ? said.filter(Boolean) : null, content = lines ? lines.join(' ') : said
    setHist(h => [...h, { role: 'assistant', content, lines, ...more }])
    if (autoRead && !more.quiet) say(content, lang)
  }
  // Tapping an answer fills it in directly: no AI, and it works when the AI is busy
  const chips = (pairs) => { taps.current = Object.fromEntries(pairs); return pairs.map(p => p[0]) }
  const starters = (not) => Object.entries(ASK).filter(([k]) => k !== not).map(([k, l]) => [t(l), { intent: k }])

  // got: what she just understood, said back first ("Okay, Latur."), so a wrong word is noticed at once
  const question = async (k, got = '') => {
    const now = new Date().getMonth()
    asking.current = k
    let c = []
    if (k === 'crop') c = FORECAST_CROPS.map(x => [t(`cn_${x}`), { crop: x }])
    if (k === 'water') c = ['irrigated', 'rainfed'].map(x => [t(`fw_${x}`), { water: x }])
    if (k === 'month' || k === 'sell') c = [0, 1, 2, 3].map(i => { const m = (now + i) % 12 + 1; return [monthText(m, lang), { month: m }] })
    if (k === 'district' && place?.lat != null) {
      near.current ||= await predict({ action: 'districts', lat: place.lat, lon: place.lon })
      c = (near.current.districts || []).slice(0, 3).map(d => [`${d.name}, ${d.state}`, { district: { id: d.id, name: d.name, state: d.state } }])
      if (!near.current.available) near.current = null
    }
    reply([got && t('as_got', { x: got }), t(k === 'month' ? (slots.current.intent === 'sow' ? 'as_m' : 'as_m2') : Q[k])].filter(Boolean).join(' '), { next: chips(c) })
  }

  const fail = (reason) => {
    const last = reason === 'offline' && LS.get('lastPlan', null)
    reply(t(reason === 'offline' ? 'pl_e_offline' : NO[reason] || 'hf_no_crop'), { quiet: reason === 'offline', next: chips(starters()), ...(last ? { act: { label: t('pl_open_last'), href: '/plan#last' } } : {}) })
  }

  const sow = async (s) => {
    const card = LS.get('soilCard', null)
    const res = await makePlan({ district: s.district.id, month: s.month, acres: 1, water: s.water, last_crop: '', soil_low: card?.low || [] })
    if (!res.available) return res.reason === 'nothing_fits' ? reply(t('pl_e_none'), { next: chips(starters()) }) : fail(res.reason)
    LS.set('lastPlan', { at: localDay(), res })
    const [c, b] = res.crops, name = t(`cn_${c.crop}`)
    slots.current = { ...slots.current, crop: c.crop, month: s.month, sown: c.sow }
    const text = [`${res.district.name}, ${monthText(res.month, lang)}, ${t(`fw_${res.water}`)}.`,
      c.likely < 0 ? t('pl_none') : c.poor < 0 ? t('pl_all_risky') : t('as_best', { crop: name }),
      profitText(t, name, c), `${lossText(t, c.loss_in_10)}.`,
      res.nearly_equal && t('pl_equal', { a: name, b: t(`cn_${b.crop}`) }),
      c.yield.sure === 'low' && `${t('pl_h_weak')}.`, c.price.weak && `${t('pl_weak')}.`, t('pl_say4')]
    reply(text, { act: { label: t('as_open'), href: '/plan#last' }, facts: c.likely < 0 ? null : planFacts(name, c, res), next: chips(starters('sow')) })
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
    if (!h.available) return fail(h.reason)
    slots.current = { ...slots.current, sown: body.sown }
    reply([`${s.district.name}, ${monthText(s.month, lang)}.`, t('hf_say1', { crop: t(`cn_${s.crop}`), n: num(h.likely), a: num(h.low), b: num(h.high) }), weakest(h),
      mine && issueOf(activePlotId()) && t('hf_lower'), t('pl_say4')], { act: { label: t('pl_go'), href: '/plan' }, next: chips(starters('harvest')) })
  }

  const price = async (s) => {
    let m = s.sell
    if (!m) {
      const h = await predict(ask(s).body)
      if (h.available) m = +h.harvest_on.slice(5, 7)
      else if (['offline', 'busy'].includes(h.reason)) return fail(h.reason)
      else { delete slots.current.month; delete slots.current.sown; return question('sell') }
    }
    const days = {}, india = {}, now = await pricesToday([s.crop], s.district.state, days, india)
    const p = await predict({ action: 'price', crop: s.crop, state: s.district.state, month: m, price: now[s.crop] || null, price_india: india[s.crop] || null })
    if (!p.available) return fail(p.reason)
    const day = p.now_date === 'today' ? dayText(days[s.crop], lang) : `${monthText(+p.now_date.slice(5), lang)} ${p.now_date.slice(0, 4)}`
    reply([`${t(`cn_${s.crop}`)}, ${s.district.state}.`, t('hf_price', { m: monthText(m, lang), a: rs(p.low), b: rs(p.high) }), p.weak && `${t('pl_weak')}.`,
      `${t(p.now_scope === 'india' ? 'pl_now_ind' : 'pl_now_old', { p: rs(p.now), d: day })}.`, t('hf_msp', { p: rs(p.msp) })], { act: { label: t('pl_go'), href: '/plan' }, next: chips(starters('price')) })
  }

  const send = async (text, opts) => {
    const tapped = taps.current[text]
    setHist(h => [...(opts?.retry ? h.slice(0, -2) : h), { role: 'user', content: text }])
    if (!navigator.onLine) return fail('offline')
    setBusy(true)
    try {
      const heard = tapped || await predict({ action: 'understand', text, asking: asking.current, month_now: new Date().getMonth() + 1 })
      if (heard.available === false) { setHist(h => [...h, { role: 'assistant', content: t('pl_e_busy'), failed: true, retry: text, next: [] }]); return }
      const was = asking.current
      const s = slots.current = merge(slots.current, heard, was, LS.get('farm', null))
      if (!s.intent) return reply(t('as_other'), { next: chips(starters()) })
      if (s.crop === 'other') { delete slots.current.crop; asking.current = null; return reply(t('hf_no_crop'), { next: chips(starters()) }) }
      if (heard.choices?.length) { asking.current = 'district'; return reply(t('as_d'), { next: chips(heard.choices.map(d => [`${d.name}, ${d.state}`, { district: d }])) }) }
      const k = missing(s)
      if (heard.unknown_place && k === 'district') { asking.current = k; return reply(t('as_no_d'), { act: { label: t('pl_go'), href: '/plan' }, next: chips([]) }) }
      if (k) return await question(k, [heard.crop && t(`cn_${heard.crop}`), heard.district?.name, heard.month && monthText(heard.month, lang), heard.water && t(`fw_${heard.water}`)].filter(Boolean).join(', '))
      asking.current = null
      await { sow, harvest, price }[s.intent](s)
    } catch { fail('busy') } finally { setBusy(false) }
  }

  // The AI may reword a plan. The server throws its answer away if it holds a number that is not in the forecast.
  const explain = async (msg) => {
    setBusy(true)
    const r = await predict({ action: 'explain', facts: msg.facts, lang })
    setBusy(false)
    reply(r.available ? r.text : msg.content, { next: msg.next, act: msg.act })
  }

  const first = hist.length ? [] : chips(starters())
  return <Talk history={hist} loading={busy} starters={first} lang={lang} onSend={send} onListen={(x) => say(x, lang)} onExplain={explain} plain />
}
