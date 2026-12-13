"""
Soil Health Card reader. The AI only COPIES what the card prints: each test value with its unit and the
card's own rating, and the card's fertilizer table. Nothing here judges the soil or invents a dose:
  * ratings (low / medium / high) are the lab's, as printed; we never apply limits of our own, because
    ICAR, state labs and universities use different cut-offs and test methods;
  * doses come only from the card's own recommendation table. We do arithmetic on them and nothing else:
    per hectare -> per acre, and kilograms -> bags (urea 45 kg, the others 50 kg);
  * if the card prints nutrient doses (N-P2O5-K2O) instead of products, they are turned into DAP, urea and
    MOP with the fixed nutrient contents of those fertilizers (DAP 18-46-0, urea 46 % N, MOP 60 % K2O).
"""
import re
from .agri import canon_crop

SOURCE = ("Soil Health Card scheme", "https://soilhealth.dac.gov.in/")
ACRE = 0.4047                      # hectares in one acre
BAG = {"urea": 45, "dap": 50, "mop": 50, "ssp": 50, "npk": 50, "ammonium sulphate": 50, "can": 50, "potash": 50}
CONTENT = {"dap": (18, 46, 0), "urea": (46, 0, 0), "mop": (0, 0, 60)}

PROMPT = (
    "You are reading a photo of an Indian government Soil Health Card (or a soil test report). COPY only what "
    "is printed; never guess a number you cannot read, never add advice of your own. Reply ONLY with JSON:\n"
    '{"is_card":<true|false>,"readable":<true|false>,"farmer_crop":"<crop named on the card, or empty>",'
    '"values":[{"name":"<parameter as printed, e.g. Available Nitrogen (N)>","value":"<number as printed>",'
    '"unit":"<unit as printed, e.g. kg/ha>","rating":"<the rating printed next to it, e.g. Low, Medium, High, '
    'Sufficient, Deficient; empty if none printed>"}],'
    '"recommendations":[{"crop":"<crop as printed>","option":<1|2>,"per":"<ha|acre, the area the card uses>",'
    '"fertilizers":[{"name":"<fertilizer as printed, e.g. Urea, DAP, MOP, SSP, 10:26:26>","kg":"<amount as printed>"}]}],'
    '"nutrient_doses":[{"crop":"<crop>","per":"<ha|acre>","n":"<kg N>","p":"<kg P2O5>","k":"<kg K2O>"}],'
    '"say":"<one short sentence in {lang} naming the nutrients the card rates low, or saying the card could not be read>"}\n'
    "is_card is false when the photo is not a soil test card or report. readable is false when the numbers "
    "cannot be read. values: every soil parameter printed (pH, EC, organic carbon, N, P, K, S, Zn, Fe, Cu, Mn, B). "
    "recommendations: the card's fertilizer table, one entry per crop and option; [] if none is printed. "
    "nutrient_doses: only if the card gives doses as N, P2O5, K2O instead of fertilizer names; else []."
)

_PARAM = [("ph", r"\bph\b"), ("ec", r"\bec\b|electrical|conductiv"), ("oc", r"organic|\boc\b|carbon"),
          ("n", r"nitrogen|\bn\b"), ("p", r"phosph|p2o5|\bp\b"), ("k", r"potass|potash|k2o|\bk\b"),
          ("s", r"sulph|sulf|\bs\b"), ("zn", r"zinc|\bzn\b"), ("fe", r"iron|\bfe\b"), ("cu", r"copper|\bcu\b"),
          ("mn", r"manganese|\bmn\b"), ("b", r"boron|\bb\b")]


def _num(v):
    m = re.search(r"\d+(\.\d+)?", str(v or "").replace(",", ""))
    return float(m.group()) if m else None


def _param(name):
    n = str(name or "").lower().strip()
    for key, pat in _PARAM:
        if re.search(pat, n):
            return key
    return None


def _rating(r):
    r = str(r or "").lower()
    if re.search(r"very\s*low|deficient|\blow\b|acidic|poor", r):
        return "low"
    if re.search(r"medium|moderate|normal|neutral|optimum|adequate", r):
        return "medium"
    if re.search(r"very\s*high|\bhigh\b|sufficient|excess|alkaline|saline", r):
        return "high"
    return None


