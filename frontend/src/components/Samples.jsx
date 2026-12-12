import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Images } from 'lucide-react'
import { useT } from '../i18n.js'

let cache = null
const load = () => (cache ||= fetch('/samples/index.json').then(r => r.json()).catch(() => { cache = null; return [] }))

// No sick leaf, crate or leftovers to hand (a judge on a laptop)? One tap loads a real photo with its
// saved result, so the demo works instantly, even when the AI services are busy or the network is slow.
export default function Samples({ mode, onPick }) {
  const t = useT()
  const [all, setAll] = useState([])
  useEffect(() => { let live = true; load().then(d => live && setAll(d)); return () => { live = false } }, [])
  const list = all.filter(s => s.mode === mode)
  const name = (s) => t(`smp_${s.id.replace(/-/g, '_')}`)
  if (!list.length) return null
  return (
    <motion.div className="card samples" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <div className="samples-h"><Images size={15} /> {t('try_sample')}</div>
      <div className="samples-row">
        {list.map(s => (
          <button key={s.id} className="sample" onClick={() => onPick(s)} title={`${name(s)} · ${s.credit.author}, ${s.credit.license}`}>
            <img src={s.img} alt={name(s)} loading="lazy" />
            <span>{name(s)}</span>
          </button>
        ))}
      </div>
      <details className="samples-note">
        <summary>{t('sample_note')} <u>{t('photo_credits')}</u></summary>
        {list.map((s, i) => (
          <React.Fragment key={s.id}>{i ? ' · ' : ''}{name(s)}: <a href={s.credit.source} target="_blank" rel="noreferrer">{s.credit.author}</a>, <a href={s.credit.license_url} target="_blank" rel="noreferrer">{s.credit.license}</a></React.Fragment>
        ))}
      </details>
    </motion.div>
  )
}
