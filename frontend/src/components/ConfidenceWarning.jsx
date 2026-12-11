import React from 'react'
import { motion } from 'framer-motion'
import { AlertCircle } from 'lucide-react'

// Low confidence: say so honestly and let the user pick the right answer
export default function ConfidenceWarning({ clsData, onConfirm }) {
  if (!clsData || clsData.confidence >= 0.6 || !clsData.alternatives?.length) return null
  const current = clsData.mode === 'crop' ? clsData.issue : clsData.label
  return (
    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="unsure">
      <div style={{ display: 'flex', gap: 9, alignItems: 'flex-start' }}>
        <AlertCircle size={16} color="#fbbf24" style={{ flexShrink: 0, marginTop: 1 }} />
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#fbbf24' }}>Not fully sure ({Math.round(clsData.confidence * 100)}%)</div>
          <div className="muted">A closer photo in daylight helps — or pick the right one:</div>
        </div>
      </div>
      <div className="chips">
        <button className="chip pick on" onClick={() => onConfirm(current)}>{current}</button>
        {clsData.alternatives.map(a => (
          <button key={a.label} className="chip pick" onClick={() => onConfirm(a.label)}>{a.label} ({Math.round(a.confidence * 100)}%)</button>
        ))}
      </div>
    </motion.div>
  )
}
