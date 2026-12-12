import React, { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Download, X, Bell } from 'lucide-react'
import { useInstall, standalone } from '../install.js'
import { askNotify, canNotify, welcome } from '../notify.js'
import Logo from './Logo.jsx'
import { useT } from '../i18n.js'

const KEY = 'installToastAt'

// A small install prompt: shows a few seconds after load, hides itself after 9 s, and once closed
// stays away for a week. Only when the browser can actually install. (Settings → App has the full how-to.)
// After installing, the phone gets one welcome notification. If the browser held back the permission
// prompt, the first open as an app shows a small "Get crop alerts" toast instead, and one tap sends it.
export default function InstallCard({ idle = true }) {
  const t = useT()
  const { canPrompt, installed, install } = useInstall()
  const [show, setShow] = useState(false)
  const [ask, setAsk] = useState(false)
  const done = () => { try { return !!localStorage.getItem('welcomed') } catch { return true } }
  useEffect(() => {
    const hello = () => welcome(t('wel_title'), t('wel_body'))
    window.addEventListener('ac-installed', hello)
    let a
    if (standalone() && !done() && canNotify()) {
      if (Notification.permission === 'granted') hello()
      else if (Notification.permission === 'default') a = setTimeout(() => setAsk(true), 1800)
    }
    return () => { window.removeEventListener('ac-installed', hello); clearTimeout(a) }
  }, [])
  const turnOn = async () => { setAsk(false); if (await askNotify()) welcome(t('wel_title'), t('wel_body')) }
  const skip = () => { setAsk(false); try { localStorage.setItem('welcomed', 'skip') } catch {} }
  const quietUntil = (() => { try { return +localStorage.getItem(KEY) || 0 } catch { return 0 } })()
  const can = canPrompt && !installed && Date.now() > quietUntil
  useEffect(() => {
    if (!can) return
    const a = setTimeout(() => setShow(true), 2500)
    const b = setTimeout(() => setShow(false), 11500)
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [can])
  const close = () => { setShow(false); try { localStorage.setItem(KEY, String(Date.now() + 7 * 864e5)) } catch {} }
  return (
    <AnimatePresence>
      {ask && idle && (
        <div className="install-wrap" key="wa">
        <motion.div className="install-toast" role="status" initial={{ opacity: 0, y: 24, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: .96 }} transition={{ type: 'spring', damping: 26, stiffness: 320 }}>
          <Logo size={22} />
          <span>{t('wel_ask')}</span>
          <button className="it-go" onClick={turnOn}><Bell size={13} /> {t('wel_on')}</button>
          <button className="it-x" onClick={skip} aria-label={t('not_now')}><X size={14} /></button>
        </motion.div>
        </div>
      )}
      {show && can && !ask && idle && (
        <div className="install-wrap" key="it">
        <motion.div className="install-toast" role="status" initial={{ opacity: 0, y: 24, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: .96 }} transition={{ type: 'spring', damping: 26, stiffness: 320 }}>
          <Logo size={22} />
          <span>{t('inst_title')}</span>
          <button className="it-go" onClick={() => { close(); install() }}><Download size={13} /> {t('inst_btn')}</button>
          <button className="it-x" onClick={close} aria-label={t('not_now')}><X size={14} /></button>
          <motion.i className="it-bar" initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} transition={{ duration: 9, ease: 'linear' }} />
        </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
