"""
Check a pesticide pack before spraying: the AI only READS the label (product, active ingredients,
registration number); every verdict comes from the lists below and from the registered-use table in
pesticides.py, never from the model.

Banned, restricted, withdrawn and refused lists: CIB&RC "Pesticides / formulations banned, refused
registration and restricted in India", position as on 31 March 2024 (Pesticides (Prohibition) Order
2018 S.O. 3951(E); S.O. 4294(E) of 3 Oct 2023; earlier orders as noted). Transcribed from the
consolidated list; check https://ppqs.gov.in for the latest notification.
"""
import re
from .agri import canon_crop, canon_issue
from .pesticides import ROWS, URL as REG_URL, _per_litre

LIST_SRC = "CIB&RC list of pesticides banned, refused registration and restricted in India (as on 31.03.2024)"
LIST_URL = "https://ppqs.gov.in"

# name -> the order that banned it (manufacture, import and use)
BANNED = {
    "alachlor": "S.O. 3951(E), 2018", "aldicarb": "S.O. 682(E), 2001", "aldrin": "CIB&RC banned list",
    "benzene hexachloride": "CIB&RC banned list", "bhc": "CIB&RC banned list", "benomyl": "S.O. 3951(E), 2018",
    "calcium cyanide": "CIB&RC banned list", "carbaryl": "S.O. 3951(E), 2018", "chlorobenzilate": "S.O. 682(E), 2001",
    "chlordane": "CIB&RC banned list", "chlorfenvinphos": "CIB&RC banned list", "copper acetoarsenite": "CIB&RC banned list",
    "diazinon": "S.O. 3951(E), 2018", "dibromochloropropane": "S.O. 569(E), 1989", "dbcp": "S.O. 569(E), 1989",
    "dichlorvos": "S.O. 3951(E), 2018", "ddvp": "S.O. 3951(E), 2018", "dicofol": "S.O. 4294(E), 2023",
    "dieldrin": "S.O. 682(E), 2001", "dinocap": "S.O. 4294(E), 2023", "endosulfan": "Supreme Court order, 2011",
    "endrin": "CIB&RC banned list", "ethyl mercury chloride": "CIB&RC banned list", "ethylmercury chloride": "CIB&RC banned list",
    "ethyl parathion": "CIB&RC banned list", "ethylene dibromide": "S.O. 682(E), 2001", "fenarimol": "S.O. 3951(E), 2018",
    "fenthion": "S.O. 3951(E), 2018", "heptachlor": "CIB&RC banned list", "lindane": "CIB&RC banned list",
    "gamma hch": "CIB&RC banned list", "linuron": "S.O. 3951(E), 2018", "maleic hydrazide": "S.O. 682(E), 2001",
    "menazon": "CIB&RC banned list", "methomyl": "S.O. 4294(E), 2023",
    "monocrotophos": "S.O. 4294(E), 2023 (36% SL discontinued)", "methoxy ethyl mercury chloride": "S.O. 3951(E), 2018",
    "methoxyethylmercury chloride": "S.O. 3951(E), 2018", "methyl parathion": "S.O. 3951(E), 2018",
    "metoxuron": "CIB&RC banned list", "nitrofen": "CIB&RC banned list",
    "paraquat dimethyl sulphate": "CIB&RC banned list", "paraquat dimethyl sulfate": "CIB&RC banned list",
    "pentachloronitrobenzene": "S.O. 569(E), 1989", "pcnb": "S.O. 569(E), 1989", "pentachlorophenol": "CIB&RC banned list",
    "phenyl mercury acetate": "CIB&RC banned list", "phenylmercury acetate": "CIB&RC banned list",
    "phorate": "S.O. 3951(E), 2018", "phosphamidon": "S.O. 3951(E), 2018", "sodium cyanide": "S.O. 3951(E), 2018 (as an insecticide)",
    "sodium methane arsonate": "CIB&RC banned list", "sodium methanearsonate": "CIB&RC banned list",
    "tetradifon": "CIB&RC banned list", "thiometon": "S.O. 3951(E), 2018", "toxaphene": "S.O. 569(E), 1989",
    "camphechlor": "S.O. 569(E), 1989", "triazophos": "S.O. 3951(E), 2018", "tridemorph": "S.O. 3951(E), 2018",
    "trichloroacetic acid": "S.O. 682(E), 2001", "trichlorfon": "S.O. 3951(E), 2018", "nicotine sulphate": "S.O. 325(E), 1992",
    "nicotine sulfate": "S.O. 325(E), 1992",
    # withdrawn
    "dalapon": "withdrawn", "ferbam": "withdrawn", "formothion": "withdrawn", "nickel chloride": "withdrawn",
    "paradichlorobenzene": "withdrawn", "simazine": "withdrawn", "warfarin": "withdrawn (S.O. 915(E), 2006)",
    # refused registration: never legally sold in India
    "2 4 5 t": "refused registration", "ammonium sulphamate": "refused registration", "azinphos ethyl": "refused registration",
    "azinphos methyl": "refused registration", "binapacryl": "refused registration", "calcium arsenate": "refused registration",
    "carbophenothion": "refused registration", "chinomethionate": "refused registration", "dicrotophos": "refused registration",
    "epn": "refused registration", "fentin acetate": "refused registration", "fentin hydroxide": "refused registration",
    "lead arsenate": "refused registration", "leptophos": "refused registration", "mephosfolan": "refused registration",
    "mevinphos": "refused registration", "disulfoton": "refused registration", "vamidothion": "refused registration",
}

