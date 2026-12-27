import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { VolumeX, X } from 'lucide-react'
import { player } from '../speech.js'
import { useT } from '../i18n.js'

// Every Listen button uses the one player. When it cannot speak, silence would look like a broken button: say so.
export default function SpeechNotice() {
  const t = useT(), [n, setN] = useState(0)
  useEffect(() => player.subscribe(s => (s.failed ? setN(x => x + 1) : s.speaking && setN(0))), [])
  useEffect(() => { if (!n) return; const id = setTimeout(() => setN(0), 6000); return () => clearTimeout(id) }, [n])
  return createPortal(
    <div className="say-off" role="status">{n > 0 && <div key={n}><VolumeX size={18} /><span>{t('listen_off')}</span><button onClick={() => setN(0)} aria-label={t('close')}><X size={16} /></button></div>}</div>, document.body)
}
