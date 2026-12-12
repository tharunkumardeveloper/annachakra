import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { STATUS, MODE, GRADE, SEVERITY } from '../constants.js'
import { useT } from '../i18n.js'
import { AlertTriangle, BadgeCheck, ScanSearch, Phone } from 'lucide-react'
import { LENS_ICON, STATUS_ICON, Tile } from '../icons.jsx'

const isImage = (f) => f && (f.type?.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(f.name || ''))

// Viewfinder corner, echoes the logo
function Corner({ pos, color }) {
  const v = pos[0] === 't' ? { top: 16, borderTopWidth: 3 } : { bottom: 16, borderBottomWidth: 3 }
  const h = pos[1] === 'l' ? { left: 16, borderLeftWidth: 3 } : { right: 16, borderRightWidth: 3 }
  const r = { tl: '12px 0 0 0', tr: '0 12px 0 0', bl: '0 0 0 12px', br: '0 0 12px 0' }[pos]
  return <span style={{ position: 'absolute', width: 34, height: 34, borderStyle: 'solid', borderWidth: 0, borderColor: color, borderRadius: r, transition: 'border-color .2s', ...v, ...h }} />
}

// One line under the name: the finding that matters most for this lens
function subline(c) {
  if (!c?.is_target) return 'Not what this lens looks for'
  if (c.mode === 'crop') return c.severity === 'none' ? 'Looks healthy' : `${SEVERITY[c.severity]?.label || 'Moderate'} ${c.issue_type === 'pest' ? 'pest attack' : c.issue_type === 'nutrient' ? 'deficiency' : 'infection'} · ${c.crop}`
  if (c.mode === 'produce') return `${GRADE[c.grade]?.label || 'Graded'} · ${c.shelf_ambient} days left`
  return c.safe === 'no' ? 'Not safe to eat' : c.safe === 'check' ? 'Check before eating' : `Safe · about ${c.days_left} day${c.days_left === 1 ? '' : 's'} left`
}
// Plain words instead of a percentage: farmers act on "very sure / not sure", not on 73 %.
// Calibrated on 93 real field photos: even when both models agree on a crop disease they are right about
// half the time, so a disease name is never shown as "very sure" (see README, Measured accuracy).
export const sureKey = (c) => (c.verify && !c.verify.agree) || c.confidence < 0.6 ? 'sure_low'
  : c.confidence >= 0.8 && c.mode !== 'crop' ? 'sure_high' : 'sure_mid'
const title = (c) => !c ? '' : c.mode === 'crop' && c.is_target ? c.issue : c.label

