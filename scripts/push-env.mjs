// Copies the keys from your local .env into the linked Vercel project (production + preview).
// Values are piped to the Vercel CLI on stdin (never on the command line) and never printed.
// Each variable is overwritten in place with --force, so a failure never leaves the project without it.
// usage (from the project folder):  node scripts/push-env.mjs
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'

const KEYS = ['GROQ_API_KEY', 'GROQ_API_KEY_2', 'GROQ_API_KEY_3', 'GROQ_MODEL', 'GROQ_VISION_MODEL', 'GEMINI_API_KEY', 'GEMINI_MODEL', 'GEMINI_REVIEW_MODEL',
  'SARVAM_API_KEY', 'SARVAM_API_KEY_FALLBACK', 'SARVAM_MODEL', 'SARVAM_SPEAKER', 'SARVAM_STT_MODEL', 'PASSPORT_SECRET', 'DATA_GOV_API_KEY', 'VAPID_PRIVATE_KEY', 'CRON_SECRET']
const SECRET = /KEY|SECRET/
const env = Object.fromEntries(fs.readFileSync('.env', 'utf8').split(/\r?\n/)
  .filter(l => l.includes('=') && !l.trim().startsWith('#'))
  .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).split(' #')[0].trim()] }))
// every extra Groq key in .env (GROQ_API_KEY_4, _5 …), not only the first three
for (const n of Object.keys(env).filter(n => /^GROQ_API_KEY_\d+$/.test(n)).sort((a, b) => +a.split('_').pop() - +b.split('_').pop()))
  if (!KEYS.includes(n)) KEYS.splice(KEYS.indexOf('GROQ_MODEL'), 0, n)
if (!env.GEMINI_REVIEW_MODEL) env.GEMINI_REVIEW_MODEL = 'gemini-3.1-flash-lite'   // must differ from GEMINI_MODEL

// The CLI prints hint and banner lines on stderr; show the first line that is an actual error
const why = (r) => (`${r.stderr || ''}\n${r.stdout || ''}`).split('\n').map(s => s.trim())
  .filter(s => s && !s.includes('claude-code-hint') && !/^[{}\[\]",]/.test(s))
  .find(s => /error|invalid|not|denied|fail|missing|unknown/i.test(s)) || `exit code ${r.status}`

const vercel = process.platform === 'win32' ? 'vercel.cmd' : 'vercel'
let ok = 0, failed = 0
for (const name of KEYS) {
  const value = env[name]
  if (!value) continue
  let good = 0
  for (const target of ['production', 'preview']) {
    // Vercel CLI 69+: --environment flag; --force overwrites in place (no delete step)
    const args = ['env', 'add', name, '--environment', target, '--force', '--yes', ...(SECRET.test(name) ? ['--sensitive'] : [])]
    const r = spawnSync(vercel, args, { input: value, encoding: 'utf8', shell: process.platform === 'win32' })
    if (r.status === 0) { ok++; good++ }
    else { failed++; console.log(`  ✗ ${name} (${target}): ${why(r)}`) }
  }
  console.log(`  ${good === 2 ? '✓' : good ? '~' : '✗'} ${name}${good === 2 ? '' : ` (${good}/2 environments)`}`)
}
console.log(`\nDone: ${ok} values set${failed ? `, ${failed} failed` : ''}. No values were printed.`)
if (!env.GROQ_API_KEY_2) console.log('Note: GROQ_API_KEY_2 is not in .env, so only one Groq key is set.')
if (ok) console.log('Next: run  vercel deploy --prod --yes  so the live site picks up the new values.')
