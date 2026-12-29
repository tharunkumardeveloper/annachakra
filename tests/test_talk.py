"""What went wrong in the owner's own talk with Anna on 29 December 2026, one test for each."""
import json, pathlib, re
import pytest
import chat, predict as P
from _lib import season, guide, treat
from _lib.speakable import speakable, WORDS, CLOCK

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "frontend" / "src"
read = lambda p: (SRC / p).read_text(encoding="utf-8")


@pytest.fixture
def hear(monkeypatch):
    def use(text, d, **b):
        monkeypatch.setattr(chat, "_llm", lambda *a, **k: (json.dumps(d), "test"))
        return P.understand({"text": text, "lang": "ta-IN", **b})
    return use


def test_the_place_they_say_is_used_at_once(hear):
    r = hear("im from chennai", {"intent": "chat", "district": "Chennai", "mine": True, "reply": "Oh, Chennai!"})
    assert r["district"]["name"] == "Thiruvallur" and r["nearest"] and r["place"] == "Chennai" and r["mine"]
    assert abs(r["at"]["lat"] - 13.08) < .1 and r["at"]["name"] == "Chennai"                          # the weather is Chennai's
    assert not hear("onion price in Nashik", {"intent": "price", "crop": "onion", "district": "Nashik", "mine": False})["mine"]
    a = read("components/AskAnna.jsx")
    assert "settle(heard)" in a and a.index("settle(heard);") < a.index("heard.kind === 'chat' && (!(open_")      # also when the sentence was only small talk
    assert "!LS.get('place', null)?.said" in read("App.jsx")                                          # the phone's guess never replaces it
    for f in (SRC / "locales").glob("*.json"):
        assert {"{x}", "{d}"} <= set(re.findall(r"{\w}", json.loads(f.read_text(encoding="utf-8"))["as_near"])), f.name


@pytest.mark.parametrize("said, name", [("im from chennai", "Chennai"), ("I am from Nashik", "Nashik"), ("we live near Karur", "Karur"), ("naan madurai la iruken", "Madurai"), ("chennai-la irukken", "Chennai"), ("main latur se hoon", "Latur")])
def test_the_place_is_heard_even_when_the_ai_only_chats_back(hear, said, name):
    r = hear(said, {"intent": "chat", "reply": "Nice!"})
    assert r["place"] == name and r["mine"] and r["district"]


@pytest.mark.parametrize("said", ["what is the mandi rate", "I am interested in growing tomato", "i am here in the field", "my crop is in flower"])
def test_a_word_is_not_taken_for_a_home(hear, said):
    assert not hear(said, {"intent": "chat", "reply": "Nice!"})["mine"]


def test_the_land_is_understood(hear):
    r = hear("rendu acre, semman, i have both", {"intent": "chat", "acres": 2, "soil": "red", "water": "irrigated", "reply": "ok"})
    assert (r["acres"], r["soil"], r["water"]) == (2, "red", "irrigated")
    assert hear("3", {}, asking="acres")["acres"] == 3                                                 # needs no AI
    assert hear("I am 45 years old", {"intent": "chat", "acres": 45, "reply": "ok"})["acres"] is None
    assert hear("my name is Kumar", {"intent": "chat", "farmer_name": "Kumar", "reply": "ok"})["farmer_name"] == "Kumar"
    assert hear("hello Anna how are you", {"intent": "chat", "farmer_name": "Anna", "reply": "ok"})["farmer_name"] is None


def test_hello_is_greeted_back_and_the_name_asked():
    for hi in ("hey hi", "Hello Anna!", "வணக்கம்", "नमस्ते"):
        assert P.understand({"text": hi, "lang": "ta-IN"})["kind"] == "hello"                          # no AI needed
    a = read("components/AskAnna.jsx")
    assert "t('as_name')" in a and "t('as_name2'" in a and "t('as_back'" in a


def test_bought_the_seed_goes_on_with_the_plan(hear):
    f = {"crop_plan": "chilli: nursery 2027-01-01"}
    r = hear("seri naalu packet vangiten enna pandrathu", {"intent": "needs", "crop": "wheat"}, facts=f)
    assert (r["kind"], r["crop_name"]) == ("grow", None)
    assert hear("I bought wheat seed", {"intent": "needs", "crop": "wheat"}, facts=f)["crop_name"] == "wheat"


