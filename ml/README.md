# How the forecasts are made

    python -m venv ml/.venv && ml/.venv/Scripts/pip install -r ml/requirements.txt
    ml/.venv/Scripts/python ml/run_all.py --fetch     # downloads, then builds, trains, tests and exports
    ml/.venv/Scripts/python ml/run_all.py             # the same without downloading again

It writes `api/_model/predict/*.json` (what the app uses, under 1 MB) and `frontend/public/prediction_accuracy.json` (what `/accuracy` shows). Nobody edits those by hand.

## The question
Before sowing, how many quintals per acre will farms in this district get? Government yields come out late, so a forecast for a year may use only yields up to two years before it.

## The rule, fixed before testing
Three simple guesses are the baselines: last known year, five-year average, 15-year trend. Ridge regression and LightGBM get those plus rain, heat, dry spells and water balance in four crop stages. A model ships only if its average error is at least 5% below the best baseline.

| Years | Used for |
|---|---|
| to 2014 | training |
| 2015-2018 | choosing model, settings and baseline, and the width of the range |
| 2019-2024 | the test |

## The result: no model won, so baselines ship for all 15 crop seasons
The best model gain was 3.7% (summer groundnut), and for most crops the weather model was worse than the simple rule. That is even though the test GAVE the models the season's real weather, which nobody has at sowing time. District averages over coarse weather cells and noisy yield records are the likely reason; we have not proved which.

Prices are the same story: a seasonal model did not beat "the price stays as it is today" by 5% for any of 9 crops (January 2025 to May 2026). The ranges are how far prices really moved over the same number of months in 2021-2026.

Current numbers: `frontend/public/prediction_accuracy.json`. Ranges aim to hold 8 of 10 real results. Several price ranges and summer maize hold fewer in the test: the page prints the real figure. The shipped ranges are cut from more years than the tested ones, so their exact hit rate is not yet known.

## Runs on the test years
1. First run: the table above.
2. Added two crop seasons that have too few rows for a model (baseline only), nothing else changed.
3. Moved the range so its middle is the tested rule itself. Average errors did not change; coverage changed by a few points, down for summer maize (81.5 to 67.0), up for most prices.

4. Rice prices only, once, on 27 December 2026. Why: a review found Haryana's saved paddy price was Rs 4,387 against a support price of Rs 2,441, because mandis file basmati under common paddy. The input was wrong, not the score. The two cleaning rules (`api/_lib/paddy.py`: named premium types out; a state-month more than 15% above that season's support price is not clean) were written down before this run. Average error 4.9% to 3.6%, inside the range 85.8% to 84.6%, 1,946 to 1,658 tests; the seasonal model still loses (-26%). All other crops gave the same numbers as before. Caution: rule 2 also removes months with a real price jump from the test, so part of the lower error comes from an easier test.

No model or threshold was changed after seeing test results. Run 4 changed one input, for the reason above.

## Money
Profit = yield x price - cost, drawn 2,000 times from the two ranges. Yield and price are drawn independently: the measured link was r = 0.04 over 420 state-seasons, not distinguishable from zero. Crops are ranked by the profit reached in 3 of 4 draws, not by the best case, and a crop that will likely lose money never stands above one that will likely earn.
Cost is A2+FL (paid costs plus family labour) from the government survey, per state, brought to today's level with the cost the government publishes beside the MSP. It does not fall when the harvest falls.

## Which week to sow (optional, separate)
`ml/sowing_table.py` runs AquaCrop (FAO) over 20 past years for irrigated wheat in five north-western districts. Its crop is not tuned to Indian varieties, so only the difference from the best week is kept. The pass rule was written before the first run: the best week must fall between 22 October and 19 November, and 24 December must reach at most 90% of it. Maize and rain-fed fields are not offered because we had no such check for them.
