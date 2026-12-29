"""Ask Anna: the question flow of the phone (run with node) and the server step that sorts a question into boxes."""
import datetime as dt, json, pathlib, re, shutil, subprocess, types
import pytest
import chat, predict as P

ROOT = pathlib.Path(__file__).resolve().parent.parent
ID = {(d["name"], d["state"]): d["id"] for d in P.data("districts")}
VID = {"id": ID[("Vidisha", "Madhya Pradesh")], "name": "Vidisha", "state": "Madhya Pradesh"}


def node(expr):
    if not shutil.which("node"):
        pytest.skip("node is not installed")
    js = "import {missing, merge, sowingDay, profitKey} from './frontend/src/askFlow.mjs'; console.log(JSON.stringify(" + expr + "))"
    r = subprocess.run(["node", "--input-type=module", "-e", js], capture_output=True, text=True, encoding="utf-8", cwd=ROOT)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def talk(turns, farm=None):
    """What is asked after each reply, starting from nothing."""
    return node(f"(() => {{let s={{}}, k=null; const out=[]; for (const h of {json.dumps(turns)}) {{ s=merge(s,h,k,{json.dumps(farm)}); k=missing(s); out.push(k) }} return [out,s] }})()")


def test_one_question_at_a_time():
    asked, s = talk([{"intent": "sow"}, {"district": VID}, {"acres": 2}, {"soil": "red"}, {"water": "irrigated"}])
    assert asked == ["district", "acres", "soil", "water", None] and (s["acres"], s["soil"]) == (2, "red") and s["district"]["name"] == "Vidisha"
    assert talk([{"intent": "sow", "district": VID, "acres": 1, "soil": "any", "water": "rainfed"}])[0] == [None]      # "not sure" is an answer too
    assert talk([{"intent": "harvest"}, {"crop": "wheat"}, {"district": VID}, {"month": 11}])[0] == ["crop", "district", "month", None]
    assert talk([{"intent": "price"}, {"crop": "wheat"}, {"district": VID}, {"month": 3}])[0] == ["crop", "district", "sell", None]
    assert talk([{"intent": "harvest", "crop": "other"}])[0] == [None]                                  # an unsupported crop is not interrogated


def test_my_farm_is_not_asked_again():
    farm = {"crop": "wheat", "district": VID, "water": "irrigated", "sown": "2026-11-20"}
    assert talk([{"intent": "sow"}], farm)[0] == ["acres"]
    assert talk([{"intent": "sow"}], {**farm, "acres": 2, "soil": "black"})[0] == [None]                # told once, never asked again
    asked, s = talk([{"intent": "harvest"}], farm)
    assert asked == [None] and s["sown"] == "2026-11-20"
    asked, s = talk([{"intent": "harvest", "crop": "gram"}], farm)
    assert asked == ["month"] and "sown" not in s                                                       # wheat's date is not gram's
    assert talk([{"intent": "sow"}], {**farm, "demo": True})[0] == ["district"]


def test_follow_up_keeps_the_crop_but_not_an_old_month():
    first = {"intent": "sow", "district": VID, "month": 11, "water": "irrigated"}
    s = node(f"merge({{...{json.dumps(first)}, crop:'wheat', sown:'2026-11-15'}}, {{intent:'harvest'}}, null, null)")
    assert s["crop"] == "wheat" and s["sown"] == "2026-11-15"
    s = node(f"merge({{...{json.dumps(first)}, crop:'wheat'}}, {{intent:'sow'}}, null, null)")
    assert "month" not in s and s["district"]["id"] == VID["id"]


def test_dates_and_losses_in_words():
    assert node("[sowingDay(11,'2026-12-27'), sowingDay(6,'2026-12-27'), sowingDay(2,'2026-12-27')]") == ["2026-11-15", "2027-06-15", "2027-02-15"]
    assert node("[profitKey(5,9), profitKey(-5,9), profitKey(-9,-5)]") == ["pl_say1", "as_loss", "as_loss2"]


@pytest.fixture
def ai(monkeypatch):
    def use(d):
        monkeypatch.setattr(chat, "_llm", lambda *a, **k: (d if isinstance(d, str) else json.dumps(d), "test"))
        return P.understand({"text": "x", "month_now": 12})
    return use