def test_a_crop_nobody_said_is_not_used(hear):
    assert hear("naan enna vithaikalam", {"intent": "sow", "crop": "groundnut"})["crop"] is None
    assert hear("puzhu iruku nga", {"intent": "pest", "pest": "worm", "crop": "groundnut"})["crop_name"] is None
    assert hear("kadalai la puzhu, groundnut", {"intent": "pest", "pest": "worm", "crop": "groundnut"})["crop_name"] == "groundnut"
    assert hear("gehu kitna paani", {"intent": "chat", "crop": "wheat", "reply": "x"})["crop_name"] == "wheat"


TAMIL = [{"role": "user", "content": "hey epdi iruka"}, {"role": "assistant", "content": "நல்லா இருக்கேன்"}]


@pytest.mark.parametrize("said", ["hi how are you", "actually im planning to sow", "i havent chose the soil type yet", "which pest to buy"])
def test_she_follows_the_language_of_the_message(hear, said):
    assert hear(said, {"intent": "chat", "lang": "en-IN", "reply": "x"}, history=TAMIL)["lang"] == "en-IN"


@pytest.mark.parametrize("said, lang", [("talk english", "en-IN"), ("english pls", "en-IN"), ("bro speak english", "en-IN"), ("hindi mein bolo", "hi-IN"), ("தமிழ்ல பேசு", "ta-IN"), ("తెలుగులో మాట్లాడు", "te-IN"),
                                        ("इंग्लिश में बोलो", "en-IN"), ("speak in kannada", "kn-IN"), ("मराठीत बोला", "mr-IN"), ("বাংলায় বলো", "bn-IN"), ("malayalam please", "ml-IN")])
@pytest.mark.parametrize("asking", ["", "acres", "soil"])
def test_a_wish_for_a_language_always_wins(hear, said, lang, asking):
    for ai in ({"intent": "sow"}, {"intent": "unsure"}, {"intent": "chat", "reply": "x", "lang": "ta-IN"}):          # whatever the AI makes of it
        r = hear(said, ai, history=TAMIL, asking=asking)
        assert (r["kind"], r["lang"], r["intent"]) == ("language", lang, None)


def test_tamil_nadu_is_a_place_not_a_language(hear):
    assert hear("im from tamil nadu", {"intent": "chat", "reply": "x"})["kind"] == "chat"


def test_not_understood_gets_new_words_while_a_question_is_open(hear):
    r = hear("what?", {"intent": "again", "reply": "How big is your land, roughly?"}, asking="acres")
    assert r["kind"] == "again" and r["reply"]


def test_the_soil_question_can_be_reopened(hear):
    assert hear("i havent chose the soil type yet", {"intent": "sow"}, history=TAMIL)["back"] == "soil"
    assert hear("red soil", {"intent": "sow", "soil": "red"})["back"] is None


def test_a_tapped_step_is_told_alone():
    cards = (ROOT / "frontend" / "src" / "components" / "AnnaCards.jsx").read_text(encoding="utf-8")
    assert "onClick={() => go(i)}" in cards and "onClick={() => goSub(i)}" in cards and "onSay?.(" in cards


@pytest.mark.parametrize("said, kind", [("I want chilli", "grow"), ("chilli poda poren", "grow"), ("I want to know chilli price", "chat"), ("how much water chilli want", "chat")])
def test_choosing_a_crop_shows_its_plan(hear, said, kind):
    assert hear(said, {"intent": "chat", "crop": "chilli", "reply": "Good choice."})["kind"] == kind


@pytest.mark.parametrize("said", ["naan enna vithaikalam", "enna podalam", "what should I sow", "இப்போ என்ன விதைக்கலாம்", "அடுத்து என்ன பயிர் போடலாம்", "क्या बोऊं", "ఏ పంట వేయాలి", "ಯಾವ ಬೆಳೆ ಬೆಳೆಯಲಿ"])
def test_what_shall_i_sow_is_never_small_talk(hear, said):
    assert hear(said, {"intent": "chat", "reply": "Nice."})["intent"] == "sow"


