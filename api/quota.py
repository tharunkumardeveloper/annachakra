"""
GET /api/quota — real limits and key health for every AI service the app uses.

  Groq    → opening Settings only checks that each key is accepted, which is free. "Check again" also reads
            the exact requests left today from the headers of a 1-token request: that costs one of the
            100 daily photo requests per key, so it only happens when somebody asks for it.
  Gemini  → key check via the free model-info call. Google's API does not report
            remaining quota, so we say so and link the usage page.
  Sarvam  → tests each key with a 2-character request (costs ~nothing). Sarvam has
            no balance API, so remaining credits are on dashboard.sarvam.ai.

Results are cached for 15 minutes so opening Settings repeatedly doesn't spend anything.
"""
from http.server import BaseHTTPRequestHandler
import json, os, re, sys, time, urllib.request, urllib.error

GROQ_KEY      = os.environ.get("GROQ_API_KEY", "").strip()
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _lib import limit   # noqa: E402
from _lib import groqkeys   # noqa: E402
GROQ_MODEL    = os.environ.get("GROQ_MODEL", "qwen/qwen3.8-27b")
GROQ_VISION   = os.environ.get("GROQ_VISION_MODEL", GROQ_MODEL)
GEMINI_KEY    = os.environ.get("GEMINI_API_KEY", "").strip()
GEMINI_MODEL  = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
SARVAM_KEY    = os.environ.get("SARVAM_API_KEY", "").strip()
SARVAM_KEY_FB = os.environ.get("SARVAM_API_KEY_FALLBACK", "").strip()
SARVAM_KEY_3  = os.environ.get("SARVAM_API_KEY_FALLBACK_2", "").strip()
SARVAM_MODEL  = "bulbul:v4-flash"
UA = "Mozilla/5.0 (compatible; AnnaChakra/1.0)"

_cache = {"at": 0.0, "counted": 0.0, "data": None}


def _secs(v):
    """'17m16.8s' / '105ms' / '2h3m' / '7.66s' → seconds (float) or None."""
    if not v:
        return None
    v = str(v).strip()
    if re.fullmatch(r"[\d.]+", v):
        return float(v)
    total, found = 0.0, False
    for num, unit in re.findall(r"([\d.]+)(ms|h|m|s)", v):
        found = True
        total += float(num) * {"h": 3600, "m": 60, "s": 1, "ms": 0.001}[unit]
    return round(total, 1) if found else None


def _int(v):
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return None


