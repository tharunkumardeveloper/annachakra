"""
Make the two secrets that phone alerts need and print them as .env lines (they are not written anywhere).
  VAPID_PRIVATE_KEY  signs each push so the browser's push service knows it came from this app
  CRON_SECRET        Vercel sends it with the daily cron call; anyone without it gets 401
usage: python scripts/make_push_keys.py >> .env      (then push them to Vercel)
"""
import secrets, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "api"))
from _lib import seal  # noqa: E402

N = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551
d = secrets.randbelow(N - 1) + 1
assert seal.p256_public(d)
print(f"VAPID_PRIVATE_KEY={seal.b64(d.to_bytes(32, 'big'))}")
print(f"CRON_SECRET={secrets.token_urlsafe(32)}")
