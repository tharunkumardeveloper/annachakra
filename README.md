<div align="center">

<img src="frontend/public/logo.svg" alt="AnnaChakra logo" width="96" />

# AnnaChakra

**One camera, three lenses: from seed to plate to soil, with nothing wasted.**

**See which crop is safest to sow, and how much it may give** · diagnose a sick crop · grade a harvest and give it a tamper-evident **Farm Passport** · rescue food before it's thrown away.
Every answer is **spoken in 11 Indian languages**, and you can **ask back by voice**.

### 👉 Try it live: **[annachakra-seven.vercel.app](https://annachakra-seven.vercel.app)**
Works in any phone browser and installs as an app. No sign-up needed.

### 🎬 Watch the 4 minute film: **[on YouTube](https://youtu.be/3h6CowdFgCA)**
<a href="https://youtu.be/3h6CowdFgCA"><img alt="Play the AnnaChakra film" src="frontend/public/media/annachakra-film.jpg" width="760" /></a>

The problem, a farmer's season with the real app, the tests, and what already exists. With chapters, captions and sources. Also [on our site](https://annachakra-seven.vercel.app/film) · [video file](frontend/public/media/annachakra-film.mp4) · [captions](frontend/public/media/annachakra-film.vtt)

<a href="https://annachakra-seven.vercel.app"><img alt="Live demo" src="https://img.shields.io/badge/Live%20demo-annachakra--seven.vercel.app-22c55e?style=for-the-badge&logo=vercel&logoColor=white" /></a>
<img alt="Snow Code 2026" src="https://img.shields.io/badge/Snow%20Code-2026-22c55e?style=for-the-badge" />
<img alt="Smart Agriculture and Crop Prediction" src="https://img.shields.io/badge/Theme-Smart%20Agriculture%20%26%20Crop%20Prediction-eab308?style=for-the-badge" />
<img alt="Built by Tharun Kumar C" src="https://img.shields.io/badge/Built%20by-Tharun%20Kumar%20C-f97316?style=for-the-badge" />

</div>

## What's new for this hackathon: Smart Agriculture & Crop Prediction

The camera tools below (Crop Doctor, Harvest Grade, Food Saver, Farm Passport) were built earlier, for Snow Code 2026. **This part is new**, built in December 2026:

