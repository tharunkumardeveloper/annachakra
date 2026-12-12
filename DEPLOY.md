# Deploying AnnaChakra

The whole app (frontend and API) runs on **Vercel**. The React build sits pre-built in `public/`, and `api/*.py` become serverless functions. **You don't need a separate backend, so there's no Render server and no keep-awake cron job.**

## 1. Get the API keys (all have free tiers)

| Variable | Where to get it | What it powers | Required? |
|---|---|---|---|
| `GROQ_API_KEY` | https://console.groq.com/keys → **Create API Key** | Primary vision + advice (fastest) | **Yes** |
| `GROQ_API_KEY_2` | A second Groq account → **Create API Key** | Backup when the first key hits its daily limit; tried before Gemini. Limits are per account, so a key from the same account adds nothing | No |
| `GEMINI_API_KEY` | https://aistudio.google.com/apikey → **Create API key** | Fallback when Groq is busy | **Yes** (strongly recommended) |
| `SARVAM_API_KEY` | https://dashboard.sarvam.ai → **API Keys** | Voice: answers read aloud (Bulbul) + ask-by-voice (Saarika) in 11 languages | **Yes**, for voice |
| `PASSPORT_SECRET` | Make one up: any long random string (e.g. run `python -c "import secrets;print(secrets.token_hex(32))"`) | Signs Farm Passport QR codes | **Yes** (keep it secret and never change it, or old QRs stop verifying) |
| `SARVAM_API_KEY_FALLBACK` | A second Sarvam account | Used if the first runs out of credits | Optional |
| `DATA_GOV_API_KEY` | https://data.gov.in → sign up → My Account → API key | Live Agmarknet mandi prices (more than 10 markets per lookup) | Optional (a public sample key is used otherwise) |

Model settings: copy these values as they are.

| Variable | Value |
|---|---|
| `GROQ_MODEL` | `qwen/qwen3.8-27b` |
| `GROQ_VISION_MODEL` | `qwen/qwen3.8-27b` |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` |
| `GEMINI_REVIEW_MODEL` | `gemini-3.5-flash-lite` (second opinion on every photo) |
| `SARVAM_MODEL` | `bulbul:v3` |
| `SARVAM_SPEAKER` | `shubh` |
| `SARVAM_STT_MODEL` | `saarika:v2.5` |

**No key needed** for weather (Open-Meteo) or for turning a location into a place name (BigDataCloud).

## 2. Put the code on GitHub
```bash
gh repo create tharunkumardeveloper/annachakra --public --source . --remote origin --push
```
(or create an empty repo on github.com and run `git remote add origin https://github.com/tharunkumardeveloper/annachakra.git && git push -u origin main`)

## 3. Deploy on Vercel
1. Go to https://vercel.com/new and sign in with GitHub.
2. **Import** `tharunkumardeveloper/annachakra`.
3. Project settings:
   - **Framework Preset:** `Other`
   - **Root Directory:** `./` (leave as is)
   - **Build Command:** leave empty (override → empty); the frontend is already built in `public/`
   - **Output Directory:** `public`
4. Open **Environment Variables** and add every variable from step 1 (Production, Preview and Development).
5. Click **Deploy**. The first build takes about 2 minutes, because it installs onnxruntime for the offline model.

### Optional: nearby sightings and daily alerts
These need a small free store and two secrets. Without them the app works as before: the Nearby row and the 7 am alert stay off.
1. In the Vercel project open **Storage → Create → Upstash (Redis)**, free plan, region Mumbai (`bom1`), and connect it to the project. It adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
2. Run `python scripts/make_push_keys.py` and add the two lines it prints (`VAPID_PRIVATE_KEY`, `CRON_SECRET`) as environment variables.
3. Redeploy. `vercel.json` already has the daily cron (`/api/push?cron=1` at 01:30 UTC = 07:00 IST). Check `https://<your-app>.vercel.app/api/push`: it should say `"enabled": true`.

## 4. Check it works
- `https://<your-app>.vercel.app/` → the intro plays, then the camera screen.
- `https://<your-app>.vercel.app/api/quota` → JSON showing which keys are live.
- Scan a leaf in **Crop Doctor**, tap **Listen** (voice), tap the 🎤 in **Ask** (voice input), grade produce and create a **Farm Passport**, then open its QR link on a phone.

## Updating later
```bash
cd frontend && npm run build   # rebuilds into ../public
cd .. && git add -A && git commit -m "…" && git push   # Vercel redeploys automatically
```
If you change a UI label in `frontend/src/i18n.js`, run `python scripts/translate_ui.py` before building.

## Local run (no deploy)
`install.bat`, then `start.bat` (Windows), or `pip install -r requirements.txt && python dev_server.py` → http://localhost:3001. Put the same keys in a `.env` file (copy `.env.example`).