VEG = {"tomato", "potato", "chilli", "brinjal", "okra", "onion", "cabbage", "cauliflower", "cucurbit"}
RAW = {"tomato", "cucurbit", "onion", "cabbage", "grape", "apple", "mango", "banana", "citrus"}
ALIAS = {"jowar": "sorghum", "cholam": "sorghum", "cassava": "tapioca", "ber": "ber", "jujube": "ber"}

# name -> (crops it must NOT be used on, or None when the rule is not about a crop, rule text)
RESTRICTED = {
    "chlorpyrifos": ({"ber", "citrus", "tobacco"}, "Banned for use on ber, citrus and tobacco (S.O. 4294(E), 2023)."),
    "dimethoate": (RAW, "Banned on fruits and vegetables eaten raw (S.O. 4294(E), 2023)."),
    "malathion": ({"sorghum", "pea", "soybean", "castor", "sunflower", "apple", "mango", "grape"},
                  "Banned on sorghum, pea, soybean, castor, sunflower and several fruits and vegetables, including apple, mango and grape (S.O. 4294(E), 2023)."),
    "mancozeb": ({"guava", "sorghum", "tapioca"}, "Banned for use on guava, jowar and tapioca (S.O. 4294(E), 2023)."),
    "oxyfluorfen": ({"potato", "groundnut"}, "Banned for use on potato and groundnut (S.O. 4294(E), 2023)."),
    "quinalphos": ({"jute", "cardamom", "sorghum"}, "Banned for use on jute, cardamom and sorghum (S.O. 4294(E), 2023)."),
    "dazomet": ({"tea"}, "Not permitted on tea (S.O. 3006(E), 2008)."),
    "trifluralin": (None, "Allowed only in wheat; toxic to fish, never near water (S.O. 3951(E), 2018)."),
    "carbofuran": (None, "Only the 3% encapsulated granule (CG) is allowed; every other form is banned (S.O. 4294(E), 2023)."),
    "captafol": (None, "Foliar spray is banned; allowed only as a seed dresser (S.O. 569(E), 1989)."),
    "fenitrothion": (None, "Banned in agriculture; only for locust control and public health (S.O. 706(E), 2007)."),
    "ddt": (None, "Banned in agriculture; public health use only (S.O. 295(E), 2006)."),
    "aluminium phosphide": (None, "Only government agencies or approved pest-control experts may use it (except 6% and 15% tablets as notified)."),
    "aluminum phosphide": (None, "Only government agencies or approved pest-control experts may use it (except 6% and 15% tablets as notified)."),
    "methyl bromide": (None, "Only government agencies or approved pest-control experts may use it."),
}

PROMPT = (
    "You are reading the printed label of a pesticide, fungicide, herbicide or bio-pesticide pack in this "
    "photo. COPY only what is printed; never guess a word you cannot read. Reply ONLY with JSON:\n"
    '{"is_label":<true|false>,"readable":<true|false>,"product":"<brand name as printed, or empty>",'
    '"ingredients":[{"name":"<active ingredient common name in English>","percent":"<number like 75, or empty>"}],'
    '"formulation":"<WP|EC|SC|SL|WG|GR|CG|DP|... or empty>","reg_no":"<CIR / registration number as printed, or empty>",'
    '"crops_on_label":["<crop names printed on the label>"],"maker":"<company, or empty>",'
    '"say":"<one short sentence in {lang} saying what this product is, from the label only>"}\n'
    "is_label is false when the photo is not a pesticide or bio-pesticide pack. readable is false when the "
    "active ingredient cannot be read. Every <...> is a placeholder, never an answer."
)


