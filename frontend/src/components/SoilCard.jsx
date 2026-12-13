import React, { useContext, useRef, useState } from 'react'
import { FlaskRound, RotateCcw, X, Phone, AlertTriangle } from 'lucide-react'
import { useT, LangCtx } from '../i18n.js'
import { photoProblem } from '../photo.js'
import { readSoilCard } from '../api.js'
import { LS } from '../useStore.js'
import { localDay } from '../day.js'

// A table needs more pixels than a leaf: 1600 px on the long side
function toJpeg(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), im = new Image()
    im.onload = () => {
      try {
        const sc = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight))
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

const NAME = { n: 'sc_n', p: 'sc_p', k: 'sc_k', oc: 'sc_oc', s: 'sc_s', zn: 'sc_zn', fe: 'sc_fe', cu: 'sc_cu', mn: 'sc_mn', b: 'sc_b', ph: 'sc_ph', ec: 'sc_ec' }
const fmt = (x) => (x == null ? '' : +x.toFixed(1))

// Soil Health Card: the AI copies the card; the lab's ratings and the card's own doses are shown, per acre.
// Nothing is judged or invented here (see api/_lib/soilcard.py).
export default function SoilCard({ crop = '', onClose }) {
  const t = useT(), lang = useContext(LangCtx)
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState(() => LS.get('soilCard', null))
  const [err, setErr] = useState('')
  const label = (v) => (v.id && NAME[v.id] ? t(NAME[v.id]) : v.name)

  const pick = async (file) => {
    if (!file) return
    setErr(''); setBusy(true)
    try {
      const { data, bad } = await toJpeg(file)
      if (bad) { setErr(t(bad)); return }
      const r = await readSoilCard(data, lang, crop)
      if (!r || r.error) setErr(r?.busy ? t('err_ai_busy') : /too many/i.test(r?.error || '') ? t('err_busy') : t('err_scan'))
      else { const saved = { ...r, at: localDay() }; setRes(saved); if (r.verdict === 'plan' || r.verdict === 'values_only') LS.set('soilCard', saved) }
    } catch { setErr(t('err_read')) } finally { setBusy(false); if (input.current) input.current.value = '' }
  }

  const ok = res && (res.verdict === 'plan' || res.verdict === 'values_only')
  return (
    <div className="panel soilcard">
      <div className="panel-h"><FlaskRound size={14} /> {t('sc_title')}{onClose && <button className="panel-x" onClick={onClose} aria-label={t('close')}><X size={14} /></button>}</div>
      {!ok && <p className="muted" style={{ fontSize: 13.5, lineHeight: 1.5 }}>{t('sc_sub')}</p>}
      <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={e => pick(e.target.files?.[0])} />

      {res && !ok && <p className="bt-err" role="status">{t(res.verdict === 'not_card' ? 'sc_not_card' : 'sc_unreadable')}</p>}
      {ok && (
        <div role="status">
          {res.low?.length > 0
            ? <p className="sc-low"><AlertTriangle size={14} /> <span><b>{t('sc_low_l')}</b> {res.low.map(k => (NAME[k] ? t(NAME[k]) : k)).join(', ')}</span></p>
            : <p className="sc-low ok">{t('sc_none_low')}</p>}
          <div className="sc-vals">
            {res.values.map((v, i) => (
              <div key={i} className={`sc-v ${v.rating || ''}`}>
                <span>{label(v)}</span><b>{v.value}{v.unit ? <small> {v.unit}</small> : null}</b>
                {(v.printed || v.rating) && <i>{v.printed || t(`sc_r_${v.rating}`)}</i>}
              </div>
            ))}
          </div>

          {res.plans?.length > 0 ? (
            <>
              <div className="bt-rows-h" style={{ marginTop: 12 }}>{t('sc_plan_h')}</div>
              {res.plans.map((p, i) => (
                <div key={i} className={`sc-plan${p.mine ? ' on' : ''}`}>
                  <div className="sc-plan-h"><b className="cap">{p.crop}</b>{res.plans.filter(x => x.crop === p.crop).length > 1 && <span>{t('sc_option', { n: p.option })}</span>}</div>
                  {p.lines.map((l, j) => (
                    <div key={j} className="sc-line"><span>{l.name}</span><b>{fmt(l.kg_acre)} kg</b><span className="muted">{l.bags != null ? t('sc_bags', { n: fmt(l.bags), kg: l.bag_kg }) : ''}</span></div>
                  ))}
                  {p.from === 'nutrients' && <p className="src-line">{t('sc_from_npk', { n: fmt(p.npk[0]), p: fmt(p.npk[1]), k: fmt(p.npk[2]) })}</p>}
                </div>
              ))}
              <p className="src-line">{t('sc_split')}</p>
            </>
          ) : <p className="bt-do">{t('sc_no_plan')}</p>}
          <p className="src-line">{t('sc_src')} <a href={res.source_url} target="_blank" rel="noreferrer">{t('sch_shc')}</a>{res.at ? ` · ${res.at}` : ''}</p>
        </div>
      )}
      {err && <p className="bt-err" role="alert">{err}</p>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
        <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? t('sc_reading') : ok ? <><RotateCcw size={15} /> {t('sc_again')}</> : <><FlaskRound size={15} /> {t('sc_btn')}</>}
        </button>
        {ok && !res.plans?.length && <a className="btn btn-ghost btn-sm" href="tel:155261"><Phone size={15} /> {t('call_vistaar')}</a>}
      </div>
    </div>
  )
}
