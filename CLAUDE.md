# AnnaChakra

Free web app for Indian farmers: crop doctor, harvest grading, food saver, and (this hackathon) crop prediction. The full brief is `ANNACHAKRA_REVAMP.md` (kept on the owner’s computer, not in git).

## Rules
1. Never invent a number. No synthetic data shown as real. If a source is missing, show no number.
2. The AI (LLM) never predicts. Every number in an AI explanation must already be in the data it was given, otherwise show the template text (`only_known_numbers` in `api/_lib/predict_core.py`).
3. Forecasts are ranges: low, likely, high, plus how sure we are.
4. A model ships only if it beats the best simple baseline by 5% on years it never saw. Otherwise the baseline ships and `/accuracy` says so. Today every crop ships a baseline.
5. A district is not a farm. Say "farms in your district".
6. No leakage: no production or area as inputs, no weather from after the forecast date, no random row splits. The test years are 2019-2024: do not re-run them to hunt for a better score, and record every run in `ml/README.md`.
7. No promise of profit. Always show the chance of a loss.
8. Secrets stay in `.env`. Never print, commit or log them.
9. Do not break the live app: crop, harvest and food scans, passport, alerts, 11 languages, offline.
10. Ask before deploying, pushing, deleting data, adding a paid service or adding a runtime dependency.

## Commands
- Run: `python dev_server.py` (serves `public/` and the API)
- Build: `cd frontend && npx vite build`. This EMPTIES and rewrites `public/`, which is committed. Static files belong in `frontend/public/`.
- Test: `ml/.venv/Scripts/python -m pytest -q tests`
- Rebuild the forecasts: `ml/.venv/Scripts/python ml/run_all.py` (`--fetch` to download first), see `ml/README.md`
- Translate new text: `python scripts/translate_ui.py`, then `python scripts/review_translations.py <key prefix>`

## Traps
- Vercel's free plan allows 12 function files and `api/` has 12 now. Do not add another. Shared code goes in `api/_lib/`.
- A new endpoint must be in `HANDLERS` (`dev_server.py`) and `functions` (`vercel.json`).
- data.gov.in refuses Vercel's servers, so the phone fetches mandi prices and sends them.
- Runtime Python packages stay onnxruntime, numpy, pillow. Training packages live in `ml/requirements.txt`.
- `EN` in `frontend/src/i18n.js` is parsed by a script: strict `key: 'text'`, no straight apostrophes inside.
- New localStorage keys must be added to `KEYS` in `frontend/src/backup.js`.
- `place` may be approximate (`approx: true`): the farmer must confirm the district.
- New plot fields are optional. Old saved plots must still open.