def test_the_place_is_said_back_only_once():
    s = (ROOT / "frontend" / "src" / "components" / "AskAnna.jsx").read_text(encoding="utf-8")
    assert "[land().place, land().district.name].some" in s      # Chennai and its district Thiruvallur are the same news


@pytest.mark.parametrize("said", ["en vayal kaattu", "show me my farm", "என் வயலைக் காட்டு", "मेरा खेत दिखाओ"])
def test_my_farm_is_not_the_camera(hear, said):
    r = hear(said, {"intent": "open", "screen": "camera"})
    assert (r["kind"], r["screen"]) == ("open", "farm")


@pytest.mark.parametrize("said", ["kinaru iruku", "I have a well", "கிணறு இருக்கு", "कुआं है"])
def test_a_well_is_water_not_a_pest(hear, said):
    r = hear(said, {"intent": "pest", "pest": "unknown"})
    assert r["kind"] is None and r["water"] == "irrigated"


def test_keeping_tomatoes_fresh_is_not_a_shopping_list(hear):
    assert hear("टमाटर कैसे रखें कि खराब न हों", {"intent": "needs", "crop": "tomato"})["kind"] == "chat"


def test_neem_is_not_called_gooseberry():
    d = json.loads((ROOT / "api" / "_lib" / "treat_i18n.json").read_text(encoding="utf-8"))
    assert "നെല്ലിക്ക" not in json.dumps(d["ml-IN"], ensure_ascii=False)
    for lang, rows in d.items():
        for k in ("pheromone", "trichogramma", "nske", "yellow_trap", "light_trap"):                   # the spoken part is in the farmer's letters
            assert not re.search("[a-z]{3}", re.sub(r"\(.*?\)", "", rows[k]["name"]), re.I), (lang, k)
            assert not re.search(r"\bper\b", rows[k]["dose"]), (lang, k)


@pytest.mark.parametrize("said, intent, pest", [("puzhu iruku nga", "spray", "worm"), ("which pest is good?", "chat", "unknown"), ("which pest to buy", "buy", "unknown"), ("i wont spray now but which to buy", "spray", "unknown"),
                                                ("செடியில வெள்ளை ஈ இருக்கு", "chat", "whitefly"), ("पौधे में इल्ली लग गई", "chat", "worm")])
def test_worms_are_not_answered_with_the_weather(hear, said, intent, pest):
    r = hear(said, {"intent": intent, "reply": "x"})
    assert (r["kind"], r["pest"]) == ("pest", pest)


def test_spraying_and_rain_still_go_to_the_weather(hear):
    assert hear("can I spray today?", {"intent": "spray"})["kind"] == "spray"
    assert hear("will it rain tomorrow", {"intent": "chat", "reply": "x"})["screen"] == "weather"
    assert hear("my cow has worms", {"intent": "chat", "reply": "Call 1962."})["kind"] == "chat"


@pytest.mark.parametrize("pest", list(P.PESTS))
def test_help_against_an_insect_comes_from_the_government_lists(pest):
    for crop in ("", "chilli", "rice", "cotton"):
        r = P.pest({"pest": pest, "crop": crop, "lang": "ta-IN"})
        assert r["items"] and all(x["id"] in treat.ITEMS and x["dose"] and x["source_url"].startswith("https://") for x in r["items"])
    assert not any(x["id"] == "remove_fruit" for x in P.pest({"pest": pest, "crop": "rice"})["items"])
    assert P.pest({"pest": "nonsense"})["items"] == []


@pytest.mark.parametrize("state", ["Tamil Nadu", "Punjab", "Maharashtra", "West Bengal", "Assam", "Kerala", "Rajasthan"])
def test_there_is_always_more_than_one_crop_to_compare(state):
    for m in range(1, 13):
        for dry in (False, True):
            got = season.now_here(m, state, "en-IN", dry, "red")
            assert len(got) >= 3, (state, m, dry)
            assert len({x["crop"] for x in got}) == len(got) <= 8


