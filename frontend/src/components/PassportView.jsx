import React, { useContext, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { BadgeCheck, PenLine, TrendingDown, Split, ShieldCheck, ShieldAlert, MapPin, Calendar, Package, Sprout, Truck, Store, Factory, HeartHandshake, User, Bot, Leaf, FlaskConical, Download, QrCode, TriangleAlert } from 'lucide-react'
import { verifyPassport, appendPassport } from '../api.js'
import { signText, myKeyId } from '../devicekey.js'
import { qrFor, downloadSticker } from './PassportModal.jsx'
import Logo from './Logo.jsx'
import Dots from './Dots.jsx'
import { useT, LangCtx } from '../i18n.js'
import { dayText } from '../forecast.js'

const ROLE_ICON = { farmer: Sprout, ai: Bot, fpo: Package, aggregator: Package, transporter: Truck, retailer: Store,
  processor: Factory, food_bank: HeartHandshake, consumer: User }
const ROLES = ['aggregator', 'fpo', 'transporter', 'retailer', 'processor', 'food_bank', 'consumer']
// What each claim rests on: we never present a self-declared line as verified
const EVIDENCE = {
  ai: { Icon: Bot, tip: 'Graded by the AnnaChakra scanner; backed by a sealed scan receipt' },
  signed: { Icon: BadgeCheck, tip: 'Signed with a key that never leaves this person’s phone' },
  self: { Icon: PenLine, tip: 'Entered by this person; not independently checked' },
}
function Ev({ ev, kid }) {
  const t = useT()
  const k = EVIDENCE[ev] ? ev : 'self', E = EVIDENCE[k]
  return <span className={`ev-chip ev-${k}`} title={E.tip + (kid ? ` · key ${kid}` : '')}><E.Icon size={11} /> {t(`ev_${k}`)}{kid ? ` · ${kid.slice(0, 4)}` : ''}</span>
}

// Public trace page — what a buyer sees after scanning the QR on a crate
export default function PassportView({ token: initial }) {
  const t = useT(), lang = useContext(LangCtx)
  const [token, setToken] = useState(initial)
  const [res, setRes] = useState(null)
  const [qr, setQr] = useState('')
  const [form, setForm] = useState({ by: '', role: 'aggregator', at: '', kg: '', split: false })
  const [kid, setKid] = useState(null)
  useEffect(() => { myKeyId().then(setKid) }, [])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [lot, setLot] = useState(null)      // the QR of the part just split off, for the buyer
  const [lotQr, setLotQr] = useState('')
  useEffect(() => { if (lot) qrFor(lot.token, 260).then(setLotQr) }, [lot])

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
    if (left != null && f.kg && +f.kg > left + 0.5) { setBusy(false); return setMsg(`${t('pv_only')} ${left} kg`) }
    // a split only counts when it leaves something behind; the server applies the same rule
    f.split = !!(f.split && f.kg && left != null && +f.kg < left - 0.05)
    const sig = await signText(`${res.passport.id}|${res.prev}|${f.role}|${f.by}|${f.at}|${f.kg}${f.split ? '|split' : ''}`)
    const r = await appendPassport(token, { ...f, sig }).catch(() => null)
    setBusy(false)
    if (!r?.token) return setMsg(r?.error || t('pv_fail'))
    if (f.split) {
      // The buyer's lot gets its own QR; the seller keeps this page for the rest
      setLot({ token: r.token, kg: f.kg }); setForm({ by: '', role: form.role, at: '', kg: '', split: false })
      verifyPassport(token).then(setRes)
      return setMsg(t('pv_split_done', { kg: f.kg }))
    }
    history.replaceState(null, '', `/p/${r.token}`)
    setToken(r.token); setForm({ by: '', role: form.role, at: '', kg: '', split: false })
    setMsg(t('pv_sealed_msg'))
  }

  if (!res) return <div className="pv-wrap"><div className="pv-loading"><Dots color="var(--tx2)" /> {t('pv_verifying')}</div></div>
  const pp = res.passport
  // What is still here on this QR: after a split, less than the last stated quantity
  const left = res.left_kg != null ? res.left_kg : res.held_kg
  const gone = res.locked && left != null && left <= 0.05
  if (!pp) return <div className="pv-wrap"><div className="card" style={{ padding: 20 }}>{t('pv_invalid')}</div></div>

  // A sealed record of an early harvest is still an early harvest: never a green banner
  const early = res.valid && pp.practices.some(p => !p.organic) && !pp.phi_ok

  return (
    <div className="pv-wrap">
      <a href="/" className="pv-brand"><Logo size={30} /> <span className="wordmark">Anna<span className="wordmark-accent">Chakra</span></span></a>

      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className={`pv-seal ${early ? 'warn' : res.valid ? 'ok' : 'bad'}`}>
        {res.valid && !early ? <ShieldCheck size={26} /> : <ShieldAlert size={26} />}
        <div>
          <div className="pv-seal-t">{early ? t('pv_kept') : res.valid ? t('pv_ok') : t('pv_bad')}</div>
          {early && <div className="pv-seal-w"><TriangleAlert size={16} /> <span>{t('pv_phi_bad')}. {t('safe_pick')} {dayText(pp.safe_after, lang)}.</span></div>}
          <div className="pv-seal-s">{early ? t('pv_kept_s') : res.valid ? t('pv_ok_s') : t('pv_bad_s')}</div>
        </div>
      </motion.div>

      <div className="pv-grid">
        <div className="card pv-main">
          <div className="eyebrow">{pp.id}</div>
          <h1 className="pv-crop">{pp.crop}{pp.variety ? <small> · {pp.variety}</small> : null}</h1>
          <div className="pv-facts">
            {pp.grade && <div><b className="pv-grade">{pp.grade}</b><span>{t('pv_grade')} <Ev ev={pp.grade_ev || 'self'} /></span></div>}
            {pp.qty && <div><b>{pp.qty}</b><span>{t('pv_qty')}</span></div>}
            {left != null && pp.qty_kg != null && left < pp.qty_kg && <div><b>{left} kg</b><span>{t('pv_left')}</span></div>}
            <div><b>{pp.harvest}</b><span><Calendar size={11} /> {t('pv_harvested')}</span></div>
            {pp.shelf?.a != null && <div><b>{pp.shelf.a} / {pp.shelf.c} d</b><span>{t('pv_shelf')}</span></div>}
          </div>
          <div className="pv-farmer"><Sprout size={16} /> <b>{pp.farmer}</b>{pp.place && <><MapPin size={13} /> {pp.place}</>}</div>

          <div className="eyebrow" style={{ marginTop: 16 }}>{t('pv_grown')} <Ev ev="self" /></div>
          {/* A green tick only means something when a spray was declared and its waiting period checked */}
          {pp.practices.some(p => !p.organic)
            ? <div className={`phi-badge ${pp.phi_ok ? 'ok' : 'bad'}`} style={{ marginTop: 8 }}>
                {pp.phi_ok ? `✓ ${t('pv_phi_ok')}` : `⚠ ${t('pv_phi_bad')} (${pp.safe_after})`}
              </div>
            : <div className="phi-badge none" style={{ marginTop: 8 }}>{t('pv_no_sprays')}</div>}
          <ul className="pv-prac">
            {pp.practices.length === 0 && <li className="muted">{t('pv_no_inputs')}</li>}
            {pp.practices.map((p, i) => (
              <li key={i}>{p.organic ? <Leaf size={14} color="#22c55e" /> : <FlaskConical size={14} color="#eab308" />}
                <span><b>{p.what}</b> · {p.d}{p.phi ? ` · ${p.phi}${t('pv_day_wait')}` : ''}</span></li>
            ))}
          </ul>
        </div>

        <div className="card pv-chain">
          <div className="eyebrow">{t('pv_journey')}</div>
          {(() => { const lost = pp.events.reduce((a, e) => a + (e.loss_kg || 0), 0); return lost > 0 && pp.qty_kg ? <div className="pv-loss sum"><TrendingDown size={13} /> {+lost.toFixed(1)} kg ({Math.round(lost / pp.qty_kg * 100)}%) {t('pv_lost_sum')}</div> : null })()}
          <ol className="pv-tl">
            {pp.events.map((e, i) => {
              const I = ROLE_ICON[e.role] || Package
              return (
                <motion.li key={i} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * .08 }}>
                  <span className="pv-tl-dot"><I size={14} /></span>
                  <div>
                    <div className="pv-tl-t">{['harvested', 'graded', 'received'].includes(e.e) ? t(`e_${e.e}`) : e.e} · <span>{ROLE_ICON[e.role] ? t(`role_${e.role}`) : String(e.role).replace('_', ' ')}</span> <Ev ev={e.ev || (e.role === 'ai' ? 'ai' : 'self')} kid={e.kid} /></div>
                    <div className="muted">{e.by}{e.at ? ` · ${e.at}` : ''}{e.kg != null ? ` · ${e.kg} kg` : ''}{e.note ? ` · ${e.note}` : ''}</div>
                    {e.loss_kg > 0 && <div className="pv-loss"><TrendingDown size={12} /> {e.loss_kg} kg {t('pv_lost')}</div>}
                    {e.split_of > 0 && <div className="pv-split"><Split size={12} /> {t('pv_split_of', { kg: e.kg, of: e.split_of })}</div>}
                    <div className="pv-tl-time">{e.t.replace('T', ' ')}</div>
                  </div>
                </motion.li>
              )
            })}
          </ol>

          {lot && (
            <div className="pv-lot">
              {lotQr && <img src={lotQr} alt="QR for the split lot" />}
              <div><b><Split size={14} /> {t('pv_lot_qr', { kg: lot.kg })}</b><div className="muted">{t('pv_lot_give')}</div>
                <a className="btn btn-ghost btn-sm" style={{ marginTop: 8 }} href={`/p/${lot.token}`} target="_blank" rel="noreferrer">{t('pv_lot_open')}</a></div>
            </div>
          )}
          {res.valid && gone && <p className="pv-gone"><ShieldAlert size={14} /> {t('pv_gone')}</p>}
          {res.valid && !gone && (
            <form className="pform" onSubmit={handover} style={{ marginTop: 14 }}>
              <div className="eyebrow">{t('pv_add')}</div>
              <div className="prow">
                <label>{t('pv_by')}<input required value={form.by} onChange={e => setForm({ ...form, by: e.target.value })} maxLength={40} /></label>
                <label>{t('pv_role')}<select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>{ROLES.map(v => <option key={v} value={v}>{t(`role_${v}`)}</option>)}</select></label>
              </div>
              <div className="prow">
                <label>{t('pv_at')}<input value={form.at} onChange={e => setForm({ ...form, at: e.target.value })} placeholder="e.g. Azadpur Mandi, Delhi" maxLength={60} /></label>
                <label>{t('pv_kg')}{left != null ? ` (${t('pv_max')} ${left})` : ''}<input inputMode="decimal" value={form.kg} onChange={e => setForm({ ...form, kg: e.target.value.replace(/[^\d.]/g, '') })} placeholder={left != null ? String(left) : t('pp_optional')} maxLength={9} /></label>
              </div>
              {res.locked && left != null && (
                <label className="pv-split-opt"><input type="checkbox" checked={form.split} onChange={e => setForm({ ...form, split: e.target.checked })} />
                  <span><b>{t('pv_split_l')}</b><small>{t('pv_split_s')}</small></span></label>
              )}
              <p className="src-line" style={{ marginTop: 0 }}>{kid ? `${t('pv_signed_with')} (${kid.slice(0, 4)}…)` : t('pv_cannot_sign')}</p>
              <button className="btn btn-primary btn-sm" disabled={busy}>{busy ? <Dots color="#fff" /> : <><Truck size={15} /> {t('pv_record')}</>}</button>
              {msg && <p className="muted">{msg}</p>}
            </form>
          )}

          <div className="pv-qr">
            {qr && <img src={qr} alt="QR for this passport" />}
            <div>
              <div style={{ fontWeight: 700, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6 }}><QrCode size={14} /> {t('pv_latest_qr')}</div>
              <div className="muted">{t('pv_print')}</div>
              <button className="btn btn-ghost btn-sm" style={{ marginTop: 8 }} onClick={() => downloadSticker(pp, token)}><Download size={14} /> {t('pp_sticker')}</button>
            </div>
          </div>
        </div>
      </div>
      <p className="muted" style={{ textAlign: 'center', padding: '18px 0 30px' }}>AnnaChakra · seed → harvest → plate → soil</p>
    </div>
  )
}
