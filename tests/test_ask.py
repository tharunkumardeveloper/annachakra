"""Ask Anna: the question flow of the phone (run with node) and the server step that sorts a question into boxes."""
import datetime as dt, json, pathlib, re, shutil, subprocess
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
    asked, s = talk([{"intent": "sow"}, {"district": VID}, {"month": 11}, {"water": "irrigated"}])
    assert asked == ["district", "month", "water", None] and s["district"]["name"] == "Vidisha"
    assert talk([{"intent": "sow", "district": VID, "month": 11, "water": "rainfed"}])[0] == [None]
    assert talk([{"intent": "harvest"}, {"crop": "wheat"}, {"district": VID}, {"month": 11}])[0] == ["crop", "district", "month", None]
    assert talk([{"intent": "price"}, {"crop": "wheat"}, {"district": VID}, {"month": 3}])[0] == ["crop", "district", "sell", None]
    assert talk([{"intent": "harvest", "crop": "other"}])[0] == [None]                                  # an unsupported crop is not interrogated


def test_my_farm_is_not_asked_again():
    farm = {"crop": "wheat", "district": VID, "water": "irrigated", "sown": "2026-11-20"}
    assert talk([{"intent": "sow"}], farm)[0] == ["month"]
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
