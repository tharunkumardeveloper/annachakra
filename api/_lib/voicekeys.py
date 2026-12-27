"""Which Sarvam key to try first. A key that just failed goes last for ten minutes, so an empty one costs its delay once, not on every sentence."""
import time
_bad = {}


def order(*keys):
    return sorted(dict.fromkeys(k for k in keys if k), key=lambda k: _bad.get(k, 0) > time.time())


def failed(key, code):
    if code in (401, 402, 403, 429):
        _bad[key] = time.time() + (600 if code != 429 else 20)
