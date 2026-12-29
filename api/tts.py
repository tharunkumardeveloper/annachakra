"""
POST /api/tts
body: { "text", "language_code", "speaker", "speed", "stream" }

  stream: true  -> raw sound (16-bit mono PCM, 22050 Hz), sent on while Sarvam is still speaking it.
                   The first words arrive in about a third of a second and the whole answer is one breath.
  otherwise     -> {"audio": "<base64 mp3>", "mime": "audio/mpeg"}, smaller, for slow connections.
  speed         -> 0.8 slow / 1.0 normal / 1.2 fast.

Voices: Sarvam Bulbul v4 Flash has voices recorded for talking with people, one set per language. "roopa" is Anna,
and she gets the best conversational woman's voice of each language. Any other name uses its own v4 voice in that
language when there is one, and Bulbul v3 (every name, every language) when there is not.
The next key takes over when one fails (401, 402, 403, 429 or 5xx).
"""
from http.server import BaseHTTPRequestHandler
import sys, json, os, urllib.request, urllib.error
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _lib import limit, voicekeys   # noqa: E402
from _lib.speakable import speakable   # noqa: E402

KEY          = os.environ.get("SARVAM_API_KEY", "").strip()
KEY_FALLBACK = os.environ.get("SARVAM_API_KEY_FALLBACK", "").strip()
KEY_THIRD    = os.environ.get("SARVAM_API_KEY_FALLBACK_2", "").strip()
URL          = "https://api.sarvam.ai/text-to-speech"
V4, V3       = "bulbul:v4-flash", "bulbul:v3"
RATE         = 22050
MAX_TEXT     = 2400
LANGS        = {"en-IN", "hi-IN", "ta-IN", "te-IN", "kn-IN", "ml-IN", "mr-IN", "gu-IN", "bn-IN", "pa-IN", "od-IN"}

ANNA = {"en-IN": "roopa_en_conversational", "hi-IN": "roopa_hi_conversational", "bn-IN": "roopa_bn_conversational", "mr-IN": "ishita_mr_conversational",
        "gu-IN": "pooja_gu_conversational", "te-IN": "kavitha_te_conversation", "kn-IN": "chaitra_kn_conversation", "ta-IN": "nila_ta_customer",
        "ml-IN": "anagha_ml_companion", "od-IN": "rashmita_or_companion", "pa-IN": "roopa_hi_conversational"}      # no woman's talking voice in Punjabi yet
# The other names in Settings that have a talking voice of their own
TALKING = {"hi-IN": {**{n: f"{n}_hi_conversational" for n in "aayan amit ashutosh kabir kavya manan rahul sumit aditya mani mohit shreya tarun".split()},
                     "simran": "simran_hi_conversation", "ritu": "ritu_hi_conversation", "shubh": "shubh_hi_customer", "ratan": "ratan_hi_customer_expressive"},
           "en-IN": {"dev": "dev_en_conversational", "simran": "simran_en_conversation", "ishita": "ishita_en_customer", "neha": "neha_en_customer",
                     "shubh": "shubh_enhi_companion", "sunny": "sunny_enhi_customer"},
           "mr-IN": {"ishita": "ishita_mr_conversational"}, "gu-IN": {"pooja": "pooja_gu_conversational"},
           "te-IN": {"kavitha": "kavitha_te_conversation", "pooja": "pooja_te_conversation"}, "pa-IN": {"anand": "anand_pa_conversation"}}
V3_NAMES = set("shubh aditya ritu priya neha rahul pooja rohan simran kavya amit dev ishita shreya ratan varun manan sumit roopa kabir aayan ashutosh advait "
               "anand tanya tarun sunny mani gokul vijay shruti suhani mohit kavitha rehan soham rupali".split())


def voice_for(name: str, lang: str):
    """-> (model, speaker)"""
    if name in V3_NAMES and name != "roopa":
        v4 = TALKING.get(lang, {}).get(name)
        return (V4, v4) if v4 else (V3, name)
    return V4, ANNA[lang]


