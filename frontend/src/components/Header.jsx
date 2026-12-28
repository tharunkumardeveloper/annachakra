import React, { useEffect, useState } from 'react'
import { Settings } from 'lucide-react'
import LanguagePicker from './LanguagePicker.jsx'
import { motion } from 'framer-motion'
import Logo from './Logo.jsx'
import { useT } from '../i18n.js'

export default function Header({ lang, onLangChange, onSettingsOpen, onHome, logoReady = true }) {
  const t = useT()
  // After the intro the logo is a plain picture: a shared layout id makes the animation library measure the page on every change
  const [settled, setSettled] = useState(logoReady)
  useEffect(() => { if (!logoReady || settled) return; const id = setTimeout(() => setSettled(true), 2000); return () => clearTimeout(id) }, [logoReady, settled])
  return (
    <header className="app-hdr" style={{
      position: 'sticky', top: 0, zIndex: 40,
      background: 'rgba(7,13,10,.74)',
      backdropFilter: 'blur(16px) saturate(140%)', WebkitBackdropFilter: 'blur(16px) saturate(140%)',
      borderBottom: '1px solid rgba(37,56,45,.55)',
    }}>
      <div className="hdr-in">
      {/* Brand */}
      <a href="/" onClick={(e) => { if (onHome && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); onHome() } }} aria-label="AnnaChakra home" style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none', color: 'inherit', minWidth: 0 }}>
        {/* Receives the logo from the intro animation (shared layoutId) */}
        <span style={{ width: 36, height: 36, flex: 'none', display: 'inline-flex' }}>
          {settled ? <Logo size="100%" /> : logoReady && (
            <motion.span layoutId="brand-logo" transition={{ type: 'spring', damping: 26, stiffness: 220 }}
              style={{ width: 36, height: 36, display: 'inline-flex' }}>
              <Logo size="100%" />
            </motion.span>
          )}
        </span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="wordmark">Anna<span className="wordmark-accent">Chakra</span></span>
          <span className="desktop-only" style={{ fontSize: 12, color: 'var(--tx3)', fontWeight: 500, lineHeight: 1 }}>
            {t('tagline')}
          </span>
        </div>
      </a>

      {/* Controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 'none' }}>
        <LanguagePicker lang={lang} onChange={onLangChange} />

        {/* Settings */}
        <button
          onClick={onSettingsOpen}
          style={{
            width: 40, height: 40, borderRadius: '50%',
            background: 'var(--s2)', border: '1.5px solid var(--ln2)',
            display: 'grid', placeItems: 'center',
            transition: 'border-color .2s, background .2s',
          }}
          aria-label={t('set_title')}
        >
          <Settings size={17} color="var(--tx2)" />
        </button>
      </div>
      </div>
    </header>
  )
}
