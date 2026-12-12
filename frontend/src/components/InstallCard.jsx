import React, { useState } from 'react'
import { motion } from 'framer-motion'
import { Download, Share, PlusSquare, CheckCircle2, X, MoreVertical } from 'lucide-react'
import { useInstall } from '../install.js'
import Logo from './Logo.jsx'
import { useT } from '../i18n.js'

const DISMISS_KEY = 'installBannerDismissed'

// variant="card"   → Settings → App (always explains how to install)
// variant="banner" → small, dismissible prompt on the home screen (only when the browser offers it)
export default function InstallCard({ variant = 'card' }) {
  const t = useT()
  const { canPrompt, installed, ios, install } = useInstall()
  const [hidden, setHidden] = useState(() => { try { return !!localStorage.getItem(DISMISS_KEY) } catch { return false } })

  if (variant === 'banner') {
    if (installed || hidden || !canPrompt) return null
    const dismiss = () => { try { localStorage.setItem(DISMISS_KEY, '1') } catch {} ; setHidden(true) }
    return (
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="card install-banner">
        <Logo size={34} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="install-title">{t('inst_title')}</div>
          <div className="install-sub">{t('inst_sub')}</div>
        </div>
        <button onClick={install} className="btn btn-primary install-btn"><Download size={15} /> {t('inst_btn')}</button>
        <button onClick={dismiss} aria-label={t('not_now')} className="install-x"><X size={16} /></button>
      </motion.div>
    )
  }

  return (
    <div className="card install-card">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Logo size={44} />
        <div style={{ flex: 1 }}>
          <div className="install-title">{t('inst_app')}</div>
          <div className="install-sub">{t('inst_app_sub')}</div>
        </div>
      </div>

      {installed ? (
        <div className="install-done"><CheckCircle2 size={16} /> {t('inst_done')}</div>
      ) : canPrompt ? (
        <button onClick={install} className="btn btn-primary" style={{ width: '100%' }}><Download size={17} /> {t('inst_app_btn')}</button>
      ) : ios ? (
        <ol className="install-steps">
          <li><span><Share size={14} /></span> <div>{t('inst_ios1')}</div></li>
          <li><span><PlusSquare size={14} /></span> <div>{t('inst_ios2')}</div></li>
          <li><span>✓</span> <div>{t('inst_ios3')}</div></li>
        </ol>
      ) : (
        <ol className="install-steps">
          <li><span><MoreVertical size={14} /></span> <div>{t('inst_and1')}</div></li>
          <li><span><Download size={14} /></span> <div>{t('inst_and2')}</div></li>
          <li><span>✓</span> <div>{t('inst_and3')}</div></li>
        </ol>
      )}
    </div>
  )
}
