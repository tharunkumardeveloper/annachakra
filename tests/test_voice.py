"""When the speech service fails, the answer must not look like silence."""
import base64, io, json, urllib.error
import pytest
import stt
from _lib import voicekeys


@pytest.fixture(autouse=True)
def fresh_keys():
    voicekeys._bad.clear()


def ask(monkeypatch, replies, audio=b"x" * 2000, third=""):
    calls = []
    def fake(audio, mime, lang, key):
        calls.append(key); r = replies[len(calls) - 1]
        if isinstance(r, int): raise urllib.error.HTTPError("u", r, "", {}, io.BytesIO(b"{}"))
        return {"transcript": r, "language_code": "en-IN"}
    monkeypatch.setattr(stt, "transcribe", fake); monkeypatch.setattr(stt, "KEY", "a"); monkeypatch.setattr(stt, "KEY_FALLBACK", "b"); monkeypatch.setattr(stt, "KEY_THIRD", third)
    monkeypatch.setattr(stt.limit, "allow", lambda *a: True)
    h = object.__new__(stt.handler); body = json.dumps({"audio": base64.b64encode(audio).decode(), "lang": "en-IN"}).encode()
    h.headers = {"content-length": str(len(body))}; h.rfile = io.BytesIO(body); out = []
    h._send = lambda code, obj: out.append((code, obj)); h.do_POST()
    return out[0], calls


def test_no_credits_anywhere_is_a_failure_not_silence(monkeypatch):
    (code, obj), calls = ask(monkeypatch, [402, 402])
    assert code == 502 and "text" not in obj and calls == ["a", "b"]


def test_second_key_takes_over(monkeypatch):
    for bad in (401, 402, 403, 429, 500, 503):
        voicekeys._bad.clear()
        (code, obj), calls = ask(monkeypatch, [bad, "hello there friend"])
        assert code == 200 and obj["text"] == "hello there friend" and calls == ["a", "b"]


def test_real_silence_has_empty_text(monkeypatch):
    assert ask(monkeypatch, [""])[0] == (200, {"text": "", "lang": "en-IN"})
    (code, obj), calls = ask(monkeypatch, [], audio=b"x" * 10)
    assert code == 400 and obj["text"] == "" and not calls


class Sound:
    """What Sarvam sends: a few pieces of sound, or one JSON answer."""
    def __init__(self, *parts): self.parts = list(parts)
    def __enter__(self): return self
    def __exit__(self, *_): pass
    def read1(self, n): return self.parts.pop(0) if self.parts else b""
    def read(self): return b"".join(self.parts)


def speak(monkeypatch, answer, third="", **body):
    import tts
    calls = []
    def connect(text, lang, model, speaker, speed, key, stream):
        calls.append((key, model, speaker)); r = answer(key, model)
        if isinstance(r, int): raise urllib.error.HTTPError("u", r, "", {}, io.BytesIO(b"{}"))
        return r
    monkeypatch.setattr(tts, "connect", connect); monkeypatch.setattr(tts, "KEY", "a"); monkeypatch.setattr(tts, "KEY_FALLBACK", "b"); monkeypatch.setattr(tts, "KEY_THIRD", third)
    monkeypatch.setattr(tts.limit, "allow", lambda *a: True)
    h = object.__new__(tts.handler); raw = json.dumps({"text": "hello", "language_code": "en-IN", **body}).encode(); out = []
    h.headers = {"content-length": str(len(raw))}; h.rfile = io.BytesIO(raw); h.wfile = io.BytesIO(); h._send = lambda c, o: out.append((c, o))
    h.send_response = lambda c: out.append((c, None)); h.send_header = lambda *a: None; h.end_headers = lambda: None
    h.do_POST()
    return out[-1], calls, h.wfile.getvalue()


def test_speaking_tries_the_second_key(monkeypatch):
    for stream in (True, False):
        for bad in (401, 402, 403, 429, 503):
            good = lambda: Sound(b"ab", b"cd") if stream else Sound(b'{"audios": ["QUJD"]}')
            voicekeys._bad.clear()
            (code, _), calls, sound = speak(monkeypatch, lambda k, m: bad if k == "a" else good(), stream=stream)
            assert code == 200 and [c[0] for c in calls] == ["a", "b"] and sound == (b"abcd" if stream else b"")


def test_a_voice_that_is_gone_is_replaced(monkeypatch):
    (code, _), calls, sound = speak(monkeypatch, lambda k, m: 400 if "v4" in m else Sound(b"ab"), stream=True)
    assert code == 200 and sound == b"ab" and calls[-1][1:] == ("bulbul:v3", "roopa") and {c[0] for c in calls} == {"a"}


def test_no_voice_at_all_is_an_error_not_empty_sound(monkeypatch):
    for answer in (lambda k, m: 402, lambda k, m: Sound()):
        (code, obj), _, sound = speak(monkeypatch, answer, stream=True)
        assert code >= 500 and obj["error"] and not sound


def test_every_language_has_anna_and_every_name_a_voice():
    import tts
    assert set(tts.ANNA) == tts.LANGS
    for lang in tts.LANGS:
        for name in [*tts.V3_NAMES, "", "nobody"]:
            model, speaker = tts.voice_for(name, lang)
            assert (model == tts.V4) == ("_" in speaker)
        assert tts.voice_for("roopa", lang) == tts.voice_for("", lang) == (tts.V4, tts.ANNA[lang])


def test_an_empty_key_is_not_tried_again_at_once(monkeypatch):
    speak(monkeypatch, lambda k, m: 402 if k == "a" else Sound(b"ab"), stream=True)
    _, calls, _ = speak(monkeypatch, lambda k, m: 402 if k == "a" else Sound(b"ab"), stream=True)
    assert [c[0] for c in calls] == ["b"]
    assert ask(monkeypatch, ["hello there friend"])[1] == ["b"]


def test_the_third_key_takes_over(monkeypatch):
    (code, _), calls, sound = speak(monkeypatch, lambda k, m: Sound(b"ab") if k == "c" else 402, third="c", stream=True)
    assert code == 200 and sound == b"ab" and [c[0] for c in calls] == ["a", "b", "c"]
    voicekeys._bad.clear()
    (code, obj), calls = ask(monkeypatch, [402, 402, "hello there friend"], third="c")
    assert code == 200 and obj["text"] and calls == ["a", "b", "c"]