def test_what_the_ai_heard_is_checked(ai):
    r = ai({"intent": "sow", "crop": None, "district": "Vidisha", "state": None, "month": 11, "water": "irrigated"})
    assert (r["intent"], r["district"]["id"], r["month"], r["water"], r["crop"]) == ("sow", VID["id"], 11, "irrigated", None)
    r = ai({"intent": "buy", "crop": "Tomato", "district": "Atlantis", "month": 13, "water": "lots", "price": 99999})
    assert (r["intent"], r["crop"], r["district"], r["month"], r["water"], r["unknown_place"]) == (None, "other", None, None, None, True)
    assert "99999" not in json.dumps(r)                                          # nothing the AI adds gets through
    assert ai("not json") == {"available": False, "reason": "busy"} and ai("[1]")["available"] is False
    twins = [n for n in {d["name"] for d in P.data("districts")} if sum(d["name"] == n for d in P.data("districts")) > 1]
    r = ai({"intent": "sow", "district": twins[0]})
    assert r["district"] is None and len(r["choices"]) > 1                        # two states share the name: ask, never guess
    r = ai({"intent": "sow", "district": "Vidhisha"})
    assert (r["district"] or r["choices"][0])["name"] == "Vidisha"


def test_understand_when_every_ai_is_down(monkeypatch):
    monkeypatch.setattr(chat, "_llm", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("down")))
    assert P.understand({"text": "what should I sow"}) == {"available": False, "reason": "busy"}
    with pytest.raises(P.Bad):
        P.understand({"text": " "})


def test_labels_carry_every_blank():
    src = (ROOT / "frontend/src/i18n.js").read_text(encoding="utf-8")
    en = dict(re.findall(r"(\w+): '((?:[^'\\]|\\.)*)'", src[src.index("export const EN = {"):]))
    blanks = lambda v: set(re.findall(r"\{\w+\}", v))
    for f in (ROOT / "frontend/src/locales").glob("*.json"):
        labels = json.loads(f.read_text(encoding="utf-8"))
        assert not [k for k, v in en.items() if k in labels and blanks(v) != blanks(labels[k])], f.name
        assert all(k in labels for k in en if k.startswith(("as_", "wa_", "ah_"))), f.name
    assert len(list((ROOT / "api").glob("*.py"))) == 12                          # no new API file: the Vercel limit


# ── Places, language and what Anna may say in her own words ─────────────────
def test_places_farmers_say_are_found_without_the_map(monkeypatch):
    monkeypatch.setattr(P.places.urllib.request, "urlopen", lambda *a, **k: (_ for _ in ()).throw(OSError("offline")))
    P.places._seen.clear()
    want = {"Bengaluru": "Bengaluru Urban", "Bangalore": "Bengaluru Urban", "Mysore": "Mysuru", "Trichy": "Tiruchirappalli", "Kovai": "Coimbatore", "Vizag": "Visakhapatnam",
            "Goa": "South Goa", "Cuttack": "Kataka", "Allahabad": "Prayagraj", "Gurgaon": "Gurugram", "Karnal": "Karnal"}
    for said, name in want.items():
        hits, nearest = P.place(said)
        assert [h["name"] for h in hits] == [name] and not nearest, said
    for city in ("Mumbai", "Delhi", "Chennai", "Hyderabad", "Kolkata", "Vijayawada", "Noida"):
        hits, nearest = P.place(city)
        assert len(hits) == 1 and nearest, city
    assert P.place("Atlantis") == ([], False)


def test_every_alias_points_to_a_district_on_the_list():
    have = {(d["name"], d["state"]) for d in P.data("districts")}
    assert [v for v in P.places.ALIAS.values() if tuple(v) not in have] == []


def test_language_follows_the_speaker_but_not_one_word():
    f = P.spoken_lang
    assert f("இந்த மாதம் என்ன விதைக்கலாம்?", None, "hi-IN") == "ta-IN"
    assert f("What should I sow now?", "en-IN", "ta-IN") == "en-IN"
    assert f("March", "en-IN", "ta-IN") == "ta-IN"
    assert f("आज फवारणी करू का?", "hi-IN", "hi-IN") == "mr-IN" and f("आज पाऊस पडेल का?", None, "en-IN") == "mr-IN"
    assert f("क्या आज दवा छिड़क सकते हैं?", "hi-IN", "en-IN") == "hi-IN"
    assert f("kya bou is mahine", "hi-IN", "en-IN") == "hi-IN"
    assert f("या महिन्यात काय पेरावे", "mr-IN", "en-IN") == "mr-IN"


