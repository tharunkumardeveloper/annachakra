import React from 'react'
import { CropArt } from './CropArt.jsx'
import { Camera } from 'lucide-react'
import PHOTOS from '../cropPhotos.json'

// Real photographs of every crop and of each step of growing it (Wikimedia Commons, free licences, named in cropPhotos.json).
// kind: crop (what is sold), seed, young, field, harvest. The nearest thing we have is shown when a step has no photo of its own.
const SAME = { cucurbit: 'bottle gourd', 'fodder maize': 'maize' }
const NEXT = { crop: ['crop', 'harvest', 'field'], seed: ['seed', 'crop'], young: ['young', 'field', 'crop'], field: ['field', 'young', 'crop'], harvest: ['harvest', 'crop', 'field'] }
export const slug = (x) => String(x || '').replace(/ /g, '_')
export function photoOf(crop, kind = 'crop') {
  const c = slug(SAME[crop] || crop), k = (NEXT[kind] || [kind]).map(x => `${c}-${x}`).find(x => PHOTOS[x])
  return k ? { id: k, src: `/crops/${k}.jpg`, small: `/crops/s/${k}.jpg`, ...PHOTOS[k] } : null
}
export const stockPhoto = (id) => PHOTOS[id] ? { id, src: `/crops/${id}.jpg`, small: `/crops/s/${id}.jpg`, ...PHOTOS[id] } : null

export function CropPhoto({ crop, kind = 'crop', small, className = '', alt = '' }) {
  const p = photoOf(crop, kind)
  if (!p) return <span className={`cp-none ${className}`}><CropArt crop={crop} size={small ? 28 : 72} /></span>
  return <img className={`cp ${className}`} src={small ? p.small : p.src} alt={alt} loading="lazy" decoding="async" />
}

// Who took the pictures on this card: one short line
export function Credits({ photos }) {
  const list = Object.values(Object.fromEntries(photos.filter(Boolean).map(p => [p.page, p])))
  if (!list.length) return null
  return <p className="src-line cp-by"><Camera size={11} style={{ verticalAlign: "-1px" }} aria-label="Photos" /> {list.map((p, i) => <React.Fragment key={p.page}>{i ? ' · ' : ''}<a href={p.page} target="_blank" rel="noreferrer">{/^own work$/i.test(p.artist || '') || !p.artist ? 'Wikimedia Commons' : p.artist}, {p.license}</a></React.Fragment>)}</p>
}
