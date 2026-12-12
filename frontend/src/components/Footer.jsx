import React from 'react'
import Logo from './Logo.jsx'
import { useT } from '../i18n.js'

// Compact credit line — sits at the end of the results column, so it never forces a page scroll.
export default function Footer() {
  const t = useT()
  return (
    <footer style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '6px 0 2px', textAlign: 'center' }}>
      <Logo size={18} />
      <span style={{ fontSize: 12, color: 'var(--tx3)' }}>
        {t('built_by')} <b style={{ color: 'var(--tx2)', fontWeight: 600 }}>Tharun Kumar C</b> · Snow Code 2026
      </span>
    </footer>
  )
}
