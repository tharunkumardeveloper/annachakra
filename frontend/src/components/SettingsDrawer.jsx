import React, { useEffect, useState } from 'react'
import { player } from '../speech.js'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Volume2, Play, Square, MapPin, Sun, Mic, Sprout, Gauge, Smartphone, LocateFixed, Bell, Trash2, Type, Download, CheckCircle2, ExternalLink, FlaskConical, QrCode, Languages, ShieldCheck, Leaf, Users, Save, Upload, UserRound } from 'lucide-react'
import { useT } from '../i18n.js'
import { VOICES, LANGUAGES, VOICE_PREVIEWS, TTS_SPEEDS } from '../constants.js'
import { locate } from './WeatherCard.jsx'
import LimitsPanel from './LimitsPanel.jsx'
import { useInstall } from '../install.js'
import { LS } from '../useStore.js'
import { FARM_CROPS, FARM_TYPES, WATER } from './FarmBrief.jsx'
import { askNotify, canNotify } from '../notify.js'
import { saveFarm } from '../plots.js'
import { saveCode, loadCode, downloadFile, restore } from '../backup.js'
import { localDay } from '../day.js'

export const toneKey = (tone) => `tone_${tone.toLowerCase().replace(/[^a-z]+/g, '_')}`
const TABS = [['voice', Mic], ['farm', Sprout], ['limits', Gauge], ['app', Smartphone]]

function Toggle({ on, onChange, icon, label, sub }) {
  return (
    <button className="s-row s-toggle" role="switch" aria-checked={!!on} onClick={() => onChange(!on)}>
      <span className="s-ic">{icon}</span><span className="s-l">{label}{sub && <small className="s-sub">{sub}</small>}</span>
      <span className={`st-sw${on ? ' on' : ''}`}><i /></span>
    </button>
  )
}
function Seg({ value, options, onChange }) {
  return (
    <div className="s-seg">
      {options.map(([v, l]) => (
        <button key={v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {value === v && <motion.span layoutId={`seg-${options.map(o => o[0]).join('')}`} className="s-seg-pill" transition={{ type: 'spring', damping: 28, stiffness: 380 }} />}
          <span>{l}</span>
        </button>
      ))}
    </div>
  )
}
const Row = ({ icon, label, children }) => (
  <div className="s-row"><span className="s-ic">{icon}</span><span className="s-l">{label}</span><span className="s-r">{children}</span></div>
)

function VoiceTab({ voice, onVoiceChange, lang, onLangChange, ttsSpeed, onSpeedChange, autoRead, onAutoRead }) {
  const t = useT()
  const [playing, setPlaying] = useState(false)
  const preview = async () => {
    if (playing) { player.stop(); setPlaying(false); return }
    setPlaying(true)
    await player.speak(VOICE_PREVIEWS[lang.code] || VOICE_PREVIEWS['en-IN'], { lang: lang.code, voice: voice.id, speed: ttsSpeed?.pace ?? 1, id: `preview:${voice.id}` })
    setPlaying(false)
  }
  return (
    <>
      <Row icon={<Languages size={15} />} label={t('out_lang')}>
        <select className="s-select" value={lang.code} onChange={e => onLangChange(LANGUAGES.find(l => l.code === e.target.value))}>
          {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.label}{l.label !== l.name ? ` · ${l.name}` : ''}</option>)}
        </select>
      </Row>
      <Row icon={<Mic size={15} />} label={t('voice_l')}>
        <select className="s-select" value={voice.id} onChange={e => { player.stop(); setPlaying(false); onVoiceChange(VOICES.find(v => v.id === e.target.value)) }}>
          {['Female', 'Male'].map(g => (
            <optgroup key={g} label={t(g === 'Male' ? 'g_male' : 'g_female')}>
              {VOICES.filter(v => v.gender === g).map(v => <option key={v.id} value={v.id}>{v.name} · {t(toneKey(v.tone))}</option>)}
            </optgroup>
          ))}
        </select>
        <button className="s-icon-btn" onClick={preview} aria-label={t('preview')}>{playing ? <Square size={13} /> : <Play size={13} />}</button>
      </Row>
      <Row icon={<Gauge size={15} />} label={t('speed')}>
        <Seg value={ttsSpeed?.id} onChange={id => onSpeedChange(TTS_SPEEDS.find(s => s.id === id))} options={TTS_SPEEDS.map(s => [s.id, t(`speed_${s.id}`)])} />
      </Row>
      <Toggle on={autoRead} onChange={onAutoRead} icon={<Volume2 size={15} />} label={t('auto_read')} />
      <a className="s-by" href="https://www.sarvam.ai" target="_blank" rel="noreferrer">
        <img src="/brand/sarvam.png" alt="" /> <span>{t('voice_by')} <b>Sarvam AI</b> · Bulbul · Saarika</span>
      </a>
    </>
  )
}