def test_the_soil_mark_is_what_the_guide_says():
    for r in guide.rows():
        for soil in season.SOIL_WORDS:
            if season.fits(r, soil):
                assert re.search(season.SOIL_WORDS[soil], r["soil"], re.I)
    assert season.fits(season.find("onion"), "black") and not season.fits(season.find("onion"), "sandy") and not season.fits(season.find("onion"), "any")


def test_what_a_card_says_is_what_the_plan_says():
    for r in guide.rows():
        c, p = season.card(r, "Tamil Nadu", "en-IN"), season.plan(r["crop"], "Tamil Nadu")
        w = next(s for s in p["steps"] if s["k"] == "water")
        assert c["water"] == ([w["a"], w["b"]] if "a" in w else None), r["crop"]
        assert c["typical"] == ([p["typical"]["low"], p["typical"]["high"]] if p["typical"] else None)


def test_short_forms_are_spoken_in_full():
    assert speakable("60 செ.மீ, 7 AM – 12 PM. 0.9 mm", "ta-IN") == "60 சென்டிமீட்டர், காலை 7 மணி முதல் மதியம் 12 மணி. 0.9 மில்லிமீட்டர்"
    assert speakable("45 से.मी., 20 किग्रा, 5–7 दिन", "hi-IN") == "45 सेंटीमीटर, 20 किलो, 5 से 7 दिन"
    same = "Call 1800-180-1551 on 2026-12-29, 5 goats, KCC."
    assert speakable(same, "en-IN") == same
    assert set(WORDS) == set(CLOCK) and all(len(v.split("|")) == 13 for v in WORDS.values())


def test_the_parts_of_the_app_come_into_the_talk():
    a, app, tabs = read("components/AskAnna.jsx"), read("App.jsx"), read("components/HomeTabs.jsx")
    for screen in ("weather", "compare", "farm"):
        assert f"if (screen === '{screen}') return" in a
    assert "onShow?.('plan')" not in a and "onShow?.('weather')" not in a
    assert "AskAnna mode={store.mode}" in app and "AskAnna mode={mode}" in tabs and "tabs = pc && idle\n" in app      # Anna is on all three pages


def test_every_new_sentence_is_in_every_language():
    en = read("i18n.js")
    keys = re.findall(r"^  ((?:la|so|cp|pe|an|fa|hr|wx|as)_\w+): '", en, re.M)
    assert len(keys) >= 52
    for f in (SRC / "locales").glob("*.json"):
        t = json.loads(f.read_text(encoding="utf-8"))
        assert not [k for k in keys if k not in t], f.name


def test_every_photo_is_free_and_credited():
    d = json.loads(read("cropPhotos.json"))
    pics = ROOT / "frontend" / "public" / "crops"
    for k, v in d.items():
        assert re.match(r"CC0|CC BY|Public domain|PDM|Attribution", v["license"], re.I) and "NC" not in v["license"] and v["page"].startswith("https://commons.wikimedia.org/"), k
        assert (pics / f"{k}.jpg").stat().st_size < 120_000 and (pics / "s" / f"{k}.jpg").stat().st_size < 16_000, k
    assert {p.stem for p in pics.glob("*.jpg")} == set(d)
    for r in guide.rows():
        if r["crop"] != "fodder maize":
            assert r["crop"].replace(" ", "_") + "-crop" in d, r["crop"]


def test_rain_always_comes_with_the_weather_card():
    s = (ROOT / "frontend" / "src" / "components" / "AskAnna.jsx").read_text(encoding="utf-8")
    assert "heard.screen === 'weather' && (!seen.current || !heard.reply)" in s


@pytest.mark.parametrize("said", ["Aa, kekkudhungala?", "Aa sollunga.", "Hello ungalukku kekkudha"])
def test_tamil_in_english_letters_is_not_english(hear, said):
    assert hear(said, {"intent": "chat", "lang": "en-IN", "reply": "x"})["lang"] == "ta-IN"
    assert hear(said, {"intent": "chat", "lang": "ta-IN", "reply": "x"}, lang="en-IN")["lang"] == "ta-IN"


