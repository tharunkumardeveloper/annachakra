"""
Seals and signatures shared by the passport and the scanner.

seal/unseal  HMAC-SHA256 over a compact JSON body: proves AnnaChakra issued a record and nobody
             changed it since. Used for Farm Passports and for "AI-checked" grade receipts.
p256_verify  ECDSA P-256 / SHA-256 verification in pure Python (no native crypto library on the
             serverless runtime). Phones sign handovers with a WebCrypto key that never leaves the
             device; we check the signature here before it goes into the sealed record.
"""
import base64, hashlib, hmac, json, os

# Its own secret only. Never derived from an AI key: rotating that key must not break every passport,
# and anyone holding the AI key must not be able to forge one. On Vercel, sealing without it fails loudly.
_seed = os.environ.get("PASSPORT_SECRET", "").strip()
if not _seed and os.environ.get("VERCEL"):
    print("[seal] PASSPORT_SECRET is not set: passports and grade receipts are disabled", flush=True)
SECRET = hashlib.sha256(("annachakra-passport|" + (_seed or "annachakra-dev")).encode()).digest()
READY = bool(_seed) or not os.environ.get("VERCEL")


def b64(b):   return base64.urlsafe_b64encode(b).rstrip(b"=").decode()
def unb64(s): return base64.urlsafe_b64decode(str(s) + "=" * (-len(str(s)) % 4))


def seal(obj):
    if not READY:
        raise RuntimeError("PASSPORT_SECRET is not set")
    body = json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode()
    return b64(body) + "." + b64(hmac.new(SECRET, body, hashlib.sha256).digest()[:16])


def unseal(token):
    """-> (obj, valid). Never raises on bad input."""
    try:
        body_s, sig_s = str(token).split(".", 1)
        body = unb64(body_s)
        good = hmac.compare_digest(hmac.new(SECRET, body, hashlib.sha256).digest()[:16], unb64(sig_s))
        return json.loads(body), good
    except Exception:
        return None, False


def short_hash(obj):
    return hashlib.sha256(json.dumps(obj, separators=(",", ":"), ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:16]


def key_id(pub_raw):
    return b64(hashlib.sha256(pub_raw).digest()[:6])


# ── ECDSA P-256 (secp256r1) verification ─────────────────────────────────────
P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff
A = P - 3
B = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b
N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551
G = (0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296,
     0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5)


def _add(p, q):
    if p is None: return q
    if q is None: return p
    if p[0] == q[0] and (p[1] + q[1]) % P == 0:
        return None
    if p == q:
        l = (3 * p[0] * p[0] + A) * pow(2 * p[1], -1, P) % P
    else:
        l = (q[1] - p[1]) * pow(q[0] - p[0], -1, P) % P
    x = (l * l - p[0] - q[0]) % P
    return x, (l * (p[0] - x) - p[1]) % P


def _mul(k, p):
    r = None
    while k:
        if k & 1:
            r = _add(r, p)
        p = _add(p, p)
        k >>= 1
    return r


def p256_verify(pub_raw, msg, sig_raw):
    """pub_raw: 65-byte uncompressed point; sig_raw: 64-byte r||s (WebCrypto's format)."""
    try:
        if len(pub_raw) != 65 or pub_raw[0] != 4 or len(sig_raw) != 64:
            return False
        q = (int.from_bytes(pub_raw[1:33], "big"), int.from_bytes(pub_raw[33:], "big"))
        if (q[1] * q[1] - (q[0] ** 3 + A * q[0] + B)) % P:
            return False                                   # not a point on the curve
        r, s = int.from_bytes(sig_raw[:32], "big"), int.from_bytes(sig_raw[32:], "big")
        if not (0 < r < N and 0 < s < N):
            return False
        z = int.from_bytes(hashlib.sha256(msg).digest(), "big")
        w = pow(s, -1, N)
        pt = _add(_mul(z * w % N, G), _mul(r * w % N, q))
        return pt is not None and pt[0] % N == r
    except Exception:
        return False


def p256_sign(d, msg):
    """ECDSA P-256 / SHA-256 signature as 64-byte r||s (the JWT ES256 format). d: private scalar."""
    import secrets
    z = int.from_bytes(hashlib.sha256(msg).digest(), "big")
    while True:
        k = secrets.randbelow(N - 1) + 1
        r = _mul(k, G)[0] % N
        s = pow(k, -1, N) * (z + r * d) % N
        if r and s:
            return r.to_bytes(32, "big") + s.to_bytes(32, "big")


def p256_public(d):
    """65-byte uncompressed public point for private scalar d."""
    x, y = _mul(d, G)
    return b"\x04" + x.to_bytes(32, "big") + y.to_bytes(32, "big")
