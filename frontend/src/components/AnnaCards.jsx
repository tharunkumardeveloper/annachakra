import React, { useContext, useEffect, useState } from 'react'
import { ArrowRight, BadgeCheck, CalendarDays, ExternalLink, FlaskRound, Droplets, IndianRupee, MapPin, Phone, ShoppingBasket, Sprout, Tractor, Recycle, Leaf, Search, Store, Camera, Clock3, Layers, Check, Pencil , ChevronRight } from 'lucide-react'
import { cropColor } from './CropArt.jsx'
import { CropPhoto, Credits, photoOf, stockPhoto, slug } from './CropPhoto.jsx'
import FieldPhoto, { stepPhoto } from './FieldPhoto.jsx'
import { stageOf } from './FarmBrief.jsx'
import { LS } from '../useStore.js'
import { RangeBar } from './ForecastParts.jsx'
import WeatherCard from './WeatherCard.jsx'
import CREDITS from '../treatCredits.json'
import { useT, makeT } from '../i18n.js'
import { player } from '../speech.js'
import { rs, rsRound, num, dayMonth, monthText } from '../forecast.js'

const ICON = { nursery: Sprout, field: Tractor, transplant: Sprout, sow: Sprout, plant: Sprout, water: Droplets, watch: Search, harvest: ShoppingBasket, h_wait: Droplets, h_ripe: Search, h_pick: ShoppingBasket, h_after: Store }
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
// One step in two or three small ones, each with its own picture. Numbers only from the crop guide.
const FRESH = ['tomato', 'brinjal', 'chilli', 'okra', 'cucumber', 'bottle gourd', 'watermelon', 'cowpea', 'cluster bean', 'coriander', 'cabbage', 'cauliflower', 'grape']
const GRAIN = ['rice', 'wheat', 'maize', 'gram', 'green gram', 'black gram', 'tur', 'soybean', 'mustard', 'groundnut', 'sesame', 'sunflower', 'pearl millet', 'sorghum', 'finger millet', 'coriander seed']
// How the farmer sees that it is ready: by the kind of crop
const SIGN = { tomato: 'colour', chilli: 'colour', cotton: 'boll', watermelon: 'melon', banana: 'banana', potato: 'root', onion: 'root', turmeric: 'root', groundnut: 'root' }
const signOf = (c) => SIGN[c] || (GRAIN.includes(c) ? 'grain' : FRESH.includes(c) ? (c === 'grape' ? 'colour' : 'tender') : 'leaf')
// The harvest as its own few steps, from the day they really sowed
export function harvestSteps(r, today) {
  const h = r.steps.find(s => s.k === 'harvest') || {}, w = r.steps.find(s => s.k === 'water') || {}
  const left = h.from ? Math.round((Date.parse(h.from) - Date.parse(today)) / 864e5) : null
  return { left, month: h.from ? +h.from.slice(5, 7) : 0, steps: [...(left > 7 ? [{ k: 'h_wait', left, wa: w.a, wb: w.b }] : []), { k: 'h_ripe' }, { k: 'h_pick', ...(h.from && left > 0 ? { from: h.from } : {}) }, { k: 'h_after' }] }
}
const treatPic = (id) => ({ id, src: `/treat/${id}.jpg`, small: `/treat/${id}.jpg`, ...CREDITS[id] })
export function subsOf(t, r, s, lang) {
  const ph = (k) => photoOf(r.crop, k), st = stockPhoto, cut = (x) => x.split(/(?<=[.।!?])\s+/).filter(Boolean), rice = r.crop === 'rice'
  const space = s.row ? { text: t('se_space', { row: s.row, gap: s.gap }), pic: ph('field'), space: true } : null
  const own = s.k.startsWith('h_') ? [] : cut(stepText(t, { ...s, row: 0 }, lang)), fresh = FRESH.includes(r.crop) || r.crop === 'banana', line = (k, pic) => ({ text: t(k), pic })
  const list = {
    h_wait: () => [{ text: stepText(t, { k: 'water', a: s.wa, b: s.wb }, lang), pic: treatPic('water_base') }, { text: cut(t('se_watch_d'))[0], pic: st('pest-worm') }, line('hv_w', ph('field'))],
    h_ripe: () => [line(`hs_${signOf(r.crop)}`, ph('crop')), line('hv_try', ph('field'))],
    h_pick: () => (fresh ? [line('sb_hf', ph('harvest')), line('hv_gentle', ph('crop'))] : [line('hv_stop', treatPic('water_base')), line('hv_dry', ph('harvest'))]),
    h_after: () => [line('hv_sort', ph('harvest')), fresh ? line('hv_grade', ph('crop')) : GRAIN.includes(r.crop) && line('sb_hg', ph('crop')), line('hv_price', ph('field'))],
    nursery: () => [{ text: own[0], pic: ph('young') }, { text: t('sb_n1'), pic: ph('seed') }, { text: t('sb_n2'), pic: treatPic('water_base') }],
    field: () => [{ text: t('sb_f1'), pic: st('plough') }, { text: own[0], pic: st('compost') }, { text: own[1], pic: st('soiltest') }],
    transplant: () => [{ text: t('sb_t1'), pic: treatPic('water_base') }, { text: own.join(' '), pic: ph('young') }, space],
    sow: () => [{ text: own[1] || own[0], pic: ph('seed') }, { text: own[1] ? own[0] : '', pic: st('plough') }, space || { text: t('sb_s1'), pic: ph('young') }],
    plant: () => [{ text: own.join(' '), pic: ph('seed') }, space, { text: t('sb_p1'), pic: ph('young') }],
    water: () => [{ text: own.join(' '), pic: treatPic('water_base') }, !rice && { text: t('sb_w1'), pic: ph('young') }, !rice && { text: t('sb_w2'), pic: ph('field') }],
    watch: () => [{ text: own[0], pic: st('pest-worm') }, { text: own.slice(1).join(' '), pic: st('pest-whitefly') }, { text: t('sb_wa1'), pic: ph('field') }],
    harvest: () => [{ text: own.join(' '), pic: ph('harvest') }, FRESH.includes(r.crop) ? { text: t('sb_hf'), pic: ph('crop') } : GRAIN.includes(r.crop) && { text: t('sb_hg'), pic: ph('crop') }],
  }[s.k]
  return list().filter(x => x && x.text)
}
export const needsOf = (r) => ['seed', 'compost', 'soil', 'water', ...(r.traps ? ['trap', 'neem'] : [])]
const NEED = { seed: [Sprout], compost: [Recycle], soil: [FlaskRound], water: [Droplets, 'water_base'], trap: [Leaf, 'yellow_trap'], neem: [Leaf, 'nske'] }

