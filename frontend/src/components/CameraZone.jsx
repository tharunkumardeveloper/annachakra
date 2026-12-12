import React, { useState, useRef, useEffect, useCallback, useContext } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { STATUS, MODE } from '../constants.js'
import { useT, LangCtx } from '../i18n.js'
import { AlertTriangle, BadgeCheck, ScanSearch, Phone, Eye, EyeOff } from 'lucide-react'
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
function subline(c, t, lang) {
  if (!c?.is_target) return t('sub_not_target')
  if (c.mode === 'crop' && c.unconfirmed) return t('maybe_issue', { issue: (lang !== 'en-IN' && c.name_local) || c.issue })
  if (c.mode === 'crop') return c.severity === 'none' ? t('sub_healthy')
    : `${t(`sev_${c.severity}`)} ${t(c.issue_type === 'pest' ? 'sub_pest' : c.issue_type === 'nutrient' ? 'sub_nutrient' : 'sub_disease')} · ${(lang !== 'en-IN' && c.crop_local) || c.crop}`
  if (c.mode === 'produce') return `${t(`g_${c.grade}`)} · ${t('sub_days_left').replace('{n}', c.shelf_ambient)}`
  // cooked food: no "safe" until the farmer has said when it was cooked and how it was kept
  if (c.needs_history && !c.answers && c.safe !== 'no') return t('check_first')
  return c.safe === 'no' ? t('unsafe') : c.safe === 'check' ? t('check_first') : t('sub_safe_days').replace('{n}', c.days_left)
}
// What each numbered mark on the photo is: "1 ring spot · 2 rot patch" (labels come in the scan's language)
function legend(c) {
  if (c?.mode !== 'crop' || !c.boxes?.length || c.severity === 'none') return ''
  const l = (c.box_labels || []).slice(0, c.boxes.length)
  return l.some(Boolean) ? l.map((x, i) => `${i + 1} ${x || '…'}`).join(' · ') : ''
}
// Why the AI said so, in one glance: the first signs it saw (they come in the scan's language)
function why(c) {
  if (!c?.is_target || c.unconfirmed) return ''
  const list = c.mode === 'crop' ? (c.severity === 'none' ? [] : c.signs) : c.mode === 'produce' ? c.defects : c.spoilage_signs
  return (list || []).filter(Boolean).slice(0, 2).join(' · ')
}
// Plain words instead of a percentage: farmers act on "very sure / not sure", not on 73 %.
// Calibrated on 93 real field photos: even when both models agree on a crop disease they are right about
// half the time, so a disease name is never shown as "very sure" (see README, Measured accuracy).
export const sureKey = (c) => (c.verify && !c.verify.agree) || c.unconfirmed || c.subject_unsure || c.confidence < 0.6 ? 'sure_low'
  : c.confidence >= 0.8 && c.mode !== 'crop' ? 'sure_high' : 'sure_mid'
// For food and produce the confidence is about WHAT it is, not whether it is safe: say so on the badge
const sureLabel = (c, t) => t(c.mode === 'crop' ? sureKey(c) : `id_${sureKey(c)}`)
const title = (c, lang, t) => !c ? '' : c.is_target && c.unconfirmed ? t('maybe_healthy') : (lang !== 'en-IN' && c.is_target && c.name_local) ? c.name_local : c.mode === 'crop' && c.is_target ? c.issue : c.label

// The spots the AI based its answer on, drawn over the photo (boxes on a 0-1000 grid of the image).
// The photo is letterboxed (object-fit: contain), so boxes are placed on the image's on-screen rectangle.
function Marks({ boxes, labels = [], frame }) {
  const t = useT()
  const [rect, setRect] = useState(null)
  const [show, setShow] = useState(true)
  const measure = useCallback(() => {
    const box = frame.current, im = box?.querySelector('img.photo-main')
    if (!box || !im?.naturalWidth) return
    const cw = box.clientWidth, ch = box.clientHeight, k = Math.min(cw / im.naturalWidth, ch / im.naturalHeight)
    const w = im.naturalWidth * k, h = im.naturalHeight * k
    setRect({ left: (cw - w) / 2, top: (ch - h) / 2, width: w, height: h })
  }, [frame])
  useEffect(() => {
    measure()
    const im = frame.current?.querySelector('img.photo-main')
    im?.addEventListener('load', measure)
    const ro = new ResizeObserver(measure); frame.current && ro.observe(frame.current)
    return () => { ro.disconnect(); im?.removeEventListener('load', measure) }
  }, [measure, frame])
  if (!boxes?.length || !rect) return null
  return (
    <>
      {show && (
        <div className="marks" style={rect} aria-hidden="true">
          {boxes.map(([y0, x0, y1, x1], i) => (
            <motion.span key={i} className={`mark${y0 > 880 ? ' low' : ''}`} initial={{ opacity: 0, scale: 1.25 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3 + i * 0.12 }}
              style={{ top: `${y0 / 10}%`, left: `${x0 / 10}%`, height: `${(y1 - y0) / 10}%`, width: `${(x1 - x0) / 10}%` }}>
              <i>{i + 1}</i>
              {/* On a big photo the box says what it is; on a small one the legend under the name does */}
              {rect.width >= 260 && labels[i] && <em>{labels[i]}</em>}
            </motion.span>
          ))}
        </div>
      )}
      <button className="marks-toggle" aria-label={show ? t('marks_hide') : t('marks_show')} title={show ? t('marks_hide') : t('marks_show')} onClick={(e) => { e.stopPropagation(); setShow(v => !v) }} aria-pressed={show}>
        {show ? <EyeOff size={13} /> : <Eye size={13} />}<span>{show ? t('marks_hide') : t('marks_show')}</span>
      </button>
    </>
  )
}

