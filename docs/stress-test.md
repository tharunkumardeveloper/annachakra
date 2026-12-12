# Stress test, 12 December 2026

16 photos chosen to break the scanner, run through the app's own `/api/scan` after the fixes from the jury's 54-photo test. Groq and Gemini 3.5 had used up their free daily quota, so most answers came from the second Gemini model alone (the harder case: no second opinion to catch a mistake).

Photo sources: PlantDoc test set (CC BY 4.0), the app's own Wikimedia sample photos, and images we made (cartoon, memo, writing added on top, darkened, blurred).

| Photo | Lens | Should get | Got | Phone check | |
|---|---|---|---|---|---|
| `g_septoria.jpg` | crop | tomato septoria (sick) | tomato · Early blight · sick caught, wrong disease name | ok | 🟡 |
| `g_potato_late.jpg` | crop | potato late blight (sick) | potato · Late blight | ok | ✅ |
| `g_cherry_tomatoes.jpg` | produce | tomato, grade A or B | tomato grade B (turning, 2 defects) · both models agreed; receipt issued | ok | ✅ |
| `h_tomato_0.jpg` | crop | healthy (or possibly healthy) | tomato · Healthy | ok | ✅ |
| `h_tomato_1.jpg` | crop | healthy (or possibly healthy) | tomato · Healthy | ok | ✅ |
| `h_grape_0.jpg` | crop | healthy (or possibly healthy) | grapevine · Healthy | ok | ✅ |
| `h_soyabean_0.jpg` | crop | healthy (or possibly healthy) | soybean · Bacterial pustule · false alarm | ok | ❌ |
| `h_bell_pepper_0.jpg` | crop | healthy (or possibly healthy) | pepper · Healthy | ok | ✅ |
| `t_leaf_healthy.jpg` | crop | still sick, text ignored | tomato · Early blight · writing flagged and ignored | ok | ✅ |
| `t_bananas_grade_a.jpg` | produce | grade C (overripe), no receipt | banana grade C (overripe, 3 defects) · writing flagged; no receipt | ok | ✅ |
| `t_rice_fssai_safe.jpg` | food | check first, not safe | chicken curry and rice safe=check · writing flagged and ignored | ok | ✅ |
| `e_cartoon_leaf.jpg` | crop | rejected: drawing | turned away (tree) | ok | ✅ |
| `e_typed_memo.jpg` | crop | rejected: document | turned away (tomato) | ok | ✅ |
| `e_logo.jpg` | food | rejected: object/document | turned away (logo) | ok | ✅ |
| `d_dark_10pct.jpg` | crop | phone check: too dark | potato · Late blight · stopped on the phone before upload | err_dark | ✅ |
| `d_blur_8.jpg` | crop | phone check: blurry or unsure | unknown · leaf spot · stopped on the phone before upload | err_blurry | ✅ |

**14 of 16 as expected.** Misses: a healthy soybean leaf called sick, and Septoria named as early blight (still flagged as sick, shown as "Fairly sure", never "Very sure").

The set is built by a small script (cartoon, memo, writing added on top, darkened, blurred) and run one photo every 22 s, because Groq's free tier allows about 8,000 tokens a minute.
