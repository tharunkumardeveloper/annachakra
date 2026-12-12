"""
Accuracy benchmark on real field photos (PlantDoc test set, Singh et al., CODS-COMAD 2020).
Runs BOTH vision models on every photo through the app's own scan code, then scores:
  - each model alone, and the app's combined answer
  - how often the models agree, and how accurate they are when they agree vs disagree
usage: python scripts/benchmark.py <plantdoc_dir_with_manifest.json> <out.json> [--gemini-only]
       python scripts/benchmark.py --report <out.json> [--public frontend/public/accuracy.json]
--public also writes the file the app's /accuracy page reads (summary, per crop, confusion, every answer).
--gemini-only fills in photos with just the second-opinion model (when the Groq daily quota is spent).
"""
import json, os, sys, time, io, base64
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
for line in open(os.path.join(ROOT, ".env"), encoding="utf-8"):
    if "=" in line and not line.startswith("#"):
        k, v = line.strip().split("=", 1); os.environ.setdefault(k, v)
sys.path.insert(0, os.path.join(ROOT, "api"))
import scan as S                                        # noqa: E402
from _lib.agri import canon_crop, canon_issue           # noqa: E402
from PIL import Image                                   # noqa: E402

TRUTH = {  # PlantDoc class → (crop, problem, also-accepted problems)
    "Tomato Early blight leaf": ("tomato", "early_blight", []), "Tomato Septoria leaf spot": ("tomato", "septoria", ["leaf_spot"]),
    "Tomato leaf bacterial spot": ("tomato", "bacterial_spot", ["leaf_spot"]), "Tomato leaf late blight": ("tomato", "late_blight", []),
    "Tomato leaf mosaic virus": ("tomato", "mosaic", []), "Tomato leaf yellow virus": ("tomato", "leaf_curl", []),
    "Tomato leaf": ("tomato", "healthy", []), "Tomato mold leaf": ("tomato", "leaf_mold", []),
    "Potato leaf early blight": ("potato", "early_blight", []), "Potato leaf late blight": ("potato", "late_blight", []),
    "Corn Gray leaf spot": ("maize", "gray_leaf_spot", ["leaf_spot"]), "Corn leaf blight": ("maize", "northern_leaf_blight", []),
    "Corn rust leaf": ("maize", "rust", []), "Bell_pepper leaf spot": ("chilli", "bacterial_spot", ["leaf_spot"]),
    "Bell_pepper leaf": ("chilli", "healthy", []), "Squash Powdery mildew leaf": ("cucurbit", "powdery_mildew", []),
    "grape leaf black rot": ("grape", "black_rot", []), "grape leaf": ("grape", "healthy", []),
    "Apple Scab Leaf": ("apple", "scab", []), "Apple rust leaf": ("apple", "rust", []), "Soyabean leaf": ("soybean", "healthy", []),
}


# Our own Indian-crop set (Wikimedia Commons photos) labels each photo "crop|problem"
ALTS = {"canker": ["bacterial_spot"], "anthracnose": ["fruit_rot"]}


def truth(label):
    if label in TRUTH:
        return TRUTH[label]
    crop, issue = label.split("|", 1)
    return crop, issue, ALTS.get(issue, [])


def data_url(path):
    im = Image.open(path).convert("RGB"); im.thumbnail((640, 640))
    b = io.BytesIO(); im.save(b, "JPEG", quality=82)
    return "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()


def call(fn, *a):
    for wait in (0, 10, 25, 60):
        time.sleep(wait)
        try:
            return fn(*a)
        except Exception as e:
            if "429" not in str(e) and "503" not in str(e):
                return None
    return None


def score(r, label):
    crop, issue, alts = truth(label)
    if not r or not (r.get("crop") or r.get("issue")):          # saved rows keep only these fields
        return {"crop": False, "dx": False, "health": False}
    c = canon_crop(r.get("crop"))
    i = "healthy" if r.get("issue_type") == "healthy" else canon_issue(r.get("issue"), r.get("crop"))
    return {"crop": c == crop, "dx": c == crop and (i == issue or i in alts), "health": (i == "healthy") == (issue == "healthy")}


