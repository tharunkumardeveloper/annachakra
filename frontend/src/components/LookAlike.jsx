import React, { useEffect, useState, useContext } from 'react'
import { motion } from 'framer-motion'
import { GitCompare, Camera, CheckCircle2, ImageOff, HelpCircle } from 'lucide-react'
import { useT, LangCtx } from '../i18n.js'
import { tellApart } from '../api.js'
import { LS } from '../useStore.js'

// A reference photo of a named disease from Wikimedia Commons (free licences), cached on the phone.
// Several searches, best first; a result counts only if its file name names the disease.
const MEM = LS.get('refPhotos', {})
const SYN = { brinjal: 'eggplant', 'ladies finger': 'okra', bhindi: 'okra', chilli: 'chili pepper', paddy: 'rice', groundnut: 'peanut', capsicum: 'bell pepper' }
const STOP = new Set(['leaf', 'leaves', 'disease', 'plant', 'fruit', 'spot', 'spots', 'with', 'and', 'the', 'of', 'on'])
const api = (params) => fetch('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ format: 'json', origin: '*', ...params })).then(r => r.json())
async function refPhoto(crop, issue) {
  const key = `${crop}|${issue}`.toLowerCase()
  const hit = MEM[key]
  if (hit !== undefined && (hit || (MEM[key + '#t'] || 0) > Date.now() - 864e5)) return hit
  const c = String(crop || '').toLowerCase().trim()
  const cropEn = SYN[c] || c
  const bare = String(issue || '').toLowerCase().replace(new RegExp(`\\b(${[c, cropEn].filter(Boolean).join('|')})\\b`, 'g'), ' ').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim()
  const words = bare.split(' ').filter(w => w.length >= 3 && !STOP.has(w))
  const tries = [...new Set([`${bare} ${cropEn}`, `${cropEn} ${bare}`, words.length ? `${words.join(' ')} ${cropEn}` : '', bare])].filter(q => q.trim())
  let out = null
  try {
    // Gather candidates from each search, then prefer a file that names both the crop and the disease
    const seen = []
    for (const q of tries) {
      const j = await api({ action: 'query', list: 'search', srsearch: `${q} filetype:bitmap`, srnamespace: '6', srlimit: '8' })
      for (const r of j?.query?.search || []) if (!seen.includes(r.title)) seen.push(r.title)
      if (seen.some(tl => tl.toLowerCase().includes(cropEn.split(' ')[0]) && words.some(w => tl.toLowerCase().includes(w)))) break
    }
    const ok = (tl) => !/manual|catalog|seed co|journal|bulletin|\(\d{4}\)/.test(tl.toLowerCase())
    const has = (tl, w) => tl.toLowerCase().includes(w)
    const title = seen.find(tl => ok(tl) && has(tl, cropEn.split(' ')[0]) && (!words.length || words.some(w => has(tl, w))))
      || (words.length >= 2 && seen.find(tl => ok(tl) && words.filter(w => has(tl, w)).length >= 2))   // a generic word alone ("rot") could be any crop
    if (title) {
      const k = await api({ action: 'query', titles: title, prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '320' })
      const ii = Object.values(k?.query?.pages || {})[0]?.imageinfo?.[0]
      if (ii?.thumburl) out = { src: ii.thumburl, page: ii.descriptionurl, lic: ii.extmetadata?.LicenseShortName?.value || '' }
    }
  } catch { return null }
  MEM[key] = out; if (!out) MEM[key + '#t'] = Date.now()
  LS.set('refPhotos', MEM)
  return out
}

function Option({ crop, label, sub, onPick, picked, i, points }) {
  const t = useT()
  const [img, setImg] = useState(undefined)
  useEffect(() => {
    // a slow or failed search must not leave an empty box: after 6 s the card shows the name only
    let on = true
    const cap = setTimeout(() => on && setImg(v => (v === undefined ? null : v)), 6000)
    refPhoto(crop, label).then(r => on && setImg(r)).catch(() => on && setImg(null))
    return () => { on = false; clearTimeout(cap) }
  }, [crop, label])
  return (
    <div className="la-cell">
    <motion.button className={`la-opt${picked ? ' on' : ''}`} onClick={onPick}
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }} whileTap={{ scale: 0.97 }}>
      <span className={`la-img${img === null ? ' none' : ''}`}>
        {img ? <img src={img.src} alt="" loading="lazy" /> : img === null
          ? <span className="la-noimg"><ImageOff size={22} /><small>{t('la_no_photo')}</small></span>
          : <span className="la-shimmer" />}
        {picked && <CheckCircle2 className="la-tick" size={20} />}
      </span>
      <span className="la-name">{label}</span>
      {points > 0 && <span className="la-points">{t('la_points', { n: points })}</span>}
      {sub && <span className="la-sub">{sub}</span>}
    </motion.button>
      {img?.page && <a className="la-cr" href={img.page} target="_blank" rel="noreferrer">{t('ref_photo')} · {img.lic}</a>}
    </div>
  )
}