def _fert(name):
    n = str(name or "").lower()
    if "urea" in n:
        return "urea"
    if "dap" in n or "di-ammonium" in n or "diammonium" in n:
        return "dap"
    if "mop" in n or "muriate" in n or ("potash" in n and "sulphate" not in n):
        return "mop"
    if "ssp" in n or "single super" in n:
        return "ssp"
    if re.search(r"\d+\s*[:\-]\s*\d+\s*[:\-]\s*\d+", n):
        return "npk"
    if "ammonium sulphate" in n or "ammonium sulfate" in n:
        return "ammonium sulphate"
    if n.strip() in ("can",) or "calcium ammonium" in n:
        return "can"
    return None


def _per_acre(kg, per):
    """The card's amount, for one acre. Cards print per hectare unless they say acre."""
    if kg is None:
        return None
    return round(kg if str(per).lower().startswith("ac") else kg * ACRE, 1)


def _line(name, kg_acre):
    key = _fert(name)
    bag = BAG.get(key or "", 50)
    return {"name": str(name)[:30], "kg_acre": kg_acre, "bags": round(kg_acre / bag, 1) if kg_acre else None,
            "bag_kg": bag}


def _from_nutrients(n, p, k):
    """N-P2O5-K2O kg -> DAP, urea, MOP kg (DAP first for phosphorus, its nitrogen counted, urea for the rest)."""
    dap = (p or 0) / 0.46
    urea = max(0.0, (n or 0) - dap * 0.18) / 0.46
    mop = (k or 0) / 0.60
    return [("Urea", round(urea, 1)), ("DAP", round(dap, 1)), ("MOP", round(mop, 1))]


def check(read, crop=""):
    read = read if isinstance(read, dict) else {}
    out = {"is_card": read.get("is_card") is not False, "say": str(read.get("say") or "")[:200],
           "values": [], "low": [], "plans": [], "crop": canon_crop(crop) if crop else None,
           "source": SOURCE[0], "source_url": SOURCE[1]}
    if not out["is_card"]:
        out["verdict"] = "not_card"; return out
    seen = set()
    for v in (read.get("values") or [])[:16]:
        if not isinstance(v, dict):
            continue
        key = _param(v.get("name"))
        val = _num(v.get("value"))
        if val is None or (key and key in seen):
            continue
        seen.add(key)
        printed = str(v.get("rating") or "").strip()[:24]
        rating = _rating(printed)
        if key in ("ph", "ec") and printed:
            # pH and salt are good in the middle: "moderately alkaline" is a warning, not "medium"
            rating = "medium" if re.search(r"neutral|normal|optimum|safe|non.?saline", printed, re.I) else "watch"
        out["values"].append({"id": key, "name": str(v.get("name") or "")[:40], "value": val,
                              "unit": str(v.get("unit") or "")[:12], "rating": rating, "printed": printed})
        if rating == "low" and key not in ("ph", "ec"):
            out["low"].append(key or str(v.get("name"))[:20])
    if not out["values"] or read.get("readable") is False:
        out["verdict"] = "unreadable"; return out

    mine = out["crop"] or canon_crop(read.get("farmer_crop") or "")
    for r in (read.get("recommendations") or [])[:12]:
        if not isinstance(r, dict):
            continue
        lines = [_line(f.get("name"), _per_acre(_num(f.get("kg")), r.get("per")))
                 for f in (r.get("fertilizers") or [])[:6] if isinstance(f, dict) and _num(f.get("kg"))]
        if lines:
            c = str(r.get("crop") or "")[:30]
            out["plans"].append({"crop": c, "option": int(_num(r.get("option")) or 1), "lines": lines,
                                 "mine": bool(mine and canon_crop(c) == mine), "from": "card"})
    for d in (read.get("nutrient_doses") or [])[:8]:
        if not isinstance(d, dict) or out["plans"] and any(p["crop"] == d.get("crop") for p in out["plans"]):
            continue
        n, p, k = (_num(d.get(x)) for x in ("n", "p", "k"))
        if not any((n, p, k)):
            continue
        lines = [_line(name, _per_acre(kg, d.get("per"))) for name, kg in _from_nutrients(n, p, k) if kg > 0]
        c = str(d.get("crop") or "")[:30]
        out["plans"].append({"crop": c, "option": 1, "lines": lines, "npk": [n, p, k],
                             "mine": bool(mine and canon_crop(c) == mine), "from": "nutrients"})
    out["plans"].sort(key=lambda p: (not p["mine"], p["option"]))
    out["plans"] = out["plans"][:6]
    out["verdict"] = "plan" if out["plans"] else "values_only"
    return out