def connect(text, lang, model, speaker, speed, key, stream):
    body = {"text": text, "language_code": lang, "model": model, "speaker": speaker, "pace": round(max(0.6, min(1.5, speed * (0.94 if model == V4 else 1))), 2),
            "temperature": 0.75, "enable_preprocessing": True,                   # lively, and "₹43,400" is read as money
            "speech_sample_rate": RATE, "output_audio_codec": "linear16" if stream else "mp3"}
    req = urllib.request.Request(URL + ("/stream" if stream else ""), data=json.dumps(body, ensure_ascii=False).encode(),
                                 headers={"api-subscription-key": key, "Content-Type": "application/json"})
    return urllib.request.urlopen(req, timeout=20)


def opened(text, lang, name, speed, stream):
    """The answer of the first key that works. A voice the service no longer knows is replaced by one it does."""
    model, speaker = voice_for(name, lang)
    keys = voicekeys.order(KEY, KEY_FALLBACK, KEY_THIRD)
    for i, key in enumerate(keys):
        try:
            try:
                return connect(text, lang, model, speaker, speed, key, stream)
            except urllib.error.HTTPError as e:
                if e.code not in (400, 422) or model == V3:
                    raise
                print(f"[tts] {speaker} refused: {e.read().decode()[:160]}", file=sys.stderr)
                return connect(text, lang, V3, name if name in V3_NAMES else "roopa", speed, key, stream)
        except urllib.error.HTTPError as e:
            voicekeys.failed(key, e.code)
            # No credits, a bad key, too many requests or a fault there: the next key may work. A refused text will not.
            if i == len(keys) - 1 or (e.code not in (401, 402, 403, 429) and e.code < 500):
                raise


def pipe(h, r):
    """Pass the sound on as it is made. A listener who stops Anna closes the line: that is not an error."""
    first = r.read1(16384)
    if not first:
        raise RuntimeError("Sarvam returned no audio")
    h.send_response(200)
    for k, v in (("Content-Type", "audio/pcm"), ("X-Rate", str(RATE)), ("Cache-Control", "no-store, no-transform"), ("X-Accel-Buffering", "no")):
        h.send_header(k, v)
    h.end_headers()
    try:
        while first:
            h.wfile.write(first); h.wfile.flush()
            first = r.read1(16384)
    except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
        pass
    except Exception as e:                                                       # the headers are gone: all we can do is end here
        print(f"[tts] cut short: {type(e).__name__}", file=sys.stderr)
    h.close_connection = True


class handler(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        """Warm-up ping from the app on page load."""
        self.send_response(204); self.end_headers()

    def do_POST(self):
        if not limit.allow(self, "tts", 40):
            return self._send(429, {"error": limit.MESSAGE})
        try:
            if not (KEY or KEY_FALLBACK or KEY_THIRD):
                return self._send(503, {"error": "SARVAM_API_KEY not set", "disabled": True})
            d    = json.loads(self.rfile.read(int(self.headers.get("content-length", 0))) or b"{}")
            text = str(d.get("text") or "").strip()
            if not text:
                return self._send(400, {"error": "No text provided."})
            if len(text) > 3000:                                                 # protects the credits
                return self._send(413, {"error": "Text too long."})
            lang = d.get("language_code") if d.get("language_code") in LANGS else "en-IN"
            speed, stream = float(d.get("speed") or 1), bool(d.get("stream"))
            with opened(speakable(text, lang)[:MAX_TEXT], lang, str(d.get("speaker") or "").strip(), speed, stream) as r:
                if stream:
                    return pipe(self, r)
                audios = json.loads(r.read()).get("audios") or []
            if not audios:
                raise RuntimeError("Sarvam returned no audio")
            self._send(200, {"audio": audios[0], "mime": "audio/mpeg"})
        except urllib.error.HTTPError as e:
            print(f"[tts] sarvam HTTP {e.code}: {e.read().decode()[:200]}", file=sys.stderr)
            self._send(502, {"error": f"Voice service error {e.code}"})
        except Exception as e:
            print(f"[tts] {type(e).__name__}: {e}", file=sys.stderr)
            self._send(500, {"error": "Voice failed."})

    def log_message(self, *_):
        pass