def _norm(s):
    # "ph" -> "f" on both sides of every match: Indian labels print "Chlorpyriphos" and "sulphate"
    return " " + re.sub(r"\s+", " ", re.sub(r"[^a-z0-9]", " ", str(s).lower().replace("ph", "f"))).strip() + " "


def _hit(table, name):
    n = _norm(name)
    if " parathion " in n and " methyl " not in n:
        n += " ethyl parathion "
    for key in sorted(table, key=len, reverse=True):
        if _norm(key) in n:
            return key
    return None


def _actives(product):
    """'Metalaxyl-M 4% + Mancozeb 64% WP' -> {'metalaxyl m', 'mancozeb'}"""
    return {_norm(m).strip() for m in re.findall(r"([A-Za-z][A-Za-z\- ]*?)\s*[\d.]+\s*%", product)}


def _crop(name):
    c = canon_crop(name) if name else None
    return ALIAS.get(c, c) if c else None


def check(read, crop="", issue=""):
    """read: the model's JSON. Returns the verdict for the app; facts only from the lists above."""
    read = read if isinstance(read, dict) else {}
    ings = [i for i in (read.get("ingredients") or []) if isinstance(i, dict) and str(i.get("name", "")).strip()]
    names = [str(i["name"]).strip()[:60] for i in ings]
    out = {"is_label": read.get("is_label") is not False, "product": str(read.get("product") or "")[:60],
           "ingredients": [f"{n} {str(i.get('percent') or '').strip()}%".replace(" %", "").strip() for n, i in zip(names, ings)],
           "formulation": str(read.get("formulation") or "")[:10], "reg_no": str(read.get("reg_no") or "")[:70],
           "say": str(read.get("say") or "")[:200], "crop": _crop(crop), "source": LIST_SRC, "source_url": LIST_URL,
           "reg_source_url": REG_URL, "rows": [], "notes": []}
    if not out["is_label"]:
        out["verdict"] = "not_label"; return out
    if not names or read.get("readable") is False:
        out["verdict"] = "unreadable"; return out
    out["no_reg_no"] = not out["reg_no"]

    banned = [(n, BANNED[k]) for n in names if (k := _hit(BANNED, n))]
    if banned:
        out["verdict"] = "banned"
        out["notes"] = [f"{n}: {why}" for n, why in banned]
        return out

    c = out["crop"]
    form = out["formulation"].upper()
    for n in names:
        k = _hit(RESTRICTED, n)
        if not k:
            continue
        crops, text = RESTRICTED[k]
        if k == "carbofuran" and form == "CG":
            continue
        if k == "trifluralin" and c and c != "wheat":
            out["verdict"] = "not_for_crop"
        elif crops is not None and c and c in crops:
            out["verdict"] = "not_for_crop"
        elif crops is not None and c:
            continue                       # a rule about other crops: nothing to say for this one
        out["notes"].append(f"{n}: {text}")
    if out.get("verdict") == "not_for_crop":
        return out

    # Registered uses we hold (a short, hand-checked list: absence is not a verdict)
    mine = {_norm(n).strip() for n in names}
    i = canon_issue(issue, crop) if issue else None
    for name, rc, probs, dose, unit, water, phi, kind, src in ROWS:
        if _actives(name) != mine:
            continue
        lo, hi = _per_litre(dose, water)
        out["rows"].append({"product": name, "crop": rc, "problems": probs, "per_litre": [lo, hi], "unit": unit,
                            "phi_days": phi, "here": rc == c, "match": rc == c and i in probs})
    out["rows"].sort(key=lambda r: (not r["match"], not r["here"]))
    out["rows"] = out["rows"][:4]
    if out["notes"]:
        out["verdict"] = "restricted"
    elif any(r["match"] for r in out["rows"]):
        out["verdict"] = "registered"
    elif any(r["here"] for r in out["rows"]):
        out["verdict"] = "registered_crop" if i else "registered_any"   # no problem named: the crop is enough
    elif out["rows"]:
        out["verdict"] = "registered_other"
    else:
        out["verdict"] = "unknown"
    return out
