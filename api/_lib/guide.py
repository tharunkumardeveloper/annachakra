"""
What Anna may state as fact in free talk, read from public institutions: a crop guide (guide.json, each row with its page)
and the main schemes. Figures here are the only scheme amounts she can say. Checked 28 Dec 2026.
"""
import json, os, re

# PIB: PRID 2238588, 2330414 (PM-KISAN), 2237736 and pmfby.gov.in (PMFBY), 2238004 (KCC), enam.gov.in/stakeholders-Involved/farmers, PIB factsheet 148602 (Soil Health Card)
SCHEMES = {
    "PM-KISAN": "₹6,000 a year in three parts of ₹2,000 to landholding farmer families; needs land records on the portal, a bank account linked to Aadhaar, and eKYC. pmkisan.gov.in or a Common Service Centre",
    "PMFBY crop insurance": "not free: the farmer pays at most 2 percent of the insured sum for kharif food and oilseed crops, 1.5 percent for rabi, 5 percent for commercial and horticultural crops; government pays the rest. Report a loss at once on 14447",
    "Kisan Credit Card": "crop loan at 7 percent interest, 4 percent if repaid on time (loans up to ₹3 lakh); no collateral up to ₹2 lakh. Ask the bank",
    "Soil Health Card": "a soil test report for the field with the fertilizer amounts it needs. Ask the local agriculture office",
    "e-NAM": "sell in mandis online; registration has no fee. enam.gov.in, the app, or at the mandi",
}
_rows = None


def rows():
    global _rows
    if _rows is None:
        with open(os.path.join(os.path.dirname(os.path.dirname(__file__)), "_model", "predict", "guide.json"), encoding="utf-8") as f:
            _rows = json.load(f)
    return _rows


REGION = {r: set(x.split(", ")) for r, x in {
    "north": "Punjab, Haryana, Uttar Pradesh, Bihar, Rajasthan, Delhi, Chandigarh", "central": "Madhya Pradesh, Chhattisgarh", "west": "Maharashtra, Gujarat, Goa",
    "east": "West Bengal, Odisha, Jharkhand", "south": "Tamil Nadu, Kerala, Karnataka, Andhra Pradesh, Telangana, Puducherry",
    "northeast": "Assam, Arunachal Pradesh, Nagaland, Manipur, Meghalaya, Tripura, Mizoram", "hills": "Himachal Pradesh, Uttarakhand, Jammu And Kashmir, Ladakh, Sikkim"}.items()}
WIDE = 7
RAINY = (6, 7, 8, 9, 10)
MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()


def region(state):
    return next((r for r, s in REGION.items() if state in s), "")


def _line(r, state="", brief=False):
    """A row in words. The sowing months are those of the farmer's part of India, or it says whose they are."""
    by, here = r["sow"].get("regions") or {}, region(state)
    say = lambda ms: ", ".join(MONTHS[m - 1] for m in ms)
    mine = by.get(here) or []
    # A long list is many districts put together, not advice for one: then the note says it better
    sow = f"sown here in {say(mine)}" if 0 < len(mine) < WIDE else "sown: " + "; ".join(f"{k} India {say(v)}" for k, v in by.items() if 0 < len(v) < WIDE) + f" ({r['sow'].get('note')})" if by else r["sow"].get("note") or ""
    return "; ".join([x for x in [sow] if x] + [f"{k}: {r[k]}" for k in (("days", "water") if brief else ("days", "spacing", "water", "soil")) if r.get(k)])


def about(text, state=""):
    """Rows for the crops a text names, in English, in Latin letters or in an Indian script (endings such as "நிலக்கடலையை" are fine)."""
    raw, t = str(text), f" {re.sub(r'[^a-z]+', ' ', str(text).lower())} "
    local = lambda r: any(len(w) > 2 and w[:max(3, len(w) - 1)] in raw or f" {w} " in f" {raw} " for n in r.get("names", {}).values() for w in [n.split(" (")[0]])
    return {r["crop"]: _line(r, state) for r in rows() if local(r) or any(f" {n.lower()} " in t or f" {n.lower()}s " in t for n in [r["crop"], *(r.get("also") or [])])}


def names(lang, crops):
    """What farmers call these crops: the AI once wrote silk for cotton in Tamil."""
    return {r["crop"]: r["names"][lang] for r in rows() if r["crop"] in crops and lang in r.get("names", {})}


def not_now(month):
    """Crops that no part of India sows in this month, as far as the guide knows."""
    return [r["crop"] for r in rows() if r["sow"].get("regions") and not any(month in v for v in r["sow"]["regions"].values())]


def sown_in(month, state, dry=False, n=8):
    """Crops the guide sows in this month in the farmer's part of India. Without irrigation nothing is offered outside the rainy months."""
    here = region(state)
    if not here or dry and month not in RAINY:
        return {}
    fits = [r for r in rows() if month in (r["sow"].get("regions") or {}).get(here, []) and len(r["sow"]["regions"][here]) < WIDE]
    return {r["crop"]: _line(r, state, True) for r in fits[:n]}

