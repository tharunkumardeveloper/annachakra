"""
A small per-visitor rate limit for every endpoint, so one script can't burn the free AI quota.

Sliding one-minute window per client IP, kept in the function instance's memory. Serverless
instances don't share memory, so this is a speed bump, not a wall: it stops a loop hammering
one warm instance, which is what actually happens. A shared store (Upstash) would make it exact.
"""
import time

_hits = {}          # (bucket, ip) -> [timestamps]
_MAX_KEYS = 5000


def client_ip(handler):
    h = handler.headers
    fwd = (h.get("x-forwarded-for") or "").split(",")[0].strip()
    return fwd or h.get("x-real-ip") or (handler.client_address[0] if handler.client_address else "?")


def allow(handler, bucket, per_minute):
    now = time.time()
    if len(_hits) > _MAX_KEYS:                      # forget idle visitors
        for k in [k for k, v in _hits.items() if not v or now - v[-1] > 60]:
            _hits.pop(k, None)
    key = (bucket, client_ip(handler))
    recent = [t for t in _hits.get(key, []) if now - t < 60]
    if len(recent) >= per_minute:
        _hits[key] = recent
        return False
    recent.append(now)
    _hits[key] = recent
    return True


MESSAGE = "Too many requests from this device. Please wait a minute and try again."
