import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Hand, Bug, Microscope, Leaf, ChevronDown, ScanText, ExternalLink, PackageCheck } from 'lucide-react'
import { useT } from '../i18n.js'
import BottleCheck from './BottleCheck.jsx'
import CREDITS from '../treatCredits.json'

// kind -> icon, colour and label key. Flat line icons, one colour each.
export const KIND = {
  hand: { Icon: Hand, color: '#38bdf8', k: 'tk_hand' },
  trap: { Icon: Bug, color: '#f59e0b', k: 'tk_trap' },
  bio:  { Icon: Microscope, color: '#a78bfa', k: 'tk_bio' },
  neem: { Icon: Leaf, color: '#22c55e', k: 'tk_neem' },
}

function Item({ it, i, open, onOpen }) {
  const t = useT()
  const K = KIND[it.kind] || KIND.hand
  const [broken, setBroken] = useState(false)
  const cr = CREDITS[it.id]
  return (
    <motion.div layout className={`tr-item${open ? ' open' : ''}`} style={{ '--kc': K.color }}
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i, type: 'spring', damping: 24, stiffness: 260 }}>
      <button className="tr-row" onClick={onOpen} aria-expanded={open}>
        <span className="tr-photo">
          {cr && it.photo && !broken ? <img src={it.photo} alt="" loading="lazy" onError={() => setBroken(true)} />
            : <K.Icon size={22} strokeWidth={1.8} />}
          <span className="tr-n">{i + 1}</span>
        </span>
        <span className="tr-main">
          <span className="tr-kind"><K.Icon size={11} strokeWidth={2.2} /> {t(K.k)}</span>
          <span className="tr-name">{it.name}</span>
          <span className="tr-dose">{it.dose}</span>
        </span>
        <ChevronDown size={16} className="tr-chev" />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div className="tr-more" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22 }}>
            <p className="tr-what">{it.what}</p>
            <p className="tr-use"><b>{t('tr_how')}</b> {it.use}</p>
            <p className="tr-src">
              <a href={it.source_url} target="_blank" rel="noreferrer">{it.source} <ExternalLink size={10} /></a>
              {cr && <> · {t('photo')}: <a href={cr.page} target="_blank" rel="noreferrer">{cr.artist || 'Wikimedia Commons'}</a>, {cr.license}</>}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

// "What to use": by hand first, then traps, bio and neem inputs, each with a photo and its dose.
// Every dose comes from the Government lists on the server (NIPHM IPM packages, CIB&RC), never from the AI.
export function TreatList({ items }) {
  const t = useT()
  const [open, setOpen] = useState(-1)
  if (!items?.length) return null
  return (
    <div className="panel">
      <div className="panel-h"><PackageCheck size={14} /> {t('what_to_use')}</div>
      <div className="tr-list">
        {items.map((it, i) => <Item key={it.id} it={it} i={i} open={open === i} onOpen={() => setOpen(o => o === i ? -1 : i)} />)}
      </div>
      <p className="src-line">{t('tr_note')}</p>
    </div>
  )
}

// The bottle check is an option, not a fixed card: one quiet row that opens the label reader.
export function BottleOption({ crop, issue, cropLabel }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <div className={`opt-row-wrap${open ? ' open' : ''}`}>
      {!open ? (
        <button className="opt-row" onClick={() => setOpen(true)}>
          <span className="opt-ic"><ScanText size={16} /></span>
          <span className="opt-txt"><b>{t('bt_opt')}</b><small>{t('bt_opt_sub')}</small></span>
          <ChevronDown size={15} style={{ transform: 'rotate(-90deg)', color: 'var(--tx3)' }} />
        </button>
      ) : (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
          <BottleCheck crop={crop} issue={issue} cropLabel={cropLabel} compact onClose={() => setOpen(false)} autoOpen />
        </motion.div>
      )}
    </div>
  )
}

// A row of remedy photos, used where the problem is named (Today tab) and under a chat reply that
// recommends them. Tapping one opens the Treat tab with its dose and how-to.
export function RemedyStrip({ items, title, onOpen, small = false }) {
  const t = useT()
  if (!items?.length) return null
  return (
    <div className={`rem${small ? ' sm' : ''}`}>
      {title && <div className="rem-h"><PackageCheck size={13} /> {title}</div>}
      <div className="rem-row">
        {items.map((it, i) => <RemTile key={it.id} it={it} i={i} onOpen={onOpen} />)}
      </div>
      {!small && onOpen && <button className="rem-more linkish" onClick={onOpen}>{t('rem_more')} <ChevronDown size={12} style={{ transform: 'rotate(-90deg)' }} /></button>}
    </div>
  )
}

function RemTile({ it, i, onOpen }) {
  const t = useT()
  const K = KIND[it.kind] || KIND.hand
  const [broken, setBroken] = useState(false)
  const cr = CREDITS[it.id]
  return (
    <motion.button className="rem-tile" style={{ '--kc': K.color }} onClick={onOpen} disabled={!onOpen}
      initial={{ opacity: 0, y: 8, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.06 * i, type: 'spring', damping: 22, stiffness: 260 }}>
      <span className="rem-ph">
        {cr && it.photo && !broken ? <img src={it.photo} alt={it.name} loading="lazy" onError={() => setBroken(true)} /> : <K.Icon size={22} strokeWidth={1.8} />}
        <span className="rem-k"><K.Icon size={10} strokeWidth={2.4} /> {t(K.k)}</span>
      </span>
      <span className="rem-n">{it.name}</span>
    </motion.button>
  )
}
