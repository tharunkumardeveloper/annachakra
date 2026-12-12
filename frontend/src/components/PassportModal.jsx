import React, { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import QRCode from 'qrcode'
import { X, QrCode, Download, Share2, ExternalLink, Leaf, CheckCircle2 } from 'lucide-react'
import { issuePassport } from '../api.js'
import { signText } from '../devicekey.js'
import Dots from './Dots.jsx'

const today = () => new Date().toISOString().slice(0, 10)
const ORGANIC = ['Neem oil spray', 'Farmyard manure / compost', 'No chemical pesticide used', 'Drip irrigation']
export const passportUrl = (token) => `${location.origin}/p/${token}`

export async function qrFor(token, width = 360) {
  return QRCode.toDataURL(passportUrl(token), { margin: 1, width, errorCorrectionLevel: 'M', color: { dark: '#0b1a12', light: '#ffffff' } })
}

// Printable sticker: brand, crop, grade, QR — for crates, sacks and shelf tags
export async function downloadSticker(pp, token) {
  const qr = new Image()
  qr.src = await qrFor(token, 520)
  await new Promise(r => { qr.onload = r })
  const cv = document.createElement('canvas'); cv.width = 640; cv.height = 860
  const c = cv.getContext('2d')
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, 640, 860)
  const g = c.createLinearGradient(0, 0, 640, 0); g.addColorStop(0, '#15803d'); g.addColorStop(1, '#ca8a04')
  c.fillStyle = g; c.fillRect(0, 0, 640, 120)
  c.fillStyle = '#fff'; c.font = 'bold 44px system-ui, sans-serif'; c.fillText('AnnaChakra', 36, 70)
  c.font = '600 22px system-ui, sans-serif'; c.fillText('Farm Passport · scan to trace', 36, 104)
  c.drawImage(qr, 60, 150, 520, 520)
  c.fillStyle = '#0b1a12'; c.font = 'bold 36px system-ui, sans-serif'
  c.fillText(`${pp.crop}${pp.grade ? `  ·  Grade ${pp.grade}` : ''}`, 36, 730)
  c.font = '24px system-ui, sans-serif'; c.fillStyle = '#3f5247'
  c.fillText(`${pp.farmer}${pp.place ? ` · ${pp.place}` : ''}`.slice(0, 46), 36, 772)
  c.fillText(`Harvested ${pp.harvest} · ${pp.id}`, 36, 810)
  const a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = `${pp.id}-farm-passport.png`; a.click()
}