def test_what_she_asks_decides_the_buttons(hear):
    assert hear("I need some guidance", {"intent": "chat", "lang": "en-IN", "reply": "Gladly. What is your name?", "ask": "name"})["ask"] == "name"
    s = (ROOT / "frontend" / "src" / "components" / "AskAnna.jsx").read_text(encoding="utf-8")
    assert "await landFirst()" in s and "talkOnWith(heard)" in s


@pytest.mark.parametrize("name", ["रमेश", "రాజు", "முருகன்", "ಮಂಜುನಾಥ", "സുരേഷ്", "হরিপদ"])
def test_a_name_keeps_its_vowel_signs(hear, name):
    assert hear(name, {"intent": "chat", "reply": "x", "farmer_name": name + "!"})["farmer_name"] == name


def test_a_place_one_letter_off_is_found():
    assert P.place("Mysoree")[0][0]["name"] == "Mysuru" and not P.place("Zzyqwert")[0]
    assert P.spoken_lang("Drip irrigation installation cost for tomato", "en-IN", "ta-IN") == "en-IN"


@pytest.mark.parametrize("said", ["ok", "next", "Done.", "சரி", "हाँ", "తర్వాత", "ಮುಂದೆ", "ശരി", "હા", "হ্যাঁ", "ਹਾਂ", "ହଁ"])
def test_the_next_step_comes_when_they_are_ready(hear, said):
    assert hear(said, {"intent": "chat", "reply": "x"}, asking="step")["kind"] == "next"
    assert hear(said, {"intent": "chat", "reply": "x"})["kind"] != "next"


def test_no_plan_and_which_seed_are_talked_about(hear):
    for said in ("i dont need plan", "epdi vanganum can u gimme some suggestions of seeds to be bought?", "எந்த விதை வாங்கணும்"):
        assert hear(said, {"intent": "buy", "reply": None}, asking="step")["kind"] == "chat", said
    assert hear("i bought it what to do now?", {"intent": "next"}, facts={"crop_plan": "tomato: nursery"}, asking="step")["kind"] == "grow"       # not a reason to skip the step
    assert hear("i bought it what to do now?", {"intent": "chat", "reply": "x"}, facts={"crop_plan": "tomato: nursery"})["bought"]


def test_every_language_has_the_small_steps():
    for f in (ROOT / "frontend" / "src" / "locales").glob("*.json"):
        d = json.loads(f.read_text(encoding="utf-8"))
        assert all(d.get(k) for k in "sb_n1 sb_n2 sb_f1 sb_t1 sb_s1 sb_p1 sb_w1 sb_w2 sb_wa1 sb_hf sb_hg st_intro st_got st_next st_all st_ask1 st_ask2 st_end".split()), f.name
        assert not any(c.isdigit() for k, v in d.items() if k.startswith("sb_") for c in v)


def test_a_place_the_ai_only_knew_is_not_said_back(hear):
    known = {"crop_plan": "tomato: nursery", "my_land": "place Mysuru, 2 acres"}
    assert not hear("i bought it what to do now?", {"intent": "chat", "district": "Mysuru", "reply": "x"}, facts=known, asking="step")["district"]
    assert hear("im from mysuru", {"intent": "chat", "district": "Mysuru", "reply": "x"}, facts=known)["district"]["name"] == "Mysuru"


@pytest.mark.parametrize("said, crop", [("தக்காளி போடணும்", "tomato"), ("टमाटर लगाना है", "tomato"), ("టమాటా వేయాలి", "tomato")])
def test_a_crop_they_choose_starts_the_steps(hear, said, crop):
    assert hear(said, {"intent": "chat", "crop": crop, "reply": "a long talk"})["kind"] == "grow"


def test_no_seed_names_are_made_up():
    s = (ROOT / "api" / "predict.py").read_text(encoding="utf-8")
    assert s.count("NEVER name a variety") == 2 and "Never name a seed variety" in s and "one or two well known varieties" not in s


@pytest.mark.parametrize("said", ["naa eppo harvest pannanum?", "rate venam nga naa eppo harvest pannanum?", "when should i harvest", "எப்போ அறுவடை பண்ணணும்", "कब काटूं", "ఎప్పుడు కోయాలి", "ಯಾವಾಗ ಕೊಯ್ಯಬೇಕು", "কবে কাটব", "ક્યારે કાપણી કરું"])
def test_when_to_harvest_is_never_a_price(hear, said):
    for ai in ("harvest", "price", "chat", "sow"):
        r = hear(said, {"intent": ai, "reply": "x"})
        assert r["kind"] == "ripe" and r["intent"] is None


