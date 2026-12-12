import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { BadgeCheck, PenLine, TrendingDown, ShieldCheck, ShieldAlert, MapPin, Calendar, Package, Sprout, Truck, Store, Factory, HeartHandshake, User, Bot, Leaf, FlaskConical, Download, QrCode } from 'lucide-react'
import { verifyPassport, appendPassport } from '../api.js'
import { signText, myKeyId } from '../devicekey.js'
import { qrFor, downloadSticker } from './PassportModal.jsx'
import Logo from './Logo.jsx'
import Dots from './Dots.jsx'

const ROLE_ICON = { farmer: Sprout, ai: Bot, fpo: Package, aggregator: Package, transporter: Truck, retailer: Store,
  processor: Factory, food_bank: HeartHandshake, consumer: User }
const ROLES = [['aggregator', 'Aggregator / trader'], ['fpo', 'FPO'], ['transporter', 'Transporter'], ['retailer', 'Retailer / shop'],
  ['processor', 'Processor'], ['food_bank', 'Food bank / NGO'], ['consumer', 'Consumer']]
const EVENT = { harvested: 'Harvested', graded: 'Quality graded', received: 'Received' }
// What each claim rests on: we never present a self-declared line as verified
const EVIDENCE = {
  ai: { Icon: Bot, text: 'AI-checked', tip: 'Graded by the AnnaChakra scanner; backed by a sealed scan receipt' },
  signed: { Icon: BadgeCheck, text: 'Signed', tip: 'Signed with a key that never leaves this person’s phone' },
  self: { Icon: PenLine, text: 'Self-declared', tip: 'Entered by this person; not independently checked' },
}
function Ev({ ev, kid }) {
  const E = EVIDENCE[ev] || EVIDENCE.self
  return <span className={`ev-chip ev-${ev || 'self'}`} title={E.tip + (kid ? ` · key ${kid}` : '')}><E.Icon size={11} /> {E.text}{kid ? ` · ${kid.slice(0, 4)}` : ''}</span>
}

