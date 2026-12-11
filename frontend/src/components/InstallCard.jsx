import React, { useState } from 'react'
import { motion } from 'framer-motion'
import { Download, Share, PlusSquare, CheckCircle2, X, MoreVertical } from 'lucide-react'
import { useInstall } from '../install.js'
import Logo from './Logo.jsx'

const DISMISS_KEY = 'installBannerDismissed'

// variant="card"   → Settings → App (always explains how to install)
// variant="banner" → small, dismissible prompt on the home screen (only when the browser offers it)
export default function InstallCard({ variant = 'card' }) {
  const { canPrompt, installed, ios, install } = useInstall()
  const [hidden, setHidden] = useState(() => { try { return !!localStorage.getItem(DISMISS_KEY) } catch { return false } })

  if (variant === 'banner') {
    if (installed || hidden || !canPrompt) return null
    const dismiss = () => { try { localStorage.setItem(DISMISS_KEY, '1') } catch {} ; setHidden(true) }
    return (
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="card install-banner">
        <Logo size={34} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="install-title">Install AnnaChakra</div>
          <div className="install-sub">Opens like an app, straight from your home screen</div>
        </div>
        <button onClick={install} className="btn btn-primary install-btn"><Download size={15} /> Install</button>
        <button onClick={dismiss} aria-label="Not now" className="install-x"><X size={16} /></button>
      </motion.div>
    )
  }

  return (
    <div className="card install-card">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Logo size={44} />
        <div style={{ flex: 1 }}>
          <div className="install-title">AnnaChakra as an app</div>
          <div className="install-sub">Home-screen icon, full screen, opens instantly</div>
        </div>
      </div>

      {installed ? (
        <div className="install-done"><CheckCircle2 size={16} /> Installed — open it from your home screen or app list.</div>
      ) : canPrompt ? (
        <button onClick={install} className="btn btn-primary" style={{ width: '100%' }}><Download size={17} /> Install app</button>
      ) : ios ? (
        <ol className="install-steps">
          <li><span><Share size={14} /></span> <div>Tap <b>Share</b> in Safari’s toolbar</div></li>
          <li><span><PlusSquare size={14} /></span> <div>Choose <b>Add to Home Screen</b></div></li>
          <li><span>✓</span> <div>Tap <b>Add</b> — done</div></li>
        </ol>
      ) : (
        <ol className="install-steps">
          <li><span><MoreVertical size={14} /></span> <div>Open your browser’s <b>menu</b> (⋮ or ⋯)</div></li>
          <li><span><Download size={14} /></span> <div>Choose <b>Install app</b> or <b>Add to Home screen</b></div></li>
          <li><span>✓</span> <div>Works in Chrome, Edge and Samsung Internet</div></li>
        </ol>
      )}
    </div>
  )
}