function FarmTab({ place, onPlaceChange, sprayLog, onRemoveSpray, passports }) {
  const t = useT()
  const [farm, setFarm] = useState(() => LS.get('farm', null) || { crop: 'tomato', sown: '' })
  const [busy, setBusy] = useState(false)
  const [alerts, setAlerts] = useState(() => canNotify() && LS.get('alertsOn', false))
  const [share, setShare] = useState(() => LS.get('shareNear', true) !== false)
  const save = (f) => { setFarm(f); saveFarm(f) }
  return (
    <>
      <Row icon={<MapPin size={15} />} label={t('farm_loc')}>
        <span className="s-val" title={place?.name}>{place ? place.name : t('loc_unset')}{place?.approx && <em className="s-tag">{t('approx')}</em>}</span>
        <button className="s-icon-btn" disabled={busy} aria-label={t('loc_use')} onClick={async () => { setBusy(true); try { onPlaceChange(await locate()) } catch {} setBusy(false) }}>
          <LocateFixed size={14} className={busy ? 'spin' : ''} /></button>
      </Row>
      <Row icon={<Sprout size={15} />} label={t('farm_crop')}>
        <select className="s-select" value={farm.crop} onChange={e => save({ ...farm, crop: e.target.value })}>
          {FARM_CROPS.map(c => <option key={c} value={c}>{t(`cn_${c}`)}</option>)}
        </select>
        <input className="s-date" type="date" value={farm.sown || ''} max={farm.planned ? undefined : localDay()} onChange={e => save({ ...farm, sown: e.target.value })} aria-label={t('farm_sown')} />
      </Row>
      <Row icon={<Leaf size={15} />} label={t('fs_q_type')}>
        <select className="s-select" value={farm.type || 'chemical'} onChange={e => save({ ...farm, type: e.target.value })}>
          {FARM_TYPES.map(v => <option key={v} value={v}>{t(`ft_${v}`)}</option>)}
        </select>
        <select className="s-select" value={farm.water || 'irrigated'} onChange={e => save({ ...farm, water: e.target.value })} aria-label={t('fs_q_water')}>
          {WATER.map(v => <option key={v} value={v}>{t(`fw_${v}`)}</option>)}
        </select>
      </Row>
      <Row icon={<UserRound size={15} />} label={t('expert_l')}>
        <input className="s-input" type="tel" inputMode="tel" defaultValue={LS.get('expertWa', '')} placeholder="98xxxxxx10" aria-label={t('expert_num_l')}
          onBlur={e => { const d = e.target.value.replace(/\D/g, ''); LS.set('expertWa', d.length >= 10 ? d : '') }} />
      </Row>
      <Toggle on={alerts} icon={<Bell size={15} />} label={t('alerts_l')}
        onChange={async (on) => { const ok = on ? await askNotify() : false; setAlerts(ok); LS.set('alertsOn', ok); window.dispatchEvent(new Event('farm-change')) }} />
      <Toggle on={share} icon={<Users size={15} />} label={t('share_near_l')} sub={t('share_near_d')}
        onChange={(on) => { setShare(on); LS.set('shareNear', on) }} />
      <div className="s-list">
        <div className="s-list-h"><FlaskConical size={13} /> {t('spray_log', { n: sprayLog.length })}</div>
        {sprayLog.length === 0 ? <p className="s-empty">{t('spray_none')}</p> : sprayLog.slice(0, 2).map(e => (
          <div key={e.ts} className="s-item"><span>{e.what}</span><small>{e.d}{e.phi ? ` · ${t('day_wait', { n: e.phi })}` : ''}</small>
            <button className="s-x" onClick={() => onRemoveSpray(e.ts)} aria-label={t('remove')}><X size={12} /></button></div>
        ))}
      </div>
      <div className="s-list">
        <div className="s-list-h"><QrCode size={13} /> {t('pp_issued', { n: passports.length })}</div>
        {passports.length === 0 ? <p className="s-empty">{t('pp_none')}</p> : passports.slice(0, 2).map(p => (
          <a key={p.id} href={`/p/${p.token}`} target="_blank" rel="noreferrer" className="s-item"><span>{p.crop}{p.grade ? ` · ${t('grade_n', { g: p.grade })}` : ''}</span><small>{new Date(p.ts).toLocaleDateString()}</small><ExternalLink size={12} /></a>
        ))}
      </div>
    </>
  )
}

