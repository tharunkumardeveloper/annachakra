import React, { useContext, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowLeft, Sprout, Droplets, CloudRain, ShieldCheck, TrendingUp, Volume2, Pencil, ChevronDown, TriangleAlert, Check, FlaskRound, History, WifiOff, Scale, MessageCircle, CalendarDays } from 'lucide-react'
import Logo from './Logo.jsx'
import Dots from './Dots.jsx'
import { useNarrow } from './Talk.jsx'
import SoilCard from './SoilCard.jsx'
import { CropIcon, CROP_LOOK } from './FarmBrief.jsx'
import { RangeBar, Sources, DistrictPick } from './ForecastParts.jsx'
import { useT, LangCtx } from '../i18n.js'
import { LS } from '../useStore.js'
import { whereAmI } from '../api.js'
import { localDay } from '../day.js'
import { saveFarm } from '../plots.js'
import { lastYield } from '../season.mjs'
import { setCostAndRank, badgeOf, recommends } from '../planRank.mjs'
import { makePlan, predict, FORECAST_CROPS, seasonOf, rs, rsRound, num, dayText, dayMonth, monthText, say, saveForecast, lossText, profitText, planFacts } from '../forecast.js'

const WHY = { loss: 'pl_w_loss', steady: 'pl_w_steady', jumpy: 'pl_w_jumpy', above_msp: 'pl_w_msp' }
const WARN = { below_msp: 'pl_c_msp', part_irrigated: 'pl_c_irr', same_crop: 'pl_c_same', weak_price: 'pl_c_weak' }
const BADGE = { safer: ['pl_safer', 'ok', ShieldCheck], least: ['pl_least', 'warn', ShieldCheck], risky: ['pl_risky', 'warn', TrendingUp] }
const neg = (n) => (n < 0 ? 'neg' : '')
const LEFT = { not_season: 'pl_l_season', no_history: 'pl_l_none', rare_here: 'pl_l_rare', needs_water: 'pl_l_water', crop_not_covered: 'pl_l_none', wrong_record: 'pl_l_wrong' }
const SOIL = { n: 'sc_n', p: 'sc_p', k: 'sc_k', oc: 'sc_oc', s: 'sc_s', zn: 'sc_zn', fe: 'sc_fe', cu: 'sc_cu', mn: 'sc_mn', b: 'sc_b' }

// "Sow now or wait": saved simulation results, so the slider answers at once. Hidden where we have none.
function SowWeek({ crop, sow, res, t, lang }) {
  const [d, setD] = useState(null)
  const [i, setI] = useState(0)
  useEffect(() => {
    let on = true
    predict({ action: 'sowing', district: res.district.id, crop, water: res.water }).then(r => {
      if (!on || !r.available) return
      const k = r.weeks.findIndex(w => w.day >= sow.slice(5))
      setD(r); setI(k < 0 ? r.weeks.length - 1 : k)
    })
    return () => { on = false }
  }, [crop, sow, res.district.id, res.water])
  if (!d) return null
  const w = d.weeks[i], less = 100 - w.harvest_pct, most = Math.max(...d.weeks.map(x => x.water_mm))
  const day = new Date(`2026-${w.day}T12:00`).toLocaleDateString(lang, { day: 'numeric', month: 'long' })
  const text = less < 2 ? t('sw_best') : t('sw_less', { n: less })
  return (
    <div className="sw">
      <b className="sw-h">{t('sw_title')}</b>
      <input type="range" min="0" max={d.weeks.length - 1} value={i} onChange={e => setI(+e.target.value)} aria-label={t('sw_title')} aria-valuetext={`${day}: ${text}`} />
      <p><b>{day}</b>: {text}</p>
      <div className="sw-bars">
        <span>{t('pl_harvest')}</span><i><em style={{ width: `${w.harvest_pct}%` }} /></i><b>{w.harvest_pct}%</b>
        <span>{t('sw_water')}</span><i><em className="wt" style={{ width: `${w.water_mm / most * 100}%` }} /></i><b>{w.water_mm} mm</b>
      </div>
      <p className="src-line">{t('sw_note', { a: d.years[0], b: d.years[1] })} {d.sources.map((x, k) => <React.Fragment key={x.url}>{k ? ' · ' : ''}<a href={x.url} target="_blank" rel="noreferrer">{x.name}</a></React.Fragment>)}</p>
    </div>
  )
}