const NEED_PHOTO = { compost: 'compost', soil: 'soiltest' }
const near = (what, at) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${what} near ${at || 'me'}`)}`
export const NSC = 'https://www.mystore.in/en/collection/nsc'

// The real places near the farmer on a map inside the card, one kind at a time. The links stay when the map cannot load
const PLACES = { shop: [Store, 'fertilizer and seed shops'], kvk: [Sprout, 'Krishi Vigyan Kendra'], soil: [FlaskRound, 'soil testing laboratory'] }
function Buy({ t, lang, district, place }) {
  const [k, setK] = useState('shop'), [online, setOnline] = useState(navigator.onLine !== false)
  useEffect(() => { const f = () => setOnline(navigator.onLine !== false); addEventListener('online', f); addEventListener('offline', f); return () => { removeEventListener('online', f); removeEventListener('offline', f) } }, [])
  // The town they said (Chennai) beats the nearest district of our records (Thiruvallur)
  const said = place?.said && place.name && (!district || LS.get('land', null)?.district?.id === district.id) ? [place.name.split(',')[0], district?.state].filter(Boolean).join(', ') : ''
  const at = said || (district ? `${district.name}, ${district.state}` : place?.name || (place?.lat != null ? `${place.lat},${place.lon}` : '')), what = PLACES[k][1]
  return (
    <div className="ac-buy">
      {at && online && <iframe key={k} className="ac-map" title={t(`bu_${k}`)} loading="lazy" referrerPolicy="no-referrer" src={`https://www.google.com/maps?q=${encodeURIComponent(`${what} near ${at}`)}&hl=${lang}&output=embed`} />}
      <div className="ac-near">{Object.entries(PLACES).map(([x, [I]]) => <button key={x} type="button" className={x === k ? 'on' : ''} aria-pressed={x === k} onClick={() => setK(x)}><I size={16} /><span>{t(`bu_${x}`)}</span></button>)}</div>
      {[[MapPin, k, near(what, at)], [BadgeCheck, 'nsc', NSC], [Phone, 'call', 'tel:18001801551']].map(([I, x, href], i) => (
        <a key={i} href={href} target="_blank" rel="noreferrer"><I size={18} /><span><b>{t(`bu_${x}`)}</b><small>{i === 2 ? '1800-180-1551' : t(i ? 'bu_nsc_d' : 'bu_shop_d')}</small></span><ExternalLink size={14} /></a>))}
    </div>)
}

