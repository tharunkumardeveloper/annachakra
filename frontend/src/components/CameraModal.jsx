import React, { useEffect, useRef, useState, useCallback } from 'react'
import { motion } from 'framer-motion'
import { X, SwitchCamera, Upload, CameraOff, Smartphone } from 'lucide-react'
import { useT } from '../i18n.js'
import { player } from '../speech.js'
import { LeafOutline } from './Welcome.jsx'

// Live camera for laptops/desktops (and any browser where the native camera
// picker isn't available). Mobile uses the OS camera via <input capture>.
export default function CameraModal({ onCapture, onClose, onUploadInstead, onNativeCamera, mode, auto }) {
  const t = useT()
  const touch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
  const videoRef  = useRef(null)
  const streamRef = useRef(null)
  const [devices, setDevices] = useState([])
  const [devIdx, setDevIdx]   = useState(0)
  const [ready, setReady]     = useState(false)
  const [error, setError]     = useState('')
  const [flash, setFlash]     = useState(false)

  const stopStream = () => {
    streamRef.current?.getTracks().forEach(t => t.stop())
    streamRef.current = null
  }

  // Start / switch camera
  useEffect(() => {
    let cancelled = false
    // Already streaming from the selected camera (first enumeration) — nothing to do
    const activeId = streamRef.current?.getVideoTracks()[0]?.getSettings().deviceId
    if (activeId && devices[devIdx]?.deviceId === activeId) return
    setReady(false)
    ;(async () => {
      try {
        stopStream()
        const deviceId = devices[devIdx]?.deviceId
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: deviceId
            ? { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }
            : { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        })
        if (cancelled) { stream.getTracks().forEach(t => t.stop()); return }
        streamRef.current = stream
        const v = videoRef.current
        v.srcObject = stream
        await v.play().catch(() => {})
        setReady(true)
        if (!devices.length) {
          // Labels/ids are only exposed after permission is granted
          const all = await navigator.mediaDevices.enumerateDevices()
          const cams = all.filter(d => d.kind === 'videoinput')
          if (!cancelled && cams.length > 1) {
            const activeId = stream.getVideoTracks()[0]?.getSettings().deviceId
            setDevices(cams)
            setDevIdx(Math.max(0, cams.findIndex(c => c.deviceId === activeId)))
          }
        }
      } catch (e) {
        if (cancelled) return
        setError(
          e?.name === 'NotAllowedError'  ? t('cam_blocked') :
          e?.name === 'NotFoundError'    ? t('cam_none') :
          e?.name === 'NotReadableError' ? t('cam_busy') :
                                           t('cam_fail')
        )
      }
    })()
    return () => { cancelled = true }
  }, [devIdx]) // eslint-disable-line react-hooks/exhaustive-deps

  // Always release the camera when the modal goes away
  useEffect(() => () => stopStream(), [])

  const capture = useCallback(() => {
    const v = videoRef.current
    if (!v || !ready || !v.videoWidth) return
    setFlash(true); setTimeout(() => setFlash(false), 180)
    const cv = document.createElement('canvas')
    cv.width = v.videoWidth; cv.height = v.videoHeight
    cv.getContext('2d').drawImage(v, 0, 0)
    cv.toBlob(blob => {
      cv.width = cv.height = 0
      if (!blob) return
      stopStream()
      onCapture(new File([blob], `capture-${Date.now()}.jpg`, { type: 'image/jpeg' }))
    }, 'image/jpeg', 0.92)
  }, [ready, onCapture])

  // Opened by voice: nobody can press the button, so it counts to three once Anna has finished speaking
  const [count, setCount] = useState(auto ? 4 : 0)
  useEffect(() => {
    if (!auto || !ready || error || !count) return
    const id = setTimeout(() => { if (player.state.speaking) return setCount(c => (c === 4 ? 4.5 : 4)); if (count === 1) capture(); setCount(Math.ceil(count) - 1) }, player.state.speaking ? 300 : 1000)
    return () => clearTimeout(id)
  }, [auto, ready, error, count, capture])

  // Keyboard: Space/Enter = shutter, Esc = close
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      else if ((e.key === ' ' || e.key === 'Enter') && ready) { e.preventDefault(); capture() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ready, capture, onClose])

  const corner = (pos) => ({
    position: 'absolute', width: 44, height: 44, borderColor: 'rgba(255,255,255,.9)', borderStyle: 'solid', borderWidth: 0,
    ...(pos.includes('t') ? { top: 22, borderTopWidth: 4 } : { bottom: 22, borderBottomWidth: 4 }),
    ...(pos.includes('l') ? { left: 22, borderLeftWidth: 4 } : { right: 22, borderRightWidth: 4 }),
    borderRadius: { tl: '14px 0 0 0', tr: '0 14px 0 0', bl: '0 0 0 14px', br: '0 0 14px 0' }[pos],
  })

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      onClick={e => e.target === e.currentTarget && onClose()}
      role="dialog" aria-modal="true" aria-label="Take a photo"
      style={{
        position: 'fixed', inset: 0, zIndex: 300,
        background: 'rgba(4,5,10,.82)', backdropFilter: 'blur(10px)',
        display: 'grid', placeItems: 'center', padding: 'max(16px, env(safe-area-inset-top)) 16px',
      }}
    >
      <motion.div
        initial={{ scale: .94, y: 16 }} animate={{ scale: 1, y: 0 }}
        transition={{ type: 'spring', damping: 24, stiffness: 300 }}
        className="card"
        style={{ width: 'min(720px, 100%)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}
      >
        {/* Top bar */}
        <div style={{ display: 'flex', alignItems: 'center', padding: '12px 14px', gap: 10 }}>
          <span className="eyebrow" style={{ flex: 1 }}>{touch ? t('cam_point') : `${t('cam_point')} · ${t('cam_space')}`}</span>
          {touch && onNativeCamera && (
            <button onClick={onNativeCamera} className="btn btn-ghost" style={{ minHeight: 40, padding: '0 12px', fontSize: 13, borderRadius: 12 }}>
              <Smartphone size={15} /> Camera app
            </button>
          )}
          <button onClick={onClose} aria-label="Close camera" className="btn btn-ghost" style={{ minHeight: 40, width: 40, padding: 0, borderRadius: 12 }}>
            <X size={18} />
          </button>
        </div>

        {/* Viewfinder */}
        <div className="cam-view" style={{ position: 'relative', background: '#000' }}>
          {!error && (
            <video
              ref={videoRef} playsInline muted autoPlay
              style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: ready ? 1 : 0, transition: 'opacity .3s' }}
            />
          )}
          {!error && ['tl', 'tr', 'bl', 'br'].map(p => <span key={p} style={corner(p)} />)}
          {!error && ready && mode === 'crop' && (
            <div className="cam-guide" aria-hidden="true"><LeafOutline size={180} /><span>{t('cam_fill')}</span></div>
          )}
          {!ready && !error && (
            <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: 'var(--tx2)', fontSize: 13 }}>
              Starting camera…
            </div>
          )}
          {error && (
            <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, padding: 28, textAlign: 'center' }}>
              <CameraOff size={34} color="var(--tx3)" />
              <p style={{ color: 'var(--tx2)', fontSize: 14, maxWidth: '38ch', lineHeight: 1.6 }}>{error}</p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                <button onClick={onUploadInstead} className="btn btn-primary" style={{ flex: 'none' }}>
                  <Upload size={17} /> Upload a photo
                </button>
                {onNativeCamera && (
                  <button onClick={onNativeCamera} className="btn btn-ghost" style={{ flex: 'none' }}>
                    <Smartphone size={17} /> Use camera app
                  </button>
                )}
              </div>
            </div>
          )}
          {ready && !error && count > 0 && count < 4 && <div className="cam-count" role="status" aria-label={t('sh_cam', { n: count })} key={count}>{count}</div>}
          {flash && <div style={{ position: 'absolute', inset: 0, background: '#fff', opacity: .7 }} />}
        </div>

        {/* Controls */}
        {!error && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', padding: '16px 18px calc(16px + env(safe-area-inset-bottom))' }}>
            <button onClick={onUploadInstead} className="btn btn-ghost" style={{ justifySelf: 'start', minHeight: 44, fontSize: 13.5 }}>
              <Upload size={16} /> Upload
            </button>
            <button
              onClick={capture} disabled={!ready} aria-label="Take photo"
              style={{
                width: 72, height: 72, borderRadius: '50%', padding: 5,
                border: '3px solid rgba(255,255,255,.9)', opacity: ready ? 1 : .4,
                transition: 'transform .12s', background: 'transparent',
              }}
              onMouseDown={e => (e.currentTarget.style.transform = 'scale(.92)')}
              onMouseUp={e => (e.currentTarget.style.transform = 'scale(1)')}
            >
              <span style={{ display: 'block', width: '100%', height: '100%', borderRadius: '50%', background: 'var(--brand)' }} />
            </button>
            {devices.length > 1 ? (
              <button onClick={() => setDevIdx(i => (i + 1) % devices.length)} aria-label="Switch camera" className="btn btn-ghost" style={{ justifySelf: 'end', minHeight: 44, width: 44, padding: 0 }}>
                <SwitchCamera size={18} />
              </button>
            ) : <span />}
          </div>
        )}
      </motion.div>
    </motion.div>
  )
}