function CropCard({ c, i, open, onOpen, res, dom, t, lang, onCost, onGrow, demo, pane }) {
  const [edit, setEdit] = useState(false)
  const [val, setVal] = useState(String(c.cost))
  const [ai, setAi] = useState(null)
  const name = t(`cn_${c.crop}`)
  const [bk, bc, BI] = BADGE[badgeOf(res, i)] || []
  const priceNow = c.price.now_date === 'today' && c.price.now_scope === 'india' ? t('pl_now_ind', { p: rs(c.price.now), d: dayText(c.price.now_day, lang) })
    : c.price.now_date === 'today' ? (c.price.now_day === localDay() ? t('pl_now_today', { p: rs(c.price.now) }) : t('pl_now_old', { p: rs(c.price.now), d: dayText(c.price.now_day, lang) }))
    : t(c.price.now_scope === 'india' ? 'pl_now_ind' : 'pl_now_old', { p: rs(c.price.now), d: monthText(+c.price.now_date.slice(5), lang) + ' ' + c.price.now_date.slice(0, 4) })
  const speech = [profitText(t, name, c), t('pl_say2', { a: num(c.yield.low), b: num(c.yield.high) }), `${lossText(t, c.loss_in_10)}.`, t('pl_say4')].join(' ')
  const explain = async () => {
    setAi('wait')
    const facts = planFacts(name, c, res)
    const r = demo ? {} : await predict({ action: 'explain', facts, lang })
    setAi(r.available ? r.text : speech)                                 // busy, offline, or it used a number of its own: our own words
  }
  const saveCost = () => { const n = Math.round(+val); if (n > 0 && n < 1e6) { onCost(c.crop, n); setEdit(false) } }
  return (
    <motion.article layout="position" className={`card pl-crop${open ? ' open' : ''}`} style={{ '--cc': (CROP_LOOK[c.crop] || [])[1] }} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * .06 }}>
      <button className="pl-head" onClick={onOpen} aria-expanded={open} disabled={pane}>
        <span className="fs-ci big"><CropIcon crop={c.crop} size={19} /></span>
        <span className="pl-name"><b>{i + 1}. {name}</b>{bk && <span className={`pl-badge ${bc}`}><BI size={12} /> {t(bk)}</span>}</span>
        {!open && <span className="pl-mini"><b className={neg(c.likely)}>{rsRound(c.likely)}</b><small>{t('pl_likely_s')}</small></span>}
        {!pane && <ChevronDown size={18} className="pl-chev" />}
      </button>
      {open && (
        <div className="pl-body">
          <div className="pl-col">
          <div className="pl-profit"><small>{t('pl_profit')}</small><b className={neg(c.likely)}>{rsRound(c.likely)}</b><span>{t('pl_acre')}</span></div>
          <RangeBar low={c.low} likely={c.likely} high={c.high} min={dom[0]} max={dom[1]} fmt={rsRound} label={t('pl_profit')} zero />
          <div className="rb-nums"><span className={neg(c.low)}><small>{t('pl_bad')}</small>{rsRound(c.low)}</span><span className={neg(c.high)}><small>{t('pl_good')}</small>{rsRound(c.high)}</span></div>
          {res.acres !== 1 && <p className="pl-total">{t('pl_total', { n: num(res.acres) })} <b className={neg(c.likely)}>{rsRound(c.likely * res.acres)}</b> <span>({rsRound(c.low * res.acres)} {t('pl_to')} {rsRound(c.high * res.acres)})</span></p>}
          <dl className="pl-facts">
            <div><dt>{t('pl_harvest')}</dt><dd><b>{t('pl_range_q', { a: num(c.yield.low), b: num(c.yield.high) })}</b>{c.yield.weak ? <small className="pl-weak">{t('pl_h_weak')}</small> : <small>{t(`pl_sure_${c.yield.sure}`)}</small>}</dd></div>
            <div><dt>{t('pl_price')}</dt><dd><b>{t('pl_range_p', { a: rs(c.price.low), b: rs(c.price.high) })}</b><small>{priceNow}</small>{c.price.weak && <small className="pl-weak">{t('pl_weak')}</small>}</dd></div>
            <div><dt>{t('pl_cost')}</dt><dd><b>{rs(c.cost)}</b><small>{c.own ? t('pl_cost_own') : t(c.cost_from === 'state' ? 'pl_cost_state' : 'pl_cost_india')}</small></dd></div>
          </dl>
          </div><div className="pl-col">
          <ul className="pl-why">
            {c.why.filter(w => WHY[w.k]).map(w => <li key={w.k}>{w.k === 'jumpy' || (w.k === 'loss' && c.loss_in_10 >= 1) ? <TriangleAlert size={15} /> : <Check size={15} />}<span>{w.k === 'loss' ? lossText(t, c.loss_in_10) : t(WHY[w.k], { n: w.pct, p: rs(w.msp || 0) })}</span></li>)}
            {c.warn.map(w => <li key={w.k} className="warn"><TriangleAlert size={15} /><span>{t(WARN[w.k], { n: w.pct, p: rs(w.msp || 0), now: rs(w.now || 0) })}</span></li>)}
          </ul>
          {!demo && <SowWeek crop={c.crop} sow={c.sow} res={res} t={t} lang={lang} />}
          {edit ? (
            <form className="pl-edit" onSubmit={e => { e.preventDefault(); saveCost() }}>
              <label className="pl-f"><span>{t('pl_cost_q')}</span><input type="number" inputMode="numeric" min="1" max="999999" value={val} onChange={e => setVal(e.target.value)} autoFocus /></label>
              <button className="btn btn-primary btn-sm">{t('pl_use')}</button>
            </form>
          ) : null}
          {ai && <p className="pl-ai">{ai === 'wait' ? <Dots color="var(--tx2)" /> : ai}</p>}
          <div className="pl-acts">
            <button className="tool" onClick={() => setEdit(!edit)}><Pencil size={14} /> {t('pl_change')}</button>
            <button className="tool" onClick={() => say(speech, lang)}><Volume2 size={14} /> {t('listen')}</button>
            <button className="tool" onClick={explain}><MessageCircle size={14} /> {t('pl_explain')}</button>
          </div>
          <button className={`btn ${recommends(c) ? 'btn-primary' : 'btn-ghost'} pl-grow`} onClick={() => onGrow(c)}><Sprout size={17} /> {t('pl_grow')}</button>
          </div>
        </div>
      )}
    </motion.article>
  )
}