def main(pd_dir, out, gemini_only=False):
    items = json.load(open(os.path.join(pd_dir, "manifest.json"), encoding="utf-8"))
    done = json.load(open(out, encoding="utf-8")) if os.path.exists(out) else []
    done = [d for d in done if d["gemini"] and (d["groq"] or gemini_only)]   # retry rows a rate limit spoiled
    seen = {d["file"] for d in done}
    prompt = S._prompt("crop", "English")
    for k, it in enumerate(items):
        if it["file"] in seen:
            continue
        url = data_url(os.path.join(pd_dir, it["file"]))
        g = None if gemini_only else call(S._groq_vision, url, prompt)
        time.sleep(0 if gemini_only else 14)            # Groq's free tier allows ~8k tokens a minute
        m = call(S._gemini_vision, url, prompt, S.REVIEW_MODEL); time.sleep(4)
        sg = S._shape("crop", g, "groq") if isinstance(g, dict) else None
        sm = S._shape("crop", m, "gemini") if isinstance(m, dict) else None
        app = S._settle("crop", S._combine("crop", sg, sm)) if (sg or sm) else None   # the answer the app shows
        row = {"file": it["file"], "label": it["label"],
               "groq": sg and {k2: sg.get(k2) for k2 in ("crop", "issue", "issue_type", "confidence")},
               "gemini": sm and {k2: sm.get(k2) for k2 in ("crop", "issue", "issue_type", "confidence")},
               "app": app and {k2: app.get(k2) for k2 in ("crop", "issue", "issue_type", "confidence", "verify", "unconfirmed", "single")}}
        done.append(row); json.dump(done, open(out, "w", encoding="utf-8"), indent=1)
        print(f"{k + 1}/{len(items)} {it['label'][:28]:28} groq={sg and sg.get('issue')!s:28.28} gemini={sm and sm.get('issue')!s:28.28}", flush=True)
    report(done)


def report(rows):
    """Each model is scored on the photos it answered; the app's combined answer and the agreement
    figures only on photos both models saw."""
    def acc(key, field, subset):
        v = [score(r[key], r["label"])[field] for r in subset]
        return round(sum(v) / max(1, len(v)) * 100, 1)
    gem = [r for r in rows if r["gemini"]]
    both = [r for r in rows if r["groq"] and r["gemini"]]
    agree = [r for r in both if ((r["app"] or {}).get("verify") or {}).get("agree")]
    dis = [r for r in both if r not in agree]
    rep = {
        "photos": len(rows), "classes": len({r["label"] for r in rows}),
        "gemini_all_photos": {"n": len(gem), "crop_%": acc("gemini", "crop", gem), "diagnosis_%": acc("gemini", "dx", gem),
                              "healthy_vs_sick_%": acc("gemini", "health", gem)},
        "two_models": {"n": len(both), "classes": len({r["label"] for r in both}),
                       "groq_diagnosis_%": acc("groq", "dx", both), "gemini_diagnosis_%": acc("gemini", "dx", both),
                       "app_diagnosis_%": acc("app", "dx", both), "app_crop_%": acc("app", "crop", both),
                       "agree_%": round(len(agree) / max(1, len(both)) * 100, 1),
                       "accuracy_when_agree_%": acc("app", "dx", agree),
                       "accuracy_when_disagree_%": acc("app", "dx", dis),
                       "disagree_one_model_right_%": round(sum(score(r["groq"], r["label"])["dx"] or score(r["gemini"], r["label"])["dx"] for r in dis) / max(1, len(dis)) * 100, 1)},
    }
    # What the farmer actually sees: a disease the AI could not point at is shown as "possibly healthy"
    shown = [r for r in rows if r.get("app")]
    def shown_sick(r):
        a = r["app"]
        return not (a.get("unconfirmed") or a.get("issue_type") == "healthy" or canon_issue(a.get("issue"), a.get("crop")) == "healthy")
    hs = [r for r in shown if truth(r["label"])[1] == "healthy"]
    sk = [r for r in shown if truth(r["label"])[1] != "healthy"]
    rep["app_shown"] = {"n": len(shown), "healthy_n": len(hs), "sick_n": len(sk),
                        "healthy_flagged_sick": sum(shown_sick(r) for r in hs),
                        "sick_shown_possibly_healthy": sum(bool(r["app"].get("unconfirmed")) for r in sk),
                        "sick_called_healthy": sum((r["app"].get("issue_type") == "healthy") for r in sk),
                        "diagnosis_%": acc("app", "dx", shown), "crop_%": acc("app", "crop", shown),
                        "single_model": sum(bool(r["app"].get("single")) for r in shown)}
    print(json.dumps(rep, indent=1))
    return rep


