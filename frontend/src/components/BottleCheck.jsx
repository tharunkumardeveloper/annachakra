import React, { useContext, useRef, useState } from 'react'
import { ScanText, ShieldAlert, ShieldCheck, ShieldQuestion, AlertTriangle, Phone, RotateCcw, Timer, X } from 'lucide-react'
import { useT, LangCtx } from '../i18n.js'
import { photoProblem } from '../photo.js'
import { checkBottle } from '../api.js'

const KCC = 'tel:18001801551'
// verdict -> look. Every verdict comes from the government lists on our server, never from the AI.
const LOOK = {
  banned: ['bad', ShieldAlert], not_for_crop: ['bad', ShieldAlert], restricted: ['warn', AlertTriangle],
  registered: ['good', ShieldCheck], registered_any: ['good', ShieldCheck], registered_crop: ['warn', ShieldQuestion], registered_other: ['warn', ShieldQuestion],
  unknown: ['info', ShieldQuestion], not_label: ['info', ScanText], unreadable: ['info', ScanText],
}

// Label text needs more pixels than a leaf: 1024 px on the long side
function toJpeg(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), im = new Image()
    im.onload = () => {
      try {
        const sc = Math.min(1, 1024 / Math.max(im.naturalWidth, im.naturalHeight))
        const cv = document.createElement('canvas')
        cv.width = Math.round(im.naturalWidth * sc); cv.height = Math.round(im.naturalHeight * sc)
        const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height)
        ctx.drawImage(im, 0, 0, cv.width, cv.height)
        const bad = photoProblem(cv)
        const data = bad ? null : cv.toDataURL('image/jpeg', .85)
        cv.width = cv.height = 0
        resolve({ data, bad })
      } catch (e) { reject(e) } finally { URL.revokeObjectURL(url) }
    }
    im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('read')) }
    im.src = url
  })
}

const CROPS = ['tomato', 'potato', 'chilli', 'brinjal', 'okra', 'onion', 'cabbage', 'cauliflower', 'cucumber', 'rice', 'wheat', 'maize',
  'jowar', 'cotton', 'groundnut', 'soybean', 'sugarcane', 'banana', 'mango', 'grape', 'apple', 'citrus', 'guava', 'tea']

export default function BottleCheck({ crop: given = '', issue = '', cropLabel = '', compact = false, onClose }) {
  const t = useT(), lang = useContext(LangCtx)
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState(null)
  const [err, setErr] = useState('')
  const [mine, setMine] = useState('')            // home card: the farmer says which crop
  const crop = given || mine

  const pick = async (file) => {
    if (!file) return
    setErr(''); setRes(null); setBusy(true)
    try {
      const { data, bad } = await toJpeg(file)
      if (bad) { setErr(t(bad)); return }
      const r = await checkBottle(data, lang, crop, issue)
      if (!r || r.error) setErr(/too many/i.test(r?.error || '') ? t('err_busy') : t('err_scan'))
      else setRes(r)
    } catch { setErr(t('err_read')) } finally { setBusy(false); if (input.current) input.current.value = '' }
  }

  const raw = cropLabel || res?.crop || crop
  const name = raw ? raw[0].toUpperCase() + raw.slice(1) : ''
  const [tone, Icon] = LOOK[res?.verdict] || LOOK.unknown
  const rs = (r) => `${r.per_litre[0]}${r.per_litre[0] === r.per_litre[1] ? '' : `–${r.per_litre[1]}`} ${r.unit}/L`

  return (
    <div className={`panel bottle${compact ? ' bottle-compact' : ''}`}>
      <div className="panel-h"><ScanText size={14} /> {t('bt_title')}{onClose && <button className="panel-x" onClick={onClose} aria-label={t('close')}><X size={14} /></button>}</div>
      {!res && <p className="muted" style={{ fontSize: 13.5, lineHeight: 1.5 }}>{t('bt_sub')}</p>}
      {!given && (
        <label className="bt-crop">{t('bt_crop')}
          <select value={mine} onChange={e => { setMine(e.target.value); setRes(null) }}>
            <option value="">{t('bt_any_crop')}</option>
            {CROPS.map(c => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}
          </select>
        </label>
      )}
      <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={e => pick(e.target.files?.[0])} />

      {res && (
        <div className={`bt-verdict ${tone}`} role="status">
          <div className="bt-head"><Icon size={18} /> <b>{t(`bt_${res.verdict}`, { crop: name, issue })}</b></div>
          {(res.product || res.ingredients?.length > 0) && (
            <div className="bt-line">{res.product && <b>{res.product}</b>}{res.product && res.ingredients?.length > 0 && ' · '}
              {res.ingredients?.length > 0 && <>{t('bt_contains')} {res.ingredients.join(' + ')}{res.formulation ? ` ${res.formulation}` : ''}</>}</div>
          )}
          {res.notes?.map((n, i) => <div key={i} className="bt-note">{n}</div>)}
          {['banned', 'not_for_crop'].includes(res.verdict) && <p className="bt-do">{t('bt_banned_do')}</p>}
          {res.verdict === 'unknown' && <p className="bt-do">{t('bt_unknown_do')}</p>}
          {res.verdict === 'unreadable' && <p className="bt-do">{t('bt_unreadable_do')}</p>}
          {res.rows?.length > 0 && !['banned', 'not_for_crop'].includes(res.verdict) && (
            <div className="bt-rows">
              <div className="bt-rows-h">{t('bt_used_on')}</div>
              {res.rows.map((r, i) => (
                <div key={i} className={`bt-row${r.match ? ' on' : ''}`}>
                  <span className="cap">{r.crop}</span>
                  <span>{rs(r)}</span>
                  <span><Timer size={11} /> {r.phi_days != null ? `${r.phi_days} ${t('days')}` : t('bt_phi_label')}</span>
                </div>
              ))}
            </div>
          )}
          {res.is_label && res.verdict !== 'unreadable' && (
            <p className="bt-reg">{res.reg_no ? <>{t('bt_reg')}: <b>{res.reg_no}</b> <span className="muted">({t('bt_reg_unverified')})</span></> : <><AlertTriangle size={12} /> {t('bt_no_reg')}</>}</p>
          )}
          <p className="src-line">{t('bt_checked')} <a href={res.source_url} target="_blank" rel="noreferrer">CIB&amp;RC</a>{res.rows?.length > 0 && <> · <a href={res.reg_source_url} target="_blank" rel="noreferrer">{t('label_dose')}</a></>}</p>
        </div>
      )}
      {err && <p className="bt-err" role="alert">{err}</p>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
        <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? t('bt_checking') : res ? <><RotateCcw size={15} /> {t('bt_again')}</> : <><ScanText size={15} /> {t('bt_btn')}</>}
        </button>
        {res && ['banned', 'not_for_crop', 'unknown', 'registered_other', 'registered_crop'].includes(res.verdict) && (
          <a className="btn btn-ghost btn-sm" href={KCC}><Phone size={15} /> {t('call_kcc')}</a>
        )}
      </div>
    </div>
  )
}
