import React, { useContext, useEffect, useState } from 'react'
import { ArrowRight, BadgeCheck, CalendarDays, ExternalLink, FlaskRound, Droplets, IndianRupee, MapPin, Phone, ShoppingBasket, Sprout, Tractor, Recycle, Leaf, Search, Store } from 'lucide-react'
import { CropArt, FieldScene, cropColor } from './CropArt.jsx'
import { RangeBar } from './ForecastParts.jsx'
import WeatherCard from './WeatherCard.jsx'
import CREDITS from '../treatCredits.json'
import { useT } from '../i18n.js'
import { player } from '../speech.js'
import { rs, rsRound, num, dayMonth, monthText } from '../forecast.js'

const ICON = { nursery: Sprout, field: Tractor, transplant: Sprout, sow: Sprout, plant: Sprout, water: Droplets, watch: Search, harvest: ShoppingBasket }
const nums = (n) => Math.round(n).toLocaleString('en-IN')

// What each step says. The same sentences are shown and spoken, and all the numbers come from the crop guide.
export function stepText(t, s, lang) {
  const space = s.row ? ` ${t('se_space', { row: s.row, gap: s.gap })}` : ''
  if (s.k === 'transplant') return t('se_transplant_d', { a: s.a, b: s.b }) + space
  if (s.k === 'sow' || s.k === 'plant') return t(`se_${s.k}_d`) + space
  if (s.k === 'water') return s.a ? t(s.a === s.b ? 'se_water_1' : 'se_water_d', { a: s.a, b: s.b }) : t('se_water_0')
  if (s.k === 'harvest') return s.from ? t(s.first ? 'se_harvest_first' : 'se_harvest_all', { m: monthText(+s.from.slice(5, 7), lang) }) : t('se_harvest_no')
  return t(`se_${s.k}_d`)
}
export const needsOf = (r) => ['seed', 'compost', 'soil', 'water', ...(r.traps ? ['trap', 'neem'] : [])]
const NEED = { seed: [Sprout], compost: [Recycle], soil: [FlaskRound], water: [Droplets, 'water_base'], trap: [Leaf, 'yellow_trap'], neem: [Leaf, 'nske'] }

const near = (what, d) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${what} near ${d ? `${d.name}, ${d.state}` : 'me'}`)}`
export const NSC = 'https://www.mystore.in/en/collection/nsc'

// One crop from seed to sale: the field grows while Anna tells the steps
function Season({ c, live, t, lang, onAsk }) {
  const r = c.r, [step, setStep] = useState(0)
  useEffect(() => { if (live && c.follow) return player.onPart(i => c.follow[i] != null && setStep(c.follow[i])) }, [live, c])
  const s = r.steps[step], tab = c.tab || 'plan'
  const tabs = [['plan', CalendarDays], ['needs', ShoppingBasket], ['buy', Store], ['money', IndianRupee]]
  const credits = needsOf(r).map(k => NEED[k][1]).filter(Boolean).map(k => CREDITS[k]).filter(Boolean)
  return (
    <div className="ac card" style={{ '--cc': cropColor(r.crop) }}>
      <div className="ac-h"><CropArt crop={r.crop} size={34} /><b className="ac-name">{r.name}</b>
        <div className="ac-tabs" role="tablist">{tabs.map(([k, I]) => <button key={k} role="tab" aria-selected={tab === k} aria-label={t(`se_tab_${k}`)} title={t(`se_tab_${k}`)} className={tab === k ? 'on' : ''} onClick={() => onAsk(k, r.crop)}><I size={16} /><span>{t(`se_tab_${k}`)}</span></button>)}</div>
      </div>
      {tab === 'plan' && <div className="ac-plan">
        <div className="ac-scene"><FieldScene crop={r.crop} step={s.k} />{s.from && <span className="ac-date"><CalendarDays size={13} /> {s.k === 'harvest' ? monthText(+s.from.slice(5, 7), lang) : dayMonth(s.from, lang)}{s.to && s.k !== 'harvest' ? ` – ${dayMonth(s.to, lang)}` : ''}</span>}</div>
        <div className="ac-side"><div className="ac-steps">{r.steps.map((x, i) => { const I = ICON[x.k]; return <button key={x.k} className={i === step ? 'on' : i < step ? 'done' : ''} onClick={() => setStep(i)} aria-label={t(`se_${x.k}`)} aria-current={i === step}><I size={17} /></button> })}</div>
        <div className="ac-say" key={step}><b>{step + 1}. {t(`se_${s.k}`)}</b><p>{stepText(t, s, lang)}</p></div>
        <a className="src-line" href={r.source.url} target="_blank" rel="noreferrer">{t('pl_src')} {r.source.name} <ExternalLink size={11} /></a></div>
      </div>}
      {tab === 'needs' && <>
        <div className="ac-needs">{needsOf(r).map((k, i) => { const [I, pic] = NEED[k]; return (
          <div key={k} className="ac-need" style={{ animationDelay: `${i * 90}ms` }}>
            {k === 'seed' ? <span className="ac-pic"><CropArt crop={r.crop} size={44} /></span> : pic ? <img src={`/treat/${pic}.jpg`} alt="" loading="lazy" /> : <span className="ac-pic"><I size={26} /></span>}
            <span><b>{t(`ne_${k}`)}</b><small>{k === 'seed' && r.plants_per_acre ? t('ne_plants', { n: nums(r.plants_per_acre * r.acres), a: num(r.acres) }).replace(/ 1 acres/, ' 1 acre') : t(`ne_${k}_d`)}</small></span>
          </div>) })}</div>
        {credits.length > 0 && <p className="src-line">{credits.map((x, i) => <React.Fragment key={x.page}>{i ? ' · ' : ''}<a href={x.page} target="_blank" rel="noreferrer">{x.artist}, {x.license}</a></React.Fragment>)}</p>}
      </>}
      {tab === 'buy' && <div className="ac-buy">{[[Store, 'shop', near('seed shop', r.district)], [BadgeCheck, 'nsc', NSC], [Sprout, 'kvk', near('Krishi Vigyan Kendra', r.district)], [FlaskRound, 'soil', near('soil testing laboratory', r.district)], [Phone, 'call', 'tel:18001801551']].map(([I, k, href], i) => (
        <a key={k} href={href} target="_blank" rel="noreferrer" style={{ animationDelay: `${i * 90}ms` }}><I size={19} /><span><b>{t(`bu_${k}`)}</b><small>{k === 'call' ? '1800-180-1551' : t(`bu_${k}_d`)}</small></span>{k === 'shop' ? <MapPin size={15} /> : <ExternalLink size={14} />}</a>))}</div>}
      {tab === 'money' && <>
        <div className="ac-money">
          <div><small>{t('mo_typ_l')}</small><b>{r.typical ? `${r.typical.low}–${r.typical.high}` : '—'}</b><span>{r.typical ? t('mo_q') : ''}</span></div>
          <div><small>{t('mo_price_l')}</small><b>{c.price ? rs(c.price) : '—'}</b><span>{c.price ? t('mo_perq') : t('mo_noprice')}</span></div>
          {r.typical && c.price && <div className="wide"><small>{t('mo_sale_l')}</small><b>{rsRound(r.typical.low * c.price)} – {rsRound(r.typical.high * c.price)}</b><span>{t('mo_less')}</span></div>}
        </div>
        <p className="src-line">{t('mo_src')} {r.typical && <a href={r.typical.url} target="_blank" rel="noreferrer">TNAU <ExternalLink size={11} /></a>}{c.price && ' · Agmarknet'}</p>
      </>}
    </div>
  )
}

