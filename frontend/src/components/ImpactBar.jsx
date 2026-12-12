import React from 'react'
import { ScanLine, ShieldCheck, QrCode } from 'lucide-react'
import { useT } from '../i18n.js'

// Personal impact, kept on the device: only counts we actually know, never estimates
export default function ImpactBar({ impact }) {
  const t = useT()
  if (!impact.scans) return null      // nothing to show yet: no row of zeros
  const pills = [
    { I: ScanLine,    v: impact.scans,     l: impact.scans === 1 ? t('imp_scan') : t('imp_scans'), c: 'var(--tx2)' },
    impact.caught > 0 && { I: ShieldCheck, v: impact.caught, l: impact.caught === 1 ? t('imp_found1') : t('imp_found'), c: '#22c55e' },
    impact.passports > 0 && { I: QrCode, v: impact.passports, l: impact.passports === 1 ? t('imp_qr1') : t('imp_qr'), c: '#f97316' },
  ].filter(Boolean)
  return (
    <div className="impact">
      {pills.map(({ I, v, l, c }) => (
        <div key={l} className="impact-pill">
          <I size={13} color={c} /><b>{v}</b><span>{l}</span>
        </div>
      ))}
    </div>
  )
}
