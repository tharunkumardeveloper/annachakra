"""Water or wait (FAO-56 soil-water sum) and the real harvest beside the forecast (run with node)."""
import datetime as dt, json, pathlib, re, shutil, subprocess
import pytest
import predict as P
from _lib import water as W

ROOT, NOW = pathlib.Path(__file__).resolve().parent.parent, dt.date(2026, 12, 27)
sun = lambda e=4.0, n=60: [(e, 0)] * n
sky = lambda e=4.0, rain=0, chance=0: [(e, rain if i < 2 else 0, chance) for i in range(7)]


def gap(crop, soil, day, et0):
    """Days between two waterings with no rain, starting on this day after sowing."""
    for n in range(0, 60):
        r = W.advise(crop, day + n, n, soil, sun(et0), sky(et0))
        if not r["available"] or r["say"] == "water":
            return n


def test_fresh_water_means_wait_and_the_need_grows():
    for crop in W.CROPS:
        day = W.DAYS[crop] // 2
        assert W.advise(crop, day, 0, "loam", sun(), sky())["say"] in ("wait", "soon"), crop
        lost = [W.advise(crop, day, n, "loam", sun(), sky())["lost"] for n in range(0, 25)]
        assert lost == sorted(lost) and lost[0] == 0


def test_gaps_are_like_farm_practice():
    assert 14 <= gap("wheat", "loam", 45, 3) <= 40 and 8 <= gap("maize", "loam", 50, 5) <= 22
    assert 4 <= gap("tomato", "loam", 60, 5) <= 14 and 3 <= gap("potato", "loam", 50, 3) <= 12
    for crop in W.CROPS:
        d = W.DAYS[crop] // 2
        assert 1 <= gap(crop, "sandy", d, 5) < gap(crop, "loam", d, 5), crop                  # sand holds less


def test_rain_counts_once_and_the_farmer_can_say_it_missed():
    past = sun()[:-3] + [(4, 40), (4, 0), (4, 0)]
    dry, wet = W.advise("tomato", 60, 15, "loam", sun(), sky()), W.advise("tomato", 60, 15, "loam", past, sky())
    assert dry["say"] == "water" and wet["say"] == "wait" and wet["rain"] == 40
    assert W.advise("tomato", 60, 15, "loam", past, sky(), dry_ago=0)["say"] == "water"
    assert W.advise("tomato", 60, 15, "loam", past, sky(), dry_ago=5)["say"] == "wait"        # rain after that day still counts
    assert W.advise("tomato", 60, 15, "loam", sun()[:-1] + [(4, 500)], sky())["lost"] == 0     # a flood is not stored for later


def test_waiting_for_rain():
    n = gap("tomato", "loam", 60, 4)
    assert W.advise("tomato", 60 + n, n, "loam", sun(), sky(rain=25, chance=90))["say"] == "rain"
    assert W.advise("tomato", 60 + n, n, "loam", sun(), sky(rain=25, chance=30))["say"] == "water"
    assert W.advise("tomato", 60 + n, n, "loam", sun(), sky(rain=2, chance=95))["say"] == "water"
    assert W.advise("tomato", 95, 30, "loam", sun(6), sky(6, 30, 95))["say"] == "water"        # too dry to gamble on rain


def test_a_wait_never_counts_on_rain_that_may_not_come():
    wet, dry = [W.advise("tomato", 60, 8, "loam", sun(), sky(rain=r, chance=c)) for r, c in ((40, 100), (0, 0))]
    assert dry["say"] == "wait" and 3 <= dry["days"] <= 6 and wet["days"] == dry["days"]


def test_first_wheat_watering():
    r = W.advise("wheat", 21, None, "loam", sun(2), sky(2))
    assert r["say"] == "water" and r["why"] == "first" and len(r["sources"]) == 2
    assert W.advise("wheat", 21, 2, "loam", sun(2), sky(2))["say"] == "wait"
    assert W.advise("wheat", 21, None, "loam", sun(2)[:-2] + [(2, 30), (2, 0)], sky(2))["say"] == "wait"


def test_no_advice_where_we_have_none():
    say = lambda crop, day=40, last=5: W.advise(crop, day, last, "loam", sun(), sky())
    assert all(say(c) == {"available": False, "reason": "no_crop"} for c in ("rice", "gram", "onion", "tur", "sugarcane", "mango"))
    assert say("wheat", 115)["reason"] == "near_harvest" and say("cotton", 100, 70)["reason"] == "too_long" and say("wheat", -3)["reason"] == "not_sown"


