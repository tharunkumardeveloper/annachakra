"""
POST /api/scan   body: {"image": "<dataURL>", "lang": "ta-IN", "mode": "crop" | "produce" | "food"}

One camera, three lenses — each lens is a different vision prompt over the same photo:

  crop     Crop Doctor      leaf / plant  -> crop, problem (disease, pest, deficiency), severity
  produce  Harvest Grade    harvested produce -> grade, ripeness, shelf life, best route to market
  food     Food Saver       leftovers / spoiling food -> safe or not, days left, eat / donate / compost

Vision cascade (never a dead end):
  1. Groq vision   (fast, ~1 s)
  2. Gemini vision (second opinion when Groq is busy)
  3. Local ONNX    (our own EfficientNetV2-S, runs on the server CPU with no AI service)
                   — only meaningful for the food lens: it still tells compostable from not.

The response always carries a `status` {type, emoji} the UI colours itself by:
  good · watch · act · danger · none (not a plant / produce / food photo)
"""
from http.server import BaseHTTPRequestHandler
import json, os, io, sys, time, base64, urllib.request, urllib.error

_DIR   = os.path.dirname(__file__)
_META  = os.path.join(_DIR, "_model", "model_meta.json")
_MODEL = os.path.join(_DIR, "_model", "waste_classifier.onnx")

with open(_META, encoding="utf-8") as f:
    META = json.load(f)

S       = int(META["img_size"])
CLASSES = META["classes"]
_ONNX   = None

