import React from 'react'
import { Camera, Upload, ScanSearch, RotateCcw, Volume2, Square } from 'lucide-react'
import Dots from './Dots.jsx'
import { useT } from '../i18n.js'

// Mobile: pinned to the bottom (thumb zone). Desktop (≥960px): inline under the photo.
export default function BottomBar({ phase, notWaste, mode, onTakePhoto, onUpload, onAnalyse, onReset, speaking, canListen, onListen, onStop }) {
  // After a "not waste" photo (face, pet, screenshot…) go straight back to picking a new one
  const t = useT()
  const isIdle    = phase === 'idle' || (phase === 'result' && notWaste)
  const isLoading = phase === 'classifying' || phase === 'analysing'
  const isResult  = phase === 'result' && !notWaste

  return (
    <div className="action-bar">
      {isIdle && (
        <>
          <button onClick={onTakePhoto} className="btn btn-primary">
            <Camera size={19} /> {t('take_photo')}
          </button>
          <button onClick={onUpload} className="btn btn-ghost" style={{ flex: 1 }}>
            <Upload size={18} /> {t('upload')}
          </button>
        </>
      )}

      {!isIdle && !isResult && (
        <button onClick={isLoading ? undefined : onAnalyse} disabled={isLoading} className="btn btn-primary">
          {isLoading
            ? <><Dots color="#fff" />&nbsp;{phase === 'classifying' ? t('looking') : t('writing')}</>
            : <><ScanSearch size={19} /> {mode === 'crop' ? t('diagnose') : mode === 'produce' ? t('grade_harvest') : t('check_food')}</>}
        </button>
      )}

      {isResult && (
        <>
          {canListen && (
            <button onClick={speaking ? onStop : onListen}
              className={`btn btn-ghost bar-listen${speaking ? ' is-on' : ''}`}
              aria-label={speaking ? t('stop_reading') : t('read_aloud')}>
              {speaking ? <Square size={17} /> : <Volume2 size={18} />}
              <span className="bar-listen-label">{speaking ? t('stop') : t('listen')}</span>
            </button>
          )}
          <button onClick={onReset} className="btn btn-primary">
            <Camera size={18} /> {t('scan_another')}
          </button>
        </>
      )}

      {!isIdle && !isResult && (
        <button onClick={onReset} disabled={isLoading} aria-label="Start over" title="Start over" className="btn btn-ghost btn-icon">
          <RotateCcw size={18} />
        </button>
      )}
    </div>
  )
}