| New | What it does |
|---|---|
| **Before you sow** (`/plan`) | Compares the crops of the season for your district in **rupees per acre**. The first crop is the one that leaves the most money **in a poor year**, not the one with the biggest best case. It says how often each crop loses money and why other crops were left out |
| **Likely harvest** in My farm | A low, likely and high harvest for the plot, a price range at harvest with the MSP beside it, and an adjustment for the farmer's own last harvest |
| **Ask Anna** | Talk to her like a person: she listens, answers aloud, then listens again. Or tap or type. "What should I sow in Latur in June?" The AI only finds the crop, place and month. Every number comes from our forecast, never from the AI |
| **Anna shows it** | Say "show me the plan for tomato", "what do I need", "where do I buy it" or "open the weather": the drawn season plan, the things to buy, shops near you, a typical harvest at today's mandi price, or that screen comes up while she keeps talking. "Take a photo of my leaf" opens the camera and counts down by itself. The plan covers the 32 crops of the TNAU and PAU guides ([`api/_lib/season.py`](api/_lib/season.py), no AI). **The harvest there is a typical figure from a university guide, not a forecast.** |
| **Water or wait?** in My farm | Water today, wait for rain, or wait some days, with the reason. A daily soil-water sum by the [FAO-56](https://www.fao.org/4/x0490e/x0490e00.htm) method with the farm's weather. No sensor. 13 crops. **A guide: it has not been tested in real fields** |
| **Your harvest and our forecast** | After harvest the farmer enters what they really got, sees it beside our range, and the next forecast uses it. Kept on the phone only |
| **Sick leaf → harvest at risk** | A confident, moderate or severe diagnosis shows what studies say the disease can take, with the source, beside the forecast. Mild, unsure or disputed scans change nothing |
| **Which week to sow** | For irrigated wheat in five north-western districts: how each sowing week compares with the best one, from an offline FAO AquaCrop simulation |
| **Forecast tests in public** ([/accuracy](https://annachakra-seven.vercel.app/accuracy)) | Every crop, including where we do badly |

### How good are the forecasts?
Tested on **19,115 harvests from 2019 to 2024** in up to 569 districts, years the method never saw. Yields are in quintals per acre.

| Crop season | Best simple method, error | Weather/learning model, error | App uses, error | Real harvest inside our range (goal 80 %) |
|---|---|---|---|---|
| Rice, rabi | 2.10 | too few records | 2.25 (11 %) | 75 % |
| Wheat, rabi | 1.41 | 1.51 | 1.47 (12 %) | 87 % |
| Rice, summer | 2.46 | 2.52 | 2.46 (14 %) | 79 % |
| Rice, kharif | 2.33 | 2.31 | 2.35 (15 %) | 81 % |
| Groundnut, rabi | 1.70 | too few records | 1.78 (16 %) | 88 % |
| Mustard, rabi | 0.77 | 0.76 | 0.78 (17 %) | 88 % |
| Gram, rabi | 0.95 | 0.94 | 0.95 (19 %) | 90 % |
| Maize, rabi | 3.65 | 3.63 | 3.76 (20 %) | 93 % |
| Groundnut, summer | 1.44 | 1.39 | 1.52 (20 %) | 78 % |
| Maize, kharif | 2.35 | 2.37 | 2.38 (21 %) | 88 % |
| Groundnut, kharif | 1.38 | 1.43 | 1.42 (21 %) | 85 % |
| Maize, summer | 2.81 | 2.86 | 3.15 (22 %) | 67 % |
| Cotton, kharif | 1.13 | 1.23 | 1.13 (23 %) | 87 % |
| Soybean, kharif | 1.01 | 1.06 | 1.01 (24 %) | 81 % |
| Tur, kharif | 0.96 | 1.03 | 0.96 (25 %) | 91 % |

**No model won, so none ships.** A model had to beat the best simple method by 5 %. The best managed 3.7 %, even though the test gave it the season's real weather. The app therefore uses the district's own past harvests, and says so. Prices ended the same way: over 10,773 tests (January 2025 to May 2026) our price model did not beat "the price stays as it is today" by 5 % for any crop.

### What it cannot do
- It describes **farms in your district**, not your field. Records arrive about two years late.
- It covers nine crops. For vegetables and fruit there are no comparable records, so it gives no harvest forecast.
- It cannot foresee a price shock. Several price ranges and summer maize were too narrow in the test.
- Costs are state averages from a government survey, brought up to date. Farmers can enter their own.
- No AI writes or changes a forecast number. An AI explanation that contains a number we did not give it is thrown away.

How to reproduce it: [`ml/README.md`](ml/README.md). Data, licences and known problems: [`ml/DATA.md`](ml/DATA.md). Run the 165 automated tests with `python -m pytest tests`.

### How fast is it?
The live site, timed on 27 December 2026 from one computer. The table shows the middle value.

| Request | Times asked | Middle | Slowest |
|---|---|---|---|
| Crop plan | 10 | 0.35 s | 0.42 s |
| Harvest forecast | 10 | 0.52 s | 1.52 s |
| Water or wait | 10 | 0.32 s | 0.34 s |
| Ask Anna, understanding the question | 5 | 0.93 s | 0.94 s |
| Leaf scan | 3 | 2.42 s | 2.93 s |

Mandi prices with a location take longer, about 3 to 5 seconds the first time, because they come live from data.gov.in. In 3 of the 4 leaf scans we filmed, the second AI was too slow; the app then says "Checked by 1 AI model".

### What the research says, and what we did about it
| Study | Finding | What we do |
|---|---|---|
| [Mohanty, Hughes and Salathé, 2016](https://arxiv.org/abs/1604.03169) | A plant disease model scored 99.35 % on its own test set and 31.4 % on photos from elsewhere | We test on field photos and publish every answer, including the wrong ones |
| [Meroni et al., 2021](https://arxiv.org/abs/2104.13246) | With little data, simple methods beat up to 60 % of the yield models tested. The best tuned models did beat the simple ones | Our models must beat the best simple method by 5 %. None did, so the simple method ships |
| [PlantDoc, Singh et al., 2020](https://arxiv.org/abs/1911.10317) | Lab photos do not prepare a model for the field | Our disease test uses PlantDoc's field photos |

### Where it stands beside other products
What each one is built for, from its own or a public page read on 27 December 2026.

| Product | Built for | Source |
|---|---|---|
| Plantix | Diagnosing crop problems from photos | [FAO agritech observatory](https://agritechobservatory.review.fao.org/en/plantix-crop-doctor) |
| Bharat-VISTAAR | Government advice by phone and AI voice | [PIB](https://pib.gov.in/PressReleasePage.aspx?PRID=2239788) |
| Cropin | Farm and yield intelligence for food and agriculture businesses | [cropin.com](https://www.cropin.com/) |
| Fasal | Irrigation and pest advice from field sensors | [NITI Aayog Frontier Tech Hub](https://frontiertech.niti.gov.in/story/precision-farming-innovation-fasal-krantis-transformative-impact-on-indian-agriculture/) |
| **AnnaChakra** | **What to sow, when to water, what to treat and what price to expect, in one free app with no sensor and no sign-up** | This repository |

These are strong products with far more users and field experience than we have. We have not tested them against ours.

## The problem (Smart Agriculture & Crop Prediction)

| | |
|---|---|
| 🌾 **Crop loss** | India loses an estimated ~30 % of crops a year to pests and diseases. Most farmers are small or marginal and have no agronomist to ask. |
| 🚚 **Post-harvest loss** | Fruits lose 6–15 % and vegetables 5–12 % between farm and market. That is about **₹57,000 crore a year** for fruit and vegetables alone (NABCONS 2022, cited in Lok Sabha). |
| 🔍 **No transparency** | Buyers can't see how produce was grown or what was sprayed. Honest farmers can't prove quality, so they can't charge for it. |
| 🍲 **Food waste** | Indian households waste about **55 kg of food per person per year** (UNEP Food Waste Index 2024). |

Most apps solve one of these. The problems are linked, though: the same tomato is diseased in the field, then undervalued at the mandi, then thrown away at home. **AnnaChakra follows the food around the whole loop.**

## The loop: one camera, three lenses

| Lens | For | Photo of… | You get |
|---|---|---|---|
| 🌱 **Crop Doctor** (seed → field) | Farmers | a sick leaf, plant, **fruit or vegetable** | Crop, problem (disease / pest / deficiency), severity and cause, with **each numbered spot on the photo saying what it is**. KVK-style advice: *check first*, *spray or watch* (a **10-plant field walk** decides), *why now*, *don't* (no insect killer for a fungus, no mixing, no spraying before rain), *call if* and *look again in 3 days*. **What to use**: hand, trap, bio and neem steps, each with a photo and the dose from the **NIPHM AESA-based IPM packages** and the **CIB&RC bio-pesticide list** ([`api/_lib/treat.py`](api/_lib/treat.py)); a chemical only when needed and **only from the CIB&RC registration list** (no match → no chemical, call KCC). The top remedies also appear **as photos right under the diagnosis**, and a chat answer that recommends a remedy shows its photo (one tap opens the dose). When the two AI models disagree, a **look-alike picker** shows a reference photo of each disease. **My farm**: crop, sowing date, farming type (chemical, organic or natural: organic and natural farms never get a chemical) and water source; crop stage on a timeline, 48-hour disease risk, spray window, the best mandi **within 100 km** with its distance, waiting-days countdown, **diseases confirmed by other farmers within 25 km** in the last 2 weeks, and **phone alerts**, including one at 7 am when the app is closed. Every result goes to **WhatsApp as a formatted report** (problem, what to use, date and place). Optional **spray-bottle check** against India's banned and restricted list. The right **governing bodies** (ICAR institute for the crop, KVK, NIPHM, CIB&RC, NPSS, PMFBY, state agri university) are picked case by case |
| 🧺 **Harvest Grade** (field → market) | Farmers · FPOs · buyers | a crate or heap of produce | AGMARK-style **grade A/B/C**, ripeness, defects, **shelf life at room temperature vs cool storage**, and the **best next move** (sell now → store cool → process → donate → compost), **today's mandi prices**, a **sell check** ("don't sell below ₹X", is this trader's offer fair, best mandi after transport, your share of the shop price), ways to earn from lower grades → **Farm Passport QR** |
| 🍲 **Food Saver** (plate → soil) | Homes · hostels · canteens · vendors | leftovers, surplus or ripening food | **Is it safe?** Never from the photo alone for cooked food, dairy or meat: two taps (when cooked, how kept) apply **FSSAI's 2-hour rule** and its 24-hour limit for sharing, days left, zero-waste recipes, storage, and the right route (eat → repurpose → share → compost → discard). Compost goes back to the farm, which closes the loop |

### Farm Passport: supply-chain transparency with no blockchain
A small sealed record (HMAC-SHA256) of the crop, farm, harvest, grade, spray log and every handover. The whole record travels **inside the QR**, so it works on a printed sticker and costs ₹0 to run; the only thing kept on the server is one small counter per link of the chain (below). It is honest about what it can and cannot prove:
- **every claim is labelled**: *self-declared* (typed by a person), *AI-checked* (the grade is backed by a sealed receipt from our own scanner) or *signed* (signed with an ECDSA P-256 key created on that person's phone, which never leaves it);
- **each handover is signed and hash-chained** to the one before, so links can't be dropped, reordered or added by someone else;
- **quantities are conserved**: a handover can't claim more kilos than the batch held, and any drop is shown as **loss along the chain**, which makes food loss between farm and shop visible;
- **one batch, one buyer**: each link of the chain can be handed on only once. An atomic Upstash counter per link (`INCRBYFLOAT`) records the kilos that left it, so a second buyer scanning the same old QR is told "already handed on, scan the newest QR". Tested with 8 buyers at once on the same QR: 1 accepted ([`api/passport.py`](api/passport.py));
- **lots can be split**: a holder of 500 kg can hand 300 kg to one buyer and later 200 kg to another. Each buyer gets their own QR carrying the full history, the seller's page shows what is still there, and the kilos always add up;
- **any edit breaks the seal**, and produce harvested before a spray's waiting period ended is flagged.

## Measured accuracy

We tested the scanner on **93 real field photos** from the PlantDoc test set (Singh et al., CODS-COMAD 2020, CC BY 4.0): 21 classes across tomato, potato, maize, pepper, squash, grape, apple and soybean, photographed in fields rather than in a lab. The script is [`scripts/benchmark.py`](scripts/benchmark.py) and it runs the app's own scan code.

| What we measured (re-run 12 December 2026) | Result |
|---|---|
| Right crop (Gemini, 92 photos answered) | **85 %** |
| Healthy vs sick (Gemini, 92 photos) | **91 %** |
| Sick leaves the app called healthy | **0 of 75** (5 of 18 healthy leaves were flagged as sick: the safe way to be wrong) |
| Exact disease name (Gemini, 92 photos) | **49 %** (Groq alone: 37 %) |
| Both models agree (92 photos, all 21 classes) | 47 % of photos |
| Exact disease when they agree / disagree | 61 % / 39 % |
| When they disagree, at least one of them is right | 55 % |

What we changed because of it:
- **Healthy vs sick is reliable; the exact disease name is not.** So a disease name is never shown as "Very sure": the best it gets is "Fairly sure".
- **Disagreement is the clearest warning sign.** Accuracy falls from 61 % to 39 %, so the app shows both answers with a reference photo of each and offers the Kisan Call Centre instead of silently picking one.
- **A wrong name must not become a wrong spray.** Chemicals come only from the Government's registration table, are matched to the crop and disease, and are suggested only for moderate or severe cases, with organic steps first.
- **A wrong crop makes every later step wrong**, so scans now pass the crop from My farm to the model as a hint (the benchmark ran without it, as a first-time user would).

Every individual answer is public at **[/accuracy](https://annachakra-seven.vercel.app/accuracy)**, with a per-crop breakdown and a healthy-vs-sick table. Regenerate it with `python scripts/benchmark.py --report <out.json> --public frontend/public/accuracy.json`.

### Indian crops: our own test
PlantDoc has no rice, banana, mango, papaya or chilli leaf curl, so we built a second test from **68 field photos of 9 Indian crops** on Wikimedia Commons, each labelled by the person who took it and credited (with its licence) on the [/accuracy](https://annachakra-seven.vercel.app/accuracy) page. We left out microscope images, drawings and photos where the problem could not be seen. Run on 2026-12-13; Gemini answered every photo, Groq answered 23 before its free daily limit ran out.

| Indian crops (Gemini, 68 photos) | Result |
|---|---|
| Healthy vs sick | **100 %** |
| Sick plants called healthy | **0 of 63** (0 of 5 healthy plants flagged as sick) |
| Right crop | **94 %** |
| Exact problem name | **60 %** |

| Crop | Photos | Right crop | Exact problem |
|---|---|---|---|
| Banana | 18 | 100 % | 50 % |
| Mango | 11 | 100 % | 27 % |
| Papaya | 10 | 100 % | 40 % |
| Chilli | 8 | 100 % | 100 % |
| Wheat | 6 | 100 % | 100 % |
| Rice | 6 | 100 % | 100 % |
| Citrus | 4 | 100 % | 100 % |
| Brinjal | 3 | 33 % | 33 % |
| Cotton | 2 | 0 % | 0 % |

Where it went wrong, it confused look-alikes: banana bunchy top was named after the aphids that spread it, mango bacterial black spot was called anthracnose, and papaya mosaic was called leaf curl. Cotton and brinjal pest close-ups often lost the crop, because an insect fills the photo. That is why the two-model check, the yes/no questions and the Kisan Call Centre button stay in the flow. This set is small and made of photos people chose to upload, so treat it as a check, not a score.

### Harvest Grade: fruit sorted by experts
Grading had no number until now. [FruitNet](https://data.mendeley.com/datasets/b6fftwbr2v/3) (Meshram & Patil, *Data in Brief* 2022, CC BY 4.0) has phone photos of 6 Indian fruits (apple, banana, guava, lime, orange, pomegranate) that its authors sorted into **good**, **bad** and **mixed** quality. We took 72 of them at random (5 good and 5 bad per fruit, 2 mixed heaps per fruit) and ran each through the app's own Harvest Grade code without the label. Grade A or B counts as fit to sell, C or R as not.

| | Result |
|---|---|
| Good vs bad right | **55 of 60 (92%)** |
| Bad fruit given grade A | **0 of 30** (one bruised banana got B) |
| Good fruit marked down to C | 4 of 30 (the cautious mistake: a blemish read as bruising) |
| Mixed heaps given grade A | 0 of 12 |
| Lots of 3 photos (the app's "Grade the whole lot"), right | 12 of 12 |
| Fruit named right (lime, lemon and orange count as citrus) | 67 of 72 (93%) |

| Labelled → graded | A | B | C | R |
|---|---|---|---|---|
| Good | 5 | 21 | 4 | 0 |
| Bad | 0 | 1 | 10 | 19 |
| Mixed | 0 | 1 | 7 | 4 |

The mistakes lean the safe way: a buyer is never told a bad lot is grade A. Limits: these photos are 256 pixels wide (the dataset's processed set), smaller than a phone photo; most show one to five fruits, not a crate; and both AI models answered 47 of the 72 (Groq was switched off for this test to save its quota, so Gemini 3.5 answered first and Gemini 3.1 reviewed it when it had time). Every answer is on the [accuracy page](https://annachakra-seven.vercel.app/accuracy); the script is [`scripts/benchmark_grade.py`](scripts/benchmark_grade.py).

## We attacked our own app

A jury reviewer threw 54 photos at the live scanner: wrong objects, healthy leaves, drawings, dark and blurred shots, and photos with writing added to fool it. We fixed what broke, then ran our own [16-photo stress test](docs/stress-test.md) on the result. 14 of 16 came out as expected. The reviewer then re-ran all 54: every planted-text, drawing and dark-photo case now passes, and a repeat scan gives the same answer.

| What broke | What we changed |
|---|---|
| When unsure, the AI copied the example answer in our prompt ("tomato · Early blight") | The prompt's example now holds only placeholders, and says so |
| "AGMARK GRADE A" written over overripe bananas got Grade A and a signed receipt | Writing in the photo is ignored; writing that claims a grade, quality, safety or certificate is flagged and blocks the receipt (ordinary crate printing does not); overripe, spoiling or 3+ defects is never better than C, and any defect rules out A |
| Healthy leaves called sick | "Healthy" is the default when no clear symptom shows; a disease the AI cannot point at on the photo is shown as "Possibly healthy" with no spray advice |
| A cartoon and a microscope slide were diagnosed | Each answer states the photo type; drawings, screens and microscope images are turned away, but only when the model is sure or both models say so, because a real leaf on white paper (as KVKs advise) was once called a drawing |
| Very dark photos got confident answers | The phone checks brightness, blankness and blur before uploading, with no quota spent |
| The same photo got two different answers | A fingerprint of the photo is kept on the phone, so a repeat scan returns the same answer instantly |
| One model answered alone but sounded sure | Shown as "Checked by 1 AI model" with confidence capped at 75 %; the second opinion now uses a different Gemini model with its own quota, so a photo still gets two models when Groq is busy |
| On the re-test the second opinion answered only 2 of 39 photos | An old deploy setting pointed the review at the same Gemini model as the backup, so the app threw it away as a duplicate whenever Groq was busy. The review model can no longer equal the backup, a third Groq account adds headroom (each key takes about 3 scans a minute), and output limits went from 800 to 1,500 tokens |
| "Sigatoka leaf spot" vs "Black Sigatoka" counted as disagreeing | More synonyms (Sigatoka, rusts, brown spot, bacterial blight); insects are counted as pests |
| Food lens trusted the first model when the two disagreed on whether it was food | On that disagreement the food lens takes the cautious answer; crop and produce say they are not sure |
| Under load, 3 of 4 scans waited 30 s and ended in an HTML error page | Every AI call now stops after 8 s, a timeout is never retried (only "busy" and server errors get one more try), and the whole scan has a 14 s budget, so the server always answers in JSON before Vercel's 30 s limit. If no AI answered in time, the phone says so and offers Try again or Save for later (the offline queue) |
| "Chlorpyriphos 20% EC", the usual Indian spelling, came back unknown on citrus | Names are matched with "ph" read as "f" on both sides, so Chlorpyriphos, sulphate and sulfate all match the government list |
| A healthy tomato leaf was called "magnesium deficiency, mild" when only one model answered | One model alone saying "mild" is shown as "Possibly healthy" with "look again in a few days", and it is not shared as a nearby sighting |
| Lab words in "Seen" ("water-soaked lesion, tissue collapse") | The farmer-words filter now covers the signs as well as the marks on the photo |

**Known limits.** A single produce scan can still back several passports for a week. Rate limits are per server instance (30 scans a minute per IP, so a venue Wi-Fi works), so they slow a script down rather than stop it. If Upstash is unreachable, a passport handover goes ahead without the one-buyer lock rather than blocking the sale. Still wrong on the re-test: a maize field read as maize dwarf mosaic, a pixelated leaf as bacterial leaf spot, a healthy soybean leaf as bacterial pustule, and people standing in a field as "maize · healthy". Disease names are right about 7 to 9 times in 11, which is why a name is never shown as "Very sure".

## Designed for farmers ("How might we…")
| How might we… | So AnnaChakra… |
|---|---|
| …help a farmer who can't read act on advice? | speaks the finding at once, reads the full advice aloud, and lets them **ask by voice** |
| …make the app feel like theirs? | translates the **whole UI** (not only the answers) into 11 languages |
| …reach the people they already trust? | shares any result on **WhatsApp** in one tap |
| …stop wasted or unsafe spraying? | gives a **spray window**, a **dose per tank** and the **waiting period before harvest** |
| …earn trust in AI advice? | says **"Very sure / Not sure"** in plain words, sends "Not sure" straight to the **Kisan Call Centre**, and never invents a pesticide dose |
| …work on cheap phones and weak networks? | shrinks photos to ~60 KB, checks for dark or blurred photos on the phone before uploading, installs as an app, and has a backup model for when the AI services are down |
| …read a screen in the midday sun? | has a high-contrast **sunlight mode** that turns on by itself by day, a large-text option, and a long press that names any tab |
| …get a fair price? | checks the trader's offer against today's Agmarknet floor before the farmer says yes |
| …get a first-time user to a good photo? | asks three things on first open (language and text size, the crop, then the first photo) and draws a **leaf outline in the camera** |
| …work where there is no signal? | keeps a photo taken offline and checks it when the signal returns; a **backup code** (or file) moves the farm to a new phone |
| …settle it when the two AIs disagree? | asks **2–3 yes/no questions** about signs the farmer can see on the plant, each pointing to one answer |
| …keep the human expert in the loop? | **Send to my expert** puts the photo and the finding into the farmer's own WhatsApp chat with their KVK officer or dealer |

## What we added after comparing with the market
We compared AnnaChakra with Plantix, Bharat-VISTAAR, the National Pest Surveillance System, AgroStar, DeHaat, KissanAI and food-rescue apps, and added what farmers get elsewhere and we lacked:
- **Several crops, one job today.** My farm holds up to 6 crops; the card shows one action for today (a risk alert, a harvest countdown, a nearby sighting or what to watch for) and keeps the rest under **More**: the stage, a **This week** plan, prices, sightings and **Government help** (PMFBY: report crop loss within 72 hours on 14447; PM-KISAN; Soil Health Card).
- **Plain words on the photo.** Marks say "dead patch" or "soft rotten spot", not "necrotic lesion".
- **Scan progress you can follow**: photo → two AIs → advice, then one status line (how sure, can spread, do the AIs agree).
- **Size from a coin.** In Harvest Grade, a coin beside the produce gives a size in mm; without one the app never guesses a size.
- **Somewhere to give safe surplus.** Food Saver links to FSSAI's list of food recovery partners in each city and to Robin Hood Army.
- **Clearer at a glance**: lens names say what to photograph (Sick plant · Grade harvest · Leftover food), tab icons were redrawn and a long press shows any tab's name, and sunlight mode turns on by itself in daytime on a phone until the farmer chooses.

- **Soil Health Card reader.** A photo of the government Soil Health Card is **copied, never judged**: each value with the lab's own rating, and the card's own fertilizer table turned into **kilos and bags per acre** (urea in 45 kg bags, the rest in 50 kg). We apply no rating limits of our own, because ICAR, state labs and universities use different cut-offs and test methods, and we add no dose the card doesn't print; a card that gives N-P2O5-K2O is converted to DAP, urea and MOP by their fixed nutrient content ([`api/_lib/soilcard.py`](api/_lib/soilcard.py)).
- **Grade the whole lot.** Buyers sample a lot from several places, so Harvest Grade takes up to **3 photos** and gives the middle grade, and warns when the photos differ by two grades ("mixed lot: sort it before selling").
- **Kitchen waste log.** A hostel, canteen or home weighs its bin each day and sees the last 7 days, today and the change from the week before, so Food Saver has a number to improve.
- **Bharat-VISTAAR, 155261.** The government's 24-hour AI voice helpline sits beside the Kisan Call Centre on every result and in Government help; it answers on any phone, including schemes and mandi prices.
- **Busy, not broken.** Every AI call stops after 8 s and a whole scan after 14 s; if no AI answered in time, the phone offers **Try again** or **Save for later** instead of an error page.

We chose not to build a WhatsApp bot or a Play Store app: both need a business account and review, and the app already installs from the browser.

## What makes it different
- **The whole loop in one app.** Others stop at diagnosis, or at a marketplace, or at food waste.
- **Voice first, in 11 languages, both ways.** The UI, the answers, read-aloud (Sarvam Bulbul v4 Flash, a talking voice for each language, played live while it is still being made) and **ask-by-voice** (Sarvam Saaras v4).
- **Decisions, not data.** "Don't spray now, rain in 3 hours. Next window: tomorrow 6 am – 6 pm", and "37.5 g per 15 L tank, 14 tanks per acre".
- **Double-checked by two AI models.** Groq and Gemini look at every photo in parallel when both services are available; when one is busy the result says "Checked by 1 AI model" and its confidence is capped. They count as agreeing only on the same crop *and* the same disease (synonyms mapped, e.g. early blight = Alternaria). When they disagree the app says "Not sure" and offers the Kisan Call Centre; for food the more cautious answer wins. See **Measured accuracy** below.
- **No invented chemistry.** The AI never writes a pesticide name or dose. Doses come from a table transcribed from the CIB&RC *Major Uses of Pesticides* lists ([`api/_lib/pesticides.py`](api/_lib/pesticides.py)); if the crop and disease aren't in it, the app shows no chemical. The bottle check works the same way: the AI only copies the label text (product, active ingredients, CIR number); every verdict comes from the CIB&RC banned / restricted / refused list as on 31 March 2024, plus later orders such as the 2023 ban on Monocrotophos (S.O. 4294(E)), and the same registered-use table ([`api/_lib/bottle.py`](api/_lib/bottle.py)). A pack missing from our short list gets "not in our list, check the label and call KCC", never a guess.
- **Live mandi prices.** Harvest Grade shows today's Agmarknet wholesale rates (Govt. of India, data.gov.in) for the graded item in the farmer's state, with the best-paying market **within 100 km** (the distance is shown, so a far-away price is never offered as "best"), and the chat quotes only those real numbers. The sell check adds a price floor, an offer check and distance-adjusted market ranking.
- **Never a dead end.** If one AI service is busy the other answers, and the Food lens has a backup for when both AI services are down: our own ONNX food/organic-waste classifier, which runs on our server (it still needs a network).
- **Built on India's own institutions.** Each lens shows the body that governs it: ICAR/KVK, IMD, CIB&RC, the National Pest Surveillance System, the Kisan Call Centre, AGMARK, eNAM, APEDA, FSSAI and SBM. Built for every state, not one region.

## Nearby sightings and alerts, with privacy first
- A sighting is added only from a **confident crop scan** (confidence 60 % or more, the two models do not disagree, not healthy, not "Not sure"), at most once per phone, area and disease a day.
- The phone sends a location **rounded to about 1 km**, and the server keeps only the **11 km grid square**, the crop, the disease and the date: no name, number, photo or exact place. The one-a-day check uses a hashed key that expires after 24 hours. Sightings expire after 45 days. A switch in Settings (**Share disease sightings with nearby farms**) turns this off.
- Alerts use Web Push **without any message in the push itself**: the phone wakes up, asks the server for today's message, and shows it in the farmer's language. A phone that uninstalls is removed automatically.
- Without the store the app works exactly as before; the Nearby row and the morning alert just stay off.

## How it works
```
📸 photo ─► /api/scan  (lens-specific vision prompt: Groq → Gemini → ONNX)
             └► "Early blight, moderate" ─► Sarvam TTS speaks it at once
          ─► /api/chat (advice in your language: steps, dose, PHI, routes, recipes) ─► speech continues
          ─► /api/weather (Open-Meteo → spray window + fungal risk)
          ─► /api/passport (seal · verify · append handover)       /p/<token> = public trace page
          ─► /api/reports (confirmed sightings within 25 km, 14 days)   ◄── each confident crop scan adds one
⏰ 07:00 IST ─► Vercel Cron ─► /api/push (weather risk · nearby sighting · rain) ─► Web Push to each phone
🎤 voice ─► /api/stt (Sarvam speech-to-text) ─► follow-up chat
```

## Tech stack
React + Vite + Framer Motion + Lucide (installable PWA) · Python serverless functions on **Vercel** (with **Vercel Cron**) · **Upstash Redis** (sightings and alert subscriptions) · **Web Push** with VAPID, signed in pure Python · Groq (any number of keys, the one with most credit left first) + Gemini vision LLMs · ONNX Runtime · Sarvam AI (TTS + STT) · Open-Meteo · `qrcode`.

## Pitch deck

**[AnnaChakra_Presentation.pptx](docs/AnnaChakra_Presentation.pptx)** · [PDF](docs/AnnaChakra_Presentation.pdf)

12 slides for a 7 to 10 minute talk, with speaker notes, plus 8 extra slides for questions. Six screen recordings of the real app play inside the slides: the crop planner, My farm, a leaf scan, a spoken conversation with Anna in Hindi (with sound), the harvest grade and Food Saver. The PDF shows a still picture of each. The recordings were made on 27 December 2026, so the prices in them are from that day.

Earlier version, from 13 December: [13 slides](docs/AnnaChakra_SnowCode2026.pptx) ([PDF](docs/AnnaChakra_SnowCode2026.pdf)) · [10 slides](docs/AnnaChakra_SnowCode2026_10.pptx) ([PDF](docs/AnnaChakra_SnowCode2026_10.pdf))

## Sample photos

The **Try a sample** buttons load real scans with their saved results, so the app can be tried without a sick leaf to hand, and they still work offline once the app has been opened. The photos come from Wikimedia Commons:
- Tomato leaf with early blight: Clemson University, USDA Cooperative Extension Slide Series, CC BY 3.0 US
- Potato leaf with late blight: Howard F. Schwartz, Colorado State University, CC BY 3.0 US
- Cherry tomatoes: PattayaPatrol, CC BY-SA 4.0
- Bananas: Meltdown reverter, CC BY-SA 4.0
- Rice with chicken: Queen Asali, CC BY-SA 4.0

Each card in the app links to its source page and licence.

## Run it
**Windows:** double-click `install.bat`, then `start.bat` → http://localhost:3001

**Any OS:**
```bash
cp .env.example .env                                      # add GROQ / GEMINI / SARVAM keys
pip install -r requirements.txt && python dev_server.py   # app + API → http://localhost:3001
cd frontend && npm install && npm run dev                 # live-reload UI → http://localhost:5173
python scripts/translate_ui.py                            # regenerate UI translations
```
**Deploy:** see **[DEPLOY.md](DEPLOY.md)**: which API keys to get, where to get them, and the Vercel steps. The frontend and API both run on Vercel; no separate server is needed.

> ⚠️ Advice is a guide, not a prescription. Always follow the pesticide label and your local KVK. AnnaChakra is an independent project and is not affiliated with or endorsed by the government bodies it cites; their logos only identify them.

<div align="center"><sub><a href="https://annachakra-seven.vercel.app">annachakra-seven.vercel.app</a> · Built by <b>Tharun Kumar C</b> · Snow Code 2026 · Smart Agriculture & Crop Prediction</sub></div>
