import React, { useState } from 'react'
import { player } from '../speech.js'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Volume2, Play, Square, MapPin, Gauge, Search, Sun } from 'lucide-react'
import { useT } from '../i18n.js'
import { VOICES, LANGUAGES, VOICE_PREVIEWS, TTS_SPEEDS } from '../constants.js'
import { locate } from './WeatherCard.jsx'
import LimitsPanel from './LimitsPanel.jsx'
import InstallCard from './InstallCard.jsx'

// ── Single voice card ──────────────────────────────────────────────────────
function VoiceCard({ v, active, onSelect, onPreview, playingId }) {
  const isPlaying = playingId === v.id
  return (
    <motion.div
      whileTap={{ scale: 0.96 }}
      onClick={() => onSelect(v)}
      style={{
        background: active ? 'var(--acs)' : 'var(--s2)',
        border: `1.5px solid ${active ? 'var(--ac)' : 'var(--ln2)'}`,
        borderRadius: 14, padding: '10px 11px',
        cursor: 'pointer', transition: 'border-color .15s, background .15s',
        display: 'flex', flexDirection: 'column', gap: 7, position: 'relative',
      }}
    >
      {/* Active dot */}
      {active && (
        <div style={{
          position: 'absolute', top: 7, right: 7,
          width: 7, height: 7, borderRadius: '50%', background: 'var(--ac)',
        }} />
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{
          width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
          background: active ? 'var(--acg)' : 'var(--s3)',
          border: active ? '2px solid var(--ac)' : '1px solid var(--ln2)',
          display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 700, color: active ? 'var(--ac)' : 'var(--tx2)',
        }}>
          {v.name.slice(0, 1)}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: active ? 'var(--ac)' : 'var(--tx)', lineHeight: 1.2 }}>{v.name}</div>
          <div style={{ fontSize: 10, color: 'var(--tx3)', marginTop: 1 }}>{v.tone}</div>
        </div>
      </div>

      {/* Preview button — tapping immediately plays */}
      <button
        onClick={e => { e.stopPropagation(); onPreview(v) }}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
          background: isPlaying ? 'var(--acg)' : 'var(--s3)',
          border: `1px solid ${isPlaying ? 'var(--ac)' : 'var(--ln2)'}`,
          borderRadius: 8, padding: '5px 8px',
          fontSize: 11, fontWeight: 600,
          color: isPlaying ? 'var(--ac)' : 'var(--tx3)',
          transition: 'all .15s',
        }}
      >
        {isPlaying
          ? <><Square size={10} fill="currentColor" /> Playing</>
          : <><Play size={10} fill="currentColor" /> Preview</>
        }
      </button>
    </motion.div>
  )
}

function Toggle({ on, onChange, icon, label, hint }) {
  return (
    <button className="set-toggle" role="switch" aria-checked={!!on} onClick={() => onChange(!on)}>
      <span className="st-ic">{icon}</span>
      <span style={{ flex: 1, textAlign: 'left' }}><b>{label}</b><small>{hint}</small></span>
      <span className={`st-sw${on ? ' on' : ''}`}><i /></span>
    </button>
  )
}