def test_a_number_the_ai_made_up_is_not_spoken():
    f = P.only_checked_numbers
    assert f("Compost helps. Use 40 kg of urea per acre.", ["how do I feed wheat", {}]) == "Compost helps."
    assert f("It is 17 degrees now.", [{"weather_now": "17 degrees C"}]) == "It is 17 degrees now."
    assert "1800-180-1551" in f("Call 1800-180-1551.", [P.HELPLINES])


def test_the_scan_talk_follows_the_language_too():
    js = "[['what should I do first today?','','hi-IN'],['kya karna chahiye mujhe','','hi-IN'],['இது பரவுமா?','','en-IN'],['हे पसरेल का','mr-IN','en-IN'],['March','en-IN','ta-IN']].map(x => langOf(...x))"
    r = subprocess.run(["node", "--input-type=module", "-e", "import {langOf} from './frontend/src/askFlow.mjs'; console.log(JSON.stringify(" + js + "))"], capture_output=True, text=True, encoding="utf-8", cwd=ROOT)
    assert json.loads(r.stdout) == ["en-IN", "hi-IN", "ta-IN", "mr-IN", "ta-IN"]


def test_a_word_in_another_script_is_noticed():
    assert chat.mixed_script("இலைகளை மাটিতে புதைக்கவும்", "ta-IN")
    assert not chat.mixed_script("இலைகளை மண்ணில் புதைக்கவும் 18:00", "ta-IN")
    assert not chat.mixed_script("ਠੀਕ ਹੈ।", "pa-IN") and not chat.mixed_script("Hello", "en-IN")


def test_a_spoken_word_matches_its_button():
    r = subprocess.run(["node", "--input-type=module", "-e", "import {plainKey} from './frontend/src/askFlow.mjs'; console.log(JSON.stringify([plainKey('March.')===plainKey('march'), plainKey('மார்ச்.')===plainKey('மார்ச்'), plainKey('Rain-fed')===plainKey('rain fed'), plainKey('மார்ச்')===plainKey('மார்ச')]))"], capture_output=True, text=True, encoding="utf-8", cwd=ROOT)
    assert json.loads(r.stdout) == [True, True, True, False]


def test_broken_json_is_asked_again(monkeypatch):
    out = iter(['{"intent": "sow", ', '```json\n{"intent": "sow", "lang": "en-IN"}\n```'])
    monkeypatch.setattr(chat, "_llm", lambda *a, **k: (next(out), "gemini"))
    assert P.understand({"text": "What should I sow?"})["intent"] == "sow"


@pytest.mark.parametrize("said", ["I don't know", "I don\u2019t know", "पता नहीं", "தெரியாது", "తెలియదు", "ಗೊತ್ತಿಲ್ಲ", "അറിയില്ല", "জানি না"])
def test_i_do_not_know_needs_no_ai(monkeypatch, said):
    monkeypatch.setattr(chat, "_llm", lambda *a, **k: pytest.fail("asked the AI"))
    assert P.understand({"text": said, "asking": "water"})["kind"] == "unsure"


def test_a_sum_may_be_answered_and_garbled_text_is_not_spoken():
    assert P.sum_of("What is 25 times 4?") == [100] and P.sum_of("12.5 + 3") == [15.5] and P.sum_of("wheat in 2026") == [] and P.sum_of("5/0") == []
    assert P.only_checked_numbers("It is 100.", [P.sum_of("25 x 4")]) == "It is 100."
    assert chat.garbled("விவசாயம் பற்்சி") and chat.garbled("முடியாது ண்ணா") and not chat.garbled("விவசாயம் பற்றி பேசலாம்") and not chat.garbled("खेत की मिट्टी अच्छी है")


def refuse(text, code="json_validate_failed"):
    import io, urllib.error
    return urllib.error.HTTPError("u", 400, "Bad Request", {}, io.BytesIO(json.dumps({"error": {"code": code, "failed_generation": text}}).encode()))


def test_plain_sentences_refused_by_groq_are_still_used_in_a_chat(monkeypatch):
    sent = []
    def post(url, body, *a, **k):
        sent.append(body)
        raise refuse("Pick off the sick leaves today.")
    monkeypatch.setattr(chat, "_post", post)
    monkeypatch.setattr(chat, "GEMINI_KEY", "")
    monkeypatch.setattr(chat.groqkeys, "keys", lambda: ["k"])
    monkeypatch.setattr(chat.groqkeys, "usable", lambda m=None: ["k"])
    r = chat.do_chat("crop", {"crop": "Tomato", "issue": "Early blight"}, "en-IN", [{"role": "user", "content": "What do I do?"}])
    assert r["text"] == "Pick off the sick leaves today." and len(sent) == 1
    assert sent[0]["messages"][-1]["content"].endswith(chat.JSON_ONLY)


