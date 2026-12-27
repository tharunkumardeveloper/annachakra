import React, { useContext, useEffect, useState } from 'react'
import { Wheat, Volume2, ChevronDown, Bug, CloudRain, IndianRupee, CheckCircle2, RefreshCw, WifiOff, History } from 'lucide-react'
import Dots from './Dots.jsx'
import { RangeBar, Sources, DistrictPick } from './ForecastParts.jsx'
import { useT, LangCtx } from '../i18n.js'
import { localDay } from '../day.js'
import { saveFarm, activePlotId } from '../plots.js'
import { predict, pricesToday, FORECAST_CROPS, savedForecast, saveForecast, issueOf, clearIssue, rs, num, dayText, dayMonth, monthText, say } from '../forecast.js'

const WHY_CHANGED = { last: 'hf_ch_last', date: 'hf_ch_date', place: 'hf_ch_place', data: 'hf_ch_data' }

// One harvest forecast per plot, kept on the phone with its date. A serious, confirmed disease adds a second,
// cited "if untreated" bar beside it; it never overwrites the forecast itself.
export function useHarvest(farm) {
  const id = activePlotId()
  const [f, setF] = useState(() => savedForecast(id))
  const [state, setState] = useState('')            // '' | wait | reason
  const [n, setN] = useState(0)
  const issue = farm ? issueOf(id) : null
  const ask = farm && farm.district && farm.sown && FORECAST_CROPS.includes(farm.crop)
    ? { district: farm.district.id, crop: farm.crop, sown: farm.sown, last_yield: farm.lastYield || null, issue } : null
  const key = ask && JSON.stringify({ ...ask, issue: issue && issue.text + issue.at })
  useEffect(() => {
    const old = savedForecast(id)
    setF(old); setState('')
    if (!ask || farm.demo || (old?.key === key && old.at === localDay() && !n)) return
    let on = true
    setState('wait')
    ;(async () => {
      const h = await predict({ action: 'harvest', ...ask })
      if (!on) return
      if (!h.available) { setState(h.reason); if (!['busy', 'offline'].includes(h.reason)) { saveForecast(id, null); setF(null) } return }
      const india = {}, days = {}, today = await pricesToday([farm.crop], farm.district.state, days, india)
      const p = await predict({ action: 'price', crop: farm.crop, state: farm.district.state, month: +h.harvest_on.slice(5, 7), price: today[farm.crop] || null, price_india: india[farm.crop] || null })
      if (p.available && p.now_date === 'today') p.now_day = days[farm.crop]
      if (!on) return
      const was = old?.h
      const moved = was && was.crop === h.crop && Math.abs(was.likely - h.likely) >= 0.1
      const a = old?.key ? JSON.parse(old.key) : {}
      const why = a.last_yield !== ask.last_yield ? 'last' : a.district !== ask.district ? 'place' : a.sown !== ask.sown ? 'date' : 'data'
      // Prices are compared only between two days that both had a real mandi price
      const real = p.available && p.now_date === 'today' && p.now_scope !== 'india'
      const ref = old?.priceRef && was?.crop === h.crop ? old.priceRef : null
      const next = { key, at: localDay(), h, p: p.available ? p : null, change: moved ? { from: was.likely, to: h.likely, why, at: old.at } : old?.change && was?.crop === h.crop ? old.change : null,
        priceRef: ref || (real ? { likely: p.likely, at: localDay() } : null) }
      if (ref && real && Math.abs(p.likely / ref.likely - 1) >= 0.1 && ref.at !== localDay()) {
        next.priceMove = { from: ref.likely, to: p.likely, at: localDay() }; next.priceRef = { likely: p.likely, at: localDay() }
      } else if (old?.priceMove && was?.crop === h.crop) next.priceMove = old.priceMove
      saveForecast(id, next); setF(next); setState('')
    })()
    return () => { on = false }
  }, [id, key, n]) // eslint-disable-line react-hooks/exhaustive-deps
  // The saved example carries its own scenario, so it also works with no internet
  const scenario = issue ? (farm?.demo ? f?.sick?.scenario : f?.h?.scenario) : null
  return { f, state, issue, scenario, retry: () => setN(x => x + 1), id }
}

