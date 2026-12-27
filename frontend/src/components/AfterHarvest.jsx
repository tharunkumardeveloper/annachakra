import React, { useState } from 'react'
import { CheckCircle2, Scale, Pencil, ChevronRight, Sprout } from 'lucide-react'
import { useT } from '../i18n.js'
import { LS } from '../useStore.js'
import { localDay } from '../day.js'
import { num } from '../forecast.js'
import { record, keep, find, tally } from '../season.mjs'

// Forecast against what really came in. Shown when the crop is ready, and afterwards as the season's result.
export default function AfterHarvest({ farm, h, onSaved }) {
  const t = useT()
  const [all, setAll] = useState(() => LS.get('harvests', []))
  const done = find(all, farm)
  const [edit, setEdit] = useState(false)
  const [total, setTotal] = useState(done ? String(done.total) : '')
  const [acres, setAcres] = useState(String(done?.acres || farm.acres || 1))
  const [err, setErr] = useState('')
  const save = (e) => {
    e.preventDefault()
    if (total === '') return
    const r = record({ crop: farm.crop, district: farm.district.id, sown: farm.sown, h: done || h, total: +total, acres: +acres, at: localDay() })
    if (r.error) return setErr(r.error === 'high' ? 'ah_high' : 'ah_bad')
    const next = keep(LS.get('harvests', []), r)
    LS.set('harvests', next); setAll(next); setErr(''); setEdit(false); onSaved?.()
  }
  if (!done && !h) return null
  const sum = tally(all)
  return (
    <div className="hf ah">
      <div className="hf-h"><Scale size={16} /> <b>{t('ah_title')}</b></div>
      {done && !edit ? <>
        <div className={`wtr-say ${done.fit === 'below' ? 'soon' : 'wait'}`}><CheckCircle2 size={20} /> <b>{t(`ah_${done.fit}`)}</b></div>
        <p>{t('ah_res', { a: num(done.actual), b: num(done.likely), c: num(done.low), d: num(done.high) })}</p>
        {sum.m > 1 && <p>{t('ah_tally', { n: sum.n, m: sum.m })}</p>}
        {done.actual >= 0.1 && <p className="muted">{t('ah_next')}</p>}
        <div className="wtr-acts"><button className="tool" onClick={() => setEdit(true)}><Pencil size={14} /> {t('ah_edit')}</button></div>
        <a className="fs-plan" href="/plan"><Sprout size={15} /> {t('pl_next')} <ChevronRight size={14} /></a>
      </> : (
        <form onSubmit={save} className="hf-form">
          <label className="pl-f"><span>{t('ah_total')}</span><input type="number" inputMode="decimal" step="any" min="0" value={total} onChange={e => setTotal(e.target.value)} /></label>
          <label className="pl-f"><span>{t('ah_acres')}</span><input type="number" inputMode="decimal" step="any" min="0.05" max="1000" value={acres} onChange={e => setAcres(e.target.value)} /></label>
          {err && <p className="err">{t(err)}</p>}
          <button className="btn btn-primary btn-sm" disabled={total === ''}>{t('ah_save')}</button>
        </form>
      )}
    </div>
  )
}