// "Before you sow": which crop is safest here, this season, in rupees per acre. Ranked by what is left in a poor year.
// embed: opened over the home page, so a talk with Anna goes on
export default function PlanPage({ embed = '', onClose }) {
  const t = useT(), lang = useContext(LangCtx)
  const farm = LS.get('farm', null)
  const [place, setPlace] = useState(() => LS.get('place', null))
  const [district, setDistrict] = useState(() => (farm?.district && !farm.demo ? farm.district : null))
  const now = new Date().getMonth() + 1
  const [month, setMonth] = useState(now)
  const [acres, setAcres] = useState(String((!farm?.demo && farm?.acres) || 1))
  const [water, setWater] = useState(farm?.water || 'irrigated')
  const [last, setLast] = useState('')
  const [soil, setSoil] = useState(false)
  const card = LS.get('soilCard', null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [later, setLater] = useState([])       // no crop in this month: the next months that do have some
  const [saved, setSaved] = useState(() => LS.get('lastPlan', null))
  const [plan, setPlan] = useState(() => (embed ? (embed === 'plan' ? saved : null) : location.hash === '#last' ? saved : null))      // { at, res, demo }; #last comes from Ask Anna
  const [open, setOpen] = useState(() => plan?.res.crops[0].crop || '')                // the open crop, so it stays open when a new cost moves it
  const [more, setMore] = useState(false)
  // On a computer the whole answer fits the window: the crops on the left, one of them in full on the right
  const pc = !useNarrow()
  const [side, setSide] = useState('')      // '' = the open crop | 'left' = crops left out | 'how' = how it is worked out
  const leave = embed ? (e) => { e.preventDefault(); onClose('anna') } : undefined
  useEffect(() => { if (!embed) document.title = `${t('pl_title')} · AnnaChakra` }, [t, embed])
  useEffect(() => { if (!place) whereAmI().then(p => p?.lat != null && setPlace(p)).catch(() => {}) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const okAcres = +acres > 0 && +acres <= 1000

  const go = async () => {
    if (!district || !okAcres) return
    setBusy(true); setErr(''); setLater([])
    const res = await makePlan({ district: district.id, month, acres: +acres, water, last_crop: last, soil_low: card?.low || [] })
    setBusy(false)
    if (res.later?.length) { setLater(res.later); return }
    if (!res.available) { setErr(res.reason === 'nothing_fits' ? 'pl_e_none' : res.reason === 'offline' ? 'pl_e_offline' : 'pl_e_busy'); return }
    const p = { at: localDay(), res }
    LS.set('lastPlan', p); setSaved(p); setPlan(p); setOpen(p.res.crops[0].crop); setMore(false)
    document.querySelector('.pv-wrap')?.scrollTo({ top: 0 })
  }
  const example = async () => {
    setErr('')
    try { const d = await (await fetch('/demo_farm.json')).json(); setPlan({ at: d.as_of, res: d.plan, demo: d }); setOpen(d.plan.crops[0].crop); setMore(false) } catch { setErr('pl_e_offline') }
  }
  const setCost = (crop, cost) => setPlan(p => {
    const next = { ...p, res: setCostAndRank(p.res, crop, cost) }
    if (!p.demo) { LS.set('lastPlan', next); setSaved(next) }
    return next
  })
  const editCost = (crop, cost) => { setCost(crop, cost); setMore(true) }
  const grow = (c) => {
    const d = plan.demo
    const f = { crop: c.crop, sown: d ? d.sown : c.sow, type: farm?.type || 'chemical', water: plan.res.water, acres: plan.res.acres,
      district: { id: plan.res.district.id, name: plan.res.district.name, state: plan.res.district.state }, ...(d ? { demo: true, asOf: d.as_of } : { planned: true }) }
    const mine = d ? undefined : lastYield(LS.get('harvests', []), c.crop, plan.res.district.id)
    const id = saveFarm({ ...f, lastYield: mine }, !!farm)
    if (d) saveForecast(id, { at: d.as_of, h: d.harvest, p: d.price, sick: d.sick })
    LS.set('mode', 'crop'); LS.set('welcomed', true)
    if (embed) onClose('farm')
    else location.href = '/?nointro'
  }

  const res = plan?.res
  const dom = res ? [Math.min(0, ...res.crops.map(c => c.low)), Math.max(...res.crops.map(c => c.high))] : null
  const shown = res ? (more || pc ? res.crops : res.crops.slice(0, 3)) : []
  const cur = res && (res.crops.find(c => c.crop === open) || res.crops[0])
  const months = [...Array(12)].map((_, i) => (now - 1 + i) % 12 + 1)
  return (
    <div className={`pv-wrap plan-page${pc ? ' pc' : ''}${plan ? ' res' : ''}`}>
      <div className="pl-bar">
      <a href="/" className="pv-brand" onClick={leave}><Logo size={30} /> <span className="wordmark">Anna<span className="wordmark-accent">Chakra</span></span></a>
      {plan ? <button className="acc-back linkless" onClick={() => setPlan(null)}><ArrowLeft size={14} /> {t('pl_again')}</button>
        : <a href="/" className="acc-back" onClick={leave}><ArrowLeft size={14} /> {t('acc_back')}</a>}
      </div>

      {!plan && (
        <motion.section className="card pl-form" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <h1>{t('pl_title')}</h1>
          <p className="muted">{t('pl_sub')}</p>
          <DistrictPick place={place} value={district} onChange={setDistrict} />
          <div className="pl-two">
            <label className="pl-f"><span>{t('pl_month')}</span>
              <select value={month} onChange={e => setMonth(+e.target.value)}>{months.map(m => <option key={m} value={m}>{monthText(m, lang)} · {t(`pl_${seasonOf(m)}`)}</option>)}</select></label>
            <label className="pl-f"><span>{t('pl_acres')}</span><input type="number" inputMode="decimal" step="any" min="0.05" max="1000" value={acres} onChange={e => setAcres(e.target.value)} aria-invalid={!okAcres} /></label>
          </div>
          <div className="pl-f"><span>{t('fs_q_water')}</span>
            <div className="fs-seg" role="radiogroup" aria-label={t('fs_q_water')}>
              {[['irrigated', <Droplets size={15} />], ['rainfed', <CloudRain size={15} />]].map(([v, icon]) => <button key={v} type="button" role="radio" aria-checked={water === v} className={water === v ? 'on' : ''} onClick={() => setWater(v)}>{icon}<span>{t(`fw_${v}`)}</span></button>)}
            </div></div>
          <details className="pl-opt" open={pc || undefined}><summary onClick={pc ? (e) => e.preventDefault() : undefined}>{t('pl_optional')}</summary>
            <label className="pl-f"><span>{t('pl_last')}</span>
              <select value={last} onChange={e => setLast(e.target.value)}><option value="">{t('pl_choose')}</option>{FORECAST_CROPS.map(c => <option key={c} value={c}>{t(`cn_${c}`)}</option>)}</select></label>
            {soil ? <SoilCard onClose={() => setSoil(false)} /> : <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSoil(true)}><FlaskRound size={15} /> {card ? t('sc_open_saved', { d: card.at }) : t('sc_btn')}</button>}
          </details>
          {later.length > 0 && <div className="pl-f" role="status"><span>{t('pl_later')}</span>
            {later.map(x => <button key={x.month} type="button" className="pl-row" onClick={() => { setMonth(x.month); setLater([]) }}><CalendarDays size={16} /><span><b>{monthText(x.month, lang)}</b><small>{x.crops.map(c => t(`cn_${c}`)).join(', ')}</small></span></button>)}
            <a className="pl-row" href="/?nointro" onClick={leave}><MessageCircle size={16} /><span><b>{t('as_title')}</b><small>{t('as_other')}</small></span></a></div>}
          {err && <p className="err" role="alert">{t(err)}</p>}
          <button className="btn btn-primary pl-go" disabled={busy || !district || !okAcres} onClick={go}>{busy ? <><Dots color="currentColor" /> {t('pl_working')}</> : <><Sprout size={17} /> {t('pl_go')}</>}</button>
          {!district && !busy && <p className="fine">{t('pl_need_d')}</p>}
          <div className="pl-rows">
          {saved && <button className="pl-row" onClick={() => { setPlan(saved); setOpen(saved.res.crops[0].crop) }}><History size={16} /><span><b>{t('pl_open_last')}</b><small>{saved.res.district.name} · {monthText(saved.res.month, lang)} · {dayText(saved.at, lang)}</small></span></button>}
          <button className="pl-row" onClick={example}><WifiOff size={16} /><span><b>{t('pl_example')}</b><small>{t('pl_example_s')}</small></span></button>
          </div>
        </motion.section>
      )}

      {plan && (
        <div className={pc ? 'pl-split' : 'pl-flow'}>
          <div className="pl-pick">
          <header className="pl-res-h">
            {plan.demo && <span className="pl-badge demo">{t('pl_demo', { d: dayMonth(plan.at, lang) })}</span>}
            <h1>{t('pl_res', { d: res.district.name })}</h1>
            <p className="muted">{monthText(res.month, lang)} · {t(`pl_${res.season}`)} · {t(`fw_${res.water}`)}{!plan.demo && <> · {dayText(plan.at, lang)}</>}</p>
            {res.crops[0].likely < 0 ? <p className="pl-none"><TriangleAlert size={17} /> {t('pl_none')}</p> : <p>{t(res.crops[0].poor < 0 ? 'pl_all_risky' : 'pl_rank')}</p>}
          </header>
          {res.nearly_equal && <p className="pl-note"><Scale size={16} /> {t('pl_equal', { a: t(`cn_${res.crops[0].crop}`), b: t(`cn_${res.crops[1].crop}`) })}</p>}
          {res.soil_low?.some(k => SOIL[k]) && <p className="pl-note"><FlaskRound size={16} /> {t('pl_soil', { x: res.soil_low.filter(k => SOIL[k]).map(k => t(SOIL[k])).join(', ') })}</p>}
          {pc && <div className="pl-list" role="tablist" aria-label={t('pl_res', { d: res.district.name })}>{shown.map((c, i) => {
            const [bk, bc, BI] = BADGE[badgeOf(res, i)] || [], on = !side && cur === c
            return (
              <button key={c.crop} role="tab" aria-selected={on} className={`card pl-item${on ? ' on' : ''}`} style={{ '--cc': (CROP_LOOK[c.crop] || [])[1] }} onClick={() => { setSide(''); setOpen(c.crop) }}>
                <span className="fs-ci"><CropIcon crop={c.crop} size={16} /></span>
                <span className="pl-name"><b>{i + 1}. {t(`cn_${c.crop}`)}</b>{bk && <span className={`pl-badge ${bc}`}><BI size={12} /> {t(bk)}</span>}</span>
                <span className="pl-mini"><b className={neg(c.likely)}>{rsRound(c.likely)}</b><small>{t('pl_likely_s')}</small></span>
              </button>
            )
          })}</div>}
          {pc && <div className="pl-links">{[['left', 'pl_left'], ['how', 'pl_how']].map(([k, l]) => <button key={k} className={`tool${side === k ? ' on' : ''}`} onClick={() => setSide(side === k ? '' : k)}>{t(l)}</button>)}</div>}
          </div>
          <div className="pl-pane">
          {pc && !side && <CropCard key={cur.crop + cur.cost} c={cur} i={res.crops.indexOf(cur)} open pane res={res} dom={dom} t={t} lang={lang} onCost={editCost} onGrow={grow} demo={!!plan.demo} />}
          {!pc && shown.map((c, i) => <CropCard key={c.crop + c.cost} c={c} i={i} open={open === c.crop} onOpen={() => setOpen(open === c.crop ? '' : c.crop)} res={res} dom={dom} t={t} lang={lang} onCost={editCost} onGrow={grow} demo={!!plan.demo} />)}
          {!pc && res.crops.length > 3 && !more && <button className="brief-more" onClick={() => setMore(true)}>{t('pl_more', { n: res.crops.length - 3 })} <ChevronDown size={14} /></button>}
          {(!pc || side === 'left') && <details className="card pl-det" open={pc || undefined}><summary>{t('pl_left')}</summary>
            <ul>{res.left_out.map(x => <li key={x.crop}><b>{t(`cn_${x.crop}`)}</b> {t(x.reason === 'needs_water' && x.irrigated_pct ? 'pl_l_water_n' : LEFT[x.reason], { n: x.irrigated_pct })}</li>)}
              <li><b>{t('pl_veg')}</b> {t('pl_l_veg')}</li></ul>
          </details>}
          {(!pc || side === 'how') && <details className="card pl-det" open={pc || undefined}><summary>{t('pl_how')}</summary>
            <ul>
              <li>{t('pl_how1', { y: res.data_to + '–' + String(res.data_to + 1).slice(2) })}</li><li>{t('pl_how2')}</li><li>{t('pl_how3')}</li><li>{t('pl_how4')}</li><li>{t('pl_how5')}</li>
            </ul>
            <p><a href="/accuracy#forecasts">{t('pl_acc')}</a></p>
            <Sources list={[...res.sources, ...res.crops.flatMap(c => c.price.sources)]} />
          </details>}
          </div>
        </div>
      )}
    </div>
  )
}
