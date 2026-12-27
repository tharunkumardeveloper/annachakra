"""
Any number of Groq keys, tried before falling back to Gemini, picking the key that still has credit.

Keys: GROQ_API_KEY, then GROQ_API_KEY_2, _3, _4 … (any number, in numeric order), plus an optional
comma-separated GROQ_API_KEYS. Groq counts limits per organisation, so an extra key only adds
headroom if it comes from a different Groq account.

How a key is chosen (per warm serverless instance):
  • every successful reply carries Groq's rate-limit headers (requests left today, tokens left this
    minute); note() keeps them, so the next call goes to the key with the most credit left;
  • a key that is nearly out (fewer tokens left than a call needs, or no requests left) moves to the
    back until its reset time passes;
  • a key that gets HTTP 429 is rested for as long as Groq asks; 401/403 (bad or revoked) for an hour;
  • keys we know nothing about yet count as full, and are tried in random order, so the use is spread
    evenly instead of draining the first key first;
  • Groq counts every limit per model, so credit and rests are kept per key AND model.
Only if every key fails does the caller fall back to Gemini.
"""
import os, random, re, time

_rest = {}          # (key, model) -> unix time it may be used again; model None = the whole key
_credit = {}        # (key, model) -> {"req": int|None, "tok": int|None, "req_at": t, "tok_at": t}

NEED_TOKENS = 2500  # a scan or chat call uses roughly this many tokens


def keys():
    named = [("GROQ_API_KEY", 1)]
    for n in os.environ:
        m = re.fullmatch(r"GROQ_API_KEY_(\d+)", n)
        if m:
            named.append((n, int(m.group(1))))
    ks = [os.environ.get(n, "").strip() for n, _ in sorted(named, key=lambda x: x[1])]
    ks += [k.strip() for k in os.environ.get("GROQ_API_KEYS", "").split(",")]
    out = []
    for k in ks:
        if k and k not in out:
            out.append(k)
    return out


def _secs(v):
    """'17m16.8s' / '105ms' / '2h3m' / '7.66s' / '12' -> seconds, or 0."""
    if not v:
        return 0.0
    v = str(v).strip()
    if re.fullmatch(r"[\d.]+", v):
        return float(v)
    return sum(float(n) * {"h": 3600, "m": 60, "s": 1, "ms": 0.001}[u]
               for n, u in re.findall(r"([\d.]+)(ms|h|m|s)", v))


def _int(v):
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return None


def note(key, headers, model=None):
    """Remember how much credit a key has left, from the x-ratelimit-* headers of any Groq reply."""
    if not key or headers is None:
        return
    try:
        get = headers.get
        now = time.time()
        req, tok = _int(get("x-ratelimit-remaining-requests")), _int(get("x-ratelimit-remaining-tokens"))
        if req is None and tok is None:
            return
        _credit[key, model] = {"req": req, "tok": tok,
                        "req_at": now + _secs(get("x-ratelimit-reset-requests")),
                        "tok_at": now + _secs(get("x-ratelimit-reset-tokens"))}
    except Exception:
        pass


def _has_credit(key, now, model=None):
    c = _credit.get((key, model))
    if not c:
        return True                                     # unknown: try it
    if c["req"] is not None and c["req"] < 1 and c["req_at"] > now:
        return False
    if c["tok"] is not None and c["tok"] < NEED_TOKENS and c["tok_at"] > now:
        return False
    return True


def _left(key, now, model=None):
    """Requests left today (bigger is better); unknown or already reset counts as full."""
    c = _credit.get((key, model))
    if not c or c["req"] is None or c["req_at"] <= now:
        return float("inf")
    return c["req"]


def usable(model=None):
    """Keys in the order to try them: keys with credit first (most requests left first), then
    nearly-empty ones, then, only if nothing else is left, the first rested key as a last try."""
    now = time.time()
    ks = keys()
    if not ks:
        return []
    until = lambda k: max(_rest.get((k, model), 0), _rest.get((k, None), 0))
    fresh = [k for k in ks if until(k) <= now]
    if not fresh:
        return [min(ks, key=until)]                     # the one that is free again soonest
    order = {k: random.random() for k in ks}
    good = sorted((k for k in fresh if _has_credit(k, now, model)), key=lambda k: (-_left(k, now, model), order[k]))
    low = [k for k in fresh if not _has_credit(k, now, model)]
    return good + low


def rest(key, err, model=None):
    """Remember a rate-limited or rejected key. err: urllib HTTPError."""
    code = getattr(err, "code", 0)
    wait = 0
    try:
        h = err.headers if getattr(err, "headers", None) else None
        note(key, h, model)
        ra = h.get("retry-after") if h else None
        wait = _secs(ra) if ra else 0
    except Exception:
        wait = 0
    if not wait and code == 429:
        try:
            body = err.read().decode("utf-8", "ignore")
            m = re.search(r"try again in ((?:[\d.]+(?:ms|h|m|s))+)", body)
            wait = _secs(m.group(1)) if m else 60
        except Exception:
            wait = 60
    if code in (401, 403):
        wait = 3600                     # bad or revoked key: skip it for an hour
    if code >= 500 and not wait:
        wait = 20                       # Groq hiccup on this key: skip it briefly
    if wait:
        _rest[key, None if code in (401, 403) else model] = time.time() + min(wait, 6 * 3600)


def label(key):
    ks = keys()
    return "groq" if not ks or key == ks[0] else f"groq{ks.index(key) + 1}"