export default function PassportModal({ cls, sprayLog, place, onClose, onIssued }) {
  const [farmer, setFarmer] = useState(() => localStorage.getItem('farmerName') || '')
  const [crop, setCrop] = useState(cls?.item || '')
  const [variety, setVariety] = useState(cls?.variety || '')
  const [qty, setQty] = useState('')
  const [where, setWhere] = useState(place?.name || '')
  const [harvest, setHarvest] = useState(today())
  const recent = useMemo(() => sprayLog.filter(s => (Date.now() - s.ts) < 90 * 864e5), [sprayLog])
  const [picked, setPicked] = useState(() => new Set(recent.map(s => s.ts)))
  const [organic, setOrganic] = useState(new Set())
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState(null)     // { token, passport, qr }

  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [onClose])

  const toggle = (set, setter, v) => { const n = new Set(set); n.has(v) ? n.delete(v) : n.add(v); setter(n) }

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setErr('')
    try { localStorage.setItem('farmerName', farmer) } catch {}
    const practices = [
      ...recent.filter(s => picked.has(s.ts)).map(s => ({ date: s.d, what: s.what, organic: !!s.organic, phi: s.phi })),
      ...[...organic].map(w => ({ date: harvest, what: w, organic: true, phi: 0 })),
    ]
    const f = farmer.trim(), c = crop.trim(), q = qty.trim() ? `${qty.trim()} kg` : ''
    const sig = await signText(`issue|${c}|${harvest}|${q}|${f}`)      // signed on this phone
    const r = await issuePassport({ farmer: f, crop: c, variety, qty: q, place: where, harvest, grade: cls?.grade, attest: cls?.attest,
      shelf_ambient: cls?.shelf_ambient, shelf_cool: cls?.shelf_cool, practices, sig }).catch(() => null)
    setBusy(false)
    if (!r?.token) return setErr(r?.error || 'Could not create the passport — try again.')
    const qr = await qrFor(r.token)
    setDone({ ...r, qr })
    onIssued?.({ id: r.passport.id, crop: r.passport.crop, grade: r.passport.grade, token: r.token, ts: Date.now() })
  }

  const share = async () => {
    const url = passportUrl(done.token)
    try {
      if (navigator.share) await navigator.share({ title: `${done.passport.crop} · Farm Passport`, url })
      else { await navigator.clipboard.writeText(url); setErr('Link copied!') }
    } catch {}
  }

  return (
    <motion.div className="sheet-bg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="sheet" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
        transition={{ type: 'spring', damping: 26, stiffness: 300 }} onClick={e => e.stopPropagation()} role="dialog" aria-label="Farm Passport">
        <div className="sheet-h">
          <QrCode size={18} color="#eab308" />
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: 'var(--fh)', fontWeight: 800, fontSize: 18 }}>Farm Passport</div>
            <div className="muted">Signed record that travels with your harvest</div>
          </div>
          <button className="icon-x" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>

        {!done ? (
          <form onSubmit={submit} className="pform">
            <div className="prow">
              <label>Farmer / FPO name<input required value={farmer} onChange={e => setFarmer(e.target.value)} placeholder="e.g. Ramesh Patil" maxLength={40} /></label>
              <label>Village / district<input value={where} onChange={e => setWhere(e.target.value)} placeholder="e.g. Nashik, Maharashtra" maxLength={60} /></label>
            </div>
            <div className="prow">
              <label>Crop<input required value={crop} onChange={e => setCrop(e.target.value)} maxLength={40} /></label>
              <label>Variety<input value={variety} onChange={e => setVariety(e.target.value)} placeholder="optional" maxLength={40} /></label>
            </div>
            <div className="prow">
              <label>Quantity (kg)<input inputMode="decimal" value={qty} onChange={e => setQty(e.target.value.replace(/[^\d.]/g, ''))} placeholder="e.g. 200" maxLength={9} /></label>
              <label>Harvest date<input type="date" value={harvest} max={today()} onChange={e => setHarvest(e.target.value)} /></label>
            </div>

            <p className="src-line" style={{ marginTop: 0 }}>
              {cls?.attest ? 'The grade will show as AI-checked (from this scan).' : 'No scan receipt: the grade will show as self-declared.'} Your details are self-declared and signed with a key that stays on this phone.
            </p>
            <div className="eyebrow" style={{ marginTop: 6 }}>Inputs used on this crop (honesty earns trust)</div>
            {recent.length === 0 && <p className="muted">No sprays logged. Crop Doctor adds them when you tap “I sprayed this”.</p>}
            <div className="chips">
              {recent.map(s => (
                <button type="button" key={s.ts} className={`chip pick${picked.has(s.ts) ? ' on' : ''}`} onClick={() => toggle(picked, setPicked, s.ts)}>
                  🧪 {s.what} · {s.d}{s.phi ? ` · wait ${s.phi}d` : ''}
                </button>
              ))}
              {ORGANIC.map(o => (
                <button type="button" key={o} className={`chip pick${organic.has(o) ? ' on' : ''}`} onClick={() => toggle(organic, setOrganic, o)}>
                  <Leaf size={11} /> {o}
                </button>
              ))}
            </div>
            {err && <p className="muted" style={{ color: '#fca5a5' }}>{err}</p>}
            <button className="btn btn-primary" type="submit" disabled={busy} style={{ marginTop: 6 }}>
              {busy ? <><Dots color="#fff" /> Sealing…</> : <><QrCode size={17} /> Seal &amp; create QR</>}
            </button>
          </form>
        ) : (
          <div className="pdone">
            <img src={done.qr} alt="Farm Passport QR code" className="pqr" />
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontWeight: 800, fontSize: 17 }}>{done.passport.crop}{done.passport.grade ? ` · Grade ${done.passport.grade}` : ''}</div>
              <div className="muted">{done.passport.id} · sealed {done.passport.events[0].t.replace('T', ' ')}</div>
              <div className={`phi-badge ${done.passport.phi_ok ? 'ok' : 'bad'}`}>
                <CheckCircle2 size={14} /> {done.passport.phi_ok ? 'All sprays cleared their waiting period' : `Not safe to sell until ${done.passport.safe_after}`}
              </div>
            </div>
            <div className="prow" style={{ width: '100%' }}>
              <button className="btn btn-ghost btn-sm" onClick={() => downloadSticker(done.passport, done.token)}><Download size={15} /> Sticker</button>
              <button className="btn btn-ghost btn-sm" onClick={share}><Share2 size={15} /> Share</button>
              <a className="btn btn-primary btn-sm" href={`/p/${done.token}`} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Open</a>
            </div>
            {err && <p className="muted">{err}</p>}
          </div>
        )}
      </motion.div>
    </motion.div>
  )
}
