import { LS } from './useStore.js'

// A farmer usually grows 2 or 3 crops on separate plots. 'plots' holds them all; 'farm' is always the plot
// shown now, so everything that already reads 'farm' (advice, alerts, the push subscription) keeps working.
const strip = ({ id, ...f }) => f

export function getPlots() {
  let p = LS.get('plots', null)
  const f0 = LS.get('farm', null)
  if (!Array.isArray(p) || (!p.length && f0)) {   // first run after the update: the old single farm becomes plot 1
    const f = f0
    p = f ? [{ id: 'p1', ...f }] : []
    LS.set('plots', p)
    if (f) LS.set('plotId', 'p1')
  }
  return p
}

export const activePlotId = () => LS.get('plotId', getPlots()[0]?.id || '')

function announce() { window.dispatchEvent(new Event('farm-change')) }

export function choosePlot(id) {
  const f = getPlots().find(x => x.id === id) || null
  LS.set('plotId', f ? id : '')
  LS.set('farm', f ? strip(f) : null)
  announce()
}

// Saves the shown plot (or a new one when `asNew`), and makes it the shown plot
export function saveFarm(f, asNew = false) {
  const plots = getPlots()
  const id = asNew || !activePlotId() ? 'p' + Date.now().toString(36) : activePlotId()
  const next = plots.some(x => x.id === id) ? plots.map(x => (x.id === id ? { ...strip(f), id } : x)) : [...plots, { ...strip(f), id }]
  LS.set('plots', next.slice(-6))                 // a small farm, not an estate: 6 plots at most
  choosePlot(id)
  return id
}

export function removePlot(id) {
  const next = getPlots().filter(x => x.id !== id)
  LS.set('plots', next)
  choosePlot(next[0]?.id || '')
}