export default function CameraZone({ img64, clsData, phase, mode, onFile, onPick }) {
  const m = MODE[mode] || MODE.crop
  const t = useT()
  const [drag, setDrag] = useState(false)
  const binInfo = clsData ? (STATUS[clsData.status?.type] || STATUS.none) : null
  const hasResult = clsData && (phase === 'analysing' || phase === 'result')
  const busy = phase === 'classifying' || phase === 'analysing'

  const dropProps = {
    onDragOver:  (e) => { e.preventDefault(); if (!busy) setDrag(true) },
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDrag(false) },
    onDrop: (e) => {
      e.preventDefault(); setDrag(false)
      if (busy) return
      const f = [...(e.dataTransfer?.files || [])].find(isImage)
      if (f) onFile(f)
    },
  }

  return (
    <>
      {/* Idle — drop zone (tap/click opens the picker; drag & drop and paste work on PC) */}
      {!img64 && (
        <div
          {...dropProps}
          role="button" tabIndex={0}
          aria-label={`Add a photo — ${m.name}`}
          onClick={onPick}
          onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPick())}
          className="drop-zone"
          style={{
            margin: '4px 16px 0', borderRadius: 26, position: 'relative', overflow: 'hidden',
            background: drag
              ? `radial-gradient(circle at 50% 45%, ${m.color}38, rgba(12,20,16,.95) 70%)`
              : `radial-gradient(circle at 50% 40%, ${m.color}1c, rgba(12,20,16,.92) 70%)`,
            border: `1.5px ${drag ? 'solid' : 'dashed'} ${drag ? 'var(--ac)' : 'var(--ln2)'}`,
            cursor: 'pointer', display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 14, padding: 28, textAlign: 'center',
            transition: 'border-color .2s, background .3s',
          }}
        >
          {['tl', 'tr', 'bl', 'br'].map(p => <Corner key={p} pos={p} color={drag ? 'var(--ac)' : 'rgba(136,146,176,.35)'} />)}

          {/* Scan line */}
          <motion.div
            aria-hidden
            animate={{ top: ['18%', '82%', '18%'] }}
            transition={{ repeat: Infinity, duration: 4.5, ease: 'easeInOut' }}
            style={{ position: 'absolute', left: '14%', right: '14%', height: 2, borderRadius: 2,
              background: `linear-gradient(90deg, transparent, ${m.color}cc, rgba(234,179,8,.7), transparent)`,
              boxShadow: `0 0 18px ${m.color}88`, opacity: .55 }}
          />

          <motion.div
            animate={drag ? { scale: 1.12 } : { scale: [1, 1.05, 1] }}
            transition={drag ? { type: 'spring', damping: 12 } : { repeat: Infinity, duration: 2.6, ease: 'easeInOut' }}
            style={{ position: 'relative', borderRadius: 22, boxShadow: `0 10px 36px ${m.color}33` }}
          >
            <Tile icon={LENS_ICON[m.id]} color={m.color} size={72} />
          </motion.div>
          <div style={{ position: 'relative' }}>
            <p style={{ fontFamily: 'var(--fh)', fontWeight: 700, fontSize: 19, letterSpacing: '-.02em', color: 'var(--tx)' }}>
              {drag ? 'Drop it here' : t(`prompt_${m.id}`)}
            </p>
            <p style={{ color: 'var(--tx2)', fontSize: 13.5, maxWidth: '30ch', lineHeight: 1.55, marginTop: 6 }}>
              {t(`hint_${m.id}`)} {t('explain_aloud')}
            </p>
          </div>
          <small className="desktop-only" style={{ color: 'var(--tx3)', fontSize: 11.5, position: 'relative' }}>
            Drag &amp; drop · paste with Ctrl+V · or click to browse
          </small>
        </div>
      )}

      {/* Loaded — photo with result strip BELOW (no clipping, natural height) */}
      {img64 && (
        <div {...dropProps} className={`photo-frame${hasResult ? ' is-result' : ''}`} style={{
          margin: '4px 16px 0',
          borderRadius: 26,
          boxShadow: binInfo ? `0 12px 40px ${binInfo.glow}` : '0 12px 40px rgba(0,0,0,.35)',
          outline: drag ? '2px solid var(--ac)' : 'none', outlineOffset: 3,
          overflow: 'hidden',
          border: `1.5px solid ${binInfo ? binInfo.color + '88' : 'var(--ln2)'}`,
          background: '#000',
          display: 'flex',
          flexDirection: 'column',
        }}>
          {/* Photo — fixed 16:11 so it doesn't eat all screen */}
          <div className="photo" style={{ position: 'relative', overflow: 'hidden', background: '#000' }}>
            {/* Blurred copy fills the empty space instead of black bars */}
            <img src={img64} alt="" aria-hidden="true" className="photo-blur" />
            <img
              src={img64}
              alt="Your photo"
              style={{ position: 'relative', width: '100%', height: '100%', objectFit: 'contain' }}
            />

            {/* Classifying spinner */}
            <AnimatePresence>
              {phase === 'classifying' && (
                <motion.div
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  style={{
                    position: 'absolute', inset: 0,
                    background: 'rgba(0,0,0,.5)',
                    display: 'flex', flexDirection: 'column',
                    alignItems: 'center', justifyContent: 'center', gap: 12,
                    backdropFilter: 'blur(3px)',
                  }}
                >
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                    style={{
                      width: 44, height: 44, borderRadius: '50%',
                      border: '3px solid rgba(255,255,255,.12)',
                      borderTopColor: 'var(--ac)',
                    }}
                  />
                  <span style={{ color: 'rgba(255,255,255,.7)', fontSize: 13, fontWeight: 500 }}>
                    {mode === 'crop' ? 'Examining the plant…' : mode === 'produce' ? 'Grading the harvest…' : 'Checking the food…'}
                  </span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Top-3 confidence bar REMOVED — shown in composition card below instead */}
          </div>

          {/* Result strip — BELOW the photo, never overlapping */}
          <AnimatePresence>
            {hasResult && binInfo && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', damping: 22, stiffness: 280, delay: .05 }}
                className="result-strip"
                style={{
                  background: `linear-gradient(135deg, color-mix(in srgb, ${binInfo.color} 30%, #0c1410), color-mix(in srgb, ${binInfo.color} 12%, #0c1410))`,
                  borderTop: `1px solid color-mix(in srgb, ${binInfo.color} 55%, transparent)`,
                  padding: '14px 16px 14px',
                  display: 'flex', alignItems: 'flex-start', gap: 14,
                }}
              >
                <motion.div className="result-emoji"
                  initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: .15, type: 'spring', damping: 14 }}
                  style={{ flexShrink: 0 }}
                >
                  <Tile icon={STATUS_ICON[clsData.status?.type] || STATUS_ICON.watch} color={binInfo.color} size={46} solid />
                </motion.div>

                <div style={{ flex: 1, minWidth: 0, color: '#fff' }}>
                  <div className="result-name" style={{
                    fontFamily: 'var(--fh)', fontWeight: 800, fontSize: 21,
                    letterSpacing: '-.02em', textTransform: 'capitalize',
                    wordBreak: 'break-word',
                  }}>
                    {title(clsData)}
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 600, opacity: .93, marginTop: 3, textTransform: 'none' }}>
                    {subline(clsData)}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                    {clsData.is_target && (
                      <div className="sure-pill" title={`${Math.round(clsData.confidence * 100)}%`}>
                        {t(sureKey(clsData))}
                      </div>
                    )}
                    {clsData.source === 'onnx' && (
                      <div style={{ display: 'inline-flex', background: 'rgba(0,0,0,.3)', borderRadius: 999, padding: '3px 10px', fontSize: 10, fontWeight: 700 }}>
                        OFFLINE MODEL
                      </div>
                    )}
                    {clsData.mode === 'crop' && clsData.spreads && clsData.severity !== 'none' && (
                      <div style={{
                        display: 'inline-flex', alignItems: 'center', gap: 5,
                        background: 'rgba(0,0,0,.3)', border: '1px solid rgba(255,255,255,.25)',
                        borderRadius: 999, padding: '3px 10px', fontSize: 10, fontWeight: 700,
                        letterSpacing: '.04em', textTransform: 'uppercase',
                      }}>
                        <AlertTriangle size={11} /> Can spread
                      </div>
                    )}
                    {clsData.verify?.agree && (
                      <div className="verify-pill" title={`Checked by ${clsData.verify.models.join(' and ')}`}>
                        <BadgeCheck size={12} /> {t('agree_2')}
                      </div>
                    )}
                    {clsData.verify && !clsData.verify.agree && (
                      <div className="verify-pill warn" title={`${clsData.verify.models[1]} thinks: ${clsData.verify.other}`}>
                        <ScanSearch size={12} /> {t('second_opinion')}: {clsData.verify.other}
                      </div>
                    )}
                    {clsData.is_target && clsData.mode === 'crop' && sureKey(clsData) === 'sure_low' && (
                      <a className="verify-pill kcc" href="tel:18001801551" onClick={e => e.stopPropagation()}>
                        <Phone size={12} /> {t('call_kcc')}
                      </a>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Analysing label shown below photo while waiting for LLM */}
          {phase === 'analysing' && !hasResult && (
            <div style={{
              padding: '10px 16px', background: 'var(--s2)',
              display: 'flex', alignItems: 'center', gap: 8,
            }}>
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 1.2, ease: 'linear' }}
                style={{
                  width: 16, height: 16, borderRadius: '50%',
                  border: '2px solid rgba(255,255,255,.12)',
                  borderTopColor: 'var(--ac)', flexShrink: 0,
                }}
              />
              <span style={{ fontSize: 12.5, color: 'var(--tx3)' }}>Getting detailed analysis…</span>
            </div>
          )}
        </div>
      )}
    </>
  )
}
