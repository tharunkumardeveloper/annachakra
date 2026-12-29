import React from 'react'
import { CloudSun, Images, MessageCircle, Sprout, Tractor } from 'lucide-react'
import AskAnna from './AskAnna.jsx'
import FarmBrief from './FarmBrief.jsx'
import WasteLog from './WasteLog.jsx'
import Samples from './Samples.jsx'
import ScanHistory from './ScanHistory.jsx'
import HowItWorks from './HowItWorks.jsx'
import WeatherCard from './WeatherCard.jsx'
import { useT } from '../i18n.js'

// The right side of the home screen on a computer: one thing at a time, each as tall as the window, so nothing has to be scrolled.
// Anna stays mounted behind the other tabs, or the talk would be lost.
export default function HomeTabs({ mode, place, onPlace, onLang, sprayLog, scanLog, onSample, onClearLog, front, onShow }) {
  const t = useT()
  const crop = mode === 'crop', setTab = onShow
  const tabs = [['anna', MessageCircle, 'as_title'], ...(crop ? [['farm', Tractor, 'farm_setup'], ['weather', CloudSun, 'tab_weather']] : []), ['samples', Images, 'tab_samples']]
  const tab = tabs.some(x => x[0] === front) ? front : 'anna'
  return (
    <div className="pager home-tabs">
      <div className="pager-head">
        <div className="pager-tabs" role="tablist">
          {tabs.map(([id, Icon, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={`pager-tab${tab === id ? ' on' : ''}`} onClick={() => setTab(id)}>
              {tab === id && <span className="pager-pill" />}
              <span className="pager-ic"><Icon size={16} /></span><span className="pager-l">{t(label)}</span>
            </button>
          ))}
        </div>
        <button className="pager-kcc" onClick={() => onShow('planner')}><Sprout size={16} /><span>{t('pl_title')}</span></button>
      </div>
      <div className="pager-body" hidden={tab !== 'anna'}><AskAnna mode={mode} place={place} onPlace={onPlace} onLang={onLang} away={front !== 'anna' && (tab === front || ['plan', 'planner', 'camera'].includes(front)) && front} onShow={onShow} /></div>
      {tab === 'farm' && <div className="pager-body"><FarmBrief place={place} sprayLog={sprayLog} scanLog={scanLog} tabs /></div>}
      {tab === 'weather' && <div className="pager-body"><WeatherCard place={place} onPlace={onPlace} /></div>}
      {tab === 'samples' && <div className="pager-body"><div className="pager-stack">
        {mode === 'food' && <WasteLog />}
        <Samples mode={mode} onPick={onSample} />
        {scanLog.length > 0 && <ScanHistory log={scanLog} onClear={onClearLog} />}
        <HowItWorks mode={mode} hasFarm />
      </div></div>}
    </div>
  )
}
