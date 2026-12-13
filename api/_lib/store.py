"""
Shared storage on Upstash Redis (REST), for what one phone cannot know alone:
disease sightings near a farm, and push subscriptions for alerts when the app is closed.

Reads the env vars the Vercel Upstash integration sets (KV_REST_API_URL / KV_REST_API_TOKEN), or the
plain Upstash names. Without them every call is a no-op and READY is False, so the features hide.
"""
import json, os, sys, urllib.request

URL = (os.environ.get("KV_REST_API_URL") or os.environ.get("UPSTASH_REDIS_REST_URL") or "").rstrip("/")
TOKEN = os.environ.get("KV_REST_API_TOKEN") or os.environ.get("UPSTASH_REDIS_REST_TOKEN") or ""
READY = bool(URL and TOKEN)


def _post(path, body, timeout=4):
    req = urllib.request.Request(URL + path, json.dumps(body).encode(), {"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def cmd(*args):
    """One Redis command, e.g. cmd("SET", "k", "v"). Returns the result, or None when storage is off or fails."""
    if not READY:
        return None
    try:
        return _post("", [str(a) for a in args]).get("result")
    except Exception as e:
        print(f"[store] {args[0]} {type(e).__name__}: {e}", file=sys.stderr)
        return None


def pipe(cmds):
    """Several commands in one round trip. Returns a list of results (None for each on failure)."""
    if not READY or not cmds:
        return [None] * len(cmds)
    try:
        return [x.get("result") for x in _post("/pipeline", [[str(a) for a in c] for c in cmds], timeout=6)]
    except Exception as e:
        print(f"[store] pipeline {type(e).__name__}: {e}", file=sys.stderr)
        return [None] * len(cmds)


def take(key, amount, cap, ttl=60 * 86400):
    """Atomically count `amount` against `cap` under key. True: taken; False: it would go over the cap;
    None: storage is off or failed (the caller decides; a passport handover then goes ahead as before)."""
    if not READY:
        return None
    r = pipe([["INCRBYFLOAT", key, amount], ["EXPIRE", key, ttl]])
    try:
        total = float(r[0])
    except (TypeError, ValueError):
        return None
    if total > cap + 0.05:
        cmd("INCRBYFLOAT", key, -amount)          # give it back: this handover is refused
        return False
    return True


def used(key):
    """How much has been counted under key (0 when nothing yet), or None when storage is off or failed."""
    if not READY:
        return None
    r = pipe([["GET", key]])[0]
    try:
        return float(r) if r is not None else 0.0
    except (TypeError, ValueError):
        return None
