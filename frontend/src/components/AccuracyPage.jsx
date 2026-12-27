import React, { useEffect, useState } from 'react'
import { ShieldCheck, Check, X, Minus, ExternalLink, ArrowLeft, TriangleAlert } from 'lucide-react'
import Logo from './Logo.jsx'
import Dots from './Dots.jsx'
import { useT } from '../i18n.js'

const pct = (a, n) => (n ? Math.round(a / n * 100) : 0)

function Meter({ v, label }) {
  return (
    <span className="acc-meter" title={`${label}: ${v}%`}>
      <span className="acc-meter-track"><span className="acc-meter-fill" style={{ width: `${v}%` }} /></span>
      <b>{v}%</b>
    </span>
  )
}

const Mark = ({ ok, t }) => ok == null
  ? <span className="acc-res none"><Minus size={12} /> {t('acc_noans')}</span>
  : ok ? <span className="acc-res ok"><Check size={12} /> {t('acc_right')}</span> : <span className="acc-res bad"><X size={12} /> {t('acc_wrong')}</span>

// Public accuracy page: the scanner's real results on field photos it had never seen, every answer listed
// Second test: our own set of Indian crops (rice, banana, mango, papaya, chilli…) from Wikimedia Commons,
// because the PlantDoc set has none of them. Every photo links to its source and licence.
function IndianSet({ d, t }) {
  const [all, setAll] = useState(false)
  const g = d.gemini_all_photos, c = d.healthy_confusion
  const items = all ? d.items : d.items.slice(0, 10)
  return (
    <div className="card acc-card acc-india">
      <h2>{t('acc_in_h')}</h2>
      <p className="muted">{t('acc_in_intro', { n: d.photos, c: d.per_crop.length, date: d.date })}</p>
      <div className="acc-tiles in">
        <div className="acc-tile"><b>{Math.round(g['healthy_vs_sick_%'])}%</b><span>{t('acc_hs')}</span></div>
        <div className="acc-tile"><b>{Math.round(g['crop_%'])}%</b><span>{t('acc_crop_ok')}</span></div>
        <div className="acc-tile"><b>{Math.round(g['diagnosis_%'])}%</b><span>{t('acc_dx')}</span></div>
        <div className="acc-tile"><b>{c.sick_as_healthy}</b><span>{t('acc_in_missed')}</span></div>
      </div>
      <table className="acc-table">
        <thead><tr><th>{t('acc_crop')}</th><th>{t('acc_photos')}</th><th>{t('acc_crop_ok')}</th><th>{t('acc_dx_short')}</th></tr></thead>
        <tbody>
          {d.per_crop.map(r => (
            <tr key={r.crop}>
              <td style={{ textTransform: 'capitalize' }}>{r.crop}</td><td>{r.n}</td>
              <td><Meter v={pct(r.crop_ok, r.n)} label={`${r.crop}, ${t('acc_crop_ok')}`} /></td>
              <td><Meter v={pct(r.dx, r.n)} label={`${r.crop}, ${t('acc_dx_short')}`} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="acc-table acc-items" style={{ marginTop: 14 }}>
        <thead><tr><th>{t('acc_truth')}</th><th>{t('acc_gem_said')}</th><th>{t('acc_groq_said')}</th><th>{t('acc_result')}</th></tr></thead>
        <tbody>
          {items.map(r => (
            <tr key={r.file}><td>{r.page ? <a href={r.page} target="_blank" rel="noreferrer">{r.truth.replace('|', ' · ').replace(/_/g, ' ')}</a> : r.truth}</td>
              <td>{r.gemini || '—'}</td><td>{r.groq || '—'}</td><td><Mark ok={r.right} t={t} /></td></tr>
          ))}
        </tbody>
      </table>
      {!all && d.items.length > 10 && <button className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={() => setAll(true)}>{t('acc_show_all', { n: d.items.length })}</button>}
      <p className="src-line">{t('acc_in_src')}</p>
    </div>
  )
}

// Third test: Harvest Grade on fruit photos that the FruitNet authors sorted into good, bad and mixed quality.
// Grade A or B counts as fit to sell, C or R as not.
const QL = { good: 'acc_gr_good', bad: 'acc_gr_bad', mixed: 'acc_gr_mixed' }
function GradeSet({ d, t }) {
  const [all, setAll] = useState(false)
  const s = d.summary
  const sellOk = r => r.quality === 'mixed' || !r.grade ? null : (['A', 'B'].includes(r.grade) === (r.quality === 'good'))
  const rank = r => (sellOk(r) === false ? 0 : r.quality === 'mixed' ? 2 : 1)
  const sorted = [...d.items].sort((x, y) => rank(x) - rank(y))
  const items = all ? sorted : sorted.slice(0, 10)
  return (
    <div className="card acc-card acc-grade">
      <h2>{t('acc_gr_h')}</h2>
      <p className="muted">{t('acc_gr_intro', { n: s.n, date: d.date })}</p>
      <div className="acc-tiles in">
        <div className="acc-tile"><b>{s.quality_pct}%</b><span>{t('acc_gr_q')}</span></div>
        <div className="acc-tile"><b>{s.fruit_pct}%</b><span>{t('acc_gr_fruit')}</span></div>
        <div className="acc-tile"><b>{s.bad_graded_a}/{s.n_bad}</b><span>{t('acc_gr_bad_a')}</span></div>
        <div className="acc-tile"><b>{s.lots_right}/{s.lots_n}</b><span>{t('acc_gr_lots')}</span></div>
      </div>
      <table className="acc-table acc-gtab">
        <caption>{t('acc_gr_grid')}</caption>
        <thead><tr><th>{t('acc_gr_label')}</th>{['A', 'B', 'C', 'R'].map(g => <th key={g}>{g}</th>)}</tr></thead>
        <tbody>
          {['good', 'bad', 'mixed'].map(q => (
            <tr key={q}><td>{t(QL[q])}</td>{['A', 'B', 'C', 'R'].map(g => <td key={g} className={d.grid[q][g] ? '' : 'zero'}>{d.grid[q][g]}</td>)}</tr>
          ))}
        </tbody>
      </table>
      <table className="acc-table" style={{ marginTop: 14 }}>
        <thead><tr><th>{t('acc_gr_fruit_col')}</th><th>{t('acc_photos')}</th><th>{t('acc_gr_q')}</th></tr></thead>
        <tbody>
          {Object.entries(d.per_fruit).sort().map(([f, r]) => (
            <tr key={f}><td style={{ textTransform: 'capitalize' }}>{f}</td><td>{r.n}</td><td><Meter v={pct(r.right, r.n)} label={`${f}, ${t('acc_gr_q')}`} /></td></tr>
          ))}
        </tbody>
      </table>
      <table className="acc-table acc-items" style={{ marginTop: 14 }}>
        <thead><tr><th>{t('acc_gr_label')}</th><th>{t('acc_gr_said')}</th><th>{t('acc_gr_grade')}</th><th>{t('acc_result')}</th></tr></thead>
        <tbody>
          {items.map(r => (
            <tr key={r.file}><td style={{ textTransform: 'capitalize' }}>{r.fruit} · {t(QL[r.quality])}</td><td>{r.item || '—'}</td><td>{r.grade || '—'}</td>
              <td>{r.quality === 'mixed' ? <span className="acc-res none"><Minus size={12} /> {t('acc_gr_mixed')}</span> : <Mark ok={sellOk(r)} t={t} />}</td></tr>
          ))}
        </tbody>
      </table>
      {!all && d.items.length > 10 && <button className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={() => setAll(true)}>{t('acc_show_all', { n: d.items.length })}</button>}
      <p className="src-line">{t('acc_gr_src', { k: s.two_models, n: s.n })} <a href={d.source.url} target="_blank" rel="noreferrer">FruitNet <ExternalLink size={11} /></a></p>
    </div>
  )
}

// Harvest and price forecasts, from prediction_accuracy.json (written by ml/evaluate.py). The losing models are shown too.
function Forecasts({ t }) {
  const [d, setD] = useState(null)
  const [all, setAll] = useState(false)
  useEffect(() => { fetch('/prediction_accuracy.json').then(r => r.json()).then(setD).catch(() => {}) }, [])
  useEffect(() => { if (d && location.hash === '#forecasts') document.getElementById('forecasts')?.scrollIntoView() }, [d])
  if (!d) return null
  const n = d.n_yield_tests.toLocaleString('en-IN')
  const mean = (k) => Math.round(d.yields.reduce((a, r) => a + r[k] * r.n_test, 0) / d.n_yield_tests)
  const rows = all ? d.yields : d.yields.filter((r, i) => i < 8 || r.coverage < 75)      // the weak ones are never behind the button
  const inside = (v) => <span className={v < d.range_target - 10 ? 'pa-low' : ''}>{Math.round(v)}%</span>
  const won = d.yield_models_shipped + d.price_models_shipped
  return (
    <div className="card acc-card" id="forecasts">
      <h2>{t('pa_h')}</h2>
      <p className="muted">{t('pa_intro', { a: d.test_years[0], b: d.test_years[1], n })}</p>
      <div className="acc-tiles in">
        <div className="acc-tile"><b>{d.yields.length}</b><span>{t('pa_t1')}</span></div>
        <div className="acc-tile"><b>{d.yield_models_shipped}</b><span>{t('pa_t2')}</span></div>
        <div className="acc-tile"><b>{mean('mae_pct')}%</b><span>{t('pa_t4')}</span></div>
        <div className="acc-tile"><b>{mean('coverage')}%</b><span>{t('pa_t3', { n: d.range_target })}</span></div>
      </div>
      {won === 0 && <p className="pa-warn"><TriangleAlert size={16} /> <span>{t('pa_bad', { n: d.must_beat_pct })}</span></p>}
      <table className="acc-table pa-tab">
        <thead><tr><th>{t('pa_crop')}</th><th>{t('pa_n')}</th><th>{t('pa_best')}</th><th>{t('pa_model')}</th><th>{t('pa_uses')}</th><th>{t('pa_in')}</th></tr></thead>
        <tbody>{rows.map(r => (
          <tr key={r.crop + r.season}><td><b>{t(`cn_${r.crop}`)}</b> · {t(`pl_${r.season}`)}</td><td data-l={t('pa_n')}>{r.districts}, {r.n_test.toLocaleString('en-IN')}</td>
            <td data-l={t('pa_best')}>{r.best_baseline_mae.toFixed(2)}</td><td data-l={t('pa_model')}>{r.model_mae == null ? t('pa_none') : r.model_mae.toFixed(2)}</td>
            <td data-l={t('pa_uses')}><span>{r.ships ? t('pa_model') : t(`pa_${r.shipped_baseline}`)}: <span className="pa-uses">{r.mae.toFixed(2)}</span> ({Math.round(r.mae_pct)}%)</span></td><td data-l={t('pa_in')}>{inside(r.coverage)}</td></tr>
        ))}</tbody>
      </table>
      {!all && <button className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={() => setAll(true)}>{t('pa_all', { n: d.yields.length })}</button>}
      <p className="src-line">{t('pa_err')}. {t('pa_low', { n: d.range_target })}</p>
      <p className="src-line">{t('pa_data', { y: `${d.data_to}–${String(d.data_to + 1).slice(2)}` })}</p>

      <h2 style={{ marginTop: 18 }}>{t('pa_price_h')}</h2>
      <p className="muted">{t('pa_price', { n: d.n_price_tests.toLocaleString('en-IN') })}</p>
      <table className="acc-table pa-tab" style={{ marginTop: 10 }}>
        <thead><tr><th>{t('pa_crop')}</th><th>{t('pa_price_err')}</th><th>{t('pa_simple')} (₹)</th><th>{t('pa_model')} (₹)</th><th>{t('pa_in')}</th></tr></thead>
        <tbody>{d.prices.map(r => (
          <tr key={r.crop}><td><b>{t(`cn_${r.crop}`)}</b></td><td data-l={t('pa_price_err')}>{r.mae_pct}%</td><td data-l={`${t('pa_simple')} (₹)`}>{r.naive_mae}</td><td data-l={`${t('pa_model')} (₹)`}>{r.model_mae}</td><td data-l={t('pa_in')}>{inside(r.coverage)}</td></tr>
        ))}</tbody>
      </table>
      <p className="src-line"><a href={d.script} target="_blank" rel="noreferrer">{t('acc_script')} <ExternalLink size={11} /></a>{d.sources.map(x => <React.Fragment key={x.url}> · <a href={x.url} target="_blank" rel="noreferrer">{x.name} <ExternalLink size={11} /></a></React.Fragment>)}</p>
    </div>
  )
}

export default function AccuracyPage() {
  const t = useT()
  const [d, setD] = useState(null)
  const [all, setAll] = useState(false)
  useEffect(() => { document.title = `${t('acc_title_tab')} · AnnaChakra` }, [t])
  useEffect(() => { fetch('/accuracy.json').then(r => r.json()).then(setD).catch(() => setD({ error: true })) }, [])

  if (!d) return <div className="pv-wrap"><div className="pv-loading"><Dots color="var(--tx2)" /> {t('acc_loading')}</div></div>
  if (d.error) return <div className="pv-wrap"><div className="card" style={{ padding: 20 }}>{t('acc_fail')}</div></div>

  const g = d.gemini_all_photos, two = d.two_models, c = d.healthy_confusion
  const tiles = [
    { v: `${Math.round(g['healthy_vs_sick_%'])}%`, l: t('acc_hs'), s: t('acc_n_photos', { n: g.n }) },
    { v: `${Math.round(g['crop_%'])}%`, l: t('acc_crop_ok'), s: t('acc_n_photos', { n: g.n }) },
    { v: `${Math.round(g['diagnosis_%'])}%`, l: t('acc_dx'), s: t('acc_n_photos', { n: g.n }) },
    { v: `${Math.round(two['disagree_one_model_right_%'])}%`, l: t('acc_one_right'), s: t('acc_n_both', { n: two.n }) },
  ]
  const items = all ? d.items : d.items.slice(0, 12)

  return (
    <div className="pv-wrap acc">
      <a href="/" className="pv-brand"><Logo size={30} /> <span className="wordmark">Anna<span className="wordmark-accent">Chakra</span></span></a>
      <a href="/" className="acc-back"><ArrowLeft size={14} /> {t('acc_back')}</a>

      <div className="card acc-head">
        <div className="eyebrow"><ShieldCheck size={13} /> {t('acc_eyebrow')}</div>
        <h1>{t('acc_h1')}</h1>
        <p>{t('acc_intro', { n: d.photos, c: d.classes, ds: `${d.dataset.name} (${d.dataset.cite}, ${d.dataset.license})`, date: d.date })}</p>
      </div>

      <div className="acc-tiles">
        {tiles.map(x => <div key={x.l} className="card acc-tile"><b>{x.v}</b><span>{x.l}</span><small>{x.s}</small></div>)}
      </div>

      <div className="card acc-card">
        <h2>{t('acc_means')}</h2>
        <ul className="acc-list">
          <li><b>{t('acc_m1b')}</b> {c.sick_as_healthy === 0 ? t('acc_m1_none') : t('acc_m1_some', { n: c.sick_as_healthy })} {t('acc_m1c', { a: c.healthy_as_sick, n: c.healthy_as_healthy + c.healthy_as_sick })}</li>
          <li><b>{t('acc_m2b')}</b> {t('acc_m2')}</li>
          <li><b>{t('acc_m3b', { n: Math.round(two['accuracy_when_disagree_%']) })}</b> {t('acc_m3')}</li>
          <li><b>{t('acc_m4b')}</b> {t('acc_m4')}</li>
        </ul>
      </div>

      <div className="acc-grid">
        <div className="card acc-card">
          <h2>{t('acc_by_crop')} <small>({t('acc_by_crop_s')})</small></h2>
          <table className="acc-table">
            <thead><tr><th>{t('acc_crop')}</th><th>{t('acc_photos')}</th><th>{t('acc_hs')}</th><th>{t('acc_dx_short')}</th></tr></thead>
            <tbody>
              {d.per_crop.map(r => (
                <tr key={r.crop}>
                  <td style={{ textTransform: 'capitalize' }}>{r.crop}</td><td>{r.n}</td>
                  <td><Meter v={pct(r.health, r.n)} label={`${r.crop}, ${t('acc_hs')}`} /></td>
                  <td><Meter v={pct(r.dx, r.n)} label={`${r.crop}, ${t('acc_dx_short')}`} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card acc-card">
          <h2>{t('acc_hs')} <small>({t('acc_counts')})</small></h2>
          <table className="acc-table acc-conf">
            <thead><tr><th>{t('acc_actually')}</th><th>{t('acc_said_sick')}</th><th>{t('acc_said_healthy')}</th></tr></thead>
            <tbody>
              <tr><td>{t('acc_sick')}</td><td><b>{c.sick_as_sick}</b> <span className="acc-res ok"><Check size={12} /> {t('acc_right')}</span></td><td><b>{c.sick_as_healthy}</b> <span className="acc-res bad"><X size={12} /> {t('acc_missed')}</span></td></tr>
              <tr><td>{t('acc_healthy')}</td><td><b>{c.healthy_as_sick}</b> <span className="acc-res warn"><X size={12} /> {t('acc_false_alarm')}</span></td><td><b>{c.healthy_as_healthy}</b> <span className="acc-res ok"><Check size={12} /> {t('acc_right')}</span></td></tr>
            </tbody>
          </table>
          <h2 style={{ marginTop: 18 }}>{t('acc_two')} <small>({t('acc_two_s', { n: two.n })})</small></h2>
          <table className="acc-table">
            <tbody>
              <tr><td>{t('acc_agree')}</td><td><Meter v={Math.round(two['agree_%'])} label={t('acc_agree')} /></td></tr>
              <tr><td>{t('acc_dx_agree')}</td><td><Meter v={Math.round(two['accuracy_when_agree_%'])} label={t('acc_dx_agree')} /></td></tr>
              <tr><td>{t('acc_dx_disagree')}</td><td><Meter v={Math.round(two['accuracy_when_disagree_%'])} label={t('acc_dx_disagree')} /></td></tr>
            </tbody>
          </table>
          <p className="src-line">{t('acc_quota_note', { n: two.n })}</p>
        </div>
      </div>

      {d.india && <IndianSet d={d.india} t={t} />}
      {d.grade && <GradeSet d={d.grade} t={t} />}
      <Forecasts t={t} />

      <div className="card acc-card">
        <h2>{t('acc_every')} <small>({t('acc_n_photos', { n: d.items.length })})</small></h2>
        <table className="acc-table acc-items">
          <thead><tr><th>{t('acc_truth')}</th><th>{t('acc_gem_said')}</th><th>{t('acc_groq_said')}</th><th>{t('acc_result')}</th></tr></thead>
          <tbody>
            {items.map(r => (
              <tr key={r.file}><td>{r.truth}</td><td>{r.gemini || '—'}</td><td>{r.groq || '—'}</td><td><Mark ok={r.right} t={t} /></td></tr>
            ))}
          </tbody>
        </table>
        {!all && <button className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={() => setAll(true)}>{t('acc_show_all', { n: d.items.length })}</button>}
        <p className="src-line">
          <a href={d.script} target="_blank" rel="noreferrer">{t('acc_script')} <ExternalLink size={11} /></a> ·{' '}
          <a href={d.dataset.url} target="_blank" rel="noreferrer">{d.dataset.name} <ExternalLink size={11} /></a>
        </p>
      </div>
    </div>
  )
}