// ── Main drawer ────────────────────────────────────────────────────────────
export default function SettingsDrawer({
  open, onClose,
  voice, onVoiceChange,
  lang, onLangChange,
  ttsSpeed, onSpeedChange,
  autoRead, onAutoRead, sunlight, onSunlight,
  place, onPlaceChange, sprayLog = [], onRemoveSpray, passports = [],
  usage,
}) {
  const t = useT()
  const [tab, setTab]           = useState('voice')
  const [genderTab, setGender]  = useState('all')   // all | Male | Female
  const [search, setSearch]     = useState('')
  const [playingId, setPlayingId] = useState(null)

  // ── Preview: plays immediately via the shared player (cached → free replays)
  const handlePreview = async (v) => {
    if (playingId === v.id) { player.stop(); setPlayingId(null); return }  // toggle off
    setPlayingId(v.id)
    await player.speak(VOICE_PREVIEWS[lang.code] || VOICE_PREVIEWS['en-IN'], {
      lang: lang.code, voice: v.id, speed: ttsSpeed?.pace ?? 1, id: `preview:${v.id}`,
    })
    setPlayingId(cur => (cur === v.id ? null : cur))
  }

  // Only stop if a preview is what's playing — closing the drawer must not cut off "Read aloud"
  const stopPreview = () => {
    if (player.state.id?.startsWith('preview:')) player.stop()
    setPlayingId(null)
  }

  // Filter voices
  const filtered = VOICES.filter(v => {
    const matchGender = genderTab === 'all' || v.gender === genderTab
    const matchSearch = !search || v.name.toLowerCase().includes(search.toLowerCase()) || v.tone.toLowerCase().includes(search.toLowerCase())
    return matchGender && matchSearch
  })

  const tabStyle = (t) => ({
    flex: 1, padding: '8px 0', fontSize: 12, fontWeight: 600, borderRadius: 8,
    background: tab === t ? 'var(--s3)' : 'transparent',
    color: tab === t ? 'var(--tx)' : 'var(--tx3)',
    border: tab === t ? '1px solid var(--ln2)' : '1px solid transparent',
    transition: 'all .2s',
  })

  const gTabStyle = (t) => ({
    flex: 1, padding: '6px 0', fontSize: 11.5, fontWeight: 600, borderRadius: 7,
    background: genderTab === t ? 'var(--acs)' : 'transparent',
    color: genderTab === t ? 'var(--ac)' : 'var(--tx3)',
    border: genderTab === t ? '1px solid var(--acg)' : '1px solid transparent',
    transition: 'all .15s',
  })

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={e => { if (e.target === e.currentTarget) { stopPreview(); onClose() } }}
          style={{
            position: 'fixed', inset: 0, zIndex: 200,
            background: 'rgba(0,0,0,.65)',
            backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)',
            display: 'flex', alignItems: 'flex-end',
          }}
        >
          <motion.div
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%', maxWidth: 430, margin: '0 auto',
              background: 'var(--s1)', borderRadius: '20px 20px 0 0',
              border: '1px solid var(--ln2)', borderBottom: 'none',
              maxHeight: '92svh', display: 'flex', flexDirection: 'column',
              paddingBottom: `calc(16px + env(safe-area-inset-bottom))`,
            }}
          >
            {/* Handle */}
            <div style={{ padding: '12px 16px 0', flexShrink: 0 }}>
              <div style={{ width: 36, height: 4, borderRadius: 999, background: 'var(--ln2)', margin: '0 auto 12px' }} />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <span style={{ fontFamily: 'var(--fh)', fontWeight: 700, fontSize: 17 }}>Settings</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button
                    onClick={() => { stopPreview(); onClose() }}
                    style={{ width: 30, height: 30, borderRadius: '50%', background: 'var(--s3)', display: 'grid', placeItems: 'center' }}
                  >
                    <X size={15} color="var(--tx2)" />
                  </button>
                </div>
              </div>

              {/* Main tabs */}
              <div style={{ display: 'flex', gap: 5, background: 'var(--s2)', borderRadius: 10, padding: 4, marginBottom: 2 }}>
                <button style={tabStyle('voice')} onClick={() => setTab('voice')}>🎙 Voice</button>
                <button style={tabStyle('farm')}  onClick={() => setTab('farm')}>🌾 Farm</button>
                <button style={tabStyle('limits')} onClick={() => setTab('limits')}>📊 Limits</button>
                <button style={tabStyle('app')}    onClick={() => setTab('app')}>📲 App</button>
              </div>
            </div>

            {/* Scrollable content */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '12px 16px 0' }}>

              {/* ── VOICE TAB ─────────────────────────────────── */}
              {tab === 'voice' && (
                <>
                  {/* Language grid */}
                  <div style={{ marginBottom: 14 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.07em', color: 'var(--tx3)', marginBottom: 8 }}>
                      Output language
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
                      {LANGUAGES.map(l => (
                        <button key={l.code} onClick={() => onLangChange(l)} style={{
                          padding: '7px 4px', borderRadius: 10, fontSize: 11, fontWeight: 600,
                          background: lang.code === l.code ? 'var(--acs)' : 'var(--s2)',
                          border: `1.5px solid ${lang.code === l.code ? 'var(--ac)' : 'var(--ln2)'}`,
                          color: lang.code === l.code ? 'var(--ac)' : 'var(--tx2)',
                          transition: 'all .15s', textAlign: 'center',
                        }}>
                          <div>{l.short}</div>
                          <div style={{ fontSize: 8.5, opacity: .7, marginTop: 1 }}>{l.label}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Reading + display */}
                  <div className="set-toggles">
                    <Toggle on={autoRead} onChange={onAutoRead} icon={<Volume2 size={15} />} label={t('auto_read')} hint={t('auto_read_h')} />
                    <Toggle on={sunlight} onChange={onSunlight} icon={<Sun size={15} />} label={t('sunlight')} hint={t('sunlight_h')} />
                  </div>

                  {/* Speed */}
                  <div style={{ marginBottom: 14 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 7 }}>
                      <Gauge size={11} color="var(--tx3)" />
                      <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.07em', color: 'var(--tx3)' }}>Speed</span>
                    </div>
                    <div style={{ display: 'flex', gap: 7 }}>
                      {TTS_SPEEDS.map(s => (
                        <button key={s.id} onClick={() => onSpeedChange(s)} style={{
                          flex: 1, padding: '8px 0', borderRadius: 10, fontSize: 13, fontWeight: 600,
                          background: ttsSpeed?.id === s.id ? 'var(--acs)' : 'var(--s2)',
                          border: `1.5px solid ${ttsSpeed?.id === s.id ? 'var(--ac)' : 'var(--ln2)'}`,
                          color: ttsSpeed?.id === s.id ? 'var(--ac)' : 'var(--tx2)',
                          transition: 'all .15s',
                        }}>{s.label}</button>
                      ))}
                    </div>
                  </div>

                  {/* Voice section header */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                    <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.07em', color: 'var(--tx3)' }}>
                      Voice · {voice.name} selected
                    </span>
                    <span style={{ fontSize: 10, color: 'var(--tx3)' }}>{filtered.length} voices</span>
                  </div>

                  {/* Gender filter + search row */}
                  <div style={{ display: 'flex', gap: 7, marginBottom: 10, alignItems: 'center' }}>
                    <div style={{ display: 'flex', flex: 1, gap: 5, background: 'var(--s2)', borderRadius: 9, padding: 3 }}>
                      {['all', 'Male', 'Female'].map(g => (
                        <button key={g} style={gTabStyle(g)} onClick={() => setGender(g)}>
                          {g === 'all' ? 'All' : g === 'Male' ? '👨 Male' : '👩 Female'}
                        </button>
                      ))}
                    </div>
                    <div style={{ position: 'relative', flexShrink: 0 }}>
                      <Search size={12} color="var(--tx3)" style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)' }} />
                      <input
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        placeholder="Search…"
                        style={{
                          background: 'var(--s2)', border: '1px solid var(--ln2)',
                          borderRadius: 9, padding: '7px 10px 7px 26px',
                          fontSize: 12, color: 'var(--tx)', width: 90, outline: 'none',
                        }}
                      />
                    </div>
                  </div>

                  {/* Voice grid — 2 col */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, paddingBottom: 8 }}>
                    {filtered.map(v => (
                      <VoiceCard
                        key={v.id} v={v}
                        active={voice.id === v.id}
                        onSelect={(v) => { onVoiceChange(v); stopPreview() }}
                        onPreview={handlePreview}
                        playingId={playingId}
                      />
                    ))}
                    {filtered.length === 0 && (
                      <div style={{ gridColumn: '1/-1', textAlign: 'center', color: 'var(--tx3)', fontSize: 13, padding: '20px 0' }}>
                        No voices match "{search}"
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* ── FARM TAB ──────────────────────────────────── */}
              {tab === 'farm' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <div className="eyebrow" style={{ marginBottom: 8 }}>Farm location</div>
                    <div className="card" style={{ padding: 12, display: 'flex', alignItems: 'center', gap: 10 }}>
                      <MapPin size={15} color="var(--brand-a)" />
                      <div style={{ flex: 1, fontSize: 13.5 }}>{place ? place.name : 'Not set — used for the spray window'}</div>
                      <button className="btn btn-ghost btn-sm" onClick={async () => { try { onPlaceChange(await locate()) } catch {} }}>{place ? 'Update' : 'Use my location'}</button>
                    </div>
                  </div>
                  <div>
                    <div className="eyebrow" style={{ marginBottom: 8 }}>Spray &amp; input log ({sprayLog.length})</div>
                    {sprayLog.length === 0 && <p className="muted">Nothing logged yet. In Crop Doctor, tap “I sprayed this”.</p>}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {sprayLog.map(e => (
                        <div key={e.ts} className="card" style={{ padding: '9px 12px', display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span>🧪</span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 13, fontWeight: 600 }}>{e.what}</div>
                            <div className="muted">{e.crop ? `${e.crop} · ` : ''}{e.d}{e.phi ? ` · ${e.phi}-day wait` : ''}</div>
                          </div>
                          <button className="mini-btn" onClick={() => onRemoveSpray(e.ts)} aria-label="Remove"><X size={12} /></button>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="eyebrow" style={{ marginBottom: 8 }}>Farm Passports issued ({passports.length})</div>
                    {passports.length === 0 && <p className="muted">Grade a harvest, then tap “Create Farm Passport”.</p>}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {passports.map(p => (
                        <a key={p.id} href={`/p/${p.token}`} target="_blank" rel="noreferrer" className="card" style={{ padding: '9px 12px', display: 'flex', alignItems: 'center', gap: 10, color: 'inherit', textDecoration: 'none' }}>
                          <span>🧾</span>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: 13, fontWeight: 600 }}>{p.crop}{p.grade ? ` · Grade ${p.grade}` : ''}</div>
                            <div className="muted">{p.id} · {new Date(p.ts).toLocaleDateString()}</div>
                          </div>
                        </a>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ── LIMITS TAB ─────────────────────────────────── */}
              {tab === 'limits' && <LimitsPanel usage={usage} />}

              {/* ── APP TAB ────────────────────────────────────── */}
              {tab === 'app' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingBottom: 8 }}>
                  <InstallCard variant="card" />
                  <div className="card" style={{ padding: '14px 16px' }}>
                    <div style={{ fontFamily: 'var(--fh)', fontWeight: 700, fontSize: 15, marginBottom: 10 }}>How to use it</div>
                    <ol className="howto">
                      <li>Pick a <b>lens</b>: Crop Doctor, Harvest Grade or Food Saver.</li>
                      <li><b>One subject per photo</b>, close up and in daylight.</li>
                      <li>Tap <b>Scan</b> — you’ll hear the finding straight away, then what to do.</li>
                      <li>Not sure? Pick the right answer from the suggestions, or <b>ask a follow-up</b>.</li>
                      <li>Change the <b>language</b> at the top — the result and voice switch too.</li>
                      <li>Grade a harvest and create a <b>Farm Passport</b> QR so buyers can trace it.</li>
                      <li>Your photo is shrunk and sent only to analyse it; your scans, spray log and location stay on this device.</li>
                    </ol>
                  </div>
                </div>
              )}

            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
