// Phone alerts for "My farm": every scenario has its own message, most urgent first.
// The phone shows at most two a day; each kind at most once a day, and one-off kinds (a new crop stage,
// a re-check after a scan) only once ever. Nothing runs on a server: alerts fire when the app is opened.
import { LS } from './useStore.js'
import { notifyOnce } from './notify.js'
import { perKg } from './components/MandiPrices.jsx'
import { localDay, fromDay } from './day.js'
import { rs } from './forecast.js'

const DAY = 864e5
const PROBLEM = new Set(['act', 'danger', 'watch'])
const dateLabel = (d, lang) => d.toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'short' })
const whenLabel = (iso, lang) => new Date(iso).toLocaleString(lang, { weekday: 'short', hour: 'numeric' })

export function farmAlerts({ farm, st, w, risks, sprayLog = [], scanLog = [], prices, near, forecast, water, t, lang = 'en-IN' }) {
  const crop = t(`cn_${farm.crop}`)
  const now = Date.now()
  const out = []
  const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString()

  // 1 · disease or pest risk from the weather, for this crop
  const r = risks?.[0]
  if (r) out.push({ id: `risk-${r.id}`, title: t('nt_risk_t', { what: t(`al_${r.id}`), crop }), body: t('nt_risk_b', { level: t(`lvl_${r.level}`) }) })

  // 1b · other farms nearby found a disease on the same crop this week
  const week = localDay(Date.now() - 6 * DAY)
  const nb = near?.enabled && (near.issues || []).find(g => g.crop === farm.crop && g.last >= week)
  if (nb) out.push({ id: `near-${nb.issue}`, title: t('nt_near_t', { what: t(`dz_${nb.issue}`) !== `dz_${nb.issue}` ? t(`dz_${nb.issue}`) : nb.name }), body: t('nt_near_b', { n: nb.n, km: near.km }) })

  // 2 · rain is coming: do not spray
  if (w && !w.spray.ok_now && w.spray.reason_id === 'rain') out.push({ id: 'rain', title: t('nt_rain'), body: t('nt_rain_d') })

  // 2b · the plot needs water today
  if (water) out.push({ id: `water-${farm.crop}`, title: `${crop}: ${water}`, body: t('wa_feel') })

  // 3 · spray waiting days: safe to pick from today, or not yet while the crop is ready
  const sprays = sprayLog.filter(e => e.phi > 0).map(e => ({ ...e, safe: fromDay(e.d).getTime() + e.phi * DAY }))
  const endsToday = sprays.find(e => sameDay(e.safe, now))
  const pending = sprays.filter(e => e.safe > now).sort((a, b) => b.safe - a.safe)[0]
  if (endsToday && !pending) out.push({ id: `pick-ok-${endsToday.d}`, ever: true, title: t('nt_pick_ok_t', { crop }), body: t('nt_pick_ok_b', { what: endsToday.what.split(' ')[0] }) })
  else if (pending && (st?.id === 'harvest' || st?.id === 'fruit')) out.push({ id: 'pick-wait', title: t('nt_pick_wait_t', { crop }), body: t('nt_pick_wait_b', { date: dateLabel(new Date(pending.safe), lang) }) })

  // 4 · look again 3 to 10 days after a scan that found a problem
  const sick = scanLog.find(s => s.mode === 'crop' && PROBLEM.has(s.status))
  if (sick) {
    const days = Math.floor((now - sick.ts) / DAY)
    if (days >= 3 && days <= 10) out.push({ id: `recheck-${sick.ts}`, ever: true, title: t('nt_recheck_t', { crop }), body: t('nt_recheck_b', { days, what: String(sick.label || '').split(':').pop().trim() }) })
  }

  // 5 · a good spray window soon, when a recent scan needed treatment
  if (w && !w.spray.ok_now && w.spray.window && w.spray.reason_id !== 'rain' && sick && now - sick.ts < 7 * DAY)
    out.push({ id: 'window', title: t('nt_window_t', { when: whenLabel(w.spray.window.start, lang) }), body: t('nt_window_b') })

  // 6 · the crop moved to a new stage
  if (st) {
    const key = `stage-${farm.crop}-${farm.sown}`
    const seen = LS.get(key, null)
    if (seen && seen !== st.id) out.push({ id: `${key}-${st.id}`, ever: true, title: t('nt_stage_t', { crop, stage: t(`stg_${st.id}`) }), body: st.watch ? t('nt_stage_b', { watch: t(st.watch) }) : t('nt_stage_b0') })
    if (seen !== st.id) LS.set(key, st.id)
  }

  // 7 · harvest time, with today's mandi price
  if (st?.id === 'harvest' && prices?.found)
    out.push({ id: 'harvest', title: t('nt_harvest_t', { crop }), body: t('nt_harvest_b', { price: perKg(prices.median) }) })

  // 8 · the price expected at harvest moved by a tenth or more since we last said it
  const mv = forecast?.priceMove
  if (mv && mv.at === localDay()) out.push({ id: `price-${farm.crop}-${mv.at}`, ever: true, title: t('nt_fc_t', { crop }), body: t('nt_fc_b', { a: rs(mv.from), b: rs(mv.to) }) })

  return out
}

// Show the alerts on the phone: at most two a day across all kinds
export async function sendFarmAlerts(list) {
  const today = localDay()
  let sent = LS.get('ntSent', {})
  if (sent.d !== today) sent = { d: today, n: 0 }
  for (const a of list) {
    if (sent.n >= 2) break
    if (await notifyOnce(a.id, a.title, a.body, { ever: a.ever })) sent.n++
  }
  LS.set('ntSent', sent)
}
