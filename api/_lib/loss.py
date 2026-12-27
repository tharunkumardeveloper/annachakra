"""
How much harvest a disease can take, one entry per claim, each with the sentence it comes from.

These are SCENARIOS, never predictions: ranges that studies measured in susceptible varieties or bad outbreaks.
A crop + problem that is not here gets no number at all ("this disease can lower your harvest").
Looked for and left out because no source gave a usable range: rice bacterial blight, sheath blight, brown spot,
borer and tungro; wheat powdery mildew; maize borers; everything on cotton, soybean and mustard; tur wilt.
Found, but the owner decided to show no number (27 December 2026):
- maize leaf blight, 16-98%: the paper gives no conditions for the range
- gram wilt, 10-30%: an average yearly loss over whole regions, not the loss in one sick field
- groundnut, 30-42% (https://oar.icrisat.org/9234): measured with leaf spot AND rust together. Held until approved, and
  never to be used when only one of the two is found.
"""
import re

LOSS = [
    {"crop": "rice", "issues": ("blast",), "low": 4.5, "high": 43, "field": 7.7, "year": 1988,
     "field_quote": "under farmers' field conditions, wherein, a yield reduction of 7.7 % is estimated to occur due to blast",
     "quote": "in the experimental plots it ranged from 4.5 to 43.0 % depending on the variety and the time of onset of the epidemic",
     "source": "Nagarajan (ICAR), Tropical Agriculture Research Series 22, 1988", "url": "https://www.jircas.go.jp/sites/default/files/publication/tars/tars22-_21-30.pdf"},
    {"crop": "wheat", "issues": ("rust",), "must": r"yellow|stripe|striiformis", "low": 10, "high": 70, "on": "susceptible",
     "quote": "Yellow (stripe) rust which occurs in comparatively cooler areas can cause yield losses often ranging from 10 to 70% on susceptible varieties",
     "source": "Chen 2005, quoted by Khan et al. (ICAR-IIWBR), Journal of Cereal Research 13(1)", "url": "https://epubs.icar.org.in/index.php/JWR/article/download/110307/44471/297757"},
]


def lookup(crop, issue_key, issue_text=""):
    for e in LOSS:
        if e["crop"] == crop and issue_key in e["issues"] and re.search(e.get("must", ""), str(issue_text), re.I):
            return e
    return None


def scenario(rng, entry):
    """The forecast range if the loss the studies saw also happened here: worst with worst, best with best."""
    typical = {"typical": round(rng[1] * (1 - entry["field"] / 100), 1)} if "field" in entry else {}
    return {**typical, "low": round(rng[0] * (1 - entry["high"] / 100), 1), "high": round(rng[2] * (1 - entry["low"] / 100), 1),
            "loss_low": entry["low"], "loss_high": entry["high"], **{k: entry[k] for k in ("field", "year", "on") if k in entry}, "quote": entry["quote"], "source": {"name": entry["source"], "url": entry["url"]}}