def test_elsewhere_a_refused_answer_is_asked_again(monkeypatch):
    out = iter([refuse("Sow wheat."), {"choices": [{"message": {"content": '{"intent": "sow"}'}}]}])
    room = []
    def post(url, body, *a, **k):
        room.append(body["max_tokens"])
        x = next(out)
        if isinstance(x, Exception):
            raise x
        return x
    monkeypatch.setattr(chat, "_post", post)
    monkeypatch.setattr(chat.groqkeys, "keys", lambda: ["k"])
    monkeypatch.setattr(chat.groqkeys, "usable", lambda m=None: ["k"])
    assert P.understand({"text": "What should I sow?"})["intent"] == "sow"
    assert room[1] > room[0]      # a cut-off answer gets more room the second time


def test_talking_leaves_the_photo_model_alone(monkeypatch):
    used = []
    monkeypatch.setattr(chat, "_post", lambda u, b, *a, **k: used.append(b["model"]) or {"choices": [{"message": {"content": '{"answer": "Yes."}'}}]})
    monkeypatch.setattr(chat.groqkeys, "keys", lambda: ["k"])
    monkeypatch.setattr(chat.groqkeys, "usable", lambda m=None: ["k"])
    chat.do_chat("crop", {"crop": "Tomato"}, "en-IN", [{"role": "user", "content": "Hi"}])
    assert used == [chat.GROQ_TEXT] and chat.GROQ_TEXT != chat.GROQ_MODEL
    chat._groq("s", [{"role": "user", "content": "x"}], careful=True)      # the advice under a scan keeps the model that words it best
    assert used[-1] == chat.GROQ_MODEL


def test_a_spent_model_does_not_rest_the_key_for_the_other_model(monkeypatch):
    import urllib.error
    g = chat.groqkeys
    monkeypatch.setattr(g, "keys", lambda: ["a", "b"])
    monkeypatch.setattr(g, "_rest", {}); monkeypatch.setattr(g, "_credit", {})
    err = lambda code: urllib.error.HTTPError("u", code, "x", {"retry-after": "864"}, None)
    g.rest("a", err(429), "photo")
    assert g.usable("photo") == ["b"] and sorted(g.usable("words")) == ["a", "b"]
    g.rest("b", err(401), "photo")                       # a revoked key is out for both
    assert g.usable("words") == ["a"]


def test_a_sick_cow_is_never_sent_to_the_ambulance(monkeypatch):
    out = iter(['{"intent": "chat", "reply": "Call 108 now."}', '{"intent": "chat", "reply": "Call a vet or 1962 now."}'])
    monkeypatch.setattr(chat, "_llm", lambda *a, **k: (next(out), "groq"))
    assert "1962" in P.understand({"text": "నా ఆవుకు జ్వరం", "lang": "te-IN"})["reply"]


# ── No dead ends: free talk where there is no forecast ──────────────────────
def test_a_month_without_records_names_the_months_that_have_them():
    r = P.plan({"district": VID["id"], "month": 4, "water": "rainfed"})
    assert r["available"] is False and r["reason"] == "nothing_fits" and r["later"]
    for x in r["later"]:
        again = P.plan({"district": VID["id"], "month": x["month"], "water": "rainfed"})
        assert {c["crop"] for c in again["crops"]} == set(x["crops"])             # a month she offers is never another no


def test_every_district_and_month_leads_somewhere():
    empty = [d["name"] for d in P.data("districts") if not P.later(d, 1)]
    assert len(empty) < 0.02 * len(P.data("districts")), empty                   # a few (apple country) have no field crop at all: there she only talks


def test_general_farming_numbers_are_allowed_but_money_harvest_and_doses_are_not():
    f = lambda x: P.only_checked_numbers(x, [P.HELPLINES])
    for ok in ("Water it every 7 days.", "Keep plants 30 cm apart.", "हर 7 दिन में पानी दें।", "7 நாளுக்கு ஒரு முறை தண்ணீர் விடுங்க."):
        assert f(ok) == ok
    for no in ("Groundnut is ready in 45 days.", "You will get ₹2,500.", "It gives 20 quintals.", "20 क्विंटल मिलेगा।", "ஏக்கருக்கு 20 குவிண்டால் கிடைக்கும்.", "Use 40 kg of urea.", "Mix 2 ml in water.", "Call 98765 43210.", "Spray mancozeb.", "Rain chance is 60 percent."):
        assert f(no) == "", no