GROQ_KEY     = os.environ.get("GROQ_API_KEY", "").strip()
GROQ_URL     = "https://api.groq.com/openai/v1/chat/completions"
VISION_MODEL = os.environ.get("GROQ_VISION_MODEL", "qwen/qwen3.8-27b")
GEMINI_KEY   = os.environ.get("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
UA           = "AnnaChakra/1.0"

MODES = ("crop", "produce", "food")

LANG_NAMES = {
    "en-IN": "English", "hi-IN": "Hindi", "ta-IN": "Tamil", "te-IN": "Telugu",
    "kn-IN": "Kannada", "ml-IN": "Malayalam", "mr-IN": "Marathi", "gu-IN": "Gujarati",
    "bn-IN": "Bengali", "pa-IN": "Punjabi", "od-IN": "Odia",
}

# What each lens expects to see. Anything else is politely turned away.
EXPECTED = {"crop": "plant", "produce": "produce", "food": "food"}
SUBJECTS = {"plant", "produce", "food", "object", "person", "animal", "document", "scene", "unclear"}
NOT_EMOJI = {"object": "🤔", "person": "🙂", "animal": "🐾", "document": "🖼️",
             "scene": "🏞️", "unclear": "🔍", "plant": "🌿", "produce": "🧺", "food": "🍲"}

STATUS_EMOJI = {"good": "✅", "watch": "👀", "act": "⚠️", "danger": "🛑", "none": "🤔"}

COMMON_TAIL = (
    "confidence: 0 to 1, how sure you are of the main answer.\n"
    "announce: ONE short, warm spoken sentence in {lang} only (no English words unless the language "
    "is English) that says the key finding, like a helpful neighbour. If the photo is not what this lens "
    "needs, kindly say what you see and what to photograph instead.\n"
    "Reply ONLY with the JSON object."
)

PROMPTS = {
    "crop": (
        "You are an experienced Indian agronomist (KVK plant-protection expert). Look at the photo of a "
        "crop plant, leaf, stem, fruit on the plant or field.\n\n"
        "Reply ONLY with JSON:\n"
        '{"subject":"plant","crop":"tomato","plant_part":"leaf","issue_type":"disease",'
        '"issue":"Early blight","cause":"Alternaria solani (fungus)","severity":"moderate",'
        '"affected_pct":25,"spreads":true,"signs":["brown spots with rings","yellowing around spots"],'
        '"confidence":0.85,"alternatives":[{"issue":"Septoria leaf spot","confidence":0.1}],"announce":"..."}\n\n'
        "subject: plant if a crop or plant is visible; otherwise produce (harvested fruit/veg), food, "
        "object, person, animal, document (screenshot/text), scene, or unclear (dark/blurry).\n"
        "issue_type: one of disease, pest, nutrient, water_stress, weed, healthy.\n"
        "issue: the specific named problem (e.g. Leaf curl virus, Fall armyworm, Nitrogen deficiency), "
        "or 'Healthy' if none.\n"
        "cause: the pathogen, insect or reason in a few words.\n"
        "severity: none, mild, moderate or severe.\n"
        "affected_pct: estimated percent of the visible plant tissue affected (0-100).\n"
        "spreads: true if it can spread to nearby plants.\n"
        "signs: up to 3 short visible symptoms you used to decide.\n"
        "alternatives: up to 2 other plausible problems; [] if certain.\n"
    ),
    "produce": (
        "You are a produce quality inspector at an Indian APMC mandi (AGMARK-style grading). Look at the "
        "photo of harvested fruits, vegetables or grains.\n\n"
        "Reply ONLY with JSON:\n"
        '{"subject":"produce","item":"tomato","variety":"hybrid round","grade":"B","ripeness":"ripe",'
        '"uniformity":"medium","defects":["small cracks","few soft spots"],"shelf_life_ambient_days":3,'
        '"shelf_life_cool_days":8,"route":"sell_now","confidence":0.8,'
        '"alternatives":[{"item":"cherry tomato","confidence":0.1}],"announce":"..."}\n\n'
        "subject: produce if harvested fruit, vegetable, grain or pulses are visible; otherwise plant "
        "(still growing), food (cooked), object, person, animal, document, scene, or unclear.\n"
        "grade: A (premium: uniform, no defects), B (good: minor defects), C (fair: visible defects, sell "
        "fast or process) or R (reject for fresh market).\n"
        "ripeness: unripe, turning, ripe, overripe or spoiling.\n"
        "uniformity: high, medium or low (size and colour).\n"
        "defects: up to 3 short visible defects; [] if none.\n"
        "shelf_life_ambient_days / shelf_life_cool_days: realistic days left at Indian room temperature "
        "and in cool storage (8-12 C) before it becomes unsellable.\n"
        "route: the best next move — sell_now (fresh market today), store_cool (hold for a better price), "
        "process (pickle, puree, dry, juice), donate (edible but unsellable) or compost (not edible).\n"
    ),
    "food": (
        "You are a food-safety and zero-waste kitchen expert for Indian homes, hostels, canteens and "
        "street vendors. Look at the photo of food: leftovers, cooked dishes, bread, dairy, or fruits and "
        "vegetables at home.\n\n"
        "Reply ONLY with JSON:\n"
        '{"subject":"food","item":"cooked rice","kind":"cooked","condition":"use_soon",'
        '"safe_to_eat":"yes","days_left":1,"spoilage_signs":[],"route":"repurpose",'
        '"confidence":0.8,"alternatives":[{"item":"lemon rice","confidence":0.1}],"announce":"..."}\n\n'
        "subject: food if food is visible; otherwise produce (fresh harvest in bulk), plant, object, "
        "person, animal, document, scene, or unclear. Food scraps and peels count as food.\n"
        "kind: cooked, raw_produce, bread_bakery, dairy, meat_fish_egg, packaged, scraps.\n"
        "condition: fresh, use_soon, stale or spoiled.\n"
        "safe_to_eat: yes, check (smell/taste test advised) or no. Be conservative with rice, dairy, meat "
        "and anything with mould: when in doubt say check or no.\n"
        "days_left: days it stays safe in a fridge (0 if not safe).\n"
        "spoilage_signs: visible signs like mould, slime, discolouration; [] if none.\n"
        "route: eat (eat it today), repurpose (turn into a new dish), donate (enough, safe and fresh to "
        "share), compost (not safe for people, fine for compost) or discard (mouldy meat/dairy, oily — "
        "not even compost).\n"
    ),
}


def _prompt(mode: str, lang_name: str) -> str:
    return PROMPTS[mode] + COMMON_TAIL.format(lang=lang_name)


def _txt(v, default=""):
    s = str(v).strip() if v is not None else ""
    return default if s.lower() in ("", "none", "null", "undefined", "n/a") else s


def _num(v, default, lo=0.0, hi=1.0):
    try:
        return max(lo, min(hi, float(v)))
    except (TypeError, ValueError):
        return default


def _list(v, n=3):
    return [_txt(x) for x in (v or []) if _txt(x)][:n] if isinstance(v, list) else []


# ── Status: one colour language for all three lenses ────────────────────────
def _status_crop(issue_type, severity):
    if issue_type == "healthy" or severity == "none":
        return "good"
    return {"mild": "watch", "moderate": "act", "severe": "danger"}.get(severity, "act")


def _status_produce(grade, route):
    if route == "compost" or grade == "R":
        return "danger"
    return {"A": "good", "B": "watch", "C": "act"}.get(grade, "watch")


def _status_food(safe, condition, route):
    if safe == "no" or route in ("discard", "compost"):
        return "danger"
    if safe == "check" or condition in ("stale",):
        return "act"
    if condition == "use_soon" or route in ("repurpose", "eat"):
        return "watch"
    return "good"


def _status(t):
    return {"type": t, "emoji": STATUS_EMOJI[t]}


# ── Vision providers ────────────────────────────────────────────────────────
def _groq_vision(data_url, prompt):
    body = json.dumps({
        "model": VISION_MODEL, "max_tokens": 600, "temperature": 0,
        "response_format": {"type": "json_object"},
        "messages": [{"role": "user", "content": [
            {"type": "image_url", "image_url": {"url": data_url}},
            {"type": "text", "text": prompt},
        ]}],
    }, ensure_ascii=False).encode()
    req = urllib.request.Request(GROQ_URL, data=body, headers={
        "Authorization": f"Bearer {GROQ_KEY}", "Content-Type": "application/json", "User-Agent": UA})
    with urllib.request.urlopen(req, timeout=20) as r:
        out = json.loads(r.read())
    return json.loads(out["choices"][0]["message"]["content"].strip())


def _gemini_vision(data_url, prompt):
    head, b64 = data_url.split(",", 1) if "," in data_url else ("data:image/jpeg;base64", data_url)
    mime = head.split(":")[1].split(";")[0] if ":" in head else "image/jpeg"
    body = json.dumps({
        "contents": [{"role": "user", "parts": [
            {"inline_data": {"mime_type": mime, "data": b64}}, {"text": prompt}]}],
        "generationConfig": {"maxOutputTokens": 600, "temperature": 0,
                             "responseMimeType": "application/json"},
    }).encode()
    req = urllib.request.Request(
        f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent?key={GEMINI_KEY}",
        data=body, headers={"Content-Type": "application/json", "User-Agent": UA})
    with urllib.request.urlopen(req, timeout=20) as r:
        out = json.loads(r.read())
    text = out["candidates"][0]["content"]["parts"][0]["text"].strip().strip("`")
    return json.loads(text[4:] if text.startswith("json") else text)


def _vision(data_url, prompt):
    """Groq (one retry on 429/5xx) → Gemini. Returns (dict, source) or (None, None)."""
    if GROQ_KEY:
        for attempt in range(2):
            try:
                return _groq_vision(data_url, prompt), "groq"
            except urllib.error.HTTPError as e:
                print(f"[scan] groq HTTP {e.code}", file=sys.stderr)
                if e.code not in (429, 500, 502, 503, 504) or attempt:
                    break
                time.sleep(0.6)
            except Exception as e:
                print(f"[scan] groq failed: {type(e).__name__}: {e}", file=sys.stderr)
                if attempt:
                    break
    if GEMINI_KEY:
        for attempt in range(2):
            try:
                return _gemini_vision(data_url, prompt), "gemini"
            except Exception as e:
                print(f"[scan] gemini failed: {type(e).__name__}: {e}", file=sys.stderr)
                if attempt or getattr(e, "code", 503) not in (429, 500, 502, 503, 504):
                    break
                time.sleep(0.8)
    return None, None


def _onnx():
    global _ONNX
    if _ONNX is None:
        import numpy as np
        import onnxruntime as ort
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 1
        opts.enable_cpu_mem_arena = False
        sess = ort.InferenceSession(_MODEL, sess_options=opts, providers=["CPUExecutionProvider"])
        _ONNX = (sess, sess.get_inputs()[0].name,
                 np.array(META["mean"], dtype=np.float32), np.array(META["std"], dtype=np.float32))
    return _ONNX


def _run_onnx(raw_b64):
    """Our own model: top class + probability, or None. Never raises."""
    try:
        import numpy as np
        from PIL import Image
        sess, in_name, mean, std = _onnx()
        with Image.open(io.BytesIO(base64.b64decode(raw_b64))) as im:
            img = im.convert("RGB").resize((S, S), Image.BILINEAR)
        x = (np.asarray(img, dtype=np.float32) / 255.0 - mean) / std
        x = np.ascontiguousarray(np.transpose(x, (2, 0, 1))[None, :], dtype=np.float32)
        logits = sess.run(None, {in_name: x})[0][0]
        e = np.exp(logits - logits.max()); p = e / e.sum()
        i = int(p.argmax())
        return CLASSES[i], float(p[i])
    except Exception as e:
        print(f"[scan] onnx failed: {e}", file=sys.stderr)
        return None


# ── Normalise the model's JSON into one stable shape per lens ───────────────
def _not_target(mode, subject, v, conf, source):
    return {
        "mode": mode, "is_target": False, "subject": subject,
        "label": _txt(v.get("item") or v.get("crop"), subject), "confidence": round(conf, 3),
        "status": {"type": "none", "emoji": NOT_EMOJI.get(subject, "🤔")},
        "announce": _txt(v.get("announce")), "source": source, "alternatives": [],
    }


def _shape(mode, v, source):
    subject = _txt(v.get("subject"), EXPECTED[mode]).lower()
    subject = subject if subject in SUBJECTS else "unclear"
    conf    = _num(v.get("confidence"), 0.75)
    # Produce photographed in the food lens (or vice versa) is still food — be lenient.
    ok = subject == EXPECTED[mode] or (mode == "food" and subject == "produce") \
        or (mode == "produce" and subject == "food" and _txt(v.get("item")))
    if not ok:
        return _not_target(mode, subject, v, conf, source)

    base = {"mode": mode, "is_target": True, "subject": subject, "confidence": round(conf, 3),
            "announce": _txt(v.get("announce")), "source": source}

    if mode == "crop":
        itype = _txt(v.get("issue_type"), "disease").lower()
        sev   = _txt(v.get("severity"), "moderate").lower()
        if sev not in ("none", "mild", "moderate", "severe"):
            sev = "moderate"
        if itype == "healthy":
            sev = "none"
        crop  = _txt(v.get("crop"), "plant")
        issue = _txt(v.get("issue"), "Healthy" if itype == "healthy" else "Unknown problem")
        alts  = [{"label": _txt(a.get("issue")), "confidence": _num(a.get("confidence"), 0.1)}
                 for a in (v.get("alternatives") or []) if isinstance(a, dict) and _txt(a.get("issue"))][:2]
        return {**base, "label": f"{crop} · {issue}", "crop": crop, "issue": issue,
                "issue_type": itype, "cause": _txt(v.get("cause")), "severity": sev,
                "plant_part": _txt(v.get("plant_part"), "leaf"),
                "affected_pct": int(_num(v.get("affected_pct"), 0, 0, 100)),
                "spreads": bool(v.get("spreads")), "signs": _list(v.get("signs")),
                "status": _status(_status_crop(itype, sev)), "alternatives": alts}

    if mode == "produce":
        grade = _txt(v.get("grade"), "B").upper()[:1]
        grade = grade if grade in ("A", "B", "C", "R") else "B"
        route = _txt(v.get("route"), "sell_now").lower()
        if route not in ("sell_now", "store_cool", "process", "donate", "compost"):
            route = "sell_now"
        item  = _txt(v.get("item"), "produce")
        alts  = [{"label": _txt(a.get("item")), "confidence": _num(a.get("confidence"), 0.1)}
                 for a in (v.get("alternatives") or []) if isinstance(a, dict) and _txt(a.get("item"))][:2]
        return {**base, "label": item, "item": item, "variety": _txt(v.get("variety")),
                "grade": grade, "ripeness": _txt(v.get("ripeness"), "ripe").lower(),
                "uniformity": _txt(v.get("uniformity"), "medium").lower(),
                "defects": _list(v.get("defects")),
                "shelf_ambient": int(_num(v.get("shelf_life_ambient_days"), 3, 0, 365)),
                "shelf_cool": int(_num(v.get("shelf_life_cool_days"), 7, 0, 365)),
                "route": route, "status": _status(_status_produce(grade, route)), "alternatives": alts}

    # food
    safe  = _txt(v.get("safe_to_eat"), "check").lower()
    safe  = {"true": "yes", "false": "no"}.get(safe, safe)
    safe  = safe if safe in ("yes", "check", "no") else "check"
    cond  = _txt(v.get("condition"), "use_soon").lower()
    route = _txt(v.get("route"), "eat").lower()
    if route not in ("eat", "repurpose", "donate", "compost", "discard"):
        route = "eat"
    if safe == "no" and route in ("eat", "repurpose", "donate"):
        route = "compost"                      # never suggest eating something unsafe
    item  = _txt(v.get("item"), "food")
    alts  = [{"label": _txt(a.get("item")), "confidence": _num(a.get("confidence"), 0.1)}
             for a in (v.get("alternatives") or []) if isinstance(a, dict) and _txt(a.get("item"))][:2]
    return {**base, "label": item, "item": item, "kind": _txt(v.get("kind"), "cooked").lower(),
            "condition": cond, "safe": safe, "days_left": int(_num(v.get("days_left"), 1, 0, 60)),
            "spoilage_signs": _list(v.get("spoilage_signs")), "route": route,
            "status": _status(_status_food(safe, cond, route)), "alternatives": alts}


def _offline(mode, raw_b64):
    """No AI service answered. Food lens: our own model still sorts compostable vs not."""
    if mode == "food":
        r = _run_onnx(raw_b64)
        if r:
            cls, p = r
            organic = cls in ("biological", "vegetation")
            return {"mode": "food", "is_target": True, "subject": "food", "offline": True,
                    "label": "food scraps" if organic else cls, "item": "food scraps" if organic else cls,
                    "kind": "scraps", "condition": "unknown", "safe": "check", "days_left": 0,
                    "spoilage_signs": [], "route": "compost" if organic else "discard",
                    "confidence": round(p, 3), "status": _status("act"), "alternatives": [],
                    "announce": "", "source": "onnx"}
    return None


def scan(data_url, lang="en-IN", mode="crop"):
    mode = mode if mode in MODES else "crop"
    raw_b64 = data_url.split(",", 1)[1] if "," in data_url else data_url
    v, source = _vision(data_url, _prompt(mode, LANG_NAMES.get(lang, "English")))
    if isinstance(v, dict):
        try:
            return _shape(mode, v, source)
        except Exception as e:
            print(f"[scan] bad vision reply: {e}", file=sys.stderr)
    off = _offline(mode, raw_b64)
    if off:
        return off
    return {"error": "The AI eye is busy right now. Please try again in a few seconds."}


class handler(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self.send_response(204); self.end_headers()

    def do_POST(self):
        try:
            n = int(self.headers.get("content-length", 0))
            d = json.loads(self.rfile.read(n) or b"{}")
            img = d.get("image")
            if not isinstance(img, str) or len(img) < 100:
                return self._send(400, {"error": "No image provided."})
            out = scan(img, str(d.get("lang") or "en-IN"), str(d.get("mode") or "crop"))
            self._send(503 if "error" in out else 200, out)
        except Exception as e:
            print(f"[scan] {type(e).__name__}: {e}", file=sys.stderr)
            self._send(500, {"error": "Scan failed."})

    def log_message(self, *_):
        pass