def test_how_long_ago_they_sowed(hear):
    for said, n in (("2 months ago", 60), ("45 days ago", 45), ("3 weeks", 21), ("60 நாள் ஆச்சு", 60), ("2 महीने पहले", 60)):
        assert hear(said, {"intent": "ripe", "days_ago": 5}, asking="when")["days_ago"] == n, said
    assert hear("ரெண்டு மாசம் ஆச்சு", {"intent": "ripe", "days_ago": 60}, asking="when")["days_ago"] == 60


@pytest.mark.parametrize("said", ["im sorry i said it wrongly", "sorry, I said it wrong", "sorry i told wrong month", "தப்பா சொல்லிட்டேன்", "गलत बता दिया", "తప్పు చెప్పాను"])
def test_a_wrong_answer_can_be_corrected(hear, said):
    for ai in ("chat", "ripe", "next", "again", "cancel"):
        assert hear(said, {"intent": ai, "reply": "x"}, asking="step")["kind"] == "fix"


def test_the_harvest_is_counted_from_the_day_they_sowed():
    import datetime as dt
    sown = P.today() - dt.timedelta(days=60)
    r = P.season({"action": "season", "crop": "tomato", "lang": "en-IN", "sown": sown.isoformat()})
    h = next(s for s in r["steps"] if s["k"] == "harvest")
    assert dt.date.fromisoformat(h["from"]) - sown == dt.timedelta(days=135)                        # 25 in the nursery and 110 in the field, from the crop guide
    with pytest.raises(P.Bad):
        P.season({"crop": "tomato", "sown": (P.today() + dt.timedelta(days=9)).isoformat()})


def test_a_bare_crop_says_nothing_about_the_day(hear):
    assert hear("tomato", {"intent": "ripe", "crop": "tomato", "days_ago": 0, "month": 12}, asking="crop")["days_ago"] is None
    s = (ROOT / "frontend" / "src" / "components" / "AskAnna.jsx").read_text(encoding="utf-8")
    assert "if (!sown) return await question('when')" in s and "open_ === 'when' || named_ || heard.days_ago > 0" in s


def test_a_time_from_earlier_in_the_talk_is_not_taken_again(hear):
    assert hear("sorry, I said it wrong", {"intent": "fix", "days_ago": 60}, asking="step")["days_ago"] is None
    assert hear("sorry it was three months ago", {"intent": "fix", "days_ago": 90}, asking="step")["days_ago"] == 90
    assert hear("மூணு மாசம் ஆச்சு", {"intent": "ripe", "days_ago": 90}, asking="when")["days_ago"] == 90


PLAN = {"crop_plan": "groundnut: field, sow, water, watch, harvest; now at step water"}


@pytest.mark.parametrize("said", ["when should I water it?", "how often do I give water?", "இது எப்போ தண்ணி ஊத்தணும்?", "idhuku eppo thanni oothanum?", "पानी कब देना है?", "kab pani dena hai", "ఎప్పుడు నీరు పెట్టాలి?", "ಯಾವಾಗ ನೀರು ಹಾಕಬೇಕು?"])
@pytest.mark.parametrize("ai", ["sow", "chat", "needs", "grow"])
def test_when_to_water_is_never_answered_with_a_crop_list(hear, said, ai):
    assert hear(said, {"intent": ai, "reply": "x"}, facts=PLAN, asking="step")["kind"] == "irrigate"


def test_rain_and_how_much_water_are_not_the_watering_day(hear):
    assert hear("when will it rain?", {"intent": "chat", "reply": "x"})["kind"] == "chat"
    assert hear("how much water does wheat need?", {"intent": "chat", "crop": "wheat", "reply": "Wheat needs steady water."})["kind"] == "chat"


