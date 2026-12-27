"""
Writes frontend/public/demo_farm.json: the "Saved example" on /plan and in My farm. Every number is what the
app's own forecast code answers for one real district; nothing is typed in by hand. It works with no internet.

usage: ml/.venv/Scripts/python scripts/make_demo_farm.py
"""
import datetime as dt, json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "api"))
import predict as P  # noqa: E402

PLAN_DAY, SOWN, AS_OF = dt.date(2026, 6, 20), "2026-07-05", dt.date(2026, 9, 5)
d = next(x for x in P.data("districts") if (x["name"], x["state"]) == ("Bulandshahr", "Uttar Pradesh"))
plan = P.plan({"district": d["id"], "month": 7, "water": "irrigated", "acres": 2}, PLAN_DAY)
ask = {"district": d["id"], "crop": "rice", "sown": SOWN}
issue = {"text": "Rice Blast", "severity": "moderate", "confidence": 0.98, "agree": True}
out = {"plan": plan, "sown": SOWN, "as_of": AS_OF.isoformat(), "harvest": P.harvest(ask, AS_OF), "sick": P.harvest({**ask, "issue": issue}, AS_OF)}
out["price"] = P.price({"crop": "rice", "state": d["state"], "month": int(out["harvest"]["harvest_on"][5:7])}, AS_OF)
assert plan["crops"][0]["crop"] == "rice" and out["sick"]["scenario"]["known"] and out["harvest"]["rain"], "the example no longer tells its story: choose another district"
f = ROOT / "frontend" / "public" / "demo_farm.json"
f.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f.name, f.stat().st_size // 1024, "kB", [(c["crop"], c["poor"], c["likely"]) for c in plan["crops"]], out["harvest"]["rain"], out["sick"]["scenario"])