// Backup: a short code (on our server, 180 days) or a file; restoring reloads the app with the saved data
function Backup() {
  const t = useT()
  const [code, setCode] = useState(() => LS.get('backupCode', ''))
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [typed, setTyped] = useState('')
  const fileRef = React.useRef(null)
  const make = async () => {
    setBusy(true); setMsg('')
    const r = await saveCode().catch(() => ({}))
    setBusy(false)
    if (r.code) { setCode(r.code); LS.set('backupCode', r.code) } else setMsg(r.enabled === false ? t('bk_off') : t('bk_fail'))
  }
  const fromCode = async () => {
    setBusy(true); setMsg('')
    const r = await loadCode(typed).catch(() => ({}))
    setBusy(false)
    if (r.data) { try { restore(r.data); location.reload() } catch { setMsg(t('bk_bad')) } } else setMsg(t('bk_none'))
  }
  const fromFile = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f) return
    try { restore(JSON.parse(await f.text())); location.reload() } catch { setMsg(t('bk_bad')) }
  }
  return (
    <div className="bk">
      <div className="bk-h"><Save size={15} /> <b>{t('bk_title')}</b></div>
      <p className="bk-sub">{t('bk_sub')}</p>
      <div className="bk-row">
        <button className="s-btn" onClick={make} disabled={busy}>{t(code ? 'bk_new_code' : 'bk_make')}</button>
        <button className="s-btn" onClick={downloadFile}><Download size={13} /> {t('bk_file')}</button>
      </div>
      {code && <p className="bk-code">{t('bk_your_code')} <b>{code}</b> <small>{t('bk_keep')}</small></p>}
      <div className="bk-row">
        <input className="s-input" value={typed} onChange={e => setTyped(e.target.value.toUpperCase())} placeholder="ABCD-2345" aria-label={t('bk_enter')} maxLength={9} autoComplete="off" />
        <button className="s-btn" onClick={fromCode} disabled={busy || typed.replace(/[^A-Z0-9]/g, '').length !== 8}>{t('bk_restore')}</button>
        <button className="s-btn" onClick={() => fileRef.current?.click()}><Upload size={13} /> {t('bk_from_file')}</button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={fromFile} />
      </div>
      {msg && <p className="bk-msg" role="status">{msg}</p>}
    </div>
  )
}

function AppTab({ sunlight, onSunlight }) {
  const t = useT()
  const { canPrompt, installed, ios, install } = useInstall()
  const [size, setSize] = useState(() => LS.get('textSize', 'm'))
  const [sure, setSure] = useState(false)
  useEffect(() => { document.documentElement.dataset.ts = size; LS.set('textSize', size) }, [size])
  const clear = () => {
    if (!sure) { setSure(true); setTimeout(() => setSure(false), 4000); return }
    ;['scanLog', 'ac-scancache', 'refPhotos', 'fieldWalks', 'lookalike', 'impact'].forEach(k => { try { localStorage.removeItem(k) } catch {} })
    location.reload()
  }
  return (
    <>
      <Row icon={<Download size={15} />} label={t('inst_app')}>
        {installed ? <span className="s-ok"><CheckCircle2 size={14} /> {t('inst_done_s')}</span>
          : canPrompt ? <button className="s-btn" onClick={install}>{t('inst_btn')}</button>
          : <span className="s-val s-wrap">{t(ios ? 'inst_ios_s' : 'inst_and_s')}</span>}
      </Row>
      <Row icon={<Type size={15} />} label={t('text_size')}>
        <Seg value={size} onChange={setSize} options={[['s', 'A−'], ['m', 'A'], ['l', 'A+']]} />
      </Row>
      <Toggle on={sunlight} onChange={onSunlight} icon={<Sun size={15} />} label={t('sunlight')} sub={t('sunlight_auto')} />
      <Backup />
      <Row icon={<Trash2 size={15} />} label={t('clear_data')}>
        <button className={`s-btn${sure ? ' warn' : ''}`} onClick={clear}>{sure ? t('clear_sure') : t('clear')}</button>
      </Row>
      <a className="s-row s-link" href="/film"><span className="s-ic"><Play size={15} /></span><span className="s-l">{t('film_link')}</span><ExternalLink size={13} /></a>
      <a className="s-row s-link" href="/accuracy"><span className="s-ic"><ShieldCheck size={15} /></span><span className="s-l">{t('acc_link')}</span><ExternalLink size={13} /></a>
      <p className="s-foot">{t('privacy_line')}</p>
    </>
  )
}

export default function SettingsDrawer(props) {
  const { open, onClose, usage } = props
  const t = useT()
  const [tab, setTab] = useState('voice')
  const close = () => { if (player.state.id?.startsWith('preview:')) player.stop(); onClose() }
  useEffect(() => {
    if (!open) return
    const k = (e) => e.key === 'Escape' && close()
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="s-bg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={e => e.target === e.currentTarget && close()}>
          <motion.div className="s-sheet" role="dialog" aria-label={t('set_title')}
            initial={{ y: 40, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 40, opacity: 0, scale: 0.98 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}>
            <div className="s-head">
              <b>{t('set_title')}</b>
              <button className="s-icon-btn" onClick={close} aria-label={t('close')}><X size={15} /></button>
            </div>
            <nav className="s-tabs" role="tablist">
              {TABS.map(([id, Icon]) => (
                <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
                  {tab === id && <motion.span layoutId="s-tab-pill" className="s-tab-pill" transition={{ type: 'spring', damping: 28, stiffness: 360 }} />}
                  <Icon size={15} /><span>{t(`set_${id}`)}</span>
                </button>
              ))}
            </nav>
            <div className="s-body">
              <AnimatePresence mode="wait">
                <motion.div key={tab} className="s-pane" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.16 }}>
                  {tab === 'voice' && <VoiceTab {...props} />}
                  {tab === 'farm' && <FarmTab {...props} sprayLog={props.sprayLog || []} passports={props.passports || []} />}
                  {tab === 'limits' && <LimitsPanel usage={usage} />}
                  {tab === 'app' && <AppTab {...props} />}
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
