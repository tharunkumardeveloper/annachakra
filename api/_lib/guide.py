"""
What Anna may state as fact in free talk, read from public institutions: a crop guide (guide.json, each row with its page)
and the main schemes. Figures here are the only scheme amounts she can say. Checked 28 Dec 2026.
"""
import datetime, json, os, re, unicodedata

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
    nursery = "ursery sow" in (r["sow"].get("note") or "") or "ursery seed" in (r["sow"].get("note") or "")
    word = "nursery seed sown" if nursery else "sown"                            # she once gave a nursery month as the month to transplant
    # A long list is many districts put together, not advice for one: then the note says it better
    sow = f"{word} here in {say(mine)}" if 0 < len(mine) < WIDE else f"{word}: " + "; ".join(f"{k} India {say(v)}" for k, v in by.items() if 0 < len(v) < WIDE) + f" ({r['sow'].get('note')})" if by else r["sow"].get("note") or ""
    several = (r.get("seasons") or {}).get(here) or (r.get("seasons") or {}).get("india")
    if several:                                                                  # crops with several seasons: each with its own months, never mixed
        own = r["seasons"].get(here)
        now = datetime.date.today().month
        first = min(several, key=lambda x: min((m - now) % 12 for m in x["transplant"]))   # chosen here: left to her, she mixed the seasons
        words = lambda x: f"{x['name']}: " + ", ".join(f"{w} {say(x[k])}" for k, w in (("sow", "nursery seed"), ("transplant", "transplant seedlings"), ("harvest", "harvest")) if x.get(k))
        rest = [words(x) for x in several if x is not first]
        sow = ("" if own else f"{sow}; " if mine else "") + f"{'here' if own else 'in most of India'}, the season to transplant now or next, speak of this one unless they name another: {words(first)}" + ("; other seasons: " + "; ".join(rest) if rest else "")
    elif nursery:
        sow += f"; transplant the seedlings {r['seedlings']} after that"
    return "; ".join([x for x in [sow] if x] + [f"{k}: {r[k]}" for k in (("days", "water") if brief else ("days", "spacing", "water", "soil")) if r.get(k)])


def about(text, state=""):
    """Rows for the crops a text names, in English, in Latin letters or in an Indian script (endings such as "நிலக்கடலையை" are fine)."""
    norm = lambda x: unicodedata.normalize("NFC", str(x))
    raw, t = f" {norm(text)} ", f" {re.sub(r'[^a-z]+', ' ', str(text).lower())} "
    stem = lambda w: w[:-2] if w.endswith("ம்") else w[:max(3, len(w) - 1)]     # வெங்காயம் becomes வெங்காயத்தை
    local = lambda r: any(len(w) > 2 and stem(w) in raw or f" {w} " in raw for n in r.get("names", {}).values() for w in [norm(n.split(" (")[0])]) or any(f" {norm(w)}" in raw for w in r.get("words", []))
    return {r["crop"]: _line(r, state) for r in rows() if local(r) or any(f" {n.lower()} " in t or f" {n.lower()}s " in t for n in [r["crop"], *(r.get("also") or [])])}


def names(lang, crops):
    """What farmers call these crops: the AI once wrote silk for cotton in Tamil."""
    return {r["crop"]: r["names"][lang] for r in rows() if r["crop"] in crops and lang in r.get("names", {})}


def not_now(month):
    """Crops that no part of India sows in this month, as far as the guide knows."""
    return [r["crop"] for r in rows() if r["sow"].get("regions") and not any(month in v for v in r["sow"]["regions"].values())
            and not any(month in x["transplant"] for v in r.get("seasons", {}).values() for x in v)]


def sown_in(month, state, dry=False, n=8):
    """Crops the guide sows in this month in the farmer's part of India. Without irrigation nothing is offered outside the rainy months."""
    here = region(state)
    if not here or dry and month not in RAINY:
        return {}
    fits = [r for r in rows() if month in (r["sow"].get("regions") or {}).get(here, []) and len(r["sow"]["regions"][here]) < WIDE]
    return {r["crop"]: _line(r, state, True) for r in fits[:n]}

