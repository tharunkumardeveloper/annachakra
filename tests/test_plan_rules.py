"""Rules of the planner found missing in the review of 27 December 2026. The ranking file of the phone is run with node."""
import datetime as dt, json, pathlib, re, shutil, subprocess
import pytest
import predict as P, prices as M
from _lib import loss, paddy

NOW, ROOT = dt.date(2026, 12, 27), pathlib.Path(__file__).resolve().parent.parent
ID = {(d["name"], d["state"]): d["id"] for d in P.data("districts")}
plan = lambda name, state, month, **k: P.plan({"district": ID[(name, state)], "month": month, "water": "irrigated", **k}, NOW)


def phone(jobs):
    """[(plan, crop, cost)] -> the plan as the phone shows it after that cost edit (crop None: untouched), with badges."""
    if not shutil.which("node"):
        pytest.skip("node is not installed")
    js = ("import {setCostAndRank as s, rank, badgeOf, recommends} from './frontend/src/planRank.mjs'; let t=''; for await (const c of process.stdin) t+=c;"
          "console.log(JSON.stringify(JSON.parse(t).map(([p,c,n]) => {const r = c ? s(p,c,n) : rank(p); return {order:r.crops.map(x=>x.crop), likely:r.crops.map(x=>x.likely),"
          "badges:r.crops.map((_,i)=>badgeOf(r,i)), buttons:r.crops.map(recommends), near:r.nearly_equal, highest:r.highest_likely}})))")
    r = subprocess.run(["node", "--input-type=module", "-e", js], input=json.dumps(jobs), capture_output=True, text=True, encoding="utf-8", cwd=ROOT)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


@pytest.fixture(scope="module")
def december():
    return [r for d in P.data("districts") for r in [P.plan({"district": d["id"], "month": 12, "water": "irrigated"}, NOW)] if r["available"]]


# 1. A cost edit
def test_cost_edit_ranks_again():
    p = plan("Vidisha", "Madhya Pradesh", 11)
    r = phone([[p, "gram", 60000]])[0]
    gram = r["order"].index("gram")
    assert r["order"][0] == "wheat" and r["likely"][gram] < 0 and r["badges"][gram] is None and r["badges"][0] == "safer"
    assert r["highest"] != "gram" and not r["buttons"][gram]


def test_nearly_equal_follows_the_edit():
    p = plan("Vidisha", "Madhya Pradesh", 11)
    a, b = p["crops"][:2]
    same = a["cost"] + a["poor"] - b["poor"]                                   # brings the first crop level with the second
    assert phone([[p, a["crop"], same]])[0]["near"] and not phone([[p, a["crop"], a["cost"] + 60000]])[0]["near"]


def test_phone_and_server_rank_alike(december):
    for p, r in zip(december, phone([[p, None, 0] for p in december])):
        assert (r["order"], r["near"], r["highest"]) == ([c["crop"] for c in p["crops"]], p["nearly_equal"], p["highest_likely"]), p["district"]


# 2. Common paddy, not basmati
@pytest.mark.parametrize("v,out", [("Basmati 1509", 1), ("1121", 1), ("D.B.", 1), ("Superfine(Basmati)", 1), ("Basumathi", 1), ("Puspa (MR 301)", 1), ("Sarvati", 1),
                                   ("Common", 0), ("1001", 0), ("MTU-1010", 0), ("Paddy Coarse", 0), ("Sona Mahsuri", 0), ("Other", 0), ("", 0), (None, 0)])
def test_premium_varieties(v, out):
    assert paddy.premium(v) == bool(out)


def test_saved_paddy_prices_are_common_paddy():
    last = P.data("prices")["crops"]["rice"]["last"]
    assert all(paddy.believable(p, m) for p, m in last.values()), last
    for state in ("Haryana", "Rajasthan", "Delhi", "Manipur"):
        price, month, scope = P.price_now("rice", state, None, NOW)
        assert scope == "india" and price == last["India"][0], state           # no clean price of their own in the last months: said on screen
    assert P.price_now("rice", "Punjab", 4387, NOW)[1] != "today"             # a live basmati price is refused too
    assert P.price_now("rice", "Punjab", 2400, NOW) == (2400.0, "today", "state")
    assert P.price_now("rice", "Haryana", 4200, NOW, 2441) == (2441.0, "today", "india")       # today's all-India price beats the saved one
    assert P.price_now("rice", "Haryana", None, NOW, 4200)[1] != "today"                        # but not a dear one
    assert P.price_now("rice", "Uttar Pradesh", None, NOW, 2441)[2] == "state"                  # a state with its own price keeps it


def test_kurukshetra_rice_is_not_basmati_money():
    c = next(c for c in plan("Kurukshetra", "Haryana", 7)["crops"] if c["crop"] == "rice")
    assert c["price"]["now"] < 2441 * 1.15 and c["price"]["now_scope"] == "india" and c["likely"] < 45000


