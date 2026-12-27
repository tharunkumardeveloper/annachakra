# Status, 27 December 2026

## Where it is
On the branch `revamp-crop-prediction` only. `main` on GitHub and the live site are unchanged (cd6f819, 13 December). Tested on a Vercel preview, see below.

## Built
- `/plan`: crops ranked by what is left in a poor year, own costs, Grow this, saved example that works offline
- My farm: harvest range, price range with MSP, last-harvest adjustment, "I haven't sown yet"
- Sick leaf -> cited "if untreated" range (both AIs must agree, moderate or severe)
- Sowing-week slider, a pilot: irrigated wheat in Ludhiana, Karnal, Hisar, Bulandshahr and Agra
- `/accuracy`: harvest and price forecast tests
- 12 function files in `api/`, exactly the Vercel Hobby limit

## On the branch `season-tools` (on top of `voice-planner`, not merged)
- **Water or wait?** in My farm: water today, wait for rain, or wait N days, with the reason. A daily soil-water sum (FAO-56) from the sowing date, the last watering, the soil (sandy or loam/clay) and Open-Meteo rain. `api/_lib/water.py`, served by `api/predict.py`; still 12 function files.
  - 13 crops. No advice for rice, gram, onion, okra, tur, or crops that stay for years; none for rain-fed plots or near harvest.
  - Not checked against real fields. Our own choices, not from the paper: 0.3 m seedling roots; rain "likely" means 60% chance and 10 mm by tomorrow. The wait never counts on rain that is only forecast.
- **Your harvest and our forecast**: when the crop is ready, the farmer enters the total harvest and acres, sees it beside our range, and the next forecast of that crop in that district uses it (weight 0.4, as before). Kept on the phone only.

## Harvest tests (2019-2024, 19,115 forecasts, quintals per acre)
No weather or learning model beat the best simple method by the 5% fixed beforehand, so a simple method ships for every crop season.

| Crop season | Tests | Best simple method | Model | App uses | Real yield inside our range (goal 80%) |
|---|---|---|---|---|---|
| rice, rabi | 197 | 2.10 | too few records | 2.25 (11%) | 75% |
| wheat, rabi | 2,470 | 1.41 | 1.51 | 1.47 (12%) | 87% |
| rice, summer | 729 | 2.46 | 2.52 | 2.46 (14%) | 79% |
| rice, kharif | 2,933 | 2.33 | 2.31 | 2.35 (15%) | 81% |
| groundnut, rabi | 266 | 1.70 | too few records | 1.78 (16%) | 88% |
| mustard, rabi | 2,183 | 0.77 | 0.76 | 0.78 (17%) | 88% |
| gram, rabi | 1,722 | 0.95 | 0.94 | 0.95 (19%) | 90% |
| maize, rabi | 730 | 3.65 | 3.63 | 3.76 (20%) | 93% |
| groundnut, summer | 431 | 1.44 | 1.39 | 1.52 (20%) | 78% |
| maize, kharif | 2,389 | 2.35 | 2.37 | 2.38 (21%) | 88% |
| groundnut, kharif | 1,178 | 1.38 | 1.43 | 1.42 (21%) | 85% |
| maize, summer | 628 | 2.81 | 2.86 | 3.15 (22%) | 67% |
| cotton, kharif | 910 | 1.13 | 1.23 | 1.13 (23%) | 87% |
| soybean, kharif | 768 | 1.01 | 1.06 | 1.01 (24%) | 81% |
| tur, kharif | 1,581 | 0.96 | 1.03 | 0.96 (25%) | 91% |

With maize: 15 seasons, 19,115 tests, 18.3% average error, 85.6% inside the range.
Without maize: 12 seasons, 15,368 tests, 17.7% average error, 85.7% inside the range. Do not re-run the test years.

## Price tests (January 2025 to May 2026, 10,773 forecasts)
| Crop | Average error | Real price inside our range |
|---|---|---|
| rice | 3.6% | 85% |
| cotton | 5.2% | 95% |
| wheat | 5.7% | 79% |
| mustard | 6.9% | 82% |
| gram | 7.0% | 66% |
| maize | 8.1% | 76% |
| soybean | 10.2% | 70% |
| groundnut | 12.1% | 66% |
| tur | 14.6% | 68% |