def test_advice_comes_from_the_ai_and_its_invented_price_is_cut(monkeypatch):
    seen = []
    monkeypatch.setattr(chat, "_llm", lambda s, *a, **k: (seen.append(s) or json.dumps({"reply": "Many farmers sow okra in April. You will earn ₹90,000. Water it every 7 days."}), "test"))
    r = P.advise({"why": "nothing_fits", "text": "what to sow", "district": VID["id"], "month": 4, "water": "irrigated", "lang": "en-IN"})
    assert r == {"available": True, "reply": "Many farmers sow okra in April. Water it every 7 days."}
    assert "Vidisha" in seen[0] and "June" in seen[0] and "April" in seen[0]
    with pytest.raises(P.Bad):
        P.advise({"why": "anything"})
    monkeypatch.setattr(chat, "_llm", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("down")))
    assert P.advise({"why": "other_crop", "crop": "onion"}) == {"available": False, "reason": "busy"}


def test_the_guide_speaks_for_all_of_india():
    g = P.guide
    assert all(g.region(d["state"]) for d in P.data("districts")) and all(r["url"].startswith("http") for r in g.rows())
    for state in ("Punjab", "Maharashtra", "Madhya Pradesh", "Odisha", "Tamil Nadu", "Assam", "Himachal Pradesh"):
        assert any(g.sown_in(m, state) for m in range(1, 13)), state
    assert "sesame" not in g.sown_in(9, "Tamil Nadu")                            # its twelve months are many districts put together
    assert "sown here in Feb, Mar, Jun, Jul" in g.about("how do I grow okra?", "Punjab")["okra"] and "okra" in g.about("bhindi kab boye", "Bihar")
    assert g.sown_in(3, "Punjab", dry=True) == {} and "okra" in g.sown_in(3, "Punjab")
    assert "not free" in g.SCHEMES["PMFBY crop insurance"]


def test_onion_months_belong_to_a_season(monkeypatch):
    g = P.guide
    west, north = g.about("onion", "Maharashtra")["onion"], g.about("onion", "Punjab")["onion"]
    assert "rabi: nursery seed Nov, Dec, transplant seedlings Dec, Jan, harvest Mar, Apr, May" in west and "late kharif: nursery seed Aug, Sep, transplant seedlings Sep, Oct" in west
    assert "rabi: nursery seed Oct, Nov, transplant seedlings Dec, Jan" in north and "late" not in north
    assert "kharif: transplant seedlings Jul, Aug" in g.about("onion", "Madhya Pradesh")["onion"] and "most of India" in g.about("onion")["onion"]
    for month, season in ((12, "rabi"), (7, "kharif"), (9, "late kharif"), (3, "kharif")):
        monkeypatch.setattr(g, "datetime", types.SimpleNamespace(date=types.SimpleNamespace(today=lambda m=month: dt.date(2026, m, 1))))
        assert f"unless they name another: {season}: nursery" in g.about("onion", "Maharashtra")["onion"], month
    assert "onion" not in g.not_now(1) and "onion" in g.sown_in(11, "Maharashtra")
    assert "nursery seed sown here" in g.about("tomato", "Odisha")["tomato"] and "transplant seedlings Nov, Dec" in g.about("tomato", "Bihar")["tomato"]
    assert "transplant the seedlings 25-35 days after that" in g.about("tomato", "Tamil Nadu")["tomato"]
    assert "main crop: nursery seed Jun, Jul, transplant seedlings Aug, Sep" in g.about("chilli", "Andhra Pradesh")["chilli"]
    assert P.named_state(["When do I transplant onion in Nashik?"]) == "Maharashtra" and P.named_state(["and in kharif?", "onion in Punjab"]) == "Punjab" and not P.named_state(["How do I grow onion?"])