def test_live_paddy_leaves_out_basmati():
    row = lambda v, p: {"state": "Haryana", "district": "Karnal", "market": v + " APMC", "commodity": "Paddy(Dhan)(Common)", "variety": v, "arrival_date": "26/12/2026", "min_price": p, "max_price": p, "modal_price": p}
    ask = lambda rows: M.prices("paddy", "Haryana", fetch=lambda *a: rows)
    r = ask([row("Common", 2400), row("Basmati 1509", 3900), row("1121", 4300)])
    assert r["median"] == 2400 and r["clean"] and r["count"] == 1
    assert not ask([row("Other", 4200), row("Paddy", 4100)])["clean"] and not ask([row("1121", 4300)])["clean"]
    assert M.prices("wheat", "Haryana", fetch=lambda *a: [{**row("Other", 9000), "commodity": "Wheat"}])["clean"]


# 3 and 4. When to recommend
def test_no_recommendation_when_every_crop_loses(december):
    bad = 0
    for p, r in zip(december, phone([[p, None, 0] for p in december])):
        assert r["badges"][0] != "safer" or (r["likely"][0] >= 0 and not p["crops"][0]["price"]["weak"])
        if r["likely"][0] < 0:                                                  # the message says "no crop": it must be true
            bad += 1
            assert max(r["likely"]) < 0 and not any(r["badges"]) and not any(r["buttons"])
    assert bad > 0


def test_weak_prices_are_not_sure():
    weak = {c for c, m in P.data("prices")["crops"].items() if m["coverage"] < 75}
    assert weak == {"gram", "tur", "soybean", "groundnut"}
    top = plan("Vidisha", "Madhya Pradesh", 11)["crops"]
    g = next(c for c in top if c["crop"] == "gram")
    assert g["price"]["weak"] and g["price"]["sure"] == "low" and any(w["k"] == "weak_price" for w in g["warn"])
    assert P.price({"crop": "gram", "state": "Madhya Pradesh", "month": 3, "price": 5500}, NOW)["sure"] == "low"


# 5. Rice blast bar
def test_blast_shows_the_typical_loss():
    s = loss.scenario((10, 20, 30), loss.lookup("rice", "blast"))
    assert s["typical"] == 18.5 and s["low"] < s["typical"] < s["high"] and s["field"] == 7.7
    assert "typical" not in loss.scenario((10, 20, 30), loss.lookup("wheat", "rust", "Yellow rust"))


# 6. Colours and icons
def test_losses_are_red_and_icons_match():
    bar, page = [(ROOT / "frontend/src/components" / f).read_text(encoding="utf-8") for f in ("ForecastParts.jsx", "PlanPage.jsx")]
    assert "low < 0 && <i className=\"rb-span loss\"" in bar and re.search(r"\.rb-span\.loss \{ background: #ef4444", (ROOT / "frontend/src/index.css").read_text(encoding="utf-8"))
    assert "w.k === 'jumpy' || (w.k === 'loss' && c.loss_in_10 >= 1) ? <TriangleAlert" in page


# The government feed matches states by any word they share
def test_prices_of_another_state_are_not_called_yours():
    row = lambda s, p, c="Wheat": {"state": s, "district": "X", "market": s, "commodity": c, "variety": "Local", "arrival_date": "27/12/2026", "min_price": p, "max_price": p, "modal_price": p}
    feed = [row("Uttar Pradesh", 2600)] * 3 + [row("Madhya Pradesh", 2450), row("Andhra Pradesh", 3900)]
    r = M.prices("wheat", "Madhya Pradesh", fetch=lambda *a: feed)
    assert (r["scope"], r["state"], r["median"], r["count"]) == ("state", "Madhya Pradesh", 2450, 1)
    r = M.prices("wheat", "Haryana", fetch=lambda *a: feed)
    assert r["scope"] == "india" and r["state"] == ""                          # the planner does not use this as Haryana's price
    assert M.prices("wheat", "Odisha", fetch=lambda *a: [row("Orissa", 2500)])["scope"] == "state"
    assert M.prices("paddy", "Madhya Pradesh", fetch=lambda *a: [row("Madhya Pradesh", 4000, "Paddy(Dhan)(Basmati)"), row("Madhya Pradesh", 2400, "Paddy(Dhan)(Common)")])["median"] == 2400