// Every answer that has something to show. onPick: said for the farmer, as if they had spoken it
export default function AnnaCard({ c, live, lang, onPick, onAsk, place, onPlace }) {
  const t = useT()
  if (c.type === 'season') return <Season c={c} live={live} t={t} lang={lang} onAsk={onAsk} />
  if (c.type === 'weather') return <div className="ac card pad"><WeatherCard place={place} onPlace={onPlace} compact /></div>
  if (c.type === 'crops') return (
    <div className="ac card pad"><b className="ac-t">{t('pk_h')} · {monthText(c.month, lang)}</b>
      <div className="ac-crops">{c.crops.map((x, i) => <button key={x.crop} style={{ '--cc': cropColor(x.crop), animationDelay: `${i * 80}ms` }} onClick={() => onPick(x.name, { kind: 'grow', crop_name: x.crop })}><CropArt crop={x.crop} size={58} /><b>{x.name}</b></button>)}</div></div>)
  if (c.type === 'rank') {
    const lo = Math.min(0, ...c.crops.map(x => x.low)), hi = Math.max(...c.crops.map(x => x.high))
    return (
      <div className="ac card pad">{c.crops.map((x, i) => (
        <button key={x.crop} className={`ac-rank${i ? '' : ' top'}`} style={{ '--cc': cropColor(x.crop), animationDelay: `${i * 120}ms` }} onClick={() => onPick(t(`cn_${x.crop}`), { kind: 'grow', crop_name: x.crop })}>
          <CropArt crop={x.crop} size={i ? 38 : 50} />
          <span><b>{i + 1}. {t(`cn_${x.crop}`)}</b><RangeBar low={x.low} likely={x.likely} high={x.high} min={lo} max={hi} fmt={rsRound} label={t('pl_profit')} zero /><small><i className={x.low < 0 ? 'neg' : ''}>{rsRound(x.low)}</i><i>{rsRound(x.high)}</i></small></span>
          <em className={x.likely < 0 ? 'neg' : ''}>{rsRound(x.likely)}<small>{t('pl_likely_s')}</small></em>
        </button>))}</div>)
  }
  if (c.type === 'range') return (
    <div className="ac card pad ac-range" style={{ '--cc': cropColor(c.crop) }}><CropArt crop={c.crop} size={74} />
      <span><small>{t(`cn_${c.crop}`)} · {t(c.what === 'price' ? 'pl_price' : 'pl_harvest')}</small><b>{c.fmt(c.likely)}</b><i>{t(c.what === 'price' ? 'mo_perq' : 'mo_q')}</i>
        <RangeBar low={c.low} likely={c.likely} high={c.high} min={c.low * .7} max={c.high * 1.15} fmt={c.fmt} label={t('pl_harvest')} /><small className="ends"><i>{c.fmt(c.low)}</i><i>{c.fmt(c.high)}</i></small></span>
      <button className="btn btn-ghost btn-sm" onClick={() => onAsk('plan', c.crop)}>{t('se_show_q')} <ArrowRight size={15} /></button></div>)
  return null
}