// One crop from seed to sale: the field grows while Anna tells the steps
function Season({ c, live, t, lang, onAsk, onSay, onPick, place }) {
  const r = c.r, [step, setStep] = useState(c.step || 0), [sub, setSub] = useState(0), tapped = React.useRef(false)
  useEffect(() => { if (live && c.follow) return player.onPart(i => { if (c.all && !tapped.current) { if (c.follow[i] != null) { setSub(0); setStep(c.follow[i]) } } else if (i < 3) setSub(i) }) }, [live, c])
  // A step they tap is told at once, and only that one: it cuts off the long reading
  const go = (i) => { tapped.current = true; r.at = i; setStep(i); setSub(0); onSay?.(subsOf(t, r, r.steps[i], lang).map((x, j) => (j ? x.text : `${t(`se_${r.steps[i].k}`)}. ${x.text}`)), lang) }
  const goSub = (i) => { tapped.current = true; setSub(i); onSay?.(subs[i].text, lang) }
  const s = r.steps[step], tab = c.tab || 'plan', subs = subsOf(t, r, s, lang), sb = Math.min(sub, subs.length - 1)
  const tabs = [['plan', CalendarDays], ['needs', ShoppingBasket], ['buy', Store], ['money', IndianRupee]]
  const mine = tab === 'plan' ? subs.map(x => x.pic) : tab === 'needs' ? [photoOf(r.crop, 'seed'), stockPhoto('compost'), stockPhoto('soiltest')] : []
  const credits = needsOf(r).map(k => NEED[k][1]).filter(Boolean).map(k => CREDITS[k]).filter(Boolean)
  return (
    <div className="ac card" style={{ '--cc': cropColor(r.crop) }}>
      <div className="ac-h"><CropPhoto crop={r.crop} small className="ac-face" /><b className="ac-name">{r.name}</b>
        <div className="ac-tabs" role="tablist">{tabs.map(([k, I]) => <button key={k} role="tab" aria-selected={tab === k} aria-label={t(`se_tab_${k}`)} title={t(`se_tab_${k}`)} className={tab === k ? 'on' : ''} onClick={() => onAsk(k, r.crop)}><I size={16} /><span>{t(`se_tab_${k}`)}</span></button>)}</div>
      </div>
      {tab === 'plan' && <div className="ac-plan">
        <div className="ac-scene"><FieldPhoto crop={r.crop} photo={subs[sb].pic} sub={sb} spaced={!!subs[sb].space} step={s} steps={r.steps} dayWord={t('cp_day1', { a: '' }).replace(/\s+/g, ' ').trim().split(' ').pop()} />{s.from && <span className="ac-date"><CalendarDays size={13} /> {/harvest|h_pick/.test(s.k) ? monthText(+s.from.slice(5, 7), lang) : dayMonth(s.from, lang)}{s.to && s.k !== 'harvest' ? ` – ${dayMonth(s.to, lang)}` : ''}</span>}</div>
        <div className="ac-side"><div className="ac-steps">{r.steps.map((x, i) => { const I = ICON[x.k]; return <button key={x.k} className={i === step ? 'on' : i < step ? 'done' : ''} onClick={() => go(i)} aria-label={t(`se_${x.k}`)} aria-current={i === step}><I size={17} /></button> })}</div>
        <div className="ac-say" key={step}><b>{step + 1}/{r.steps.length}. {t(`se_${s.k}`)}</b>{live && step < r.steps.length - 1 && <button type="button" className="ac-next" onClick={() => onPick(t('st_next'), { kind: 'next' })}>{t('st_next')} <ChevronRight size={16} /></button>}</div>
        <div className="ac-subs">{subs.map((x, i) => <button key={`${step}${i}`} className={i === sb ? 'on' : i < sb ? 'done' : ''} onClick={() => goSub(i)} aria-current={i === sb}>{x.pic && <img src={x.pic.small} alt="" loading="lazy" />}<span>{x.text}</span></button>)}</div>
        <a className="src-line" href={r.source.url} target="_blank" rel="noreferrer">{t('pl_src')} {r.source.name} <ExternalLink size={11} /></a></div>
      </div>}
      {tab === 'needs' && <>
        <div className="ac-needs">{needsOf(r).map((k, i) => { const [I, pic] = NEED[k]; return (
          <div key={k} className="ac-need" style={{ animationDelay: `${i * 90}ms` }}>
            {k === 'seed' ? <CropPhoto crop={r.crop} kind="seed" /> : pic ? <img src={`/treat/${pic}.jpg`} alt="" loading="lazy" /> : NEED_PHOTO[k] && stockPhoto(NEED_PHOTO[k]) ? <img src={stockPhoto(NEED_PHOTO[k]).src} alt="" loading="lazy" /> : <span className="ac-pic"><I size={26} /></span>}
            <span><b>{t(`ne_${k}`)}</b><small>{k === 'seed' && r.plants_per_acre ? t('ne_plants', { n: nums(r.plants_per_acre * r.acres), a: num(r.acres) }).replace(/ 1 acres/, ' 1 acre') : t(`ne_${k}_d`)}</small></span>
          </div>) })}</div>
        {credits.length > 0 && <p className="src-line">{credits.map((x, i) => <React.Fragment key={x.page}>{i ? ' · ' : ''}<a href={x.page} target="_blank" rel="noreferrer">{x.artist}, {x.license}</a></React.Fragment>)}</p>}
      </>}
      {mine.length > 0 && <Credits photos={mine} />}
      {tab === 'buy' && <Buy t={t} lang={lang} district={r.district} place={place} />}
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

// Crops side by side, four at a time. The first is the one she advises. Tap one and she tells how to grow it
function Compare({ c, t, lang, onPick }) {
  const [page, setPage] = useState(0), list = c.crops.slice(page * 4, page * 4 + 4)
  return (
    <div className="ac card pad">
      <div className="cmp">{list.map((x, i) => (
        <button key={x.crop} className={`cmp-1${!page && !i && x.likely >= 0 ? ' top' : ''}`} style={{ animationDelay: `${i * 90}ms` }} onClick={() => onPick(x.name, { kind: 'grow', crop_name: x.crop })}>
          <span className="cmp-pic"><CropPhoto crop={x.crop} alt={x.name} />{x.month && x.month !== c.month ? <em><CalendarDays size={12} /> {t('cp_from', { m: monthText(x.month, lang) })}</em> : null}</span>
          <b>{x.name}</b>
          <ul>
            {x.unsure && <li className="dim"><Search size={13} /> {t('la_skip')}</li>}
            {x.fit && <li className="yes"><Check size={13} /> {t('cp_fit')}</li>}
            {x.days && <li><Clock3 size={13} /> {x.days[0] === x.days[1] ? t('cp_day1', { a: x.days[0] }) : t('cp_days', { a: x.days[0], b: x.days[1] })}</li>}
            {x.water && <li><Droplets size={13} /> {t('cp_water', { b: x.water[0] === x.water[1] ? x.water[1] : `${x.water[0]}–${x.water[1]}` })}</li>}
            {x.likely != null ? <li className={x.likely < 0 ? 'neg' : 'gain'}><IndianRupee size={13} /> {rsRound(x.low)} – {rsRound(x.high)}</li>
              : x.typical ? <li><Layers size={13} /> {t('cp_yield', { a: x.typical[0], b: x.typical[1] })}</li> : <li className="dim"><IndianRupee size={13} /> {t('cp_ns')}</li>}
          </ul>
        </button>))}</div>
      {c.crops.length > 4 && <button className="btn btn-ghost btn-sm cmp-more" onClick={() => setPage(page ? 0 : 1)}>{t('cp_more')} <ArrowRight size={15} /></button>}
      <p className="src-line">{t('cp_src')}</p>
      <Credits photos={list.map(x => photoOf(x.crop))} />
    </div>)
}

// One question answered by touching a photograph: the soil, the insect, the crop on the farm
function Pick({ c, t, onPick }) {
  const src = (x) => (c.kind === 'crop' ? photoOf(x.id) : stockPhoto(`${c.kind}-${slug(x.id)}`)), shown = c.items.map(src)
  return (
    <div className="ac card pad"><div className={`pk pk-${c.kind}`}>{c.items.map((x, i) => (
      <button key={x.id} style={{ animationDelay: `${i * 50}ms` }} onClick={() => onPick(x.name, x.means)}>{shown[i] ? <img src={c.kind === 'crop' ? shown[i].small : shown[i].src} alt="" loading="lazy" /> : <span className="ac-pic"><Leaf size={24} /></span>}<b>{x.name}</b></button>))}</div>
      {c.kind !== 'crop' && <Credits photos={shown} />}</div>)
}

// What helps against an insect, best first, with the dose from the government list, and where to get it
function Pest({ c, t, onPick }) {
  const p = stockPhoto(`pest-${c.pest}`), by = c.items.map(x => CREDITS[x.id] && { ...CREDITS[x.id] })
  return (
    <div className="ac card pad"><b className="ac-t pest-t">{p && <img src={p.small} alt="" />}{t('pe_h', { pest: t(`pe_${c.pest}`) })}</b>
      <div className="pest">{c.items.slice(0, 4).map((x, i) => (
        <div key={x.id} style={{ animationDelay: `${i * 90}ms` }}>{x.photo ? <img src={x.photo} alt="" loading="lazy" /> : <span className="ac-pic"><Leaf size={24} /></span>}<span><b>{i + 1}. {x.name}</b><em>{x.dose}</em><small>{x.use}</small></span></div>))}</div>
      <div className="pest-go"><a className="btn btn-primary btn-sm" href={near('pesticide fertilizer shop', c.district)} target="_blank" rel="noreferrer"><Store size={16} /> {t('pe_shop')}</a>
        <button className="btn btn-ghost btn-sm" onClick={() => onPick(t('pe_cam'), { kind: 'open', screen: 'camera' })}><Camera size={16} /> {t('pe_cam')}</button></div>
      <p className="src-line"><a href={c.items[0]?.source_url} target="_blank" rel="noreferrer">{[...new Set(c.items.map(x => x.source))].join(' · ')} <ExternalLink size={11} /></a></p>
      <Credits photos={[p, ...by]} />
    </div>)
}

// My farm inside the talk: the crop, its day and what to look at now
const STAGE_PHOTO = { seed: 'young', veg: 'young', flower: 'field', fruit: 'field', harvest: 'harvest' }
function Farm({ t, onShow }) {
  const farm = LS.get('farm', null)
  if (!farm) return null
  const st = farm.planned ? null : stageOf(farm.crop, farm.sown), kind = st ? STAGE_PHOTO[st.id] : 'crop'
  return (
    <div className="ac card farm-c"><div className="farm-pic"><CropPhoto crop={farm.crop} kind={kind} /><span><b>{t(`cn_${farm.crop}`)}</b>{st && <small>{t('day_n', { n: st.day })} · {t(`stg_${st.id}`)}</small>}</span></div>
      <div className="farm-in">
        {st && <div className="farm-bar"><i style={{ width: `${Math.max(3, st.pct)}%` }} /></div>}
        {st?.next && <p>{t('fs_next', { stage: t(`stg_${st.next.id}`), n: st.next.inDays })}</p>}
        {st?.watch && <p><b>{t('watch_l')}</b> {t(st.watch)}</p>}
        <p className="farm-tags">{[farm.acres && farm.acres !== 1 && `${num(farm.acres)} ac`, farm.water && t(`fw_${farm.water}`), farm.type && t(`ft_${farm.type}`), farm.district?.name].filter(Boolean).map(x => <span key={x}>{x}</span>)}</p>
        <button className="btn btn-primary btn-sm" onClick={() => onShow?.('farm')}><Pencil size={15} /> {t('fa_open')}</button>
      </div><Credits photos={[photoOf(farm.crop, kind)]} /></div>)
}

// Every answer that has something to show. onPick: said for the farmer, as if they had spoken it
export default function AnnaCard({ c, live, lang, onPick, onAsk, place, onPlace, onShow, onSay, said }) {
  const app = useT(), t = said ? makeT(said) : app      // a card keeps the language of the words beside it
  if (c.type === 'compare') return <Compare c={c} t={t} lang={lang} onPick={onPick} />
  if (c.type === 'pick') return <Pick c={c} t={t} onPick={onPick} />
  if (c.type === 'pest') return <Pest c={c} t={t} onPick={onPick} />
  if (c.type === 'farm') return <Farm t={t} onShow={onShow} onPick={onPick} />
  if (c.type === 'season') return <Season c={c} live={live} t={t} lang={lang} onAsk={onAsk} onSay={onSay} onPick={onPick} place={place} />
  if (c.type === 'weather') return <div className="ac card pad"><WeatherCard place={place} onPlace={onPlace} compact /></div>
  if (c.type === 'range') return (
    <div className="ac card pad ac-range" style={{ '--cc': cropColor(c.crop) }}><CropPhoto crop={c.crop} className="ac-big" />
      <span><small>{t(`cn_${c.crop}`)} · {t(c.what === 'price' ? 'pl_price' : 'pl_harvest')}</small><b>{c.fmt(c.likely)}</b><i>{t(c.what === 'price' ? 'mo_perq' : 'mo_q')}</i>
        <RangeBar low={c.low} likely={c.likely} high={c.high} min={c.low * .7} max={c.high * 1.15} fmt={c.fmt} label={t('pl_harvest')} /><small className="ends"><i>{c.fmt(c.low)}</i><i>{c.fmt(c.high)}</i></small></span>
      <button className="btn btn-ghost btn-sm" onClick={() => onAsk('plan', c.crop)}>{t('se_show_q')} <ArrowRight size={15} /></button></div>)
  return null
}
