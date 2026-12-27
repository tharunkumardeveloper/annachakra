import React, { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Play, Sprout, ShieldCheck, ExternalLink, Download } from 'lucide-react'
import Logo from './Logo.jsx'
import { useT } from '../i18n.js'

// Start of each chapter in the film, in seconds
const CHAPTERS = [
  [0, 'The question'], [17.5, 'The problem'], [36, 'What research warns'], [59, 'Before you sow'], [84, 'Ask Anna, in Hindi and Tamil'],
  [104.8, 'Forecast, watering and harvest check'], [125.5, 'Crop Doctor'], [143.8, 'Harvest Grade, prices and Farm Passport'], [154.9, 'Food Saver'],
  [160.2, '11 languages, phone and computer'], [172.1, 'Tests and benchmarks'], [200.4, 'Where it stands'], [223.3, 'Credits'],
]
// Everything the film cites, so a viewer can check it
const SOURCES = [
  ['Farm sizes, 86%', 'Agriculture Census 2015-16, reply in the Rajya Sabha', 'https://rsdebate.nic.in/bitstream/123456789/735788/1/PQ_258_16122022_U1127_p134_p135.pdf'],
  ['Income ₹10,218 a month, 50.2% in debt', 'NSS 77th round, 2018-19, PIB', 'https://pib.gov.in/PressReleasePage.aspx?PRID=1753856'],
  ['99.35% in the lab, 31.4% elsewhere', 'Mohanty, Hughes and Salathé, 2016', 'https://arxiv.org/abs/1604.03169'],
  ['Simple methods beat up to 60% of models', 'Meroni et al., 2021, Joint Research Centre', 'https://arxiv.org/abs/2104.13246'],
  ['Watering method', 'FAO Irrigation and Drainage Paper 56', 'https://www.fao.org/4/x0490e/x0490e00.htm'],
  ['Leaf photos for the test', 'PlantDoc, Singh et al., 2020', 'https://arxiv.org/abs/1911.10317'],
  ['Plantix', 'FAO agritech observatory', 'https://agritechobservatory.review.fao.org/en/plantix-crop-doctor'],
  ['Bharat-VISTAAR', 'PIB, 13 March 2026', 'https://pib.gov.in/PressReleasePage.aspx?PRID=2239788'],
  ['Cropin', 'cropin.com', 'https://www.cropin.com/'],
  ['Fasal', 'NITI Aayog Frontier Tech Hub', 'https://frontiertech.niti.gov.in/story/precision-farming-innovation-fasal-krantis-transformative-impact-on-indian-agriculture/'],
]
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

// The 4 minute film. In English, like the film itself.
export default function FilmPage() {
  const t = useT(), v = useRef(null), [now, setNow] = useState(0)
  useEffect(() => { document.title = 'The film · AnnaChakra' }, [])
  const jump = (s) => { const e = v.current; if (!e) return; e.currentTime = s + 0.05; e.play().catch(() => {}); e.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }
  const on = CHAPTERS.reduce((a, c, i) => (now >= c[0] ? i : a), 0)
  return (
    <div className="pv-wrap acc film" lang="en">
      <a href="/" className="pv-brand"><Logo size={30} /> <span className="wordmark">Anna<span className="wordmark-accent">Chakra</span></span></a>
      <a href="/" className="acc-back"><ArrowLeft size={14} /> {t('acc_back')}</a>
      <h1 className="film-h">AnnaChakra in 4 minutes</h1>
      <video ref={v} className="film-v" controls playsInline preload="metadata" poster="/media/annachakra-film.jpg" onTimeUpdate={e => setNow(e.currentTarget.currentTime)}>
        <source src="/media/annachakra-film.mp4" type="video/mp4" />
        <track kind="captions" srcLang="en" label="English" src="/media/annachakra-film.vtt" />
      </video>
      <div className="film-links">
        <a className="btn btn-primary" href="/"><Sprout size={16} /> Try the app</a>
        <a className="btn btn-ghost" href="/accuracy"><ShieldCheck size={16} /> See the tests</a>
        <a className="btn btn-ghost" href="/media/annachakra-film.mp4" download><Download size={16} /> Download</a>
      </div>
      <div className="card acc-card"><h2>Chapters</h2>
        <div className="film-ch">{CHAPTERS.map(([s, n], i) => <button key={s} type="button" className={i === on && now > 0 ? 'on' : ''} onClick={() => jump(s)}><Play size={13} /><b>{clock(s)}</b><span>{n}</span></button>)}</div>
      </div>
      <div className="card acc-card"><h2>Sources in the film</h2>
        <ul className="film-src">{SOURCES.map(([a, b, u]) => <li key={u}><b>{a}</b><a href={u} target="_blank" rel="noreferrer">{b} <ExternalLink size={12} /></a></li>)}</ul>
        <p className="muted" style={{ marginTop: 10 }}>The narration is an AI voice (Sarvam Bulbul). The app screens are real recordings of this site from 27 December 2026, shortened to fit. The Demo farmer and the harvest entry are examples.</p>
      </div>
    </div>
  )
}
