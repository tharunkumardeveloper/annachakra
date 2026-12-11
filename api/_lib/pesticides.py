"""
Verified spray options, transcribed by hand from the Government of India's own lists:
  CIB&RC "Major Uses of Pesticides — Fungicides" (registered under the Insecticides Act 1968, upto 31/03/2024)
  CIB&RC "Major Uses of Pesticides — Bio-insecticides" (as on 31/03/2024)
  https://ppqs.gov.in  (Directorate of Plant Protection, Quarantine & Storage)

Each row is one product × crop exactly as registered. Doses are the label dose per hectare and the
water volume per hectare; we derive grams or ml per litre from those two numbers and nothing else.
phi = waiting period from last spray to harvest, in days. None means the table does not state one
(shown as "not stated — follow the product label"), never a guess.

The AI never writes a pesticide name, dose or waiting period. If a crop + problem is not in this
table, the app shows no chemical and sends the farmer to the KVK / Kisan Call Centre instead.
"""
from .agri import canon_crop, canon_issue

SRC_F = "CIB&RC Major Uses of Pesticides: Fungicides (upto 31/03/2024)"
SRC_B = "CIB&RC Major Uses of Pesticides: Bio-insecticides (31/03/2024)"
URL = "https://ppqs.gov.in/divisions/cib-rc/major-uses-of-pesticides"

