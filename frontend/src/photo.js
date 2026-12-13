// Small helpers around the photo itself: a quality check before upload, a fingerprint so the same
// photo always gets the same answer, and per-language names for the sample photos.

// Brightness, contrast and sharpness on a 128 px copy. Calibrated on our sample photos: a normal
// photo scores 700+ for sharpness and a heavy blur 14-51, so these limits only catch hopeless shots.
export function photoProblem(src) {
  try {
    const w = 128, h = Math.max(8, Math.round(128 * src.height / src.width))
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h
    const ctx = cv.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(src, 0, 0, w, h)
    const px = ctx.getImageData(0, 0, w, h).data
    const g = new Float32Array(w * h)
    let sum = 0
    for (let i = 0; i < w * h; i++) { const v = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]; g[i] = v; sum += v }
    const mean = sum / (w * h)
    let vs = 0
    for (let i = 0; i < w * h; i++) vs += (g[i] - mean) ** 2
    const std = Math.sqrt(vs / (w * h))
    let ls = 0, ls2 = 0, n = 0
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]
      ls += l; ls2 += l * l; n++
    }
    const sharp = n ? ls2 / n - (ls / n) ** 2 : 999
    cv.width = cv.height = 0
    if (mean < 22) return 'err_dark'
    if (std < 8) return 'err_blank'
    if (sharp < 12) return 'err_blurry'
  } catch { /* canvas blocked: let the AI judge */ }
  return null
}

// Bump when the scan logic changes, so a photo is never stuck with an answer from an older version
// (a rotting brinjal fruit rejected before fruit was supported, for example).
const SCAN_V = 2
export async function photoKey(img64, mode, lang) {
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${SCAN_V}|${mode}|${lang}|${img64}`))
    return [...new Uint8Array(buf)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('')
  } catch { return null }        // no WebCrypto (plain http): just scan
}

const CACHE = 'ac-scancache', KEEP = 30
const read = () => { try { return JSON.parse(localStorage.getItem(CACHE)) || {} } catch { return {} } }
export const scanCache = {
  get: (k) => read()[k]?.c || null,
  put: (k, c) => {
    const all = read(); all[k] = { c, at: Date.now() }
    const keys = Object.keys(all).sort((a, b) => all[b].at - all[a].at).slice(0, KEEP)
    try { localStorage.setItem(CACHE, JSON.stringify(Object.fromEntries(keys.map(x => [x, all[x]])))) } catch { /* full */ }
  },
}

// Sample photos carry their names and chips in every language; swap them in for the chosen one
const LOCAL_FIELDS = ['name_local', 'crop_local', 'signs', 'defects', 'spoilage_signs', 'cause', 'variety']
export const pickLocal = (c) => ({ ...Object.fromEntries(LOCAL_FIELDS.filter(f => c[f] != null).map(f => [f, c[f]])), ...(c.verify?.other ? { other: c.verify.other } : {}) })
export function sampleIn(c, lang) {
  const loc = lang === 'en-IN' ? c._en : c._local?.[lang]
  const out = { ...c, ...(c._en || {}), ...(loc || {}) }
  if (out.verify && !out.verify.agree && loc?.other) out.verify = { ...out.verify, other: loc.other }
  else if (out.verify && !out.verify.agree && c._en?.other) out.verify = { ...out.verify, other: c._en.other }
  return out
}

// A chosen file -> { data: JPEG data URL (max px on the long side), bad: a photoProblem key or null }
export function fileToJpeg(file, max = 640) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), im = new Image()
    im.onload = () => {
      try {
        const sc = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight))
        const cv = document.createElement('canvas')
        cv.width = Math.max(1, Math.round(im.naturalWidth * sc)); cv.height = Math.max(1, Math.round(im.naturalHeight * sc))
        const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height)
        ctx.drawImage(im, 0, 0, cv.width, cv.height)
        const bad = photoProblem(cv)
        const data = bad ? null : cv.toDataURL('image/jpeg', .88)
        cv.width = cv.height = 0
        resolve({ data, bad })
      } catch (e) { reject(e) } finally { URL.revokeObjectURL(url) }
    }
    im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('read')) }
    im.src = url
  })
}
