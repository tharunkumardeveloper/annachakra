"""
Harvest Grade accuracy on labelled Indian fruit photos: FruitNet (Meshram & Patil, Data in Brief 40, 2022,
CC BY 4.0), six fruits sorted by the authors into Good, Bad and Mixed quality.
Every photo goes through the app's own scan code (mode "produce"), and we score:
  - right fruit (lime, lemon, orange, mosambi and kinnow count as one citrus family);
  - good vs bad: grade A or B counts as "sellable", C or R as "not";
  - the costly mistakes: bad fruit graded A, and good fruit graded C or R;
  - mixed-quality heaps: how many still got the top grade A;
  - lots of 3 photos combined the way the app's "Grade the whole lot" does (middle grade).
usage: python scripts/benchmark_grade.py <dir_with_manifest.json> <out.json> [--with-groq]
       python scripts/benchmark_grade.py --report <out.json> [--public frontend/public/accuracy.json]
Groq is switched off by default so the test spends no Groq quota: Gemini 3.5 gives the first answer (what
the app does when Groq is busy) and Gemini 3.1 reviews it, so every photo still gets two models.
"""
import json, os, sys, time, io, base64
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
for line in open(os.path.join(ROOT, ".env"), encoding="utf-8"):
    if "=" in line and not line.startswith("#"):
        k, v = line.strip().split("=", 1); os.environ.setdefault(k, v)
if "--with-groq" not in sys.argv and "--report" not in sys.argv:
    for k in [k for k in os.environ if k.startswith("GROQ_API_KEY")]:
        os.environ[k] = ""
sys.path.insert(0, os.path.join(ROOT, "api"))
from _lib.agri import canon_crop                        # noqa: E402

ORDER = "ABCR"
CITRUS = {"citrus", "lime", "lemon", "orange", "mandarin", "mosambi", "kinnow", "sweet lime"}
SOURCE = {"name": "FruitNet: Indian fruits dataset with quality", "authors": "Meshram & Patil, Data in Brief 40 (2022)",
          "license": "CC BY 4.0", "url": "https://data.mendeley.com/datasets/b6fftwbr2v/3",
          "doi": "https://doi.org/10.1016/j.dib.2021.107686"}


def fruit_ok(fruit, item):
    c = canon_crop(item or "") or str(item or "").lower()
    c = c[:-1] if c.endswith("s") and c[:-1] in ("pomegranate", "guava", "apple", "banana", "lime", "lemon", "orange") else c
    words = set(str(item or "").lower().replace("-", " ").split())
    if fruit in ("lime", "lemon", "orange"):
        return c in CITRUS or bool(words & CITRUS)
    return c == fruit or fruit in words or fruit + "s" in words


def data_url(path):
    from PIL import Image
    im = Image.open(path).convert("RGB"); im.thumbnail((640, 640))
    b = io.BytesIO(); im.save(b, "JPEG", quality=85)
    return "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()


