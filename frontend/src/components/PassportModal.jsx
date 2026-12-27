import React, { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import QRCode from 'qrcode'
import { X, QrCode, Download, Share2, ExternalLink, Leaf, CheckCircle2, Lock } from 'lucide-react'
import { issuePassport } from '../api.js'
import { signText } from '../devicekey.js'
import Dots from './Dots.jsx'
import { useT } from '../i18n.js'
import { localDay } from '../day.js'

const today = () => localDay()
// Stored in English on the record (buyers anywhere can read it); shown to the farmer in their language
const ORGANIC = [['Neem oil spray', 'pp_o_neem'], ['Farmyard manure / compost', 'pp_o_fym'], ['No chemical pesticide used', 'pp_o_none'], ['Drip irrigation', 'pp_o_drip']]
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
  const t = useT()
  const [farmer, setFarmer] = useState(() => localStorage.getItem('farmerName') || '')
  // After an AI grade the crop is fixed to what was scanned: the grade belongs to that item, not to whatever is typed
  const scanned = !!(cls?.attest && cls?.item)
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
    if (!r?.token) return setErr(r?.error || t('pp_fail'))
    const qr = await qrFor(r.token)
    setDone({ ...r, qr })
    onIssued?.({ id: r.passport.id, crop: r.passport.crop, grade: r.passport.grade, token: r.token, ts: Date.now() })
  }

  const share = async () => {
    const url = passportUrl(done.token)
    try {
      if (navigator.share) await navigator.share({ title: `${done.passport.crop} · Farm Passport`, url })
      else { await navigator.clipboard.writeText(url); setErr(t('pp_copied')) }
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
            <div className="muted">{t('pp_sub')}</div>
          </div>
          <button className="icon-x" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>

        {!done ? (
          <form onSubmit={submit} className="pform">
            <div className="prow">
              <label>{t('pp_farmer')}<input required value={farmer} onChange={e => setFarmer(e.target.value)} placeholder="e.g. Ramesh Patil" maxLength={40} /></label>
              <label>{t('pp_place')}<input value={where} onChange={e => setWhere(e.target.value)} placeholder="e.g. Nashik, Maharashtra" maxLength={60} /></label>
            </div>
            <div className="prow">
              <label>{t('pp_crop')}{scanned && <span className="locked"><Lock size={11} /> {t('pp_from_scan')}</span>}
                <input required value={crop} readOnly={scanned} aria-readonly={scanned} onChange={e => !scanned && setCrop(e.target.value)} maxLength={40} /></label>
              <label>{t('pp_variety')}<input value={variety} onChange={e => setVariety(e.target.value)} placeholder={t('pp_optional')} maxLength={40} /></label>
            </div>
            <div className="prow">
              <label>{t('pp_qty')}<input inputMode="decimal" value={qty} onChange={e => setQty(e.target.value.replace(/[^\d.]/g, ''))} placeholder="e.g. 200" maxLength={9} /></label>
              <label>{t('pp_harvest')}<input type="date" value={harvest} max={today()} onChange={e => setHarvest(e.target.value)} /></label>
            </div>

            <p className="src-line" style={{ marginTop: 0 }}>
              {cls?.attest ? t('pp_ai_note') : t('pp_self_note')} {t('pp_signed_note')}
            </p>
            <div className="eyebrow" style={{ marginTop: 6 }}>{t('pp_inputs')}</div>
            {recent.length === 0 && <p className="muted">{t('pp_no_sprays')}</p>}
            <div className="chips">
              {recent.map(s => (
                <button type="button" key={s.ts} className={`chip pick${picked.has(s.ts) ? ' on' : ''}`} onClick={() => toggle(picked, setPicked, s.ts)}>
                  🧪 {s.what} · {s.d}{s.phi ? ` · ${t('pp_wait')} ${s.phi}d` : ''}
                </button>
              ))}
              {ORGANIC.map(([o, k]) => (
                <button type="button" key={o} className={`chip pick${organic.has(o) ? ' on' : ''}`} onClick={() => toggle(organic, setOrganic, o)}>
                  <Leaf size={11} /> {t(k)}
                </button>
              ))}
            </div>
            {err && <p className="muted" style={{ color: '#fca5a5' }}>{err}</p>}
            <button className="btn btn-primary" type="submit" disabled={busy} style={{ marginTop: 6 }}>
              {busy ? <><Dots color="#fff" /> {t('pp_sealing')}</> : <><QrCode size={17} /> {t('pp_seal')}</>}
            </button>
          </form>
        ) : (
          <div className="pdone">
            <img src={done.qr} alt="Farm Passport QR code" className="pqr" />
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontWeight: 800, fontSize: 17 }}>{done.passport.crop}{done.passport.grade ? ` · ${t('pp_grade')} ${done.passport.grade}` : ''}</div>
              <div className="muted">{done.passport.id} · {t('pp_sealed')} {done.passport.events[0].t.replace('T', ' ')}</div>
              {/* Only claim a cleared waiting period when a spray was actually declared */}
              {done.passport.practices?.some(p => !p.organic) && (
                <div className={`phi-badge ${done.passport.phi_ok ? 'ok' : 'bad'}`}>
                  {done.passport.phi_ok ? <CheckCircle2 size={14} /> : '⚠'} {done.passport.phi_ok ? t('pp_phi_ok') : `${t('pp_phi_bad')} ${done.passport.safe_after}`}
                </div>
              )}
            </div>
            <div className="prow" style={{ width: '100%' }}>
              <button className="btn btn-ghost btn-sm" onClick={() => downloadSticker(done.passport, done.token)}><Download size={15} /> {t('pp_sticker')}</button>
              <button className="btn btn-ghost btn-sm" onClick={share}><Share2 size={15} /> {t('pp_share')}</button>
              <a className="btn btn-primary btn-sm" href={`/p/${done.token}`} target="_blank" rel="noreferrer"><ExternalLink size={15} /> {t('pp_open')}</a>
            </div>
            {err && <p className="muted">{err}</p>}
          </div>
        )}
      </motion.div>
    </motion.div>
  )
}