MANIFEST = []


def public(rows, rep, path, section=None):
    """Everything the /accuracy page shows, including every individual answer, so nobody has to trust a headline."""
    gem = [r for r in rows if r["gemini"]]
    crops = {}
    for r in gem:
        sc = score(r["gemini"], r["label"]); c = crops.setdefault(truth(r["label"])[0], {"n": 0, "crop_ok": 0, "dx": 0, "health": 0})
        c["n"] += 1; c["crop_ok"] += sc["crop"]; c["dx"] += sc["dx"]; c["health"] += sc["health"]
    conf = {"sick_as_sick": 0, "sick_as_healthy": 0, "healthy_as_healthy": 0, "healthy_as_sick": 0}
    for r in gem:
        truth_h = truth(r["label"])[1] == "healthy"
        said_h = r["gemini"].get("issue_type") == "healthy" or canon_issue(r["gemini"].get("issue"), r["gemini"].get("crop")) == "healthy"
        conf[("healthy" if truth_h else "sick") + "_as_" + ("healthy" if said_h else "sick")] += 1
    items = [{"truth": r["label"], "file": r["file"],
              "gemini": f'{(r["gemini"] or {}).get("crop", "")} · {(r["gemini"] or {}).get("issue", "")}'.strip(" ·") or None,
              "groq": f'{(r["groq"] or {}).get("crop", "")} · {(r["groq"] or {}).get("issue", "")}'.strip(" ·") or None,
              "agree": ((r["app"] or {}).get("verify") or {}).get("agree") if r["groq"] and r["gemini"] else None,
              "right": score(r["gemini"], r["label"])["dx"] if r["gemini"] else None} for r in rows]
    out = {**rep, "per_crop": [{"crop": k, **v} for k, v in sorted(crops.items(), key=lambda kv: -kv[1]["n"])],
           "healthy_confusion": conf, "items": items,
           "dataset": {"name": "PlantDoc test set", "cite": "Singh et al., CODS-COMAD 2020", "license": "CC BY 4.0",
                       "url": "https://github.com/pratikkayal/PlantDoc-Dataset"},
           "script": "https://github.com/tharunkumardeveloper/annachakra/blob/main/scripts/benchmark.py",
           "date": time.strftime("%Y-%m-%d")}
    if section:                                            # a second test set goes into the same file
        out["dataset"] = {"name": "AnnaChakra Indian-crop set", "cite": "photos from Wikimedia Commons, labelled by the photographers",
                          "license": "CC BY / CC BY-SA / public domain (each photo credited)", "url": ""}
        out["items"] = [{**it, "page": next((m.get("page") for m in MANIFEST if m["file"] == it["file"]), None)} for it in out["items"]]
        base = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
        base[section] = out
        out = base
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print("wrote", path)


if __name__ == "__main__":
    if sys.argv[1] == "--report":
        rows = json.load(open(sys.argv[2], encoding="utf-8"))
        rep = report(rows)
        if "--manifest" in sys.argv:
            MANIFEST.extend(json.load(open(sys.argv[sys.argv.index("--manifest") + 1], encoding="utf-8")))
        if "--public" in sys.argv:
            sec = sys.argv[sys.argv.index("--section") + 1] if "--section" in sys.argv else None
            public(rows, rep, sys.argv[sys.argv.index("--public") + 1], sec)
    else:
        main(sys.argv[1], sys.argv[2], "--gemini-only" in sys.argv)