def test_inside_a_plan(hear):
    r = hear("I bought it, how do I put it in the soil?", {"intent": "step", "step": "sow"}, facts=PLAN, asking="step")
    assert (r["step"], r["bought"]) == ("sow", True)
    assert hear("ரெண்டு வாரம் ஆகுது, இப்போ என்ன பண்ணணும்?", {"intent": "step", "days_ago": 14}, facts=PLAN, asking="step")["days_ago"] == 14
    assert hear("spots came 3 days ago", {"intent": "chat", "days_ago": None, "reply": "x"}, facts=PLAN, asking="step")["days_ago"] is None       # not the sowing day
    assert hear("what about this?", {"intent": "sow"}, facts=PLAN, asking="step")["intent"] is None                                              # never the crop list again
    assert hear("which crop should I sow?", {"intent": "sow"}, facts=PLAN, asking="step")["intent"] == "sow"


def test_last_watering(hear):
    assert hear("3 days ago", {"intent": "irrigate"}, asking="last")["watered_ago"] == 3
    assert hear("yesterday", {"intent": "irrigate", "watered_ago": 1}, asking="last")["watered_ago"] == 1
    assert hear("3 days ago", {"intent": "irrigate", "days_ago": 3}, asking="last")["days_ago"] is None


def test_this_crop_or_that_one_is_talked_about(hear):
    r = hear("will rice be right, or groundnut?", {"intent": "sow", "crop": "rice", "reply": "Groundnut suits your red soil better."}, facts={"crops_shown": "groundnut; tomato"})
    assert r["kind"] == "chat"


@pytest.mark.parametrize("said", ["சரி, நிலக்கடலை போடணும்னா நான் என்ன பண்ணணும் மேம்?", "how do I grow groundnut?", "मूंगफली कैसे उगाएं"])
@pytest.mark.parametrize("ai", ["chat", "sow", "grow"])
def test_how_to_grow_one_crop_is_the_plan(hear, said, ai):
    assert hear(said, {"intent": ai, "crop": "groundnut", "reply": "Transplant it."}, facts={"crops_shown": "groundnut; tomato"})["kind"] == "grow"


@pytest.mark.parametrize("said", ["how do I pick them?", "எப்படி பறிக்கணும்?", "कैसे तोड़ें?"])
def test_how_to_pick_goes_to_that_step_of_the_harvest_talk(hear, said):
    r = hear(said, {"intent": "ripe"}, facts={"crop_plan": "tomato: harvest talk, h_wait, h_ripe, h_pick, h_after; now at step h_wait"}, asking="step")
    assert (r["kind"], r["step"]) == ("step", "h_pick")


def test_days_ago_needs_no_ai_and_brings_no_place(hear):
    bad = {"intent": "chat", "district": "Thiruvallur", "mine": True, "reply": "x"}
    for said, n in (("3 நாள் முன்னாடி", 3), ("2 weeks ago", 14), ("5 दिन पहले", 5)):
        r = hear(said, bad, asking="last", facts={"my_land": "place Thiruvallur"})
        assert (r["watered_ago"], r["district"], r["reply"]) == (n, None, None)
        assert hear(said, bad, asking="when")["days_ago"] == n
    assert hear("நேத்து", {**bad, "intent": "irrigate", "watered_ago": 1}, asking="last", facts={"my_land": "place Thiruvallur"})["district"] is None


def test_a_named_crop_is_the_choice(hear):
    for said in ("cotton", "main kapaas bona chahta hun.", "मैं कपास बोना चाहता हूँ"):
        for ai in ("sow", "grow", "chat"):
            r = hear(said, {"intent": ai, "crop": "cotton", "back": "district", "reply": "x"}, facts={"crops_shown": "tomato; gram", "my_land": "place Bengaluru Urban"})
            assert r["back"] is None, said
            assert r["kind"] == "grow" or (said, ai) == ("cotton", "chat"), (said, ai)


def test_an_answer_about_the_land_does_not_jump_into_the_old_plan(hear):
    for ai in ("step", "irrigate", "grow", "next"):
        r = hear("well", {"intent": ai, "step": "water", "water": "irrigated"}, facts=PLAN, asking="water")
        assert (r["kind"], r["step"], r["water"]) == (None, None, "irrigated")
