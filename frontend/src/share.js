// WhatsApp report for a scan result: the message a farmer forwards to family, the input dealer, a buyer or the KVK.
// Uses WhatsApp's own formatting (*bold*, _italic_), one idea per line, and only facts the app already showed.
import { FOOD_ROUTES } from './constants.js'

const SITE = typeof location !== 'undefined' ? location.origin : 'https://annachakra-seven.vercel.app'
const KCC = '1800-180-1551'

const fmt = (v) => (v >= 10 ? Math.round(v) : +(+v).toFixed(1))
const range = (lo, hi, u) => (lo === hi ? `${fmt(lo)} ${u}` : `${fmt(lo)}–${fmt(hi)} ${u}`)
const clean = (s) => String(s || '').replace(/^step\s*\d+[:.)\-\s]*/i, '').replace(/\s+/g, ' ').trim()
const list = (items, n = 4) => (items || []).map(clean).filter(Boolean).slice(0, n)
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)

function section(out, title, lines, numbered = false) {
  const ls = lines.filter(Boolean)
  if (!ls.length) return
  out.push('', `*${title}*`, ...ls.map((l, i) => (numbered ? `${i + 1}. ${l}` : `• ${l}`)))
}

export function waText({ cls, ana, lang, t, place }) {
  const loc = (field) => (lang !== 'en-IN' && cls.name_local) ? cls.name_local : cls[field]
  const date = new Date().toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric' })
  const where = place?.name ? ` · ${place.name}` : ''
  const out = []

  if (cls.mode === 'crop') {
    const crop = cap((lang !== 'en-IN' && cls.crop_local) || cls.crop)
    out.push(`*🌱 ${t('wa_crop_report')}: ${crop}*`, `_${date}${where}_`, '')
    out.push(`*${t('problem')}:* ${loc('issue')}${lang !== 'en-IN' && cls.name_local && cls.name_local !== cls.issue ? ` (${cls.issue})` : ''}`)
    const sev = [t(`sev_${cls.severity}`), cls.spreads ? t('can_spread') : ''].filter(Boolean).join(' · ')
    if (cls.severity && cls.severity !== 'none') out.push(`*${t('wa_severity')}:* ${sev}`)
    if (cls.verify && !cls.verify.agree && cls.verify.other) out.push(`*${t('wa_second')}:* ${cls.verify.other} _(${t('wa_not_sure')})_`)
    if (ana.summary) out.push('', clean(ana.summary))
    if (ana.check_first) out.push('', `*👁 ${t('check_first_l').replace(/:$/, '')}*`, clean(ana.check_first))
    section(out, `✅ ${t('do_today')}`, list(ana.steps), true)
    section(out, `🧰 ${t('what_to_use')}`, (ana.treat || []).slice(0, 4).map(i => `${i.name}${i.dose ? ` — ${i.dose}` : ''}`))
    if (ana.chemical) {
      const c = ana.chemical
      const dose = c.per_litre ? range(c.per_litre[0], c.per_litre[1], c.unit) + '/L' : ''
      section(out, `🧪 ${t('wa_spray_if')}`, [
        `${c.name}${dose ? ` · ${dose}` : ''}`,
        c.phi_days != null ? t('wa_wait_days', { n: c.phi_days }) : '',
        t('wa_label'),
      ])
    }
    section(out, `🚫 ${t('dont_title')}`, list(ana.dont, 3))
    if (ana.recheck) out.push('', `*🔁 ${t('recheck_l').replace(/:$/, '')}:* ${clean(ana.recheck)}`)
    if (ana.call_if) out.push(`*📞 ${t('call_if_l').replace(/:$/, '')}:* ${clean(ana.call_if)}`)
    if (!String(ana.call_if || '').includes('1551')) out.push('', `${t('wa_kcc')}: *${KCC}*`)
  } else if (cls.mode === 'produce') {
    out.push(`*🧺 ${t('wa_harvest_report')}: ${cap(loc('item'))}*`, `_${date}${where}_`, '')
    out.push(`*${t('wa_grade')}:* ${t(`g_${cls.grade}`)}`)
    if (cls.shelf_ambient != null || cls.shelf_cool != null)
      out.push(`*${t('wa_shelf')}:* ${[cls.shelf_ambient != null ? `${cls.shelf_ambient} ${t('wa_days')} ${t('wa_room')}` : '', cls.shelf_cool != null ? `${cls.shelf_cool} ${t('wa_days')} ${t('wa_cool')}` : ''].filter(Boolean).join(' · ')}`)
    if (cls.defects?.length) out.push(`*${t('wa_seen')}:* ${cls.defects.slice(0, 3).join(', ')}`)
    if (cls.route) out.push(`*${t('wa_best')}:* ${t(`r_${cls.route}`)}`)
    if (ana.summary) out.push('', clean(ana.summary))
    section(out, `✅ ${t('handle_right')}`, list(ana.steps), true)
    if (ana.storage) out.push('', `*❄ ${t('wa_store')}:* ${clean(ana.storage)}`)
    out.push('', t('wa_mandi'))
  } else {
    out.push(`*🍲 ${t('wa_food_report')}: ${cap(loc('item'))}*`, `_${date}${where}_`, '')
    const verdict = { yes: t('safe'), check: t('check_first'), no: t('unsafe') }[cls.safe]
    if (verdict) out.push(`*${t('wa_verdict')}:* ${verdict}`)
    if (cls.days_left != null && cls.safe !== 'no') out.push(`*${t('wa_use_within')}:* ${t('sub_days_left', { n: cls.days_left })}`)
    const fr = FOOD_ROUTES.find(r => r.id === cls.route)
    if (fr) out.push(`*${t('wa_best')}:* ${t(fr.k)}`)
    if (ana.summary) out.push('', clean(ana.summary))
    section(out, `✅ ${t('do_now')}`, list(ana.steps), true)
    section(out, `🍳 ${t('use_it_up')}`, list(ana.uses, 3))
    out.push('', t('wa_fssai'))
  }
  out.push('', `_${t('wa_by')}_ ${SITE}`)
  return out.join('\n')
}
