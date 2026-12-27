"""
How much harvest a disease can take, one entry per claim, each with the sentence it comes from.

These are SCENARIOS, never predictions: ranges that studies measured in susceptible varieties or bad outbreaks.
A crop + problem that is not here gets no number at all ("this disease can lower your harvest").
Looked for and left out because no source gave a usable range: rice bacterial blight, sheath blight, brown spot,
borer and tungro; wheat powdery mildew; maize borers; everything on cotton, soybean and mustard; tur wilt.
"""
import re

LOSS = [
    {"crop": "rice", "issues": ("blast",), "low": 4.5, "high": 43,
     "quote": "in the experimental plots it ranged from 4.5 to 43.0 % depending on the variety and the time of onset of the epidemic",
     "source": "Nagarajan (ICAR), Tropical Agriculture Research Series 22", "url": "https://www.jircas.go.jp/sites/default/files/publication/tars/tars22-_21-30.pdf"},
    {"crop": "wheat", "issues": ("rust",), "must": r"yellow|stripe|striiformis", "low": 10, "high": 70,
     "quote": "Yellow (stripe) rust which occurs in comparatively cooler areas can cause yield losses often ranging from 10 to 70% on susceptible varieties",
     "source": "Khan et al. (ICAR-IIWBR), Journal of Cereal Research 13(1)", "url": "https://epubs.icar.org.in/index.php/JWR/article/download/110307/44471/297757"},
    {"crop": "maize", "issues": ("northern_leaf_blight",), "low": 16, "high": 98,
     "quote": "Turcicum leaf blight is among the most devastating foliar diseases, causing serious reduction in grain yield of around 16-98 per cent",
     "source": "Bevanur et al. (UAS Bangalore), Mysore Journal of Agricultural Sciences 60(2), 2026", "url": "https://www.uasbangalore.edu.in/wp-content/uploads/2026/06/3.-Akash-Bevanur.pdf"},
    {"crop": "groundnut", "issues": ("leaf_spot", "rust"), "low": 30, "high": 42,
     "quote": "Yield loss varied significantly among the genotypes ... susceptible to LLS and rust (30-42%)",
     "source": "Motagi et al. (ICRISAT), 2015", "url": "https://oar.icrisat.org/9234"},
    {"crop": "gram", "issues": ("wilt",), "low": 10, "high": 30,
     "quote": "leads to vascular wilting leading to an average annual yield loss of 10-30%",
     "source": "Frontiers in Genetics, 2022", "url": "https://www.frontiersin.org/articles/10.3389/fgene.2022.924287"},
]


def lookup(crop, issue_key, issue_text=""):
    for e in LOSS:
        if e["crop"] == crop and issue_key in e["issues"] and re.search(e.get("must", ""), str(issue_text), re.I):
            return e
    return None


def scenario(rng, entry):
    """The forecast range if the loss the studies saw also happened here: worst with worst, best with best."""
    return {"low": round(rng[0] * (1 - entry["high"] / 100), 1), "high": round(rng[2] * (1 - entry["low"] / 100), 1),
            "loss_low": entry["low"], "loss_high": entry["high"], "quote": entry["quote"], "source": {"name": entry["source"], "url": entry["url"]}}