def test_crops_are_called_what_farmers_call_them():
    g = P.guide
    assert all(len(r["names"]) == 10 for r in g.rows())
    for said, crop in (("நிலக்கடலையை எப்போ அறுவடை செய்யலாம்?", "groundnut"), ("भिंडी कैसे उगाऊँ?", "okra"), ("గోధుమకు ఎంత నీరు?", "wheat"), ("ਪਿਆਜ਼ ਕਦੋਂ ਲਾਈਏ", "onion"), ("కర్నూలులో ఉల్లి నాటు ఎప్పుడు", "onion"),
                       ("ഉള്ളി എപ്പോൾ നടണം", "onion"), ("வெங்காயத்தை எப்போ நடலாம்", "onion"), ("পেঁয়াজ কখন লাগাব", "onion"), ("mirchi kab lagaye", "chilli")):
        assert crop in g.about(said), said
    assert g.names("ta-IN", ["cotton"]) == {"cotton": "பருத்தி"}
    ml = g.names("ml-IN", ["rice", "groundnut", "sugarcane", "maize", "onion"])  # they once said coconut oil, pepper, coconut, middle ages and vegetable
    assert ml == {"rice": "നെല്ല്", "groundnut": "നിലക്കടല", "sugarcane": "കരിമ്പ്", "maize": "ചോളം", "onion": "സവാള"}
    app = json.load(open(ROOT / "frontend/src/locales/ml-IN.json", encoding="utf-8"))
    assert all(app["cn_" + c] == w for c, w in ml.items())
    assert "mustard" in g.not_now(4) and "okra" not in g.not_now(3)


def test_a_dry_month_without_water_is_not_given_a_crop(monkeypatch):
    seen = []
    monkeypatch.setattr(chat, "_llm", lambda s, *a, **k: (seen.append(s) or json.dumps({"reply": "Get the field ready."}), "test"))
    P.advise({"why": "nothing_fits", "text": "x", "district": VID["id"], "month": 3, "water": "rainfed"})
    P.advise({"why": "nothing_fits", "text": "x", "district": VID["id"], "month": 3, "water": "irrigated"})
    assert "summer ploughing" in seen[0] and "summer ploughing" not in seen[1]


def test_how_many_days_is_answered_and_not_turned_into_a_form(monkeypatch):
    monkeypatch.setattr(chat, "_llm", lambda *a, **k: (json.dumps({"intent": "harvest", "crop": "groundnut"}), "test"))
    r = P.understand({"text": "நிலக்கடலை எத்தனை நாளில் அறுவடை?", "lang": "ta-IN"})
    assert r["kind"] == "chat" and r["intent"] is None
    assert P.understand({"text": "How much groundnut will I harvest?"})["intent"] == "harvest"


def test_i_did_not_understand_gets_the_last_answer_again(monkeypatch):
    for said, lang in (("illa enaku puriyala", "ta-IN"), ("\u0baa\u0bc1\u0bb0\u0bbf\u0baf\u0bb2", "ta-IN"), ("samajh nahi aaya", "hi-IN"), ("I didn't understand", "en-IN")):
        r = P.understand({"text": said, "lang": "en-IN"})                       # needs no AI
        assert (r["kind"], r["lang"]) == ("again", lang), said
    for said in ("I don't understand why my leaves turn yellow", "what should I sow", "I can clear weeds", "enaku puriyuthu"):
        assert not P.not_clear(said), said
    seen = []
    said = [{"role": "assistant", "content": "Soybean leaves you the most money in a poor year. In a bad year you may lose \u20b97,100 per acre."}]
    answers = ["Soybean is safest. You may lose \u20b99,000.", "Soybean is safest. In a bad year you may lose \u20b97,100."]
    chat = P.chat_mod()
    monkeypatch.setattr(chat, "_llm", lambda s, m, **k: (seen.append(s), (json.dumps({"reply": answers[(len(seen) - 1) % 2]}), "x"))[1])
    r = P.advise({"why": "again", "text": "x", "lang": "en-IN", "history": said})
    assert r["available"] and "7,100" in r["reply"] and "9,000" not in r["reply"]
    assert "FACTS" not in seen[0] and "7,100" in seen[0]                         # nothing else to make new advice from
    monkeypatch.setattr(chat, "_llm", lambda *a, **k: (json.dumps({"reply": "\u0b9a\u0bb0\u0bbf, \u0b9a\u0bcb\u0baf\u0bbe\u0baa\u0bc0\u0ba9\u0bcd. Harvest: not sure."}), "x"))
    assert not P.advise({"why": "again", "lang": "ta-IN", "history": said})["available"]      # the phone then says its own sentences


def test_a_talk_is_spoken_on_every_device():
    read = lambda f: (ROOT / "frontend" / "src" / f).read_text(encoding="utf-8")
    assert "LS.get('talkVoice', true) !== false" in read("forecast.js")
    assert "talkOn() && !more.quiet" in read("components/AskAnna.jsx")
    assert "autoRead" not in read("components/AskAnna.jsx") + read("components/Talk.jsx")      # that setting is off on computers