export default function HarvestForecast({ farm, place, hv }) {
  const t = useT(), lang = useContext(LangCtx)
  const { f, state, issue, scenario, retry, id } = hv
  const [open, setOpen] = useState(false)
  const [d, setD] = useState(null)
  const [last, setLast] = useState(farm.lastYield || '')
  const [acres, setAcres] = useState(farm.acres || '')
  useEffect(() => { setLast(farm.lastYield || ''); setAcres(farm.acres || '') }, [id, farm.lastYield, farm.acres])
  const head = <div className="hf-h"><Wheat size={16} /> <b>{t('hf_title')}</b>{farm.demo && <span className="pl-badge demo">{t('pl_demo', { d: dayMonth(farm.asOf || f?.at || '2026-09-05', lang) })}</span>}</div>
  if (!FORECAST_CROPS.includes(farm.crop)) return <div className="hf hf-min">{head}<p className="muted">{t('hf_no_crop')}</p></div>
  if (!farm.district) return (
    <div className="hf">{head}<p className="muted">{t('hf_ask_d')}</p>
      <DistrictPick place={place} value={d} onChange={setD} />
      <button className="btn btn-primary btn-sm" disabled={!d} onClick={() => saveFarm({ ...farm, district: d })}>{t('hf_show')}</button></div>
  )
  const h = f?.h
  if (!h) return (
    <div className="hf">{head}
      {state === 'wait' || !state ? <p className="muted"><Dots color="var(--tx2)" /> {t('pl_working')}</p>
        : <><p className="muted">{t({ offline: 'hf_offline', busy: 'pl_e_busy', no_history: 'hf_no_hist', not_season: 'hf_no_season', wrong_record: 'pl_l_wrong' }[state] || 'hf_no_crop')}</p>
          {['offline', 'busy'].includes(state) && <button className="btn btn-ghost btn-sm" onClick={retry}><RefreshCw size={14} /> {t('try_again')}</button>}</>}
    </div>
  )
  const s = scenario?.known ? scenario : null
  const min = 0, max = h.high * 1.05
  const p = f.p
  const speech = [t('hf_say1', { crop: t(`cn_${farm.crop}`), n: num(h.likely), a: num(h.low), b: num(h.high) }), t('hf_basis'),
    issue && (s ? t('hf_say_s', { a: num(s.low), b: num(s.high) }) : t('hf_lower')), p && t('hf_say_p', { a: rs(p.low), b: rs(p.high) })].filter(Boolean).join(' ')
  const saveMore = (e) => {
    e.preventDefault()
    const y = +last, a = +acres
    saveFarm({ ...farm, lastYield: y > 0 && y <= h.likely * 4 ? y : undefined, acres: a > 0 && a <= 1000 ? a : undefined })
  }
  return (
    <div className="hf">{head}
      <div className="hf-big"><b>{num(h.likely)}</b><span>{t('hf_unit')}</span><button className="tool hf-say" onClick={() => say(speech, lang)}><Volume2 size={15} /> {t('listen')}</button></div>
      <RangeBar low={h.low} likely={h.likely} high={h.high} min={min} max={max} fmt={num} label={t('hf_title')} />
      <p className="hf-range"><b>{t('hf_range', { a: num(h.low), b: num(h.high) })}</b> · {h.weak ? <b>{t('pl_h_weak')}</b> : t(`pl_sure_${h.sure}`)}</p>
      <p className="muted hf-basis">{t('hf_basis')} {h.personal && <b>{t('hf_adj')}</b>} {t('hf_upd', { d: dayText(f.at, lang) })}{state === 'offline' && <> <WifiOff size={12} /></>}</p>
      {farm.acres > 0 && farm.acres !== 1 && <p className="pl-total">{t('pl_total', { n: num(farm.acres) })} <b>{t('hf_q', { n: num(h.likely * farm.acres) })}</b> <span>({num(h.low * farm.acres)} {t('pl_to')} {num(h.high * farm.acres)})</span></p>}
      {f.change && <p className="hf-line"><History size={15} /><span><b>{t('hf_changed', { a: num(f.change.from), b: num(f.change.to) })}</b> {t(WHY_CHANGED[f.change.why])}</span></p>}

      {issue && (
        <div className="hf-sick">
          <div className="hf-line"><Bug size={16} /><span><b>{issue.name && issue.lang === lang ? issue.name : issue.text}</b> · {t(`sev_${issue.severity}`)} · {dayText(issue.at, lang)}</span></div>
          {s ? <>
            <p>{s.field ? t('hf_loss_f', { f: num(s.field), a: num(s.loss_low), b: num(s.loss_high), y: s.year }) : t('hf_loss_v', { a: num(s.loss_low), b: num(s.loss_high) })}</p>
            <small className="hf-bar-l">{t('hf_healthy')}</small>
            <RangeBar low={h.low} likely={h.likely} high={h.high} min={min} max={max} fmt={num} label={t('hf_healthy')} />
            <small className="hf-bar-l">{t('hf_untreated')}</small>
            <RangeBar low={s.low} likely={s.typical || (s.low + s.high) / 2} high={s.high} min={min} max={max} fmt={num} label={t('hf_untreated')} tone={s.typical ? 'bad' : 'bad nomark'} />
            {s.typical && <div className="hf-ends"><span><b>{num(s.low)}</b> {t('hf_worst')}</span><span><b>{num(s.typical)}</b> {t('hf_typical', { f: num(s.field) })}</span></div>}
            <p className="hf-range"><b>{t('hf_if', { a: num(s.low), b: num(s.high) })}</b></p>
            <p className="src-line">{t('hf_scen')} <a href={s.source.url} target="_blank" rel="noreferrer">{s.source.name}</a></p>
          </> : <p>{t('hf_lower')}</p>}
          <button className="btn btn-ghost btn-sm" onClick={() => clearIssue(id)}><CheckCircle2 size={15} /> {t('hf_controlled')}</button>
        </div>
      )}

      {p && <p className="hf-line"><IndianRupee size={15} /><span><b>{t('hf_price', { a: rs(p.low), b: rs(p.high), m: monthText(+h.harvest_on.slice(5, 7), lang) })}</b> {t('hf_msp', { p: rs(p.msp) })}{p.weak && <b> {t('pl_weak')}.</b>}{p.now_scope === 'india' && <> {t('pl_now_ind', { p: rs(p.now), d: p.now_date === 'today' ? dayText(p.now_day, lang) : monthText(+p.now_date.slice(5), lang) + ' ' + p.now_date.slice(0, 4) })}</>}</span></p>}
      <button className="brief-more" onClick={() => setOpen(!open)} aria-expanded={open}>{t(open ? 'less' : 'hf_more')} <ChevronDown size={14} style={{ transform: open ? 'rotate(180deg)' : 'none' }} /></button>
      {open && (
        <div className="hf-det">
          {!farm.demo && <form onSubmit={saveMore} className="hf-form">
            <label className="pl-f"><span>{t('hf_last')}</span><input type="number" inputMode="decimal" step="any" min="0" value={last} onChange={e => setLast(e.target.value)} /></label>
            <label className="pl-f"><span>{t('pl_acres')}</span><input type="number" inputMode="decimal" step="any" min="0" max="1000" value={acres} onChange={e => setAcres(e.target.value)} /></label>
            {+last > h.likely * 4 && <p className="err">{t('hf_last_high')}</p>}
            <button className="btn btn-ghost btn-sm">{t('pl_use')}</button>
          </form>}
          {h.rain && <p className="hf-line"><CloudRain size={15} /><span><b>{t('hf_rain', { a: h.rain.mm, b: h.rain.usual_mm, d: dayText(h.rain.to, lang) })}</b> {t('hf_rain_no')}</span></p>}
          <ul>
            <li>{t('hf_how1', { n: h.years, y: `${h.data_to}–${String(h.data_to + 1).slice(2)}` })}</li>
            <li>{t('hf_how2', { n: num(h.typical_error) })}</li>
            {h.personal && <li>{t('hf_how3', { a: num(h.district_range[1]), b: num(h.personal.last_yield) })}</li>}
            <li>{t('pl_how5')}</li>
          </ul>
          <p className="src-line">{farm.district.name}, {farm.district.state} · <a href="/accuracy#forecasts">{t('pl_acc')}</a></p>
          <Sources list={[...h.sources, ...(p?.sources || []), ...(h.rain ? [h.rain.source] : [])]} />
        </div>
      )}
    </div>
  )
}
