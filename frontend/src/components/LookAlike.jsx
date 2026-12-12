import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { GitCompare, Camera, CheckCircle2 } from 'lucide-react'
import { useT } from '../i18n.js'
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

function Option({ crop, label, sub, onPick, picked, i }) {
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
    <motion.button className={`la-opt${picked ? ' on' : ''}`} onClick={onPick}
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }} whileTap={{ scale: 0.97 }}>
      {img === null ? (picked && <CheckCircle2 className="la-tick inline" size={18} />) : (
        <span className="la-img">
          {img ? <img src={img.src} alt="" loading="lazy" /> : <span className="la-shimmer" />}
          {picked && <CheckCircle2 className="la-tick" size={20} />}
        </span>
      )}
      <span className="la-name">{label}</span>
      {sub && <span className="la-sub">{sub}</span>}
      {img?.page && <a className="la-cr" href={img.page} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}>{t('ref_photo')} · {img.lic}</a>}
    </motion.button>
  )
}

// When the two AIs disagree (or are not sure), the farmer's own eyes decide: compare reference photos, tap the match.
export default function LookAlike({ cls, onConfirm, onRetake }) {
  const t = useT()
  const [picked, setPicked] = useState('')
  const other = cls.verify && !cls.verify.agree ? cls.verify.other : (cls.alternatives?.[0]?.label || '')
  if (!other || cls.mode !== 'crop') return null
  const opts = [cls.issue, other].filter((v, i, a) => v && a.indexOf(v) === i).slice(0, 2)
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
        {opts.map((o, i) => <Option key={o} i={i} crop={cls.crop} label={o} sub={i === 0 ? t('la_ai1') : t('la_ai2')} picked={picked === o} onPick={() => pick(o)} />)}
      </div>
      <button className="linkish la-retake" onClick={onRetake}><Camera size={13} /> {t('la_neither')}</button>
    </div>
  )
}
