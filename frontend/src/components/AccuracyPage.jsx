import React, { useEffect, useState } from 'react'
import { ShieldCheck, Check, X, Minus, ExternalLink, ArrowLeft } from 'lucide-react'
import Logo from './Logo.jsx'
import Dots from './Dots.jsx'

const pct = (a, n) => (n ? Math.round(a / n * 100) : 0)

function Meter({ v, label }) {
  return (
    <span className="acc-meter" title={`${label}: ${v}%`}>
      <span className="acc-meter-track"><span className="acc-meter-fill" style={{ width: `${v}%` }} /></span>
      <b>{v}%</b>
    </span>
  )
}

const Mark = ({ ok }) => ok == null
  ? <span className="acc-res none"><Minus size={12} /> no answer</span>
  : ok ? <span className="acc-res ok"><Check size={12} /> right</span> : <span className="acc-res bad"><X size={12} /> wrong</span>

// Public accuracy page: the scanner's real results on field photos it had never seen, every answer listed
export default function AccuracyPage() {
  const [d, setD] = useState(null)
  const [all, setAll] = useState(false)
  useEffect(() => { document.title = 'How accurate is it? · AnnaChakra' }, [])
  useEffect(() => { fetch('/accuracy.json').then(r => r.json()).then(setD).catch(() => setD({ error: true })) }, [])

  if (!d) return <div className="pv-wrap"><div className="pv-loading"><Dots color="var(--tx2)" /> Loading results…</div></div>
  if (d.error) return <div className="pv-wrap"><div className="card" style={{ padding: 20 }}>Could not load the results.</div></div>

  const g = d.gemini_all_photos, two = d.two_models, c = d.healthy_confusion
  const tiles = [
    { v: `${Math.round(g['healthy_vs_sick_%'])}%`, l: 'Healthy vs sick', s: `${g.n} photos` },
    { v: `${Math.round(g['crop_%'])}%`, l: 'Right crop', s: `${g.n} photos` },
    { v: `${Math.round(g['diagnosis_%'])}%`, l: 'Exact disease name', s: `${g.n} photos` },
    { v: `${Math.round(two['disagree_one_model_right_%'])}%`, l: 'One model right when they disagree', s: `${two.n} photos, both models` },
  ]
  const items = all ? d.items : d.items.slice(0, 12)

  return (
    <div className="pv-wrap acc">
      <a href="/" className="pv-brand"><Logo size={30} /> <span className="wordmark">Anna<span className="wordmark-accent">Chakra</span></span></a>
      <a href="/" className="acc-back"><ArrowLeft size={14} /> Back to the app</a>

      <div className="card acc-head">
        <div className="eyebrow"><ShieldCheck size={13} /> Measured, not claimed</div>
        <h1>How accurate is the Crop Doctor?</h1>
        <p>We ran the app's own scan code on <b>{d.photos} field photos</b> ({d.classes} classes) from the {d.dataset.name} ({d.dataset.cite}, {d.dataset.license}). These photos were taken in fields, not a lab, and were never used to build the app. Results as of {d.date}.</p>
      </div>

      <div className="acc-tiles">
        {tiles.map(t => <div key={t.l} className="card acc-tile"><b>{t.v}</b><span>{t.l}</span><small>{t.s}</small></div>)}
      </div>

      <div className="card acc-card">
        <h2>What this means for a farmer</h2>
        <ul className="acc-list">
          <li><b>“Is my plant sick?” is reliable.</b> No sick leaf was called healthy; {c.healthy_as_sick} of {c.healthy_as_healthy + c.healthy_as_sick} healthy leaves were flagged as sick (the safer mistake).</li>
          <li><b>The exact disease name is right about half the time.</b> So the app never says “very sure” about a disease, starts with organic steps, and only suggests a registered chemical for moderate or severe cases.</li>
          <li><b>When the two AI models disagree, accuracy drops to {Math.round(two['accuracy_when_disagree_%'])}%.</b> The app then says “not sure”, shows both answers and offers a free call to the Kisan Call Centre (1800-180-1551).</li>
        </ul>
      </div>

      <div className="acc-grid">
        <div className="card acc-card">
          <h2>By crop <small>(Gemini, photos it answered)</small></h2>
          <table className="acc-table">
            <thead><tr><th>Crop</th><th>Photos</th><th>Healthy vs sick</th><th>Exact disease</th></tr></thead>
            <tbody>
              {d.per_crop.map(r => (
                <tr key={r.crop}>
                  <td style={{ textTransform: 'capitalize' }}>{r.crop}</td><td>{r.n}</td>
                  <td><Meter v={pct(r.health, r.n)} label={`${r.crop}, healthy vs sick`} /></td>
                  <td><Meter v={pct(r.dx, r.n)} label={`${r.crop}, exact disease`} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card acc-card">
          <h2>Healthy vs sick <small>(counts)</small></h2>
          <table className="acc-table acc-conf">
            <thead><tr><th>Actually</th><th>App said sick</th><th>App said healthy</th></tr></thead>
            <tbody>
              <tr><td>Sick</td><td><b>{c.sick_as_sick}</b> <span className="acc-res ok"><Check size={12} /> right</span></td><td><b>{c.sick_as_healthy}</b> <span className="acc-res bad"><X size={12} /> missed</span></td></tr>
              <tr><td>Healthy</td><td><b>{c.healthy_as_sick}</b> <span className="acc-res warn"><X size={12} /> false alarm</span></td><td><b>{c.healthy_as_healthy}</b> <span className="acc-res ok"><Check size={12} /> right</span></td></tr>
            </tbody>
          </table>
          <h2 style={{ marginTop: 18 }}>Two models <small>({two.n} photos both answered)</small></h2>
          <table className="acc-table">
            <tbody>
              <tr><td>They agree</td><td><Meter v={Math.round(two['agree_%'])} label="Agree" /></td></tr>
              <tr><td>Exact disease when they agree</td><td><Meter v={Math.round(two['accuracy_when_agree_%'])} label="Accuracy when agree" /></td></tr>
              <tr><td>Exact disease when they disagree</td><td><Meter v={Math.round(two['accuracy_when_disagree_%'])} label="Accuracy when disagree" /></td></tr>
            </tbody>
          </table>
          <p className="src-line">The free Groq quota ran out after {two.n} photos, so two-model figures cover those only.</p>
        </div>
      </div>

      <div className="card acc-card">
        <h2>Every answer <small>({d.items.length} photos)</small></h2>
        <table className="acc-table acc-items">
          <thead><tr><th>Photo (true label)</th><th>Gemini said</th><th>Groq said</th><th>Result</th></tr></thead>
          <tbody>
            {items.map(r => (
              <tr key={r.file}><td>{r.truth}</td><td>{r.gemini || '—'}</td><td>{r.groq || '—'}</td><td><Mark ok={r.right} /></td></tr>
            ))}
          </tbody>
        </table>
        {!all && <button className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={() => setAll(true)}>Show all {d.items.length}</button>}
        <p className="src-line">
          <a href={d.script} target="_blank" rel="noreferrer">Benchmark script <ExternalLink size={11} /></a> ·{' '}
          <a href={d.dataset.url} target="_blank" rel="noreferrer">{d.dataset.name} <ExternalLink size={11} /></a>
        </p>
      </div>
    </div>
  )
}