export default function CameraZone({ img64, clsData, phase, mode, onFile, onPick }) {
  const m = MODE[mode] || MODE.crop
  const t = useT()
  const lang = useContext(LangCtx)
  const frame = useRef(null)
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
            background: `color-mix(in srgb, ${m.color} ${drag ? 14 : 5}%, #0c1410)`,
            border: `1.5px ${drag ? 'solid' : 'dashed'} ${drag ? 'var(--ac)' : 'var(--ln2)'}`,
            cursor: 'pointer', display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 12, padding: '20px 22px', textAlign: 'center',
            transition: 'border-color .2s, background .3s',
          }}
        >
          {['tl', 'tr', 'bl', 'br'].map(p => <Corner key={p} pos={p} color={drag ? 'var(--ac)' : 'rgba(136,146,176,.35)'} />)}

          <motion.div
            key={m.id} initial={{ scale: .6, opacity: 0, rotate: -12 }} animate={drag ? { scale: 1.12, opacity: 1, rotate: 0 } : { scale: 1, opacity: 1, rotate: 0 }}
            transition={{ type: 'spring', damping: 14, stiffness: 220 }}
            className="drop-icon" style={{ position: 'relative' }}
          >
            <Tile icon={LENS_ICON[m.id]} color={m.color} size={60} />
            {/* Scan line: sweeps the icon only, so it never runs through the text below */}
            <motion.div
              aria-hidden
              animate={{ top: ['8%', '88%', '8%'] }}
              transition={{ repeat: Infinity, duration: 3.2, ease: 'easeInOut' }}
              style={{ position: 'absolute', left: -10, right: -10, height: 2, borderRadius: 2, background: m.color, opacity: .55, pointerEvents: 'none' }}
            />
          </motion.div>
          <div style={{ position: 'relative' }}>
            <p className="drop-title" style={{ fontFamily: 'var(--fh)', fontWeight: 700, fontSize: 18, letterSpacing: '-.02em', color: 'var(--tx)' }}>
              {drag ? t('drop_here') : t(`prompt_${m.id}`)}
            </p>
            <p className="drop-hint" style={{ color: 'var(--tx2)', fontSize: 13.5, maxWidth: '30ch', lineHeight: 1.55, marginTop: 6 }}>
              {t(`hint_${m.id}`)} {t('explain_aloud')}
            </p>
          </div>
          <small className="desktop-only" style={{ color: 'var(--tx3)', fontSize: 12, position: 'relative' }}>
            {t('drop_hint')}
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
          <div className="photo" ref={frame} style={{ position: 'relative', overflow: 'hidden', background: '#000' }}>
            {/* Blurred copy fills the empty space instead of black bars */}
            <img src={img64} alt="" aria-hidden="true" className="photo-blur" />
            <img
              className="photo-main"
              src={img64}
              alt="Your photo"
              style={{ position: 'relative', width: '100%', height: '100%', objectFit: 'contain' }}
            />

            {hasResult && clsData?.mode === 'crop' && <Marks boxes={clsData.boxes} labels={clsData.box_labels} frame={frame} />}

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
                    {t(`busy_${mode}`)}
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
                  background: `color-mix(in srgb, ${binInfo.color} 16%, #0c1410)`,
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
                    {title(clsData, lang, t)}
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 600, opacity: .93, marginTop: 3, textTransform: 'none' }}>
                    {subline(clsData, t, lang)}
                  </div>
                  {legend(clsData) ? (
                    <div className="result-why"><span className="legend-k">{t('marked')}</span> {legend(clsData)}</div>
                  ) : why(clsData) && (
                    <div className="result-why">{t('seen')}: {why(clsData)}</div>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                    {clsData.is_target && (
                      <div className="sure-pill" title={`${Math.round(clsData.confidence * 100)}%`}>
                        {sureLabel(clsData, t)}
                      </div>
                    )}
                    {clsData.source === 'onnx' && (
                      <div style={{ display: 'inline-flex', background: 'rgba(0,0,0,.3)', borderRadius: 999, padding: '3px 10px', fontSize: 12, fontWeight: 700 }}>
                        {t('offline_model')}
                      </div>
                    )}
                    {clsData.mode === 'crop' && clsData.spreads && clsData.severity !== 'none' && (
                      <div style={{
                        display: 'inline-flex', alignItems: 'center', gap: 5,
                        background: 'rgba(0,0,0,.3)', border: '1px solid rgba(255,255,255,.25)',
                        borderRadius: 999, padding: '3px 10px', fontSize: 12, fontWeight: 700,
                        letterSpacing: '.04em', textTransform: 'uppercase',
                      }}>
                        <AlertTriangle size={11} /> {t('can_spread')}
                      </div>
                    )}
                    {clsData.verify?.agree && (
                      <div className="verify-pill" title={clsData.verify.models.join(' + ')}>
                        <BadgeCheck size={12} /> {t('agree_2')}
                      </div>
                    )}
                    {clsData.is_target && clsData.single && !clsData.sample && clsData.mode !== 'food' && (
                      <div className="verify-pill warn" title={t('one_model_tip')}>
                        <ScanSearch size={12} /> {t('one_model')}
                      </div>
                    )}
                    {clsData.verify && !clsData.verify.agree && (
                      <div className="verify-pill warn" title={`${clsData.verify.models[1]}: ${clsData.verify.other}`}>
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
              <span style={{ fontSize: 13, color: 'var(--tx2)' }}>{t('getting_detail')}</span>
            </div>
          )}
        </div>
      )}
    </>
  )
}
