"""
Shared agronomy logic: canonical crop and disease names, so "early blight", "Alternaria leaf spot"
and "target spot" are compared as what they are, not as loose word matches.
"""
import re

CROPS = {
    "tomato": ["tomato", "tamatar", "tomatoes"], "potato": ["potato", "aloo", "potatoes"],
    "maize": ["maize", "corn", "makka"], "rice": ["rice", "paddy", "dhan"], "wheat": ["wheat", "gehun"],
    "chilli": ["chilli", "chili", "pepper", "capsicum", "bell pepper", "mirchi"], "brinjal": ["brinjal", "eggplant", "aubergine"],
    "okra": ["okra", "bhindi", "ladies finger"], "cotton": ["cotton"], "grape": ["grape", "grapevine", "vine"],
    "apple": ["apple"], "soybean": ["soybean", "soyabean", "soya"], "groundnut": ["groundnut", "peanut"],
    "onion": ["onion"], "cabbage": ["cabbage"], "cauliflower": ["cauliflower"], "banana": ["banana"],
    "mango": ["mango"], "cucurbit": ["squash", "pumpkin", "cucumber", "gourd", "melon", "zucchini"],
    "citrus": ["citrus", "orange", "lemon", "lime"], "sugarcane": ["sugarcane"], "tea": ["tea"],
    "gram": ["chickpea", "bengal gram", "chana", "channa"], "mustard": ["mustard", "rapeseed", "sarson"], "tur": ["tur", "arhar", "pigeonpea", "pigeon pea", "red gram"],
}

# Canonical problem → words that identify it. Order matters: specific before generic.
ISSUES = [
    ("healthy", [r"\bhealthy\b", r"\bno (disease|problem)\b"]),
    ("late_blight", [r"late blight", r"phytophthora"]),
    ("early_blight", [r"early blight", r"alternaria", r"target leaf spot"]),
    ("septoria", [r"septoria"]),
    ("bacterial_spot", [r"bacterial (leaf )?spot", r"xanthomonas"]),
    ("leaf_curl", [r"leaf curl", r"yellow leaf curl", r"tylcv", r"begomo", r"yellow(ing)? virus"]),
    ("bunchy_top", [r"bunchy ?top", r"\bbbtv\b"]),
    ("mosaic", [r"mosaic", r"tomv", r"\btmv\b", r"ring ?spot virus", r"\bprsv\b", r"yellow vein"]),
    ("leaf_mold", [r"leaf mou?ld", r"fulvia", r"passalora", r"cladosporium"]),
    ("powdery_mildew", [r"powdery mildew", r"erysiphe", r"podosphaera", r"oidium"]),
    ("downy_mildew", [r"downy mildew", r"plasmopara", r"peronospora"]),
    ("sigatoka", [r"sigatoka", r"black leaf streak", r"mycosphaerella", r"pseudocercospora"]),
    ("brown_spot", [r"brown spot", r"bipolaris", r"helminthosporium", r"cochliobolus"]),
    ("bacterial_blight", [r"bacterial (leaf )?blight", r"\bblb\b", r"xanthomonas oryzae"]),
    ("tungro", [r"tungro"]),
    ("gray_leaf_spot", [r"gr[ae]y leaf spot", r"cercospora zeae"]),
    ("northern_leaf_blight", [r"northern (corn )?leaf blight", r"turcicum", r"exserohilum", r"\bleaf blight\b.*(corn|maize)", r"(corn|maize).*\bleaf blight\b"]),
    # leaf rust = brown rust, stripe rust = yellow rust, stem rust = black rust: all one family here
    ("rust", [r"\brust\b", r"puccinia", r"gymnosporangium", r"phakopsora", r"hemileia"]),
    ("scab", [r"\bscab\b", r"venturia"]),
    ("black_rot", [r"black rot", r"guignardia"]),
    ("blast", [r"\bblast\b", r"pyricularia", r"magnaporthe"]),
    ("sheath_blight", [r"sheath blight", r"rhizoctonia"]),
    ("purple_blotch", [r"purple blotch"]),
    ("canker", [r"canker", r"bacterial black spot"]),
    ("phomopsis", [r"phomopsis"]),
    ("anthracnose", [r"anthracnose", r"colletotrichum", r"fruit rot", r"die-?back", r"ripe rot"]),
    ("leaf_spot", [r"leaf spot", r"cercospora"]),
    ("damping_off", [r"damping", r"collar rot", r"root rot", r"pythium"]),
    ("nematode", [r"nematode", r"root.?knot", r"meloidogyne"]),
    ("wilt", [r"\bwilt\b", r"fusarium", r"ralstonia"]),
    ("fruit_fly", [r"fruit ?fl(y|ies)", r"bactrocera", r"dacus"]),
    ("fruit_rot", [r"\brot\b", r"rotting", r"mou?ld on (the )?fruit", r"botrytis", r"rhizopus"]),
    ("mites", [r"\bmites?\b", r"spider mite"]),
    ("sucking_pest", [r"aphid", r"whitefl", r"jassid", r"thrips", r"mealybug", r"leafhopper", r"planthopper",
                      r"\bhoppers?\b", r"scale insect", r"\bbugs?\b"]),
    ("borer", [r"borer", r"caterpillar", r"armyworm", r"helicoverpa", r"spodoptera", r"\blarva", r"looper",
               r"leaf ?miner", r"bollworm", r"beetle", r"weevil", r"grasshopper", r"locust", r"\bworms?\b"]),
    ("deficiency", [r"deficien", r"chlorosis"]),
]


# Problems caused by animals, not microbes: a model that types these as "disease" is corrected to pest
PEST_ISSUES = {"mites", "sucking_pest", "borer", "fruit_fly", "nematode"}


def canon_crop(name):
    t = " " + re.sub(r"[^a-z ]", " ", str(name).lower()) + " "
    for key, words in CROPS.items():
        if any(f" {w} " in t or f" {w}s " in t for w in words):
            return key
    return t.strip() or None


def canon_issue(text, crop=""):
    t = f"{str(text).lower()} {str(crop).lower()}"
    for key, pats in ISSUES:
        if any(re.search(p, t) for p in pats):
            return key
    return None


def same_diagnosis(a, b):
    """True only if both name the same crop AND the same problem (or both say healthy)."""
    if canon_crop(a.get("crop")) != canon_crop(b.get("crop")):
        return False
    ia = "healthy" if a.get("issue_type") == "healthy" else canon_issue(a.get("issue"), a.get("crop"))
    ib = "healthy" if b.get("issue_type") == "healthy" else canon_issue(b.get("issue"), b.get("crop"))
    if ia and ib:
        return ia == ib
    norm = lambda s: re.sub(r"[^a-z]", "", str(s).lower())
    return norm(a.get("issue")) == norm(b.get("issue"))