## Data
2019-2024 yields: DES and UPAg, Ministry of Agriculture, through the [India Data Portal](https://ckandev.indiadataportal.com/dataset/area-production-yield-apy), licence ODC-BY. See `DATA.md`.

## Disease-loss figures: decisions of 27 December 2026
| Disease | What the app shows | Source |
|---|---|---|
| Rice blast | about 7.7% in farmers' fields, 4.5-43% in trials, with the year 1988 | [Nagarajan (ICAR), 1988](https://www.jircas.go.jp/sites/default/files/publication/tars/tars22-_21-30.pdf) |
| Wheat yellow rust | 10-70% on susceptible varieties | [Chen 2005, quoted by the ICAR journal](https://epubs.icar.org.in/index.php/JWR/article/download/110307/44471/297757) |
| Gram wilt | "This disease can lower your harvest", no number | 10-30% is a yearly average, not one field |
| Groundnut leaf spot, rust | no number until approved | [ICRISAT](https://oar.icrisat.org/9234): 30-42% is for both diseases together, on susceptible types |
| Maize leaf blight | no number | dropped: the paper gives no conditions |

Maize stays as a crop. Crop seasons below 75% in the table above are marked "Not sure" in the app: today only summer maize (67%). Nothing was retuned.
The "if untreated" bar for rice blast uses the trial range (4.5-43%).

## Tests run
85 automatic tests pass. In a browser: plan, Grow this, My farm, saved example, sample and real leaf scans, offline reload, old plots, Hindi and Tamil, sunlight and large text.
Old prices: a live price over 7 days old is refused; one from an earlier day shows its own date, never "Today". Without a live price, plans use a February to May 2026 record with its month.
Language switch inside My farm (English, Hindi, Tamil, English) works at 360 px, in headless Chrome on the local server; the preview's API was checked for Cuddalore and Dakshin Dinajpur.
Not re-tested: the public passport page.

## Vercel preview, 27 December 2026
The build accepted all 12 functions. Tested in a real browser at 360 px, sharing off, no console errors:
- `/plan` for Bulandshahr with a live wheat price dated that day, Grow this, My farm
- two real rice photos: on one both AIs agreed (Rice Blast) and the 1988 figures appeared; on the other they disagreed, so nothing was stored
- wheat brown rust, gram wilt, groundnut and maize leaf blight give no number; summer maize is "low" (Not sure)
- with no live price the forecast says May 2026, not today
Not tested there: passport, phone alerts, a real phone.

## Planner review of 27 December 2026: fixed, each with a test in `tests/test_plan_rules.py`
1. A cost edit ranks the crops again, with badges, "nearly equal" and "highest likely"
2. Paddy prices without basmati and other premium types, saved and live. Haryana, Rajasthan, Delhi and Manipur have no clean recent price and use the all-India one (live if there is one), said on screen
3. When every crop will likely lose money the planner says so: no badge, plain "Grow this" button
4. Crops whose price range held under 75% (gram, tur, soybean, groundnut) say "Price: not sure" and are never "Safer choice"
5. Rice blast bar marks the typical 7.7% and "worst in trials"
6. Losses are red; warning and tick icons match the text
7. Found on the way: the government price feed matches states and crops by any shared word (Madhya Pradesh got Uttar Pradesh prices, tur got gram and chilli), renamed paddy and tur, and spells Chhattisgarh differently. Now exact, with those names mapped
8. Cuddalore rabi groundnut is hidden in the planner and My farm. 21 other district crop seasons over 2.5 times the national middle harvest say "Harvest: not sure" and are never "Safer choice". Numbers unchanged, nothing retuned. List in `DATA.md`
9. The line under the plan title was too strong or wrong in Tamil, Hindi, Kannada, Malayalam and Marathi: rewritten to match the English. Still needs a native speaker
10. No crop whose harvest is marked "Not sure", for any reason (short or old records, large swings), gets "Safer choice" or "Least risky here"
11. Gujarati said "per bigha" beside per-acre figures in the planner and on the soil card (Bengali on one soil-card line): now acre, with a test for all languages. The soil-card error is also on the live site until the merge

`ml/check_plans.py` checks all districts and lists likely profits above Rs 75,000 per acre in `HIGH_PROFIT.md`. Seven are left, all groundnut, now that Cuddalore is hidden.

## Ask Anna, the voice planner (branch `voice-planner` only)
On the Crop Doctor home screen: "What should I sow?", "How much will I harvest?", "What price might I get?" by voice, typing or tapping, in all 11 languages.
- The AI only sorts the question into boxes (`understand` in `api/predict.py`), checked against our own crop and district lists. Answers are our own sentences filled from the forecast. "Explain" may reword a plan and is dropped if it holds a number not in the forecast (`only_known_numbers`)
- One missing thing is asked at a time; what My farm knows is not asked. A loss is always called a loss, because a minus sign is lost when read aloud
- The chat below a scan result still answers only about that scan
- Tests: `tests/test_ask.py`; 15 real questions and 3 spoken ones in English, Hindi and Tamil

## Weak spots
- Ranges too narrow: summer maize 67%, rabi rice 75%, summer groundnut 78%; prices of groundnut, gram, tur, soybean and maize
- A district average is not one farm; records arrive about two years late
- Translations are AI-made and need a native speaker
- The two AIs do not always agree on the same photo, so the disease range may not appear every time

## Left
1. Owner's phone run, 2. native-speaker check, 3. merge and go live (only when the owner says so)
