"""What Anna shows: the season plan of a crop (no AI), and the words that open a screen."""
import datetime as dt, json, pathlib, re
import pytest
import chat, predict as P
from _lib import guide, season

ROOT = pathlib.Path(__file__).resolve().parent.parent
ROW = {r["crop"]: json.dumps(r, ensure_ascii=False).replace("–", "-") for r in guide.rows()}
JUNE = dt.date(2026, 6, 10)


def test_every_crop_of_the_guide_has_a_plan_in_order():
    for c in ROW:
        for state in ("Punjab", "Tamil Nadu", "Assam"):
            r = season.plan(c, state, today=JUNE)
            days = [s["from"] for s in r["steps"] if s.get("from") and s["k"] != "field"]
            assert days == sorted(days) and r["steps"][-1]["k"] == "harvest" and r["source"]["url"].startswith("https://"), (c, state)


def test_the_numbers_are_in_the_guide_row():
    has = lambda c, n: re.search(rf"(?<!\d){n}(?!\d)", ROW[c])
    for c, (_, a, b, _x) in season.HARVEST.items():
        assert has(c, a) or has(c, b), (c, a, b)
    for c, (a, b) in season.SPACING.items():
        assert has(c, a) or has(c, b) or has(c, f"{a / 100:g}") , (c, a, b)
    for c in (*season.HARVEST, *season.SPACING, *season.WATER, *season.TYPICAL, *season.SEEDLINGS, *season.TRAPS, *season.MY_FARM):
        assert c in ROW, c


def test_sowing_starts_today_or_in_the_next_sowing_month():
    for c in ROW:
        r = season.plan(c, "Tamil Nadu", today=JUNE)
        d = dt.date.fromisoformat(r["start"])
        assert d == JUNE or (d.day == 1 and 0 < (d - JUNE).days < 366), c
        assert r["now"] == (d == JUNE)


def test_plants_and_harvest_are_worked_out_right():
    r = season.plan("tomato", "Karnataka", acres=2, today=JUNE)
    assert r["plants_per_acre"] == 15000 and r["typical"]["low"] == 146 and r["acres"] == 2        # 60 x 45 cm; 36 t per hectare
    assert season.plan("mango") is None


@pytest.mark.parametrize("text, acres", [("i have 2 hectare land", 4.9), ("3 acres", 3), ("hello", None)])
def test_land_size(text, acres):
    assert P.acres_in(text) == acres


@pytest.mark.parametrize("text, lang", [("irrigation iruku dw", "ta-IN"), ("enaku thakkali okay", "ta-IN"), ("mujhe pyaz lagana hai", "hi-IN"), ("what should i sow in june", "en-IN"), ("how to buy seed", "en-IN")])
def test_indian_languages_in_english_letters(text, lang):
    assert P.spoken_lang(text, "en-IN", "en-IN") == lang


def hear(monkeypatch, text, **said):
    monkeypatch.setattr(chat, "_llm", lambda *a, **k: (json.dumps(said), "x", 1))
    return P.understand({"text": text, "lang": "en-IN", "facts": {}, "month_now": 6})


def test_a_named_crop_opens_its_plan(monkeypatch):
    assert hear(monkeypatch, "show me the plan for tomato", intent="open", screen="farm", crop="tomato")["kind"] == "grow"
    assert hear(monkeypatch, "give me a plan for tomato", intent="chat", reply="Sure.", crop="tomato")["kind"] == "grow"
    r = hear(monkeypatch, "show my farm", intent="open", screen="farm")
    assert (r["kind"], r["screen"]) == ("open", "farm")


def test_weather_is_shown_and_not_only_told(monkeypatch):
    r = hear(monkeypatch, "show me the weather", intent="chat", reply="It is hot.")
    assert (r["kind"], r["screen"]) == ("open", "weather")
    r = hear(monkeypatch, "will it rain tomorrow", intent="chat", reply="It may rain.")
    assert (r["kind"], r["screen"]) == ("chat", "weather")


def test_nothing_shown_is_left_in_english():
    en = (ROOT / "frontend/src/i18n.js").read_text(encoding="utf-8")
    keys = [k for k in json.loads((ROOT / "frontend/src/locales/hi-IN.json").read_text(encoding="utf-8")) if re.match("(se|ne|bu|mo|pk|sh)_", k)]
    assert len(keys) > 75
    for f in (ROOT / "frontend/src/locales").glob("*.json"):
        d = json.loads(f.read_text(encoding="utf-8"))
        for k in keys:
            assert k in d and k + ":" in en and not re.search("[A-Za-z]{4}", re.sub(r"\{\w+\}", "", d[k])), (f.stem, k)