// Yes/no questions about signs the farmer can see; each YES points to one of the two names
function Questions({ cls, opts, answers, setAnswers }) {
  const t = useT(); const { lang } = useContext(LangCtx)
  const [qs, setQs] = useState(null)
  useEffect(() => {
    let on = true
    const key = `tellapart|${lang}|${cls.crop}|${opts.join('|')}`
    const hit = LS.get(key, null)
    if (hit) { setQs(hit); return }
    tellApart(cls, opts, lang).then(r => { if (!on) return; const q = r?.questions || []; setQs(q); if (q.length) LS.set(key, q) }).catch(() => on && setQs([]))
    return () => { on = false }
  }, [cls, opts.join('|'), lang])
  if (qs === null) return <p className="la-q-wait"><HelpCircle size={13} /> {t('la_q_loading')}</p>
  if (!qs.length) return null
  return (
    <div className="la-qs">
      <div className="la-q-head"><HelpCircle size={14} /> {t('la_q_title')}</div>
      {qs.map((q, i) => (
        <div key={i} className="la-q">
          <span>{q.q}</span>
          <div className="la-yn" role="group">
            {['yes', 'no'].map(v => (
              <button key={v} className={answers[i] === v ? 'on' : ''} aria-pressed={answers[i] === v}
                onClick={() => setAnswers(a => ({ ...a, [i]: a[i] === v ? undefined : v, qs }))}>{t(v === 'yes' ? 'yes' : 'no')}</button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

// When the two AIs disagree (or are not sure), the farmer's own eyes decide: compare reference photos, tap the match.
export default function LookAlike({ cls, onConfirm, onRetake }) {
  const t = useT()
  const [picked, setPicked] = useState('')
  const [answers, setAnswers] = useState({})
  const other = cls.verify && !cls.verify.agree ? cls.verify.other : (cls.alternatives?.[0]?.label || '')
  if (!other || cls.mode !== 'crop') return null
  const opts = [cls.issue, other].filter((v, i, a) => v && a.indexOf(v) === i).slice(0, 2)
  // answers only point; nothing is decided for the farmer
  // a NO to a sign of one name counts for the other one
  const points = Object.fromEntries(opts.map(o => [o, (answers.qs || []).filter((q, i) => (answers[i] === 'yes' && q.yes === o) || (answers[i] === 'no' && opts.includes(q.yes) && q.yes !== o)).length]))
  const pick = (o) => {
    setPicked(o)
    const log = LS.get('lookalike', [])
    LS.set('lookalike', [{ d: Date.now(), crop: cls.crop, ai: cls.issue, other, picked: o }, ...log].slice(0, 50))
    if (o !== cls.issue) onConfirm?.(o)
  }
  return (
    <div className="la">
      <div className="la-head"><GitCompare size={14} /> <b>{t('la_title')}</b></div>
      <p className="la-hint">{t('la_hint')}</p>
      <div className="la-grid">
        {opts.map((o, i) => <Option key={o} i={i} crop={cls.crop} label={o} sub={i === 0 ? t('la_ai1') : t('la_ai2')} picked={picked === o} points={points[o]} onPick={() => pick(o)} />)}
      </div>
      {opts.length === 2 && <Questions cls={cls} opts={opts} answers={answers} setAnswers={setAnswers} />}
      {opts.length === 2 && Object.entries(answers).some(([k, v]) => k !== 'qs' && v) && (() => {
        const [a, b] = opts.map(o => points[o] || 0)
        const lead = a === b ? '' : a > b ? opts[0] : opts[1]
        return <p className="la-lean">{lead ? <>{t('la_lean')} <b>{lead}</b>. {t('la_lean_tap')}</> : t('la_tie')}</p>
      })()}
      <button className="linkish la-retake" onClick={onRetake}><Camera size={13} /> {t('la_neither')}</button>
    </div>
  )
}
