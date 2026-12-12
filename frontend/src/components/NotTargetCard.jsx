import React, { useState } from 'react'
import { motion } from 'framer-motion'
import { Volume2, ScanSearch, Camera, CheckCircle2, LayoutGrid, Images, CloudSun, ChevronRight } from 'lucide-react'
import { LENS_ICON, Tile } from '../icons.jsx'
import { MODES } from '../constants.js'
import { useT } from '../i18n.js'
import { Pager } from './ResultCard.jsx'
import Samples from './Samples.jsx'
import WeatherCard from './WeatherCard.jsx'

const SUGGEST = { plant: 'crop', produce: 'produce', food: 'food' }

// Shown when the photo isn't what the current lens looks for — and points to the right lens
export default function NotTargetCard({ cls, onListen, onSwitch }) {
  const t = useT()
  const want = t(`want_${cls.mode}`)
  // A drawing, a screen or a microscope slide: say why we won't judge it, whatever the AI's sentence says
  const fake = cls.photo_type && cls.photo_type !== 'photo'
  const msg = fake ? t('nt_not_photo', { want }) : cls.announce || t('nt_default', { want })
  const better = SUGGEST[cls.subject]
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12, borderColor: 'rgba(139,92,246,.35)' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <Tile icon={ScanSearch} color="#a78bfa" size={40} />
        <div>
          <div className="eyebrow" style={{ color: '#a78bfa', marginBottom: 4 }}>{t('nt_needs', { lens: t(cls.mode), want })}</div>
          <p style={{ fontSize: 14.5, lineHeight: 1.6, color: 'var(--tx)' }}>{msg}</p>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button onClick={() => onListen(msg)} className="btn btn-ghost btn-sm"><Volume2 size={16} /> {t('listen')}</button>
        {!fake && better && better !== cls.mode && (
          <button onClick={() => onSwitch(better)} className="btn btn-primary btn-sm" style={{ flex: 'none' }}>
            {React.createElement(LENS_ICON[better], { size: 16 })} {t('try_lens', { lens: t(better) })}
          </button>
        )}
      </div>
    </motion.div>
  )
}

// ── Edge-case result (wrong lens, a screen, a drawing, a face…) with the same tab menu as a real result,
// so the farmer is never left with one lonely card: This photo · Lenses · Samples · Weather (crop).
export function NotTargetResult({ cls, onListen, onSwitch, onPick, place, onPlace }) {
  const t = useT()
  const [tab, setTab] = useState('photo')
  const tips = [t(`hint_${cls.mode}`), t('ph_tip1'), t('ph_tip2'), t('ph_tip3')]
  const photo = (
    <div className="pager-stack">
      <NotTargetCard cls={cls} onListen={onListen} onSwitch={onSwitch} />
      <motion.div className="card nt-tips" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .08 }}>
        <div className="eyebrow"><Camera size={13} /> {t('ph_tips_t')}</div>
        <ul>{tips.map((x, i) => <li key={i}><CheckCircle2 size={14} /> <span>{x}</span></li>)}</ul>
      </motion.div>
    </div>
  )
  const lenses = (
    <div className="card nt-lenses">
      {MODES.map((m, i) => {
        const on = m.id === cls.mode
        return (
          <motion.button key={m.id} className={`nt-lens${on ? ' on' : ''}`} style={{ '--mc': m.color }} disabled={on}
            initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: .05 * i }}
            onClick={() => onSwitch(m.id)}>
            <Tile icon={LENS_ICON[m.id]} color={m.color} size={38} solid={on} />
            <span className="nt-lens-tx"><b>{t(m.id)}</b><small>{t(`hint_${m.id}`)}</small></span>
            {on ? <em>{t('nt_now')}</em> : <ChevronRight size={16} />}
          </motion.button>
        )
      })}
    </div>
  )
  const panels = [
    { id: 'photo', icon: <ScanSearch size={15} />, label: t('tab_photo'), body: photo },
    { id: 'lens', icon: <LayoutGrid size={15} />, label: t('tab_lenses'), body: lenses },
    { id: 'smp', icon: <Images size={15} />, label: t('tab_samples'), body: <Samples mode={cls.mode} onPick={onPick} /> },
    ...(cls.mode === 'crop' ? [{ id: 'wx', icon: <CloudSun size={15} />, label: t('tab_weather'), body: <WeatherCard place={place} onPlace={onPlace} /> }] : []),
  ]
  return <Pager panels={panels} tab={tab} setTab={setTab} kcc={cls.mode === 'crop'} />
}
