// Copies the keys from your local .env into the linked Vercel project (production + preview).
// Values are piped straight to the Vercel CLI and never printed.
// usage (from the project folder):  node scripts/push-env.mjs
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'

const KEYS = ['GROQ_API_KEY', 'GROQ_API_KEY_2', 'GROQ_MODEL', 'GROQ_VISION_MODEL', 'GEMINI_API_KEY', 'GEMINI_MODEL', 'GEMINI_REVIEW_MODEL',
  'SARVAM_API_KEY', 'SARVAM_API_KEY_FALLBACK', 'SARVAM_MODEL', 'SARVAM_SPEAKER', 'SARVAM_STT_MODEL', 'PASSPORT_SECRET', 'DATA_GOV_API_KEY']
const SECRET = /KEY|SECRET/
const env = Object.fromEntries(fs.readFileSync('.env', 'utf8').split(/\r?\n/)
  .filter(l => l.includes('=') && !l.trim().startsWith('#'))
  .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).split(' #')[0].trim()] }))
if (!env.GEMINI_REVIEW_MODEL) env.GEMINI_REVIEW_MODEL = 'gemini-3.5-flash-lite'

const vercel = process.platform === 'win32' ? 'vercel.cmd' : 'vercel'
let ok = 0, failed = 0
for (const name of KEYS) {
  const value = env[name]
  if (!value) continue
  for (const target of ['production', 'preview']) {
    spawnSync(vercel, ['env', 'rm', name, target, '--yes'], { stdio: 'ignore', shell: process.platform === 'win32' })
    const args = ['env', 'add', name, target, ...(SECRET.test(name) ? ['--sensitive'] : [])]
    const r = spawnSync(vercel, args, { input: value, encoding: 'utf8', shell: process.platform === 'win32' })
    if (r.status === 0) ok++
    else { failed++; console.log(`  ✗ ${name} (${target}): ${(r.stderr || '').split('\n').find(Boolean) || 'failed'}`) }
  }
  console.log(`  ✓ ${name}`)
}
console.log(`\nDone: ${ok} values set${failed ? `, ${failed} failed` : ''}. No values were printed.`)
