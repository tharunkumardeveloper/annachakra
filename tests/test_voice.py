"""When the speech service fails, the answer must not look like silence."""
import base64, io, json, urllib.error
import stt


def ask(monkeypatch, replies, audio=b"x" * 2000):
    calls = []
    def fake(audio, mime, lang, key):
        calls.append(key); r = replies[len(calls) - 1]
        if isinstance(r, int): raise urllib.error.HTTPError("u", r, "", {}, io.BytesIO(b"{}"))
        return {"transcript": r, "language_code": "en-IN"}
    monkeypatch.setattr(stt, "transcribe", fake); monkeypatch.setattr(stt, "KEY", "a"); monkeypatch.setattr(stt, "KEY_FALLBACK", "b")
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
        (code, obj), calls = ask(monkeypatch, [bad, "hello there friend"])
        assert code == 200 and obj["text"] == "hello there friend" and calls == ["a", "b"]


def test_real_silence_has_empty_text(monkeypatch):
    assert ask(monkeypatch, [""])[0] == (200, {"text": "", "lang": "en-IN"})
    (code, obj), calls = ask(monkeypatch, [], audio=b"x" * 10)
    assert code == 400 and obj["text"] == "" and not calls


def test_speaking_tries_the_second_key(monkeypatch):
    import tts
    for bad, want in ((402, 200), (401, 200), (429, 200), (503, 200), (400, 502)):
        used = []
        def fake(text, lang, speaker, pace, pitch, key):
            used.append(key)
            if key == "a": raise urllib.error.HTTPError("u", bad, "", {}, io.BytesIO(b"{}"))
            return "QUJD"
        monkeypatch.setattr(tts, "synthesize", fake); monkeypatch.setattr(tts, "KEY", "a"); monkeypatch.setattr(tts, "KEY_FALLBACK", "b")
        monkeypatch.setattr(tts.limit, "allow", lambda *a: True)
        h = object.__new__(tts.handler); body = json.dumps({"text": "hello", "language_code": "en-IN"}).encode(); out = []
        h.headers = {"content-length": str(len(body))}; h.rfile = io.BytesIO(body); h._send = lambda c, o: out.append((c, o)); h.do_POST()
        assert out[0][0] == want and used == (["a", "b"] if want == 200 else ["a"])
