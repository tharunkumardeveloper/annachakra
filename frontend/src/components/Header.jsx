import React from 'react'
import { Settings } from 'lucide-react'
import LanguagePicker from './LanguagePicker.jsx'
import { motion } from 'framer-motion'
import Logo from './Logo.jsx'
import { useT } from '../i18n.js'

export default function Header({ lang, onLangChange, onSettingsOpen, logoReady = true }) {
  const t = useT()
  return (
    <header style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '12px 16px', margin: '0 -0px',
      position: 'sticky', top: 0, zIndex: 40,
      background: 'rgba(7,13,10,.74)',
      backdropFilter: 'blur(16px) saturate(140%)', WebkitBackdropFilter: 'blur(16px) saturate(140%)',
      borderBottom: '1px solid rgba(37,56,45,.55)',
    }}>
      {/* Brand */}
      <a href="/" aria-label="AnnaChakra home" style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none', color: 'inherit', minWidth: 0 }}>
        {/* Receives the logo from the intro animation (shared layoutId) */}
        <span style={{ width: 36, height: 36, flex: 'none', display: 'inline-flex' }}>
          {logoReady && (
            <motion.span layoutId="brand-logo" transition={{ type: 'spring', damping: 26, stiffness: 220 }}
              style={{ width: 36, height: 36, display: 'inline-flex', filter: 'drop-shadow(0 4px 14px rgba(34,197,94,.35))' }}>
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
    </header>
  )
}