# (product, crop, problems, dose_per_ha (lo, hi), unit, water_l_per_ha (lo, hi), phi_days, kind, source)
# Where the table gives a % concentration instead, dose is per 100 L: water=(100, 100).
ROWS = [
    # Mancozeb 75% WP: 1.5-2 kg in 750 L
    ("Mancozeb 75% WP", "potato", ["late_blight", "early_blight"], (1500, 2000), "g", (750, 750), None, "fungicide", SRC_F),
    ("Mancozeb 75% WP", "tomato", ["late_blight", "leaf_spot", "septoria"], (1500, 2000), "g", (750, 750), None, "fungicide", SRC_F),
    ("Mancozeb 75% WP", "chilli", ["anthracnose", "leaf_spot"], (1500, 2000), "g", (750, 750), None, "fungicide", SRC_F),
    ("Mancozeb 75% WP", "maize", ["northern_leaf_blight", "downy_mildew"], (1500, 2000), "g", (750, 750), None, "fungicide", SRC_F),
    ("Mancozeb 75% WP", "rice", ["blast"], (1500, 2000), "g", (750, 750), None, "fungicide", SRC_F),
    ("Mancozeb 75% WP", "wheat", ["rust"], (1500, 2000), "g", (750, 750), None, "fungicide", SRC_F),
    ("Mancozeb 75% WP", "grape", ["downy_mildew", "anthracnose", "leaf_spot"], (1500, 2000), "g", (750, 750), None, "fungicide", SRC_F),
    ("Mancozeb 75% WP", "groundnut", ["leaf_spot", "rust"], (1500, 2000), "g", (750, 750), None, "fungicide", SRC_F),
    ("Mancozeb 75% WP", "banana", ["leaf_spot"], (1500, 2000), "g", (750, 750), None, "fungicide", SRC_F),
    ("Mancozeb 75% WP", "cauliflower", ["leaf_spot"], (1500, 2000), "g", (750, 750), None, "fungicide", SRC_F),
    # Copper oxychloride 50% WP: 2.5 kg in 750-1000 L
    ("Copper oxychloride 50% WP", "tomato", ["early_blight"], (2500, 2500), "g", (750, 1000), None, "fungicide", SRC_F),
    ("Copper oxychloride 50% WP", "potato", ["early_blight", "late_blight"], (2500, 2500), "g", (750, 1000), None, "fungicide", SRC_F),
    ("Copper oxychloride 50% WP", "chilli", ["leaf_spot", "anthracnose"], (2500, 2500), "g", (750, 1000), None, "fungicide", SRC_F),
    ("Copper oxychloride 50% WP", "banana", ["leaf_spot"], (2500, 2500), "g", (750, 1000), None, "fungicide", SRC_F),
    ("Copper oxychloride 50% WP", "citrus", ["leaf_spot", "canker"], (2500, 2500), "g", (750, 1000), None, "fungicide", SRC_F),
    # Azoxystrobin 23% SC: 500 ml in 500 L
    ("Azoxystrobin 23% SC", "tomato", ["early_blight", "late_blight"], (500, 500), "ml", (500, 500), None, "fungicide", SRC_F),
    ("Azoxystrobin 23% SC", "potato", ["late_blight"], (500, 500), "ml", (500, 500), None, "fungicide", SRC_F),
    ("Azoxystrobin 23% SC", "cucurbit", ["downy_mildew", "powdery_mildew"], (500, 500), "ml", (500, 500), 5, "fungicide", SRC_F),
    # Metalaxyl-M 4% + Mancozeb 64% WP: 0.25 %
    ("Metalaxyl-M 4% + Mancozeb 64% WP", "potato", ["late_blight"], (250, 250), "g", (100, 100), 24, "fungicide", SRC_F),
    ("Metalaxyl-M 4% + Mancozeb 64% WP", "grape", ["downy_mildew"], (250, 250), "g", (100, 100), 8, "fungicide", SRC_F),
    # Hexaconazole 5% EC
    ("Hexaconazole 5% EC", "rice", ["blast", "sheath_blight"], (1000, 1000), "ml", (500, 500), 40, "fungicide", SRC_F),
    ("Hexaconazole 5% EC", "groundnut", ["leaf_spot"], (1500, 1500), "ml", (500, 500), 30, "fungicide", SRC_F),
    ("Hexaconazole 5% EC", "grape", ["powdery_mildew"], (500, 1000), "ml", (500, 500), 14, "fungicide", SRC_F),
    ("Hexaconazole 5% EC", "soybean", ["rust"], (100, 100), "ml", (100, 100), 30, "fungicide", SRC_F),
    ("Hexaconazole 5% EC", "mango", ["powdery_mildew"], (100, 100), "ml", (100, 100), 30, "fungicide", SRC_F),
    ("Hexaconazole 5% EC", "apple", ["scab"], (50, 50), "ml", (100, 100), 30, "fungicide", SRC_F),
    # Difenoconazole 25% EC
    ("Difenoconazole 25% EC", "apple", ["scab"], (15, 15), "ml", (100, 100), 14, "fungicide", SRC_F),
    ("Difenoconazole 25% EC", "rice", ["sheath_blight"], (50, 50), "ml", (100, 100), 25, "fungicide", SRC_F),
    ("Difenoconazole 25% EC", "chilli", ["anthracnose"], (50, 50), "ml", (100, 100), 15, "fungicide", SRC_F),
    # Tebuconazole 25.9% EC: 500-750 ml in 500 L
    ("Tebuconazole 25.9% EC", "chilli", ["anthracnose", "powdery_mildew"], (500, 750), "ml", (500, 500), None, "fungicide", SRC_F),
    ("Tebuconazole 25.9% EC", "groundnut", ["leaf_spot", "rust"], (500, 750), "ml", (500, 500), None, "fungicide", SRC_F),
    # Sulphur 80% WP: 2.5-5 kg in 750-1000 L
    ("Sulphur 80% WP", "grape", ["powdery_mildew"], (2500, 5000), "g", (750, 1000), None, "fungicide", SRC_F),
    ("Sulphur 80% WP", "apple", ["powdery_mildew"], (2500, 5000), "g", (750, 1000), None, "fungicide", SRC_F),
    # Rice blast specialists
    ("Tricyclazole 75% WP", "rice", ["blast"], (300, 400), "g", (500, 500), 14, "fungicide", SRC_F),
    ("Carbendazim 50% WP", "rice", ["blast"], (250, 500), "g", (750, 750), None, "fungicide", SRC_F),
    ("Propiconazole 25% EC", "wheat", ["rust"], (500, 500), "ml", (750, 750), None, "fungicide", SRC_F),
    # Neem (azadirachtin) — bio-insecticides
    ("Azadirachtin 1% EC (neem, 10000 ppm)", "tomato", ["borer"], (1000, 1500), "ml", (500, 500), 3, "bio-insecticide", SRC_B),
    ("Azadirachtin 1% EC (neem, 10000 ppm)", "brinjal", ["borer"], (1000, 1500), "ml", (500, 500), 3, "bio-insecticide", SRC_B),
    ("Azadirachtin 0.15% EC (neem)", "cotton", ["sucking_pest", "borer"], (2500, 5000), "ml", (500, 1000), 5, "bio-insecticide", SRC_B),
    ("Azadirachtin 0.15% EC (neem)", "rice", ["sucking_pest", "borer"], (1500, 2500), "ml", (500, 500), 5, "bio-insecticide", SRC_B),
]


def _per_litre(dose, water):
    lo, hi = dose[0] / water[1], dose[1] / water[0]
    r = lambda v: round(v, 2) if v < 1 else round(v, 1)
    return r(lo), r(hi)


def options(crop, issue, issue_type=""):
    """Registered options for this crop + problem, best first (bio before chemical, then lower dose)."""
    c = canon_crop(crop)
    i = canon_issue(issue, crop)
    if not c or not i or i in ("healthy", "deficiency"):
        return []
    out = []
    for name, rc, probs, dose, unit, water, phi, kind, src in ROWS:
        if rc == c and i in probs:
            lo, hi = _per_litre(dose, water)
            out.append({"name": name, "kind": kind, "per_litre": [lo, hi], "unit": unit,
                        "label_dose": f"{dose[0]:g}{'' if dose[0] == dose[1] else f'-{dose[1]:g}'} {unit} per {'100 L' if water == (100, 100) else 'ha in ' + (f'{water[0]:g}' if water[0] == water[1] else f'{water[0]:g}-{water[1]:g}') + ' L water'}",
                        "phi_days": phi, "source": src, "source_url": URL, "verified": True})
    out.sort(key=lambda o: (o["kind"] != "bio-insecticide", o["per_litre"][0]))
    return out[:2]