def test_feed_names_and_spellings():
    row = lambda c, p, s="Chattisgarh": {"state": s, "district": "Raipur", "market": c, "commodity": c, "variety": "Common", "arrival_date": "27/12/2026", "min_price": p, "max_price": p, "modal_price": p}
    r = M.prices("paddy", "Chhattisgarh", fetch=lambda *a: [row("Paddy(Common)", 2300), row("Paddy(Basmati)", 4000), row("Paddy(Fine/Superfine/Grade A)", 2900)])
    assert r["scope"] == "state" and r["median"] == 2300 and r["count"] == 1
    r = M.prices("tur", "Chhattisgarh", fetch=lambda *a: [row("Red gram/Arhar/Tur(whole)", 7600), row("Chili Red", 15000), row("Bengal Gram(Gram)(Whole)", 5500)])
    assert r["median"] == 7600 and r["count"] == 1
    q = M._plan("paddy", "Chhattisgarh", "Raipur")
    assert q[0]["state"] == "Chattisgarh" and q[0]["k"] == M._qkey("Paddy(Dhan)(Common)", "Chhattisgarh", "Raipur")   # the phone asks in the feed's spelling, we look up in ours


# Harvest records that look wrong
def test_cuddalore_groundnut_is_not_shown():
    cud = ID[("Cuddalore", "Tamil Nadu")]
    for month in (10, 11, 12):
        p = plan("Cuddalore", "Tamil Nadu", month)
        assert "groundnut" not in [c["crop"] for c in p["crops"]] and {"crop": "groundnut", "reason": "wrong_record"} in p["left_out"]
        h = P.harvest({"district": cud, "crop": "groundnut", "sown": f"2026-{month}-15"}, NOW)
        assert h == {"available": False, "reason": "wrong_record"}
    assert P.yield_quantiles(ID[("Ariyalur", "Tamil Nadu")], "groundnut", "rabi", 2026)[0]              # only this one is hidden
    for f in ("PlanPage.jsx", "HarvestForecast.jsx"):
        assert "wrong_record: 'pl_l_wrong'" in (ROOT / "frontend/src/components" / f).read_text(encoding="utf-8")


def test_far_above_the_national_middle_is_not_sure():
    Y = P.data("yields")["series"]
    odd = {(int(d), k) for d, series in Y.items() for k, s in series.items() if s["ha"] >= P.MIN_HA and P.odd(int(d), k)}
    assert len(odd) == 22 and P.WRONG < odd and (ID[("Dakshin Dinajpur", "West Bengal")], "maize|zaid") in odd
    assert not P.odd(ID[("Vidisha", "Madhya Pradesh")], "wheat|rabi")
    jobs = []
    for d, key in odd - P.WRONG:
        crop, season = key.split("|")
        month = P.core.SEASONS[(crop, season)][0]
        p = P.plan({"district": d, "month": month, "water": "irrigated"}, NOW)
        c = next(c for c in p["crops"] if c["crop"] == crop)
        assert c["yield"]["weak"] and c["yield"]["sure"] == "low"
        assert c["yield"]["likely"] == P.pick(P.yield_quantiles(d, crop, season, P.crop_year(dt.date.fromisoformat(c["sow"])))[0], "")["likely"]      # the number stays
        assert P.harvest({"district": d, "crop": crop, "sown": c["sow"]}, NOW)["weak"]
        p = {**p, "crops": [c]}                                                 # alone, so it stands first: even then no "Safer choice"
        p["crops"][0]["price"]["weak"] = False
        jobs.append(([p, None, 0], c))
    r = phone([j for j, _ in jobs])
    assert any(c["poor"] > 0 and c["likely"] > 0 for _, c in jobs) and not any("safer" in x["badges"] or "least" in x["badges"] for x in r)


def test_no_safer_badge_on_a_harvest_we_are_not_sure_of(december):
    low = [p for p in december if p["crops"][0]["yield"]["sure"] == "low"]
    assert any(p["crops"][0]["poor"] > 0 and not p["crops"][0]["price"]["weak"] for p in low)              # Cuddalore maize was one
    assert not any(r["badges"][0] for r in phone([[p, None, 0] for p in low]))


def test_units_are_acres_and_quintals_in_every_language():
    """A bigha is a different size: Gujarati and Bengali labels once said "per bigha" beside per-acre rupees and fertilizer."""
    src = (ROOT / "frontend/src/i18n.js").read_text(encoding="utf-8")
    en = dict(re.findall(r"(\w+): '((?:[^'\\\\]|\\\\.)*)'", src[src.index("export const EN = {"):]))
    acre = {"hi": "एक(ड|\\u095c)", "ta": "ஏக்கர", "te": "ఎకర", "kn": "ಎಕರೆ", "ml": "[ഏഎ]ക്ക", "mr": "एकर", "gu": "એકર", "bn": "একর", "pa": "ਏਕੜ", "od": "ଏକର"}
    keys = [k for k, v in en.items() if re.search(r"\bacres?\b", v, re.I)]
    assert len(keys) > 15
    for lang, word in acre.items():
        labels = json.loads((ROOT / f"frontend/src/locales/{lang}-IN.json").read_text(encoding="utf-8"))
        assert not [k for k in keys if k in labels and not re.search(word, labels[k])], lang
        assert not [k for k, v in labels.items() if re.search("વીઘ|বিঘ|बीघ|ਵਿੱਘ|ਬਿਘ", v)], lang
