import datetime as dt, io, json, pathlib, urllib.request
import pytest
import predict as P
from _lib import loss, predict_core as core

NOW = dt.date(2026, 12, 27)
ROOT = pathlib.Path(__file__).resolve().parent.parent
ID = {(d["name"], d["state"]): d["id"] for d in P.data("districts")}
LUDHIANA, RAJKOT, NAGPUR = ID[("Ludhiana", "Punjab")], ID[("Rajkot", "Gujarat")], ID[("Nagpur", "Maharashtra")]
BLAST = {"text": "Rice blast", "severity": "severe", "confidence": 0.9, "agree": True}


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    def down(*a, **k): raise OSError("no network in tests")
    monkeypatch.setattr(urllib.request, "urlopen", down)


def call(body, raw=None):
    """Through the real HTTP handler, without a socket."""
    data = raw if raw is not None else json.dumps(body).encode()
    h = object.__new__(P.handler)
    h.headers, h.rfile, h.client_address, out = {"Content-Length": str(len(data)), "x-forwarded-for": str(id(data))}, io.BytesIO(data), ("t", 0), {}
    h._send = lambda code, obj: out.update(code=code, body=obj)
    h.do_POST()
    return out["code"], out["body"]


# ── Units ──
def test_units():
    assert core.q_per_acre(2471.1) == pytest.approx(10.0)                     # 1 ha = 2.4711 acres, 1 quintal = 100 kg
    assert core.q_per_acre(2471.1, "rice") == pytest.approx(10 / 0.67)         # paddy, not milled rice
    assert core.q_per_acre(500, "cotton") == pytest.approx(500 / .36 / 247.11)  # seed cotton, not lint


# ── Every range, for every crop and district ──
def test_ranges_are_ordered_everywhere():
    n = 0
    for dc, s in P.data("yields")["series"].items():
        for key in s:
            crop, season = key.split("|")
            qs, info = P.yield_quantiles(dc, crop, season, 2026)
            if qs is None:
                continue
            f = P.pick(qs, "q")
            assert 0 <= f["low"] <= f["likely"] <= f["high"], (dc, key)
            assert info["sure"] in ("low", "medium", "high")
            n += 1
    assert n > 3500


def test_middle_is_the_tested_rule():
    qs, info = P.yield_quantiles(LUDHIANA, "wheat", "rabi", 2026)
    s = P.data("yields")["series"][str(LUDHIANA)]["wheat|rabi"]
    assert core.quantile(qs, .5) == pytest.approx(core.BASELINES[info["baseline"]](list(zip(s["y"], s["q"])), 2026), rel=1e-3)
    p = P.price({"crop": "wheat", "state": "Punjab", "month": 4, "price": 2500}, NOW)
    assert p["now"] == 2500 and p["likely"] == pytest.approx(2500, abs=3) and p["msp"] == 2610


# ── Leakage and honesty of the evaluation (needs the training data, skipped without it) ──
def test_no_leakage():
    pytest.importorskip("lightgbm")
    import train_yield as T
    assert not [c for c in T.FEATS if "area" in c or "prod" in c]
    assert T.TRAIN_TO < T.CAL[0] <= T.CAL[1] < T.TEST[0]
    f = T.CACHE / "frame.pkl"
    if not f.exists():
        pytest.skip("no training data here")
    import pandas as pd
    fr, y = pd.read_pickle(f), pd.read_pickle(T.CACHE / "yields.pkl")
    for r in fr.sample(40, random_state=3).itertuples():
        h = y[(y.dc == r.dc) & (y.crop == r.crop) & (y.season == r.season) & (y.yr <= r.yr - T.LAG)]
        assert core.last_year(list(zip(h.yr, h.q))) == r.last_year             # nothing newer than two years before


def test_export_matches_training():
    pytest.importorskip("pandas")
    import pandas as pd
    f = ROOT / "ml" / "data" / "cache" / "yields.pkl"
    if not f.exists():
        pytest.skip("no training data here")
    y, Y, n = pd.read_pickle(f), P.data("yields"), 0
    for (dc, crop, season), g in y[y.dc.isin([LUDHIANA, RAJKOT, NAGPUR])].groupby(["dc", "crop", "season"]):
        s, m = Y["series"][str(dc)].get(f"{crop}|{season}"), Y["crops"].get(f"{crop}|{season}")
        if s and m:
            full = core.BASELINES[m["baseline"]](list(zip(g.yr, g.q)), 2026)
            assert core.BASELINES[m["baseline"]](list(zip(s["y"], s["q"])), 2026) == pytest.approx(full, rel=2e-3)   # files keep two decimals
            n += 1
    assert n > 10


