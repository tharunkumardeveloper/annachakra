import React, { useContext, useRef, useState } from 'react'
import { Layers, Camera, AlertTriangle } from 'lucide-react'
import { useT, LangCtx } from '../i18n.js'
import { fileToJpeg } from '../photo.js'
import { scan as apiScan } from '../api.js'

const ORDER = 'ABCR'
// One photo shows one corner of a crate. Buyers sample a lot from several places, so we do too:
// three photos, and the lot gets the middle grade (the lower one if only two agree to differ).
export function lotGrade(grades) {
  const g = grades.filter(x => ORDER.includes(x)).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))
  if (!g.length) return null
  return g.length % 2 ? g[(g.length - 1) / 2] : g[g.length / 2]
}

// 'Roma tomatoes' and 'tomato' are the same lot; 'onion' is not
const words = (x) => new Set(String(x || '').toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2).map(w => w.replace(/(es|s)$/, '')))
const sameItem = (a, b) => { const A = words(a), B = words(b); return [...A].some(w => B.has(w)) }

export default function LotGrade({ cls }) {
  const t = useT(), lang = useContext(LangCtx)
  const input = useRef(null)
  const [more, setMore] = useState([])          // [{grade, item, ok}]
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  if (cls?.mode !== 'produce' || !cls.is_target || cls.sample) return null

  const pick = async (file) => {
    if (!file) return
    setErr(''); setBusy(true)
    try {
      const { data, bad } = await fileToJpeg(file)
      if (bad) { setErr(t(bad)); return }
      const r = await apiScan(data, lang, 'produce')
      if (!r || r.error) { setErr(r?.busy ? t('err_ai_busy') : t('err_scan')); return }
      // a photo of something else is shown but not counted
      setMore(m => [...m, { grade: r.grade, item: r.item || r.label, ok: !!(r.is_target && r.mode === 'produce' && r.grade && sameItem(r.item, cls.item)) }].slice(0, 2))
    } catch { setErr(t('err_read')) } finally { setBusy(false); if (input.current) input.current.value = '' }
  }

  const grades = [cls.grade, ...more.filter(m => m.ok).map(m => m.grade)]
  const lot = lotGrade(grades)
  const spread = grades.length > 1 && Math.max(...grades.map(g => ORDER.indexOf(g))) - Math.min(...grades.map(g => ORDER.indexOf(g))) >= 2
  return (
    <div className="panel lotgrade">
      <div className="panel-h"><Layers size={14} /> {t('lot_title')}</div>
      <div className="lot-row">
        {[cls, ...more].map((m, i) => (
          <span key={i} className={`lot-g${m.ok === false ? ' off' : ''}`} title={m.item}><b>{m.grade || '–'}</b><small>{t('lot_photo', { n: i + 1 })}</small></span>
        ))}
        {more.length < 2 && <button className="lot-add" disabled={busy} onClick={() => input.current?.click()}><Camera size={16} /><small>{busy ? t('lot_checking') : t('lot_add')}</small></button>}
      </div>
      {more.some(m => !m.ok) && <p className="fine">{t('lot_other')}</p>}
      {grades.length >= 2
        ? <p className="lot-res"><b>{t('lot_result', { g: lot, n: grades.length })}</b>{spread && <span className="lot-mixed"><AlertTriangle size={13} /> {t('lot_mixed')}</span>}</p>
        : <p className="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>{t('lot_sub')}</p>}
      {err && <p className="bt-err" role="alert">{err}</p>}
      <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={e => pick(e.target.files?.[0])} />
    </div>
  )
}
