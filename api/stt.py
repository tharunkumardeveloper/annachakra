"""
POST /api/stt   body: {"audio": "<base64>", "mime": "audio/webm", "lang": "ta-IN", "auto": true}
                -> {"text": "...", "lang": "ta-IN"}

Ask-by-voice for farmers who would rather speak than type. The browser records a short clip
(MediaRecorder) and this forwards it to Sarvam's speech-to-text (Saaras), which understands
Indian languages and code-mixed speech. Clips are capped at ~30 s to protect credits.
"""
from http.server import BaseHTTPRequestHandler
import base64, json, os, sys, uuid, urllib.request, urllib.error
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _lib import limit, voicekeys   # noqa: E402

KEY          = os.environ.get("SARVAM_API_KEY", "").strip()
KEY_FALLBACK = os.environ.get("SARVAM_API_KEY_FALLBACK", "").strip()
KEY_THIRD    = os.environ.get("SARVAM_API_KEY_FALLBACK_2", "").strip()
URL          = "https://api.sarvam.ai/speech-to-text"
MODEL        = "saaras:v4"      # the newest ears; saarika is being retired (an old SARVAM_STT_MODEL setting is ignored on purpose)
MAX_BYTES    = 1_500_000
LANGS = {"en-IN", "hi-IN", "ta-IN", "te-IN", "kn-IN", "ml-IN", "mr-IN", "gu-IN", "bn-IN", "pa-IN", "od-IN"}
EXT   = {"audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/mpeg": "mp3", "audio/wav": "wav", "audio/x-wav": "wav"}


def transcribe(audio: bytes, mime: str, lang: str, key: str) -> dict:
    boundary = uuid.uuid4().hex
    base = mime.split(";")[0].strip().lower()
    fname = f"question.{EXT.get(base, 'webm')}"
    parts = []
    for name, value in (("model", MODEL), ("mode", "transcribe"), ("language_code", lang if lang in LANGS else "unknown")):
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode())
    parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{fname}"\r\n'
                 f'Content-Type: {base or "audio/webm"}\r\n\r\n'.encode() + audio + b"\r\n")
    parts.append(f"--{boundary}--\r\n".encode())
    req = urllib.request.Request(URL, data=b"".join(parts), headers={
        "api-subscription-key": key, "Content-Type": f"multipart/form-data; boundary={boundary}"})
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read())


def hear(audio, mime, lang, key, auto=False):
    """auto: the speaker may have changed language. Forcing the app's language on another one gives nonsense
    (Tamil heard as Hindi), but one or two words are too short to tell ("Karnal" came back as Punjabi):
    those are heard again in the language of the talk."""
    out = transcribe(audio, mime, "unknown" if auto else lang, key)
    if auto and lang in LANGS and out.get("language_code") != lang and len(str(out.get("transcript") or "").split()) <= 2:
        return {**transcribe(audio, mime, lang, key), "language_code": lang}
    return out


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
        if not limit.allow(self, "stt", 60):
            return self._send(429, {"error": limit.MESSAGE})
        try:
            if not (KEY or KEY_FALLBACK or KEY_THIRD):
                return self._send(503, {"error": "Voice input is not configured.", "disabled": True})
            n = int(self.headers.get("content-length", 0))
            d = json.loads(self.rfile.read(n) or b"{}")
            audio = base64.b64decode(str(d.get("audio") or "").split(",")[-1] or b"")
            if len(audio) < 800:
                return self._send(400, {"text": "", "error": "Didn't catch that — hold the mic and speak."})
            if len(audio) > MAX_BYTES:
                return self._send(413, {"error": "That clip is too long — keep it under 30 seconds."})
            mime, lang = str(d.get("mime") or "audio/webm"), str(d.get("lang") or "unknown")
            for key in voicekeys.order(KEY, KEY_FALLBACK, KEY_THIRD):
                try:
                    out = hear(audio, mime, lang, key, bool(d.get("auto")))
                    return self._send(200, {"text": str(out.get("transcript") or "").strip(),
                                            "lang": out.get("language_code") or lang})
                except urllib.error.HTTPError as e:
                    print(f"[stt] sarvam HTTP {e.code}: {e.read().decode()[:200]}", file=sys.stderr)
                    voicekeys.failed(key, e.code)
                    if e.code not in (401, 402, 403, 429) and e.code < 500:      # the clip itself was refused
                        break
            self._send(502, {"error": "Voice is not working right now. Please type instead."})
        except Exception as e:
            print(f"[stt] {type(e).__name__}: {e}", file=sys.stderr)
            self._send(500, {"error": "Voice input failed."})

    def log_message(self, *_):
        pass