def test_public_accuracy_is_what_ships():
    acc = json.loads((ROOT / "frontend" / "public" / "prediction_accuracy.json").read_text(encoding="utf-8"))
    crops = P.data("yields")["crops"]
    assert len(acc["yields"]) == len(crops)
    for r in acc["yields"]:
        m = crops[f"{r['crop']}|{r['season']}"]
        assert (m["method"] == "model") == r["ships"] and m["mae"] == r["mae"]
        if r["ships"]:
            assert r["model_mae"] <= 0.95 * r["best_baseline_mae"]


# ── Plan ──
def test_three_districts_differ():
    tops = []
    for d, m, w in ((RAJKOT, 6, "rainfed"), (LUDHIANA, 11, "irrigated"), (NAGPUR, 6, "rainfed")):
        r = P.plan({"district": d, "month": m, "water": w}, NOW)
        assert r["available"] and [(c["likely"] < 0, -c["poor"]) for c in r["crops"]] == sorted((c["likely"] < 0, -c["poor"]) for c in r["crops"])
        tops.append(r["crops"][0]["crop"])
    assert len(set(tops)) == 3


def test_cost_is_fixed_when_yield_falls():
    qs, pq = [10.0] * 19, [2000.0] * 19
    good, bad = core.simulate(qs, pq, 15000), core.simulate([5.0] * 19, pq, 15000)
    assert good[0] == 5000 and bad[0] == -5000                                 # half the harvest, the same cost: a loss, not half a profit


def test_old_prices_are_labelled_and_wider():
    r = P.plan({"district": LUDHIANA, "month": 12}, NOW)["crops"][0]
    assert r["price"]["now_date"] >= "2026-02" and not {"above_msp", "below_msp"} & {w["k"] for w in r["why"] + r["warn"]}
    live = P.plan({"district": LUDHIANA, "month": 12, "prices": {"wheat": r["price"]["now"]}}, NOW)["crops"][0]
    spread = lambda c: c["price"]["high"] - c["price"]["low"]
    assert live["price"]["now_date"] == "today" and spread(live) < spread(r)
    for crop, c in P.data("prices")["crops"].items():
        for state in c["last"]:
            assert P.price_now(crop, state, None)[1] >= "2026-02", (crop, state)


def test_msp_table_adds_up():
    for crop, c in P.data("costs").items():
        assert c["msp"] > c["cost_q"] and c["india"] > 0, crop
    assert P.data("costs")["rice"]["cost_q"] == 1627                           # not 1310, the 2013-14 MSP printed beside it


def test_phone_can_recalculate_with_own_costs():
    c = P.plan({"district": NAGPUR, "month": 6, "water": "rainfed"}, NOW)["crops"][0]
    assert abs(c["revenue"][20] - c["cost"] - c["likely"]) <= 2 and abs(c["revenue"][10] - c["cost"] - c["poor"]) <= 2


def test_rainfed_leaves_out_irrigated_crops():
    r = P.plan({"district": NAGPUR, "month": 11, "water": "rainfed"}, NOW)
    left = {x["crop"]: x["reason"] for x in r["left_out"]}
    assert left["wheat"] == "needs_water"


# ── Harvest ──
def test_weather_down_returns_the_baseline():
    r = P.harvest({"district": LUDHIANA, "crop": "wheat", "sown": "2026-11-10"}, NOW)
    assert r["available"] and r["rain"] is None and r["method"] == "baseline" and r["likely"] > 10


def test_unsupported_crop_and_season():
    assert P.harvest({"district": LUDHIANA, "crop": "tomato", "sown": "2026-11-10"}, NOW) == {"available": False, "reason": "crop_not_covered"}
    assert P.harvest({"district": LUDHIANA, "crop": "wheat", "sown": "2026-06-10"}, NOW)["reason"] == "not_season"


def test_personal_adjustment_is_partial():
    a = P.harvest({"district": LUDHIANA, "crop": "wheat", "sown": "2026-11-10"}, NOW)
    b = P.harvest({"district": LUDHIANA, "crop": "wheat", "sown": "2026-11-10", "last_yield": a["likely"] * 1.2}, NOW)
    assert a["likely"] < b["likely"] < a["likely"] * 1.2 and b["district_range"][1] == a["likely"]


def test_scenario_only_for_confident_serious_scans():
    kh = next(d for d in P.data("yields")["series"] if "rice|kharif" in P.data("yields")["series"][d])
    ask = lambda **i: P.harvest({"district": int(kh), "crop": "rice", "sown": "2026-07-05", "issue": {**BLAST, **i}}, dt.date(2026, 9, 1))
    s = ask()
    assert s["scenario"]["known"] and s["scenario"]["low"] < s["low"] and s["scenario"]["source"]["url"].startswith("https://")
    for change in ({"severity": "mild"}, {"severity": "none"}, {"confidence": .5}, {"agree": False}):
        assert "scenario" not in ask(**change)
    unknown = ask(text="Sheath blight")["scenario"]
    assert unknown == {"issue": "Sheath blight", "known": False}                # no source, so no number