// Public trace page — what a buyer sees after scanning the QR on a crate
export default function PassportView({ token: initial }) {
  const [token, setToken] = useState(initial)
  const [res, setRes] = useState(null)
  const [qr, setQr] = useState('')
  const [form, setForm] = useState({ by: '', role: 'aggregator', at: '', kg: '' })
  const [kid, setKid] = useState(null)
  useEffect(() => { myKeyId().then(setKid) }, [])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => { document.title = 'Farm Passport · AnnaChakra' }, [])
  useEffect(() => {
    let live = true
    verifyPassport(token).then(r => live && setRes(r))
    qrFor(token, 300).then(q => live && setQr(q))
    return () => { live = false }
  }, [token])

  const handover = async (e) => {
    e.preventDefault(); setBusy(true); setMsg('')
    const f = { ...form, by: form.by.trim(), at: form.at.trim(), kg: form.kg.trim() }
    if (res.held_kg != null && f.kg && +f.kg > res.held_kg + 0.5) { setBusy(false); return setMsg(`Only ${res.held_kg} kg is in this batch.`) }
    const sig = await signText(`${res.passport.id}|${res.prev}|${f.role}|${f.by}|${f.at}|${f.kg}`)
    const r = await appendPassport(token, { ...f, sig }).catch(() => null)
    setBusy(false)
    if (!r?.token) return setMsg(r?.error || 'Could not record the handover.')
    history.replaceState(null, '', `/p/${r.token}`)
    setToken(r.token); setForm({ by: '', role: form.role, at: '', kg: '' })
    setMsg('Handover sealed into the chain. Pass on the new QR below.')
  }

  if (!res) return <div className="pv-wrap"><div className="pv-loading"><Dots color="var(--tx2)" /> Verifying seal…</div></div>
  const pp = res.passport
  if (!pp) return <div className="pv-wrap"><div className="card" style={{ padding: 20 }}>This link is not a valid Farm Passport.</div></div>

  return (
    <div className="pv-wrap">
      <a href="/" className="pv-brand"><Logo size={30} /> <span className="wordmark">Anna<span className="wordmark-accent">Chakra</span></span></a>

      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className={`pv-seal ${res.valid ? 'ok' : 'bad'}`}>
        {res.valid ? <ShieldCheck size={26} /> : <ShieldAlert size={26} />}
        <div>
          <div className="pv-seal-t">{res.valid ? 'Verified Farm Passport' : 'Seal broken — do not trust this record'}</div>
          <div className="pv-seal-s">{res.valid ? 'Signed by AnnaChakra. Any change to this record breaks the seal.' : 'Someone changed this record after it was issued.'}</div>
        </div>
      </motion.div>

      <div className="pv-grid">
        <div className="card pv-main">
          <div className="eyebrow">{pp.id}</div>
          <h1 className="pv-crop">{pp.crop}{pp.variety ? <small> · {pp.variety}</small> : null}</h1>
          <div className="pv-facts">
            {pp.grade && <div><b className="pv-grade">{pp.grade}</b><span>Quality grade <Ev ev={pp.grade_ev || 'self'} /></span></div>}
            {pp.qty && <div><b>{pp.qty}</b><span>Harvested qty</span></div>}
            {res.held_kg != null && pp.qty_kg != null && res.held_kg < pp.qty_kg && <div><b>{res.held_kg} kg</b><span>Still in batch</span></div>}
            <div><b>{pp.harvest}</b><span><Calendar size={11} /> Harvested</span></div>
            {pp.shelf?.a != null && <div><b>{pp.shelf.a} / {pp.shelf.c} d</b><span>Shelf life room / cool</span></div>}
          </div>
          <div className="pv-farmer"><Sprout size={16} /> <b>{pp.farmer}</b>{pp.place && <><MapPin size={13} /> {pp.place}</>}</div>

          <div className="eyebrow" style={{ marginTop: 16 }}>How it was grown <Ev ev="self" /></div>
          <div className={`phi-badge ${pp.phi_ok ? 'ok' : 'bad'}`} style={{ marginTop: 8 }}>
            {pp.phi_ok ? '✓ Every spray cleared its pre-harvest waiting period' : `⚠ Harvested before the spray waiting period ended (${pp.safe_after})`}
          </div>
          <ul className="pv-prac">
            {pp.practices.length === 0 && <li className="muted">No inputs declared.</li>}
            {pp.practices.map((p, i) => (
              <li key={i}>{p.organic ? <Leaf size={14} color="#22c55e" /> : <FlaskConical size={14} color="#eab308" />}
                <span><b>{p.what}</b> · {p.d}{p.phi ? ` · ${p.phi}-day wait` : ''}</span></li>
            ))}
          </ul>
        </div>

        <div className="card pv-chain">
          <div className="eyebrow">Journey · chain of custody</div>
          {(() => { const lost = pp.events.reduce((a, e) => a + (e.loss_kg || 0), 0); return lost > 0 && pp.qty_kg ? <div className="pv-loss sum"><TrendingDown size={13} /> {+lost.toFixed(1)} kg ({Math.round(lost / pp.qty_kg * 100)}%) lost between farm and the latest holder</div> : null })()}
          <ol className="pv-tl">
            {pp.events.map((e, i) => {
              const I = ROLE_ICON[e.role] || Package
              return (
                <motion.li key={i} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * .08 }}>
                  <span className="pv-tl-dot"><I size={14} /></span>
                  <div>
                    <div className="pv-tl-t">{EVENT[e.e] || e.e} · <span style={{ textTransform: 'capitalize' }}>{e.role === 'ai' ? 'AI' : String(e.role).replace('_', ' ')}</span> <Ev ev={e.ev || (e.role === 'ai' ? 'ai' : 'self')} kid={e.kid} /></div>
                    <div className="muted">{e.by}{e.at ? ` · ${e.at}` : ''}{e.kg != null ? ` · ${e.kg} kg` : ''}{e.note ? ` · ${e.note}` : ''}</div>
                    {e.loss_kg > 0 && <div className="pv-loss"><TrendingDown size={12} /> {e.loss_kg} kg lost before this handover</div>}
                    <div className="pv-tl-time">{e.t.replace('T', ' ')}</div>
                  </div>
                </motion.li>
              )
            })}
          </ol>

          {res.valid && (
            <form className="pform" onSubmit={handover} style={{ marginTop: 14 }}>
              <div className="eyebrow">Received this batch? Add your link</div>
              <div className="prow">
                <label>Your name / business<input required value={form.by} onChange={e => setForm({ ...form, by: e.target.value })} maxLength={40} /></label>
                <label>Role<select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
              </div>
              <div className="prow">
                <label>Location<input value={form.at} onChange={e => setForm({ ...form, at: e.target.value })} placeholder="e.g. Azadpur Mandi, Delhi" maxLength={60} /></label>
                <label>Kg received{res.held_kg != null ? ` (max ${res.held_kg})` : ''}<input inputMode="decimal" value={form.kg} onChange={e => setForm({ ...form, kg: e.target.value.replace(/[^\d.]/g, '') })} placeholder={res.held_kg != null ? String(res.held_kg) : 'optional'} maxLength={9} /></label>
              </div>
              <p className="src-line" style={{ marginTop: 0 }}>{kid ? `Signed with this phone’s key ${kid.slice(0, 4)}…, which never leaves the device.` : 'This browser cannot sign; the link will show as self-declared.'}</p>
              <button className="btn btn-primary btn-sm" disabled={busy}>{busy ? <Dots color="#fff" /> : <><Truck size={15} /> Record handover</>}</button>
              {msg && <p className="muted">{msg}</p>}
            </form>
          )}

          <div className="pv-qr">
            {qr && <img src={qr} alt="QR for this passport" />}
            <div>
              <div style={{ fontWeight: 700, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6 }}><QrCode size={14} /> Latest QR</div>
              <div className="muted">Print it on the crate or bill for the next buyer.</div>
              <button className="btn btn-ghost btn-sm" style={{ marginTop: 8 }} onClick={() => downloadSticker(pp, token)}><Download size={14} /> Sticker</button>
            </div>
          </div>
        </div>
      </div>
      <p className="muted" style={{ textAlign: 'center', padding: '18px 0 30px' }}>AnnaChakra · seed → harvest → plate → soil</p>
    </div>
  )
}