def run(d, out):
    import scan as S
    man = json.load(open(os.path.join(d, "manifest.json"), encoding="utf-8"))
    done = {r["file"]: r for r in (json.load(open(out, encoding="utf-8")) if os.path.exists(out) else [])}
    for i, m in enumerate(man):
        if m["file"] in done and done[m["file"]].get("grade") or (m["file"] in done and done[m["file"]].get("is_target") is False):
            continue
        r = None
        for wait in (0, 20, 45):
            time.sleep(wait)
            r = S.scan(data_url(os.path.join(d, m["file"])), "en-IN", "produce")
            if not r.get("busy"):
                break
        row = {**m, "grade": r.get("grade"), "item": r.get("item") or r.get("label"), "is_target": r.get("is_target"),
               "ripeness": r.get("ripeness"), "defects": r.get("defects"), "route": r.get("route"),
               "models": (r.get("verify") or {}).get("models") or ([r.get("source")] if r.get("source") else []),
               "agree": (r.get("verify") or {}).get("agree"), "error": r.get("error")}
        done[m["file"]] = row
        print(f"{i+1}/{len(man)} {m['file']}: {row['grade']} {row['item']} agree={row['agree']}", flush=True)
        json.dump(list(done.values()), open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        time.sleep(1.0)


def report(out, public=None):
    rows = json.load(open(out, encoding="utf-8"))
    gb = [r for r in rows if r["quality"] in ("good", "bad")]
    answered = [r for r in gb if r.get("grade")]
    sell = lambda g: g in ("A", "B")
    right_q = [r for r in answered if sell(r["grade"]) == (r["quality"] == "good")]
    bad_a = [r for r in answered if r["quality"] == "bad" and r["grade"] == "A"]
    bad_sell = [r for r in answered if r["quality"] == "bad" and sell(r["grade"])]
    good_down = [r for r in answered if r["quality"] == "good" and not sell(r["grade"])]
    fruit = [r for r in rows if r.get("grade") or r.get("is_target") is False]
    fruit_right = [r for r in fruit if fruit_ok(r["fruit"], r.get("item"))]
    mixed = [r for r in rows if r["quality"] == "mixed" and r.get("grade")]
    mixed_a = [r for r in mixed if r["grade"] == "A"]
    two = [r for r in answered if len(r.get("models") or []) == 2]
    # lots of 3: photos 0-2 of the same fruit and quality, middle grade
    lots = []
    for f in sorted({r["fruit"] for r in gb}):
        for q in ("good", "bad"):
            g = sorted([r["grade"] for r in answered if r["fruit"] == f and r["quality"] == q and r["file"].rsplit("_", 1)[1][0] in "012"], key=ORDER.index)
            if len(g) == 3:
                lot = g[1]
                lots.append({"fruit": f, "quality": q, "grades": g, "lot": lot, "right": sell(lot) == (q == "good")})
    per = {}
    for r in answered:
        p = per.setdefault(r["fruit"], {"n": 0, "right": 0, "grades": {"good": {}, "bad": {}}})
        p["n"] += 1; p["right"] += sell(r["grade"]) == (r["quality"] == "good")
        p["grades"][r["quality"]][r["grade"]] = p["grades"][r["quality"]].get(r["grade"], 0) + 1
    grid = {q: {g: sum(1 for r in answered if r["quality"] == q and r["grade"] == g) for g in ORDER} for q in ("good", "bad")}
    grid["mixed"] = {g: sum(1 for r in mixed if r["grade"] == g) for g in ORDER}
    pct = lambda a, b: round(100 * a / b) if b else None
    summary = {
        "n": len(rows), "n_good_bad": len(gb), "answered": len(answered),
        "quality_right": len(right_q), "quality_pct": pct(len(right_q), len(answered)),
        "bad_graded_a": len(bad_a), "bad_sellable": len(bad_sell), "n_bad": sum(1 for r in answered if r["quality"] == "bad"),
        "good_downgraded": len(good_down), "n_good": sum(1 for r in answered if r["quality"] == "good"),
        "fruit_right": len(fruit_right), "fruit_n": len(fruit), "fruit_pct": pct(len(fruit_right), len(fruit)),
        "mixed_n": len(mixed), "mixed_a": len(mixed_a), "two_models": len(two),
        "lots_n": len(lots), "lots_right": sum(l["right"] for l in lots),
    }
    print(json.dumps(summary, indent=1))
    print("grid (rows: label, cols: grade A B C R):", json.dumps(grid))
    for f, p in sorted(per.items()):
        print(f"  {f:12s} {p['right']}/{p['n']}  good {p['grades']['good']}  bad {p['grades']['bad']}")
    for r in rows:
        if r["quality"] in ("good", "bad") and r.get("grade") and sell(r["grade"]) != (r["quality"] == "good"):
            print("  miss:", r["file"], r["grade"], r.get("item"), r.get("defects"))
    if public:
        acc = json.load(open(public, encoding="utf-8"))
        acc["grade"] = {"source": SOURCE, "summary": summary, "grid": grid, "lots": lots,
                        "per_fruit": {f: {"n": p["n"], "right": p["right"]} for f, p in per.items()},
                        "items": [{k: r.get(k) for k in ("file", "fruit", "quality", "grade", "item", "agree", "source_path")} for r in rows],
                        "models": "Gemini 3.5 Flash-Lite first answer + Gemini 3.1 Flash-Lite review (Groq off for this test)",
                        "date": time.strftime("%Y-%m-%d")}
        json.dump(acc, open(public, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print("wrote", public)


if __name__ == "__main__":
    a = sys.argv[1:]
    if a and a[0] == "--report":
        report(a[1], a[a.index("--public") + 1] if "--public" in a else None)
    else:
        run(a[0], a[1])