def _groq_model(model, key=None):
    body = json.dumps({"model": model, "max_tokens": 1,
                       "messages": [{"role": "user", "content": "hi"}]}).encode()
    req = urllib.request.Request(
        "https://api.groq.com/openai/v1/chat/completions", data=body,
        headers={"Authorization": f"Bearer {key or GROQ_KEY}", "Content-Type": "application/json", "User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=12) as r:
            h, status, err = r.headers, "active", None
            groqkeys.note(key or GROQ_KEY, h)
    except urllib.error.HTTPError as e:
        h = e.headers
        status = "limited" if e.code == 429 else "inactive"
        err = "Rate limit reached — wait for the reset" if e.code == 429 else (
              "Invalid API key" if e.code in (401, 403) else f"HTTP {e.code}")
    return {
        "model": model, "status": status, "error": err,
        "requests": {"limit": _int(h.get("x-ratelimit-limit-requests")),
                     "remaining": _int(h.get("x-ratelimit-remaining-requests")),
                     "reset_s": _secs(h.get("x-ratelimit-reset-requests")), "per": "day"},
        "tokens":   {"limit": _int(h.get("x-ratelimit-limit-tokens")),
                     "remaining": _int(h.get("x-ratelimit-remaining-tokens")),
                     "reset_s": _secs(h.get("x-ratelimit-reset-tokens")), "per": "minute"},
        "retry_after_s": _secs(h.get("retry-after")),
    }


def _groq_free(model, key):
    """Is the key accepted? The model list costs no request, but does not say how many are left."""
    req = urllib.request.Request("https://api.groq.com/openai/v1/models", headers={"Authorization": f"Bearer {key}", "User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=8):
            status, err = "active", None
    except urllib.error.HTTPError as e:
        status, err = ("inactive", "Invalid API key") if e.code in (401, 403) else ("unknown", f"HTTP {e.code}")
    none = {"limit": None, "remaining": None, "reset_s": None}
    return {"model": model, "status": status, "error": err, "requests": {**none, "per": "day"}, "tokens": {**none, "per": "minute"}, "retry_after_s": None}


def check_groq(count=False):
    ks = groqkeys.keys()
    if not ks:
        return {"status": "missing", "error": "No GROQ_API_KEY set"}
    def one(i, k):
        models = [_groq_model(GROQ_VISION, k) if count else _groq_free(GROQ_VISION, k)]
        st = "inactive" if any(m["status"] == "inactive" for m in models) else \
             "limited" if any(m["status"] == "limited" for m in models) else models[0]["status"]
        return {"label": "Primary" if i == 0 else f"Fallback {i}", "status": st, "models": models}
    try:
        from concurrent.futures import ThreadPoolExecutor   # all keys at once, so Settings stays quick
        with ThreadPoolExecutor(max_workers=min(8, len(ks))) as ex:
            per_key = list(ex.map(lambda ik: one(*ik), enumerate(ks)))
    except Exception as e:
        return {"status": "unknown", "error": f"Could not reach Groq ({type(e).__name__})"}
    # the app is fine while any key works; show the models of the key it will actually use
    use = next((k for k in per_key if k["status"] == "active"), per_key[0])
    worst = "active" if any(k["status"] == "active" for k in per_key) else use["status"]
    return {"status": worst, "plan": "Free tier", "models": use["models"],
            "keys": [{"label": k["label"], "status": k["status"]} for k in per_key]}


def check_gemini():
    if not GEMINI_KEY:
        return {"status": "missing", "error": "No GEMINI_API_KEY set"}
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA, "x-goog-api-key": GEMINI_KEY}), timeout=10):
            status, err = "active", None
    except urllib.error.HTTPError as e:
        status = "limited" if e.code == 429 else "inactive"
        err = {400: "Invalid API key", 403: "Key not allowed", 404: f"Model {GEMINI_MODEL} not found",
               429: "Quota exhausted for now"}.get(e.code, f"HTTP {e.code}")
    except Exception as e:
        status, err = "unknown", f"Could not reach Google ({type(e).__name__})"
    return {"status": status, "error": err, "model": GEMINI_MODEL, "plan": "Free tier",
            "remaining": None, "usage_url": "https://aistudio.google.com/usage"}


def _sarvam_key(key, label):
    body = json.dumps({"text": "Hi", "language_code": "en-IN", "model": SARVAM_MODEL,
                       "speaker": "roopa_en_conversational"}).encode()
    req = urllib.request.Request("https://api.sarvam.ai/text-to-speech", data=body,
                                 headers={"api-subscription-key": key, "Content-Type": "application/json",
                                          "User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=12) as r:
            ok = bool(json.loads(r.read()).get("audios"))
            return {"label": label, "status": "active" if ok else "unknown", "error": None if ok else "No audio returned"}
    except urllib.error.HTTPError as e:
        msg = {401: "Invalid key", 403: "Invalid key", 402: "No credits left", 429: "Rate limited"}.get(e.code, f"HTTP {e.code}")
        status = "limited" if e.code == 429 else "inactive"
        return {"label": label, "status": status, "error": msg}
    except Exception as e:
        return {"label": label, "status": "unknown", "error": f"Could not reach Sarvam ({type(e).__name__})"}


def check_sarvam():
    keys = [(k, l) for k, l in ((SARVAM_KEY, "Primary"), (SARVAM_KEY_FB, "Fallback"), (SARVAM_KEY_3, "Fallback 2")) if k]
    if not keys:
        return {"status": "missing", "error": "No SARVAM_API_KEY set"}
    results = [_sarvam_key(k, l) for k, l in keys]
    active = sum(r["status"] == "active" for r in results)
    return {"status": "active" if active else ("limited" if any(r["status"] == "limited" for r in results) else "inactive"),
            "plan": "Pay-as-you-go", "model": SARVAM_MODEL, "keys": results,
            "remaining": None, "usage_url": "https://dashboard.sarvam.ai"}


class handler(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        # The limit protects the providers, so it only stops a NEW check: a cached answer costs nothing
        # and is always served (Settings must never show an error because someone opened it twice)
        allowed = limit.allow(self, "quota", 20)
        if not allowed and not _cache["data"]:
            return self._send(429, {"error": limit.MESSAGE})
        try:
            fresh = "fresh=1" in (self.path or "") and time.time() - _cache["counted"] > 120   # no hammering the providers
            if allowed and (fresh or not _cache["data"] or time.time() - _cache["at"] > 900):
                _cache["data"] = {"groq": check_groq(count=fresh), "gemini": check_gemini(), "sarvam": check_sarvam(),
                                  "checked_at": int(time.time())}
                _cache["at"] = time.time()
                if fresh:
                    _cache["counted"] = time.time()
            self._send(200, _cache["data"])
        except Exception as e:
            self._send(500, {"error": f"Quota check failed: {type(e).__name__}"})

    def log_message(self, *_):
        pass
