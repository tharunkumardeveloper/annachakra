# Status, 27 December 2026

## Where it is
Local commits only, on `main`. Not pushed, no preview, not live. The newest commit on GitHub is cd6f819 (13 December).

## Built
- `/plan`: crops ranked by what is left in a poor year, own costs, Grow this, saved example that works offline
- My farm: harvest range, price range with MSP, last-harvest adjustment, "I haven't sown yet"
- Sick leaf -> cited "if untreated" range (both AIs must agree, moderate or severe)
- Sowing-week slider, a pilot: irrigated wheat in Ludhiana, Karnal, Hisar, Bulandshahr and Agra
- `/accuracy`: harvest and price forecast tests
- 12 function files in `api/`, exactly the Vercel Hobby limit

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

## Price tests (January 2025 to May 2026, 11,061 forecasts; 9,628 without maize)
| Crop | Average error | Real price inside our range |
|---|---|---|
| rice | 4.9% | 86% |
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

## Approved figures
**None yet.** The owner has not approved any disease-loss figure. Waiting for a decision:

| Disease | Loss shown | Source |
|---|---|---|
| rice: blast | 4.5-43% | [Nagarajan (ICAR), Tropical Agriculture Research Series 22](https://www.jircas.go.jp/sites/default/files/publication/tars/tars22-_21-30.pdf) |
| wheat: rust (yellow/stripe only) | 10-70% | [Khan et al. (ICAR-IIWBR), Journal of Cereal Research 13(1)](https://epubs.icar.org.in/index.php/JWR/article/download/110307/44471/297757) |
| maize: northern_leaf_blight | 16-98% | [Bevanur et al. (UAS Bangalore), Mysore Journal of Agricultural Sciences 60(2), 2026](https://www.uasbangalore.edu.in/wp-content/uploads/2026/06/3.-Akash-Bevanur.pdf) |
| groundnut: leaf_spot, rust | 30-42% | [Motagi et al. (ICRISAT), 2015](https://oar.icrisat.org/9234) |
| gram: wilt | 10-30% | [Frontiers in Genetics, 2022](https://www.frontiersin.org/articles/10.3389/fgene.2022.924287) |

Suggested: drop the maize leaf blight row (too wide). Whether the whole maize crop also goes is undecided.
The groundnut figure is for leaf spot and rust together. Maize and gram figures are quoted second-hand by their papers.

## Tests run
49 automatic tests pass. In a browser: plan, Grow this, My farm, saved example, sample and real leaf scans, offline reload, old plots, Hindi and Tamil, sunlight and large text.
Old prices: a live price over 7 days old is refused; one from an earlier day shows its own date, never "Today". Without a live price, plans use a February to May 2026 record with its month.
Not re-tested: the public passport page, switching language inside the app, anything on Vercel.

## Weak spots
- Ranges too narrow: summer maize 67%, rabi rice 75%, summer groundnut 78%; prices of groundnut, gram, tur, soybean and maize
- A district average is not one farm; records arrive about two years late
- Translations are AI-made and need a native speaker
- The two AIs do not always agree on the same photo, so the disease range may not appear every time

## Left
1. Maize decision, 2. loss table approval, 3. branch `revamp-crop-prediction` and Vercel preview, 4. tests on the preview, 5. native-speaker check, 6. merge and go live (only when the owner says so)
