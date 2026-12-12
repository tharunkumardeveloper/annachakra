"""
Several Groq keys, tried in order before falling back to Gemini.

GROQ_API_KEY, GROQ_API_KEY_2, GROQ_API_KEY_3 (or a comma-separated GROQ_API_KEYS).
Groq counts limits per organisation, so a second key only adds headroom if it comes from a
different Groq account. A key that hits a rate limit is rested for as long as Groq asks
(per warm serverless instance), so later requests go straight to the next key.
"""
import os, re, time

_rest = {}          # key -> unix time it may be used again


def keys():
    ks = [os.environ.get(n, "").strip() for n in ("GROQ_API_KEY", "GROQ_API_KEY_2", "GROQ_API_KEY_3")]
    ks += [k.strip() for k in os.environ.get("GROQ_API_KEYS", "").split(",")]
    out = []
    for k in ks:
        if k and k not in out:
            out.append(k)
    return out


def usable():
    now = time.time()
    ks = keys()
    fresh = [k for k in ks if _rest.get(k, 0) <= now]
    return fresh or ks[:1] if ks else []


def rest(key, err):
    """Remember a rate-limited or rejected key. err: urllib HTTPError."""
    code = getattr(err, "code", 0)
    wait = 0
    try:
        ra = err.headers.get("retry-after") if getattr(err, "headers", None) else None
        wait = float(ra) if ra else 0
    except (TypeError, ValueError):
        wait = 0
    if not wait and code == 429:
        try:
            body = err.read().decode("utf-8", "ignore")
            m = re.search(r"try again in (?:(\d+)m)?([\d.]+)s", body)
            wait = (int(m.group(1) or 0) * 60 + float(m.group(2))) if m else 60
        except Exception:
            wait = 60
    if code in (401, 403):
        wait = 3600                     # bad or revoked key: skip it for an hour
    if wait:
        _rest[key] = time.time() + min(wait, 6 * 3600)


def label(key):
    ks = keys()
    return "groq" if not ks or key == ks[0] else f"groq{ks.index(key) + 1}"