def test_action(monkeypatch):
    days = [((NOW + dt.timedelta(days=i)).isoformat(), 3.0, 0, 0) for i in range(-61, 7)]
    monkeypatch.setattr(P, "sky", lambda *a: days)
    q = {"crop": "tomato", "sown": "2026-11-01", "last": "2026-12-25", "soil": "loam", "lat": 20, "lon": 77}
    assert P.water(q, NOW)["say"] == "wait" and P.water({**q, "last": None}, NOW)["since"] == 56
    assert P.water({**q, "lat": None, "lon": None, "district": P.data("districts")[0]["id"]}, NOW)["available"]
    for bad in ({"last": "2026-12-30"}, {"soil": "moon"}, {"sown": "x"}, {"lat": None, "lon": None}):
        with pytest.raises(P.Bad):
            P.water({**q, **bad}, NOW)
    monkeypatch.setattr(P, "sky", lambda *a: None)
    assert P.water(q, NOW) == {"available": False, "reason": "busy"} and P.water({**q, "crop": "rice"}, NOW)["reason"] == "no_crop"


def test_phone_and_server_agree():
    brief, card = [(ROOT / "frontend/src/components" / f).read_text(encoding="utf-8") for f in ("FarmBrief.jsx", "WaterCard.jsx")]
    days = {k: int(v) for k, v in re.findall(r"(\w+): (\d+)", brief[brief.index("const DAYS = {"):brief.index("const PERENNIAL")])}
    assert all(days[c] == n for c, n in W.DAYS.items()) and set(W.DAYS) == set(W.CROPS)
    assert set(re.findall(r"'(\w+)'", re.search(r"WATER_CROPS = \[(.*?)\]", card)[1])) == set(W.CROPS)


# After the harvest
def node(expr):
    if not shutil.which("node"):
        pytest.skip("node is not installed")
    js = ("import {record, keep, find, tally, lastYield} from './frontend/src/season.mjs';"
          "const h={low:14,likely:18,high:22}, r=(total,acres,o={}) => record({crop:'wheat',district:1,sown:'2026-11-10',h,total,acres,at:'2027-04-01',...o});"
          "console.log(JSON.stringify(" + expr + "))")
    r = subprocess.run(["node", "--input-type=module", "-e", js], capture_output=True, text=True, encoding="utf-8", cwd=ROOT)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_harvest_against_forecast():
    assert node("[r(36,2),r(20,2),r(50,2),r(0,2)].map(x=>[x.actual,x.fit])") == [[18, "inside"], [10, "below"], [25, "above"], [0, "below"]]
    assert node("[r(1800,1),r(10,0),r(-1,1),r(NaN,1),r(5,2000)].map(x=>x.error)") == ["high", "number", "number", "number", "number"]


def test_a_correction_replaces_and_next_season_uses_it():
    assert node("(()=>{let a=keep([],r(36,2)); a=keep(a,r(20,2)); return [a.length,a[0].actual]})()") == [1, 10]
    two = "keep(keep([],r(36,2)),r(40,2,{sown:'2027-11-10'}))"
    assert node(f"tally({two})") == {"m": 2, "n": 2} and node(f"lastYield({two},'wheat',1)") == 20
    assert node(f"lastYield({two},'wheat',1,'2027-11-10')") == 18                                 # a season does not learn from itself
    assert node(f"[lastYield({two},'gram',1)??null,lastYield({two},'wheat',2)??null,lastYield([r(0,1)],'wheat',1)??null]") == [None, None, None]
    assert node(f"find({two},{{crop:'wheat',sown:'2026-11-10',district:{{id:1}}}}).actual") == 18


def test_weather_is_tried_twice_then_kept(monkeypatch):
    calls, days = [], [("2026-12-27", 3.0, 0, 0)]
    monkeypatch.setattr(P, "_SKY", {})
    monkeypatch.setattr(P, "_sky", lambda *a: calls.append(a) or (days if len(calls) == 2 else None))
    assert P.sky(20, 77) == days and P.sky(20.01, 77.01) == days and len(calls) == 2
    assert P.sky(25, 80) is None and len(calls) == 4                      # a failure is not kept


def test_the_home_page_can_be_scrolled_on_a_phone():
    """My farm is longer than any phone screen: a rule that hides its overflow puts the forecast out of reach."""
    css = (ROOT / "frontend/src/index.css").read_text(encoding="utf-8")
    rules = re.findall(r"\.col-results:not\(\.is-paged\) \{([^}]*)\}", css)
    assert any("overflow: hidden auto" in r for r in rules) and not any(re.search(r"overflow(-y)?: hidden;", r) for r in rules)