def test_loss_table_is_cited():
    for e in loss.LOSS:
        assert e["url"].startswith("https://") and e["quote"] and 0 < e["low"] < e["high"] < 100
        assert str(e["low"]).rstrip("0").rstrip(".") in e["quote"] and str(e["high"]) in e["quote"]
    assert loss.lookup("wheat", "rust", "Brown rust") is None                   # the source is about yellow rust only
    rice, wheat = loss.lookup("rice", "blast"), loss.lookup("wheat", "rust", "Yellow rust")
    assert rice["field"] == 7.7 and "7.7" in rice["field_quote"] and rice["year"] == 1988 and wheat["on"] in wheat["quote"] and "Chen 2005" in wheat["source"]


@pytest.mark.parametrize("crop,key,text", [("maize", "northern_leaf_blight", "Northern leaf blight"), ("gram", "wilt", "Fusarium wilt"),
                                           ("groundnut", "leaf_spot", "Late leaf spot"), ("groundnut", "rust", "Rust")])
def test_no_number_without_approval(crop, key, text):
    assert loss.lookup(crop, key, text) is None


def test_weak_seasons_are_marked_not_sure():
    Y = P.data("yields")
    weak = {k for k, m in Y["crops"].items() if m["coverage"] < 75}
    assert weak == {"maize|zaid"}                                                # it was tested, kept, and is labelled
    ids = [i for i, s in Y["series"].items() if "maize|zaid" in s]
    assert ids and all(P.yield_quantiles(i, "maize", "zaid", 2026)[1]["sure"] == "low" for i in ids)


# ── Bad input is a 400, never a 500 ──
@pytest.mark.parametrize("b", [
    {}, {"action": "nope"}, {"action": "plan"}, {"action": "plan", "district": "x"}, {"action": "plan", "district": 999999},
    {"action": "plan", "district": LUDHIANA, "month": 13}, {"action": "plan", "district": LUDHIANA, "acres": 0}, {"action": "plan", "district": LUDHIANA, "acres": 1e9},
    {"action": "plan", "district": LUDHIANA, "acres": True}, {"action": "plan", "district": LUDHIANA, "water": "sea"}, {"action": "plan", "district": LUDHIANA, "prices": {"wheat": "abc"}},
    {"action": "plan", "district": [1]}, {"action": "plan", "district": LUDHIANA, "acres": "NaN"},
    {"action": "harvest", "district": LUDHIANA, "crop": "wheat"}, {"action": "harvest", "district": LUDHIANA, "crop": "wheat", "sown": "2050-01-01"},
    {"action": "harvest", "district": LUDHIANA, "crop": 5, "sown": "2026-11-10"}, {"action": "price"}, {"action": "price", "crop": "wheat", "month": "x"},
    {"action": "districts", "lat": 500, "lon": 1}, {"action": "districts", "lat": 20}, {"action": "sowing"}, {"action": "explain"}, {"action": "explain", "facts": "x"}])
def test_bad_input(b):
    code, body = call(b)
    assert code == 400 and set(body) == {"error"}


def test_bad_body():
    assert call(None, b"not json")[0] == 400 and call(None, b"[1]")[0] == 400 and call(None, b"x" * 30000)[0] == 413 and call(None, b"")[0] == 400


# ── The AI may not bring its own numbers ──
def test_unknown_numbers_are_rejected(monkeypatch):
    import chat
    facts = {"likely": 20.6, "low": 17.6, "price": 125000}
    say = lambda t: monkeypatch.setattr(chat, "_llm", lambda *a, **k: (t, "x"))
    say("Likely harvest is 20.6 quintals, ₹1,25,000.");  assert P.explain({"facts": facts})["available"]
    say("संभावित उपज २०.६ क्विंटल है।");  assert P.explain({"facts": facts, "lang": "hi-IN"})["available"]
    say("You will get 25 quintals.");  assert P.explain({"facts": facts}) == {"available": False, "reason": "unknown_number"}


def test_sowing_weeks_compare_only():
    r = P.sowing({"district": LUDHIANA, "crop": "wheat"})
    assert r["available"] and max(w["harvest_pct"] for w in r["weeks"]) == 100 and "yield" not in json.dumps(r["weeks"])
    assert P.sowing({"district": NAGPUR, "crop": "wheat"}) == {"available": False, "reason": "district_not_covered"}
    assert not P.sowing({"district": LUDHIANA, "crop": "wheat", "water": "rainfed"})["available"]
