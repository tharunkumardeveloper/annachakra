import React, { useState } from 'react'
import { Clock3, Thermometer } from 'lucide-react'
import { useT } from '../i18n.js'
import { WHEN, KEPT } from '../foodRules.js'

// Two taps that matter more than the photo: when was it cooked, and how has it been kept?
export default function FoodCheck({ onAnswer, answered }) {
  const t = useT()
  const [when, setWhen] = useState(answered?.when || '')
  const [kept, setKept] = useState(answered?.kept || '')
  const pick = (w, k) => { setWhen(w); setKept(k); if (w && k) onAnswer(w, k) }
  return (
    <div className="foodcheck">
      <div className="fc-q"><Clock3 size={14} /> {t('fc_when')}</div>
      <div className="fc-row">{WHEN.map(w => <button key={w} className={`chip-btn${when === w ? ' on' : ''}`} onClick={() => pick(w, kept)}>{t(`fc_${w}`)}</button>)}</div>
      <div className="fc-q"><Thermometer size={14} /> {t('fc_kept')}</div>
      <div className="fc-row">{KEPT.map(k => <button key={k} className={`chip-btn${kept === k ? ' on' : ''}`} onClick={() => pick(when, k)}>{t(`fc_${k}`)}</button>)}</div>
      {!(when && kept) && <p className="src-line" style={{ marginTop: 6 }}>{t('fc_why')}</p>}
    </div>
  )
}
