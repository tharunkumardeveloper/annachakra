"""What the app already did before the forecasts, so a later change cannot break it quietly."""
import base64, pathlib
from _lib import soilcard, seal
from _lib.agri import canon_crop, canon_issue
import weather


def hours(n=48, **kw):
    base = {"temp": 25, "rh": 60, "pop": 0, "rain": 0, "wind": 5, "day": True}
    return [{"t": f"2026-01-01T{i % 24:02d}:00", **base, **kw} for i in range(n)]


def fc(**kw):
    h = {"temp": 25, "rh": 60, "pop": 0, "rain": 0, "wind": 5, "day": 1, **kw}
    t = [f"2026-01-{1 + i // 24:02d}T{i % 24:02d}:00" for i in range(72)]
    c = lambda v: [v] * 72
    return {"timezone": "Asia/Kolkata", "current": {"time": t[0], "temperature_2m": h["temp"]}, "hourly": {
        "time": t, "temperature_2m": c(h["temp"]), "relative_humidity_2m": c(h["rh"]), "precipitation_probability": c(h["pop"]),
        "precipitation": c(h["rain"]), "wind_speed_10m": c(h["wind"]), "is_day": c(h["day"])}}


def test_spray_window():
    assert weather.analyse(fc())["spray"]["ok_now"]
    assert weather.analyse(fc(wind=20))["spray"]["reason_id"] == "windy"
    assert weather.analyse(fc(pop=80, rain=2))["spray"]["reason_id"] == "rain"
    assert weather.analyse(fc(temp=38))["spray"]["reason_id"] == "hot"
    assert weather.analyse(fc(day=0))["spray"]["reason_id"] == "dark"


def test_disease_weather():
    assert [a["id"] for a in weather.disease_alerts(hours(rh=95, temp=15))] == ["late_blight"]
    assert "blast" in [a["id"] for a in weather.disease_alerts(hours(rh=95, day=False))]
    assert weather.disease_alerts(hours(rh=40, temp=25)) == []


def test_passport_seal_and_tamper():
    token = seal.seal({"crop": "tomato", "kg": 500})
    assert seal.unseal(token) == ({"crop": "tomato", "kg": 500}, True)
    body, sig = token.split(".")
    forged = base64.urlsafe_b64encode(base64.urlsafe_b64decode(body + "==").replace(b"500", b"900")).rstrip(b"=").decode()
    assert seal.unseal(f"{forged}.{sig}")[1] is False
    assert seal.unseal("junk") == (None, False)


def test_soil_card_arithmetic():
    r = soilcard.check({"is_card": True, "values": [{"name": "Available Nitrogen (N)", "value": "180", "unit": "kg/ha", "rating": "Low"}],
                        "recommendations": [{"crop": "Wheat", "option": 1, "per": "ha", "fertilizers": [{"name": "Urea", "kg": "110"}]}]}, "wheat")
    assert r["low"] == ["n"] and r["plans"][0]["lines"][0] == {"name": "Urea", "kg_acre": 44.5, "bags": 1.0, "bag_kg": 45}


def test_crop_names():
    assert canon_crop("Paddy") == "rice" and canon_crop("Chickpea") == "gram" and canon_crop("Tomato plant") == "tomato"
    assert canon_issue("Rice blast", "rice") == "blast" and canon_issue("Yellow rust", "wheat") == "rust"


def test_no_push_before_sowing():
    import push
    wx = {"alerts": [{"id": "blast", "level": "high"}], "spray": {"ok_now": True}}
    sub = lambda sown: {"farm": {"crop": "rice", "sown": sown}, "texts": {"nt_risk_t": "{what} {crop}", "al": {"blast": "Blast"}, "lvl": {}}}
    assert push.message(sub("2020-07-01"), wx, {}) and push.message(sub(""), wx, {})          # sown, and old subscriptions without a date
    assert push.message(sub("2099-07-01"), wx, {}) is None


def test_a_closed_layer_is_gone_at_once():
    """The animation library sometimes never finished a closing animation: Settings stayed over the page, invisible, and took every tap."""
    src = pathlib.Path(__file__).resolve().parent.parent / "frontend" / "src"
    for f in src.rglob("*.jsx"):
        s = f.read_text(encoding="utf-8")
        assert "AnimatePresence" not in s and " exit={" not in s, f.name
    talk = (src / "components" / "Talk.jsx").read_text(encoding="utf-8")
    assert "replaceState(null" in talk                       # a leftover Back mark once threw the farmer out of the app
