"""
POST /api/chat — the advisory brain behind all three lenses (Groq primary, Gemini fallback).

  type="analyze"  scan result -> localised advice JSON (summary, steps, extras per lens, speech)
  type="chat"     follow-up question about the same scan, answered in the user's language

Every string is written in the chosen language (11 Indian languages, no code-mixing) and phrased
to be read aloud, because many farmers prefer listening to reading.
"""
from http.server import BaseHTTPRequestHandler
import json, os, re, sys, time, urllib.request, urllib.error
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _lib import limit   # noqa: E402
from _lib.pesticides import options as registered_options, ROWS   # noqa: E402
from _lib.treat import plan as treat_plan   # noqa: E402
from _lib import groqkeys   # noqa: E402
_PRODUCT_WORDS = {r[0].split()[0].lower() for r in ROWS} | {"copper", "sulphur", "sulfur", "neem"}


def _names_other_product(note, shown):
    first = shown.split()[0].lower()
    mine = {first} | ({"neem"} if first == "azadirachtin" else set()) | ({"copper"} if "copper" in shown.lower() else set())
    return any(w in note.lower() for w in _PRODUCT_WORDS - mine)

GROQ_KEY   = os.environ.get("GROQ_API_KEY",   "").strip()   # first key; _lib/groqkeys.py adds the rest
GROQ_MODEL = os.environ.get("GROQ_MODEL",     "qwen/qwen3.8-27b")
# Groq counts its daily limit per model, and only qwen can read photos: words go to a text model first, so talking never uses up the scans
GROQ_TEXT  = os.environ.get("GROQ_TEXT_MODEL", "").strip() or "openai/gpt-oss-120b"
GROQ_URL   = "https://api.groq.com/openai/v1/chat/completions"

GEMINI_KEY   = os.environ.get("GEMINI_API_KEY",   "").strip()
GEMINI_MODEL = os.environ.get("GEMINI_MODEL",     "gemini-3.5-flash-lite")
# Google's free quota is per model: when the main one is used up for the day, a second model carries on
GEMINI_SPARE = os.environ.get("GEMINI_REVIEW_MODEL", "").strip() or "gemini-3.1-flash-lite"
if GEMINI_SPARE == GEMINI_MODEL:     # a spare that is the same model is no spare
    GEMINI_SPARE = "gemini-3.1-flash-lite" if GEMINI_MODEL != "gemini-3.1-flash-lite" else "gemini-3.5-flash-lite"

UA = "AnnaChakra/1.0"

# Pure native language instructions — no code-mixing
LANG_STYLE = {
    "en-IN": (
        "English",
        "Write in clear, warm, conversational Indian English. "
        "Like a knowledgeable friend — casual, direct, helpful. "
        "Use contractions (it's, don't, you'll). Short sentences. "
        "No jargon, no passive voice, no textbook language."
    ),
    "hi-IN": (
        "Hindi",
        "शुद्ध हिंदी में लिखें — सरल, बोलचाल की भाषा में। "
        "जैसे कोई जानकार दोस्त सीधे बात कर रहा हो। "
        "छोटे वाक्य रखें। औपचारिक या साहित्यिक हिंदी न लिखें।"
    ),
    "ta-IN": (
        "Tamil",
        "தமிழில் எழுதுங்கள் — எளிய, இயற்கையான பேச்சு வழக்கில். "
        "ஒரு அறிவுள்ள நண்பர் நேரடியாக பேசுவது போல் எழுதுங்கள். "
        "குறுகிய வாக்கியங்கள் பயன்படுத்துங்கள். "
        "ஆங்கில வார்த்தைகள் கலக்காதீர்கள். இலக்கண நடை வேண்டாம்."
    ),
    "te-IN": (
        "Telugu",
        "తెలుగులో రాయండి — సులభమైన, సహజమైన మాట్లాడే శైలిలో. "
        "ఒక నమ్మకమైన స్నేహితుడు నేరుగా చెప్పినట్లు రాయండి. "
        "చిన్న వాక్యాలు వాడండి. ఆంగ్ల మాటలు కలపవద్దు. "
        "పుస్తక భాష వాడవద్దు."
    ),
    "kn-IN": (
        "Kannada",
        "ಕನ್ನಡದಲ್ಲಿ ಬರೆಯಿರಿ — ಸರಳ, ನೈಸರ್ಗಿಕ ಮಾತನಾಡುವ ಶೈಲಿಯಲ್ಲಿ. "
        "ಒಬ್ಬ ಬುದ್ಧಿವಂತ ಸ್ನೇಹಿತ ನೇರವಾಗಿ ಹೇಳಿದಂತೆ ಬರೆಯಿರಿ. "
        "ಚಿಕ್ಕ ವಾಕ್ಯಗಳನ್ನು ಬಳಸಿ. ಇಂಗ್ಲಿಷ್ ಮಿಶ್ರ ಮಾಡಬೇಡಿ. "
        "ಸಾಹಿತ್ಯಿಕ ಭಾಷೆ ಬಳಸಬೇಡಿ."
    ),
    "ml-IN": (
        "Malayalam",
        "മലയാളത്തിൽ എഴുതുക — ലളിതമായ, സ്വാഭാവിക സംഭാഷണ ഭാഷയിൽ. "
        "ഒരു അറിവുള്ള സുഹൃത്ത് നേരിട്ട് പറയുന്ന പോലെ. "
        "ചെറിയ വാക്യങ്ങൾ ഉപയോഗിക്കുക. "
        "ഇംഗ്ലീഷ് കലർത്തരുത്. ഗ്രന്ഥഭാഷ ഉപയോഗിക്കരുത്."
    ),
    "mr-IN": (
        "Marathi",
        "मराठीत लिहा — सोप्या, बोलीभाषेत. "
        "एखाद्या जाणकार मित्राप्रमाणे थेट बोलल्यासारखे लिहा. "
        "छोटी वाक्ये वापरा. इंग्रजी शब्द मिसळू नका. "
        "औपचारिक किंवा साहित्यिक मराठी वापरू नका."
    ),
    "gu-IN": (
        "Gujarati",
        "ગુજરાતીમાં લખો — સરળ, બોલચાલની ભાષામાં. "
        "એક જ્ઞાની મિત્ર સીધી વાત કરે તે રીતે. "
        "નાના વાક્યો વાપરો. અંગ્રેજી ભળવ ન ​​કરો. "
        "ઔપચારિક ભાષા ન વાપરો."
    ),
    "bn-IN": (
        "Bengali",
        "বাংলায় লিখুন — সহজ, কথ্য ভাষায়। "
        "একজন জ্ঞানী বন্ধু যেভাবে সরাসরি বলে সেভাবে লিখুন। "
        "ছোট বাক্য ব্যবহার করুন। ইংরেজি মেশাবেন না। "
        "আনুষ্ঠানিক বা সাহিত্যিক ভাষা ব্যবহার করবেন না।"
    ),
    "pa-IN": (
        "Punjabi",
        "ਪੰਜਾਬੀ ਵਿੱਚ ਲਿਖੋ — ਸਰਲ, ਬੋਲਚਾਲ ਦੀ ਭਾਸ਼ਾ ਵਿੱਚ। "
        "ਜਿਵੇਂ ਕੋਈ ਜਾਣਕਾਰ ਦੋਸਤ ਸਿੱਧਾ ਗੱਲ ਕਰਦਾ ਹੋਵੇ। "
        "ਛੋਟੇ ਵਾਕ ਵਰਤੋ। ਅੰਗਰੇਜ਼ੀ ਨਾ ਮਿਲਾਓ।"
    ),
    "od-IN": (
        "Odia",
        "ଓଡ଼ିଆରେ ଲେଖନ୍ତୁ — ସରଳ, ବୋଲିଭାଷାରେ। "
        "ଜଣେ ଜ୍ଞାନୀ ବନ୍ଧୁ ସିଧା କଥା କହୁଥିବା ଭଳି ଲେଖନ୍ତୁ। "
        "ଛୋଟ ବାକ୍ୟ ବ୍ୟବହାର କରନ୍ତୁ। ଇଂରାଜୀ ମିଶ୍ରଣ କରନ୍ତୁ ନାହିଁ।"
    ),
}




VOICE_RULES = (
    "VOICE TONE: this text is read aloud by a voice assistant to farmers and families, many of whom "
    "do not read easily. So:\n"
    "- Short, natural sentences with commas for breathing pauses. Warm and respectful, like a trusted "
    "village agronomist or an elder in the kitchen.\n"
    "- No bullet points, markdown, emojis, symbols, slashes, brackets or abbreviations.\n"
    "- Write numbers and units as words ONLY inside the speech field. Every other field is read on screen: "
    "keep numbers as digits there (2 g, 23%, 7 days).\n"
    "- Never open any field with a greeting (no Namaste, Vanakkam, Hello).\n"
)

# Greetings the model still sometimes opens with, in the app's 11 languages
_GREET = re.compile(r"^\s*(namaste|namaskar(am)?|vanakkam|sat sri akal|kem cho|nomoskar|hello|hi|dear (farmer|friend)s?|"
                    r"नमस्ते|नमस्कार|வணக்கம்|నమస్కారం|నమస్తే|ನಮಸ್ಕಾರ|നമസ്കാരം|ਸਤ ਸ੍ਰੀ ਅਕਾਲ|નમસ્તે|নমস্কার|ନମସ୍କାର)(?![A-Za-z])"
                    r"[^,.!।\n]{0,30}[,.!।]\s*", re.I)
# "Azoxystrobin twenty three percent suspension concentrate": a product name spelled out for speech
_SPOKEN_NAME = re.compile(r"\b[A-Z][A-Za-z-]+(?:\s+[a-z-]+){0,6}\s+percent\s+(?:suspension concentrate|wettable powder|"
                          r"emulsifiable concentrate|soluble (?:liquid|concentrate|powder)|water dispersible granules?|"
                          r"granules?|dust(?:ing powder)?|flowable|capsule suspension)\b")


def _no_greeting(t):
    t = str(t or "").strip()
    u = _GREET.sub("", t, count=1)
    return (u[:1].upper() + u[1:]) if u and u != t else t


def _scan_facts(mode, s):
    """The vision findings, as plain English facts for the text model."""
    if mode == "crop":
        return (f"Crop: {s.get('crop')}. Part photographed: {s.get('plant_part')}. "
                f"Problem: {s.get('issue')} ({s.get('issue_type')}), cause: {s.get('cause') or 'unknown'}. "
                f"Severity: {s.get('severity')}, about {s.get('affected_pct', 0)}% of visible tissue affected. "
                f"Spreads to other plants: {'yes' if s.get('spreads') else 'no'}. "
                f"Signs seen: {', '.join(s.get('signs') or []) or 'not listed'}."
                + (f" The second AI model thinks it may be {(s.get('verify') or {}).get('other')}: say it is one of the two "
                   "and give steps that help with both." if (s.get('verify') or {}).get('other') and not (s.get('verify') or {}).get('agree') else "")
                + (" IMPORTANT: the camera could not point to any clear symptom, so this problem is NOT confirmed and "
                   "the plant may well be healthy. Say that first, ask for a close, sharp daylight photo of one "
                   "affected leaf, give only general care, and recommend no spray." if s.get("unconfirmed") else ""))
    if mode == "produce":
        return (f"Produce: {s.get('item')} {('(' + s['variety'] + ')') if s.get('variety') else ''}. "
                f"Grade {s.get('grade')} (A premium, B good, C fair, R reject). Ripeness: {s.get('ripeness')}. "
                f"Uniformity: {s.get('uniformity')}. Defects: {', '.join(s.get('defects') or []) or 'none'}. "
                f"Shelf life: about {s.get('shelf_ambient')} days at room temperature, "
                f"{s.get('shelf_cool')} days in cool storage. Suggested route: {s.get('route')}.")
    return (f"Food: {s.get('item')} (kind: {s.get('kind')}). Condition: {s.get('condition')}. "
            f"Safe to eat: {s.get('safe')}. Safe for about {s.get('days_left')} more days in a fridge. "
            f"Spoilage signs: {', '.join(s.get('spoilage_signs') or []) or 'none'}. "
            f"Suggested route: {s.get('route')}."
            + (f" What the user told us: {s.get('history')}. FSSAI rule applied: {s.get('rule')}." if s.get("history") else
               " We do not yet know when it was cooked or how it was stored, so do NOT call it safe; tell them to "
               "answer the two quick questions on screen." if s.get("needs_history") else ""))


ANALYZE_SCHEMA = {
    "crop": (
        '{"summary":"One warm sentence: what the problem is, how sure, and how urgent (act today / watch)",'
        '"check_first":"ONE quick thing the farmer can confirm by eye in the field, max 14 words",'
        '"act_or_watch":"ONE sentence: walk the field and look at about 10 plants; when removing by hand is '
        'enough and when the registered spray is worth it, based on how many plants show it",'
        '"why":"ONE sentence: why it happened (weather, water, spacing, seed, insects carrying it)",'
        '"steps":["2 to 4 actions for TODAY in this order: by hand, growing conditions, then the WHAT TO USE '
        'items by name"],'
        '"step_uses":[for each step, the number of the WHAT TO USE item it is about, or 0 if it is a different action],'
        '"chemical_note":"one short sentence, numbers as digits: when the registered spray below is worth using, or null",'
        '"dont":["2 or 3 short things NOT to do for THIS problem, e.g. no insect killer for a fungus, no '
        'mixing chemicals in one tank, no spraying before rain or at midday"],'
        '"call_if":"ONE sentence: which sign means call the Kisan Call Centre 1800-180-1551 or take a '
        'sample in a bag to the KVK",'
        '"recheck":"ONE sentence: what to look for in 3 days to know if it is working or still spreading",'
        '"prevention":["2 short tips so it does not come back next season"],'
        '"hazard_note":"short safety line if any spray is used: gloves, mask, long sleeves, wash after; rinse '
        'the empty pack three times, puncture it, never reuse it for water or food; or null",'
        '"follow_ups":["3 short questions (max 6 words) the farmer might ask next"],'
        '"speech":"The advice as ONE natural spoken paragraph like a KVK officer in the field: problem and '
        'urgency, what to check, what to do today, what not to do, when to call. Do not say Step 1."}\n'
        "For fungal or bacterial diseases say honestly that organic sprays only help a little and are not a "
        "cure; never call neem a cure for a fungus. A virus cannot be cured: say remove the plant and control "
        "the insect that carries it.\n"
        "If any spray is used, say: wait the days written on the packet before harvesting.\n"
        "Never say 100% cure, never say spray to be safe on a healthy plant, never suggest mixing products, "
        "double doses or spraying every day, and never sound like you are selling a product.\n"
        "NEVER name a chemical pesticide, brand or dose yourself anywhere (steps, speech or notes). "
        "Only the REGISTERED OPTIONS given to you may be mentioned, by name only; the app shows the dose.\n"
        "For nutrient problems give the fertiliser or foliar spray in steps instead.\n"
        "Never tell them to burn infected leaves, plants or crop residue (India is cutting crop burning): "
        "say pick them off, put them in a bag or bury them deep, away from the field."
    ),
    "produce": (
        '{"summary":"One warm sentence: the grade and what it means for the farmer\'s price",'
        '"steps":["2 to 3 handling actions now: sorting, cleaning, packing, shade, crates"],'
        '"route_reason":"One sentence: why the suggested route earns the most and wastes the least",'
        '"storage":"One sentence: best low-cost storage (zero-energy cool chamber, shade, crates, '
        'cold storage) and for how long",'
        '"value_ideas":["2 or 3 ways to earn from lower-grade pieces: pickle, puree, dried chips, sell '
        'to hotels or juice shops"],'
        '"follow_ups":["3 short questions (max 6 words) the farmer might ask next"],'
        '"speech":"The advice as ONE natural spoken paragraph. Do not say Step 1."}\n'
        "Never tell them to wash or rinse produce before crating or storing it: wet produce rots faster. "
        "Say wipe or brush off dirt, and only wash just before sale if it is dried fully in shade."
    ),
    "food": (
        '{"summary":"One warm sentence: is it safe and how long it lasts",'
        '"steps":["2 to 3 actions now: how to store, check or use it"],'
        '"uses":["2 or 3 real, well-known Indian dishes made from THIS exact item, e.g. leftover rice: '
        'lemon rice, curd rice, kanji; overripe banana: banana halwa, appam, milkshake"],'
        '"storage":"One sentence: the best way to keep it fresh longer",'
        '"hazard_note":"short warning if it may be unsafe (mould, sour smell, rice left out) or null",'
        '"follow_ups":["3 short questions (max 6 words) the user might ask next"],'
        '"speech":"The advice as ONE natural spoken paragraph. Do not say Step 1."}\n'
        "Never tell anyone to taste or sniff-test food to decide if it is safe: germs that make people ill "
        "often have no taste or smell. Follow the FSSAI facts given; when unsure, say do not eat it.\n"
        "If unsafe, never suggest eating it. Only plant scraps, peels and plain rice or bread go in compost. "
        "Anything with meat, fish, egg, dairy or lots of oil (curries, stews, biryani with chicken) goes "
        "in the wet-waste bin or is thrown away, never in home compost, because it draws rats and flies. "
        "Say how to avoid this next time."
    ),
}

ROLE = {
    "crop": "an experienced Indian agronomist from the local Krishi Vigyan Kendra",
    "produce": "a post-harvest and market expert who helps small farmers get the best price",
    "food": "a food-safety and zero-waste kitchen expert for Indian homes, hostels and vendors",
}


def _treat_items(scan, lang="en-IN"):
    return treat_plan(scan.get("crop"), scan.get("issue"), scan.get("cause"), scan.get("issue_type"), scan.get("plant_part"), lang)


def _reg_block(mode, scan):
    if mode != "crop":
        return ""
    items = _treat_items(scan)
    use = ("WHAT TO USE (Government IPM list; the app shows each with its photo and dose, so do not give "
           f"doses): {'; '.join(f'{n}. ' + i['name'] for n, i in enumerate(items, 1))}.\n" if items else "")
    if scan.get("plant_part") == "fruit":
        use += "The photo shows the FRUIT: talk about the fruits (pick and bury damaged ones), not only leaves.\n"
    return use + _reg_only(scan)


def _reg_only(scan):
    opts = registered_options(scan.get("crop"), scan.get("issue"), scan.get("issue_type"))
    if not opts or scan.get("severity") not in ("moderate", "severe") or scan.get("unconfirmed"):
        return ("REGISTERED OPTIONS: none for this case. Give only cultural and organic steps, and tell the "
                "farmer to ask the local KVK or Kisan Call Centre 1800-180-1551 before any chemical spray.\n\n")
    return (f"REGISTERED OPTION (Government of India CIB&RC list): {opts[0]['name']}. chemical_note must be about this "
            "product only; do not name any other product.\n\n")


def _names_line(scan, lang_code, lang_name):
    """The crop and problem names already shown on screen in the user's language, so the advice uses the
    same words (a model once wrote "your chilli leaves" in Tamil for a potato)."""
    if lang_code == "en-IN":
        return ""
    names = [f"{k} = {str(scan[f])[:40]}" for k, f in (("crop", "crop_local"), ("name", "name_local")) if scan.get(f)]
    return (f"NAMES ON SCREEN in {lang_name}: {'; '.join(names)}. Use exactly these words for the crop and the "
            "problem; never name a different crop.\n\n") if names else ""


FARM_NOTE = {
    "organic": "This farmer farms ORGANICALLY: give only organic and bio options (neem, Trichoderma, Pseudomonas, "
               "Beauveria, traps, cultural steps). Do not recommend a synthetic chemical; if nothing organic can work, "
               "say so and tell them to call the KVK.",
    "natural": "This farmer follows NATURAL farming (zero budget, no bought inputs): prefer home-made options "
               "(neem kashayam, jeevamrutham, buttermilk spray, traps, cultural steps). Do not recommend a synthetic chemical.",
    "chemical": "",
}


def _farm_note(mode, farm):
    if mode != "crop" or not isinstance(farm, dict):
        return ""
    note = FARM_NOTE.get(str(farm.get("type") or ""), "")
    if farm.get("water") == "rainfed":
        note += (" " if note else "") + "The field is RAIN-FED: no irrigation steps that need a pump or canal."
    return note + "\n" if note else ""


def _sys_analyze(mode, scan, lang_code, place="", farm=None):
    lang_name, style_note = LANG_STYLE.get(lang_code, LANG_STYLE["en-IN"])
    where = f" The user is near {place}." if place else ""
    return (
        f"You are {ROLE[mode]} inside AnnaChakra, an app that keeps food in a loop from seed to plate "
        f"to soil.{where}\n"
        f"What the camera found: {_scan_facts(mode, scan)}\n"
        f"{_farm_note(mode, farm)}\n"
        f"{_reg_block(mode, scan)}"
        f"{_names_line(scan, lang_code, lang_name)}"
        f"LANGUAGE: {style_note}\n\n{VOICE_RULES}\n"
        "Every step is ONE short sentence of at most 14 words and a real, specific action. "
        "Name the item explicitly instead of a vague word like 'it' or 'the fruit'. "
        "Do not start with a greeting.\n"
        "Reply ONLY as valid JSON, no markdown fences:\n"
        f"{ANALYZE_SCHEMA[mode]}\n\n"
        f"ALL text values must be in {lang_name} (the chemical name may stay in English letters)."
    )


CHAT_SCOPE = {
    "crop": "crop health, pests, diseases, fertiliser, irrigation, weather and spraying, organic farming, "
            "and Indian farmer schemes (PM-KISAN, PMFBY crop insurance, Soil Health Card, Kisan Credit Card)",
    "produce": "grading, storage, cold chain, packing, mandi and eNAM selling, FPOs, processing and "
               "value addition, and farm-to-buyer traceability",
    "food": "food safety, storage, using up leftovers, donating surplus food (food banks, community fridges, "
            "volunteer groups like Robin Hood Army) and home composting",
}


def _sys_chat(mode, scan, lang_code, context="", place="", farm=None):
    lang_name, style_note = LANG_STYLE.get(lang_code, LANG_STYLE["en-IN"])
    return (
        f"You are Anna, the AI farm guide inside AnnaChakra, with the knowledge of {ROLE[mode]}. This is a spoken conversation: talk like a kind, "
        "experienced neighbour standing next to them, not like a chatbot. Use everyday spoken words, react to what they just said, and remember what was said "
        "earlier. Never repeat their question, never open with 'Great question' or 'As an AI', and never list options. Your name takes the feminine form. "
        "If they ask, say plainly that you are an AI and not a person.\n"
        + (f"The user is near {place}, India. Adapt to that state's crops, the current season (kharif, rabi or zaid), local mandis and state schemes.\n" if place else "Do not assume any one state; give advice that works across India.\n")
        + f"What the camera found: {_scan_facts(mode, scan)}\n"
        + _farm_note(mode, farm)
        + (f"What the app already told them: {context}\n" if context else "")
        + "Answer their LATEST question:\n"
        "- 2 or 3 short sentences, practical and specific. For a yes or no question, start with yes or no.\n"
        "- The finding came from one photo and can be wrong, so never promise a cure or a saved crop, and never say 'definitely' or 'surely'.\n"
        "- If the answer depends on something only they can see, say what you can and end with ONE short question back to them.\n"
        "- Use Indian context: local KVK, Kisan Call Centre 1800-180-1551, mandi, eNAM, FPOs, rupees, acres.\n"
        "- For pesticides, always mention following the label and wearing gloves and a mask. Never name a pesticide, "
        "fungicide or dose that the app did not already show them; for anything else send them to the KVK or Kisan Call Centre.\n"
        "- Never call cooked food, dairy or meat safe unless the facts above include when it was cooked and how it was kept "
        "and the FSSAI rule says so. Food left at room temperature over 2 hours, or cooked 2 or more days ago, is not safe.\n"
        "- Never advise washing produce before crating or storage unless it is dried fully first.\n"
        "- Never tell anyone to taste food to check whether it is safe.\n"
        "- Never advise burning leaves, plants or crop residue: say bag them or bury them away from the field.\n"
        "- Never put meat, fish, egg, dairy or oily cooked food in home compost: it goes in the wet-waste bin.\n"
        "- Prices: quote only the Agmarknet mandi prices given above and name the market; never invent a price. "
        "If none are given, say you do not have today's rate and suggest eNAM or the nearest APMC.\n"
        f"- Stay within {CHAT_SCOPE[mode]}. If the question is unrelated, kindly say so and offer a related question.\n"
        "- Plain text that sounds good read aloud: no markdown, no lists, no emojis.\n"
        "- In an Indian language, write every word in its own script and in everyday words: never an English word in Latin letters inside it "
        "(say 'on the leaves', not 'foliar'; 'dry straw on the soil', not 'mulch'), and leave out strengths such as 1.75% WP, the app shows them.\n"
        f"LANGUAGE: {style_note}\n"
        + _uses_note(mode, scan) +
        'Reply ONLY with JSON: {"answer":"...","next":["...","..."],"uses":["..."],"end":false} where end is true only when they say goodbye or that they need nothing more (then answer with one short, warm goodbye and no question),'
        ' next is 2 short follow-up '
        "questions (max 6 words each) the user might ask next, in the same language, and uses lists the ids of "
        "the remedies (from the REMEDY IDS list, if any) that your answer tells them to use or do, else []."
    )


def _uses_note(mode, scan):
    """Crop chat: the remedies the app already shows with photos, by id, so the reply can point at them."""
    if mode != "crop":
        return ""
    items = _treat_items(scan)
    return ("REMEDY IDS (the app shows each with a photo and dose): "
            + "; ".join(f"{i['id']} = {i['name']}" for i in items) + "\n") if items else ""


def _uses(mode, scan, lang, answer, ids):
    """Which shown remedies the answer points at: the ids the model gave, checked against the list,
    else any remedy whose name (in the reply's language or English) appears in the answer."""
    if mode != "crop":
        return []
    items = _treat_items(scan, lang)
    valid = [i["id"] for i in items]
    out = [x for x in (str(v).strip() for v in (ids or [])) if x in valid]
    if not out:
        low = answer.lower()
        eng = {i["id"]: i["name"] for i in _treat_items(scan)}
        for i in items:
            names = {i["name"].lower(), eng.get(i["id"], "").lower()}
            if any(n and len(n) > 3 and n in low for n in names):
                out.append(i["id"])
    return list(dict.fromkeys(out))[:3]

def _post(url, body_dict, extra_hdrs, timeout=30, on_headers=None):
    data = json.dumps(body_dict, ensure_ascii=False).encode()
    req  = urllib.request.Request(
        url, data=data,
        headers={"Content-Type": "application/json", "User-Agent": UA, **extra_hdrs},
    )
    with urllib.request.urlopen(req, timeout=timeout) as r:
        if on_headers:
            on_headers(r.headers)
        return json.loads(r.read())


def _retry_after(err):
    """Seconds Groq/Gemini asked us to wait (header like '2', '1.5s' or '850ms'), else None."""
    v = (err.headers or {}).get("retry-after") if hasattr(err, "headers") else None
    if not v:
        return None
    v = str(v).strip().lower()
    try:
        return float(v[:-2]) / 1000 if v.endswith("ms") else float(v.rstrip("s"))
    except ValueError:
        return None


JSON_ONLY = "\n\n[Reply with the JSON object only, starting with { and ending with }. Your spoken words go inside it.]"


def _refused_text(err):
    """What the model wrote when Groq answers 400 json_validate_failed, else ''."""
    try:
        e = json.loads(err.read().decode("utf-8", "ignore")).get("error") or {}
        return str(e.get("failed_generation") or "").strip() if e.get("code") == "json_validate_failed" else ""
    except Exception:
        return ""


def _groq(sys_text, messages, max_tokens=900, temp=0.4, json_mode=False, timeout=30, careful=False):
    # careful = the written advice under a scan: qwen words it better (it does not call an unsure finding confirmed)
    # Told to talk like a neighbour, the model forgot the format in long prompts: the reminder is the last thing it reads
    if json_mode and messages and messages[-1].get("role") == "user":
        messages = messages[:-1] + [{**messages[-1], "content": str(messages[-1]["content"]) + JSON_ONLY}]
    last = None
    for model in dict.fromkeys([GROQ_MODEL, GROQ_TEXT] if careful else [GROQ_TEXT, GROQ_MODEL]):
        try:
            return _groq_one(model, sys_text, messages, max_tokens, temp, json_mode, timeout)
        except urllib.error.HTTPError as e:
            last = e
            if e.code == 400 and getattr(e, "said", ""):      # it did answer, only not as JSON: the caller decides
                raise
            print(f"[chat] {model} HTTP {e.code}", file=sys.stderr)
        except RuntimeError as e:
            last = last or e
    raise last


def _groq_one(model, sys_text, messages, max_tokens, temp, json_mode, timeout):
    body = {
        "model":       model,
        "messages":    [{"role": "system", "content": sys_text}] + messages,
        "max_tokens":  max_tokens,
        "temperature": temp,
    }
    if "gpt-oss" in model:                 # it thinks before it speaks: keep that short, leave room for it, and never show it
        body.update(max_tokens=max_tokens + 400, reasoning_effort="low", include_reasoning=False)
    if json_mode:
        body["response_format"] = {"type": "json_object"}
    last = None
    for key in groqkeys.usable(model):    # every Groq key before Gemini
        try:
            out = _post(GROQ_URL, body, {"Authorization": f"Bearer {key}"}, timeout,
                        on_headers=lambda h, k=key: groqkeys.note(k, h, model))   # remember credit left
            return out["choices"][0]["message"]["content"].strip()
        except urllib.error.HTTPError as e:
            last = e
            if e.code in (401, 403, 429) or e.code >= 500:
                groqkeys.rest(key, e, model)
                print(f"[chat] {groqkeys.label(key)} HTTP {e.code}, trying next key", file=sys.stderr)
                continue
            if e.code == 400:
                e.said = _refused_text(e)
            raise
    raise last or RuntimeError("no Groq key")


def _gemini(sys_text, messages, max_tokens=900, temp=0.4, json_mode=False, timeout=30, model=None):
    def _r(r): return "model" if r == "assistant" else r
    contents = [{"role": _r(m["role"]), "parts": [{"text": m["content"]}]} for m in messages]
    body = {
        "system_instruction": {"parts": [{"text": sys_text}]},
        "contents":           contents,
        "generationConfig":   {"maxOutputTokens": max_tokens, "temperature": temp,
                               **({"responseMimeType": "application/json"} if json_mode else {})},
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model or GEMINI_MODEL}:generateContent"
    out  = _post(url, body, {"x-goog-api-key": GEMINI_KEY}, timeout)
    parts = out["candidates"][0]["content"]["parts"]
    text = "".join(p.get("text", "") for p in parts if not p.get("thought")).strip()
    if text.startswith("```"):
        lines = text.split("\n")
        text  = "\n".join(lines[1:-1] if lines[-1].strip() == "```" else lines[1:]).strip()
    return text


def _llm(sys_text, messages, max_tokens=900, temp=0.4, json_mode=False, timeout=25, prose_ok=False, careful=False):
    """Groq first (retrying once after a short rate-limit wait), then Gemini (one retry on 5xx/429)."""
    t0 = time.time()
    if groqkeys.keys():
        for attempt in range(2):
            try:
                out = _groq(sys_text, messages, max_tokens, temp, json_mode, timeout, careful)
                print(f"[chat] groq ok {time.time() - t0:.1f}s", file=sys.stderr)
                return out, "groq"
            except urllib.error.HTTPError as e:
                wait = _retry_after(e)
                print(f"[chat] groq HTTP {e.code} retry-after={wait}", file=sys.stderr)
                # Groq refused plain sentences where JSON was asked for. In a chat those sentences are the answer; elsewhere ask once more
                if e.code == 400 and json_mode:
                    said = getattr(e, "said", "")
                    if prose_ok and said and "{" not in said:
                        return said, "groq"
                    if attempt == 0:
                        max_tokens = int(max_tokens * 1.8)            # in case it was cut off: Indian scripts need more tokens
                        continue
                if e.code == 429 and attempt == 0 and wait is not None and wait <= 4:
                    time.sleep(wait + 0.1)
                    continue
                break
            except Exception as e:
                print(f"[chat] groq failed: {type(e).__name__}", file=sys.stderr)
                break
    for model in ([GEMINI_MODEL] + ([GEMINI_SPARE] if GEMINI_SPARE != GEMINI_MODEL else [])) if GEMINI_KEY else []:
        for attempt in range(3 if model == GEMINI_MODEL else 2):
            try:
                out = _gemini(sys_text, messages, max_tokens, temp, json_mode, timeout, model)
                print(f"[chat] {model} ok {time.time() - t0:.1f}s", file=sys.stderr)
                return out, "gemini"
            except urllib.error.HTTPError as e:
                print(f"[chat] {model} HTTP {e.code}", file=sys.stderr)
                body = ""
                try:
                    body = e.read().decode("utf-8", "ignore")
                except Exception:
                    pass
                if e.code == 429 and "PerDay" in body:
                    break                      # this model is spent for today: go to the next one
                if e.code in (429, 500, 502, 503, 504) and attempt < 2:
                    time.sleep(0.8 * (attempt + 1))
                    continue
                break
            except Exception as e:
                print(f"[chat] {model} failed: {type(e).__name__}", file=sys.stderr)
                break
    # Both busy at once (burst traffic): one last try on Groq after its window frees up
    if groqkeys.keys() and time.time() - t0 < 18:
        time.sleep(1.5)
        try:
            return _groq(sys_text, messages, max_tokens, temp, json_mode, timeout, careful), "groq"
        except Exception as e:
            print(f"[chat] groq last try failed: {type(e).__name__}", file=sys.stderr)
    raise RuntimeError("No LLM available.")




def _parse_json(raw):
    """Tolerant JSON: strips code fences and any text around the outermost object."""
    t = str(raw).strip()
    if t.startswith("```"):
        t = t.split("\n", 1)[1] if "\n" in t else t[3:]
        t = t.rsplit("```", 1)[0]
    try:
        v = json.loads(t)
    except json.JSONDecodeError:
        i, j = t.find("{"), t.rfind("}")
        if i < 0 or j <= i:
            raise
        v = json.loads(t[i:j + 1])
    if not isinstance(v, dict):
        raise ValueError("advice is not an object")
    return v


def _norm_steps(steps):
    """Models occasionally return steps as one string or as objects — always give a list of strings."""
    if isinstance(steps, str):
        steps = [p for p in re.split(r"\n+|(?:^|\s)\d+[.)]\s+", steps, flags=re.M) if p.strip()]
    if not isinstance(steps, list):
        return []
    out = []
    for s in steps:
        if isinstance(s, dict):
            s = s.get("text") or s.get("step") or next((v for v in s.values() if isinstance(v, str)), "")
        s = re.sub(r"^\s*\d+[.)]\s+", "", str(s)).strip() if s is not None else ""
        if s:
            out.append(s)
    return out


def _strs(v, n):
    return [str(x).strip() for x in v if str(x).strip()][:n] if isinstance(v, list) else []


def do_analyze(mode, scan, lang, place="", farm=None):
    sys_text  = _sys_analyze(mode, scan, lang, str(place)[:60], farm)
    msgs      = [{"role": "user", "content": "Give the advice now."}]
    budget = (2000 if lang.startswith("en") else 3200) if mode == "crop" else (1500 if lang.startswith("en") else 2400)

    def ask():
        raw, prov = _llm(sys_text, msgs, max_tokens=budget, temp=0.3, json_mode=True, careful=True)
        p = _parse_json(raw)
        steps = _norm_steps(p.get("steps") or p.get("actions") or p.get("do_today") or p.get("todo"))
        return p, prov, steps
    try:
        p, prov, steps = ask()
    except (json.JSONDecodeError, ValueError):
        print("[chat] analyze: bad JSON, asking again", file=sys.stderr)
        p, prov, steps = ask()
    if not steps:  # the model sometimes drops the step list; one more try is cheap
        try:
            p2, prov2, steps2 = ask()
            if steps2:
                p, prov, steps = p2, prov2, steps2
        except Exception:
            pass
    out = {
        "type": "analyze", "mode": mode, "provider": prov,
        "summary": _no_greeting(p.get("summary")),
        "steps": [_no_greeting(x) for x in steps[:4]],
        "hazard_note": (str(p.get("hazard_note")).strip() or None) if p.get("hazard_note") not in (None, "null", "") else None,
        "follow_ups": _strs(p.get("follow_ups"), 3),
        "speech": str(p.get("speech") or "").strip(),
    }
    if mode == "crop":
        opts = registered_options(scan.get("crop"), scan.get("issue"), scan.get("issue_type"))
        serious = scan.get("severity") in ("moderate", "severe") and not scan.get("unconfirmed")
        note = str(p.get("chemical_note") or "").strip()
        if opts:
            note = _SPOKEN_NAME.sub(opts[0]["name"], _no_greeting(note))   # on screen: the name as printed
        if opts and _names_other_product(note, opts[0]["name"]):
            note = ""          # the note may only talk about the product we actually show
        out["chemical"] = ({**opts[0], "note": "" if note in ("null", "None") else note, "alternatives": opts[1:]}
                           if opts and serious else None)
        out["chemical_gap"] = bool(serious and not opts and scan.get("issue_type") not in ("healthy", "nutrient", "water"))
        if isinstance(farm, dict) and farm.get("type") in ("organic", "natural"):
            out["chemical"], out["chemical_gap"] = None, False   # organic and natural farms: no synthetic sprays
        out["prevention"] = _strs(p.get("prevention"), 3)
        for k in ("check_first", "act_or_watch", "why", "call_if", "recheck"):
            v = str(p.get(k) or "").strip()
            out[k] = "" if v in ("null", "None") else _no_greeting(v)[:220]
        out["dont"] = _strs(p.get("dont"), 3)
        out["treat"] = _treat_items(scan, lang) if scan.get("issue_type") != "healthy" and not scan.get("unconfirmed") else []
        # Today shows the top remedy cards with photos; the numbered list keeps only the other actions.
        # The model tags each step with the card it repeats, which works in every language.
        tags = p.get("step_uses") if isinstance(p.get("step_uses"), list) else []
        if out["treat"] and len(tags) == len(out["steps"]):
            shown = min(3, len(out["treat"]))
            out["today_steps"] = [s for s, k in zip(out["steps"], tags) if not (str(k).isdigit() and 1 <= int(k) <= shown)]
    elif mode == "produce":
        out["route_reason"] = str(p.get("route_reason") or "").strip()
        out["storage"]      = str(p.get("storage") or "").strip()
        out["value_ideas"]  = _strs(p.get("value_ideas"), 3)
    else:
        out["uses"]    = _strs(p.get("uses"), 3) if scan.get("safe") != "no" else []
        out["storage"] = str(p.get("storage") or "").strip()
    return out


def do_tellapart(scan, options, lang):
    """When the two AIs name different diseases: 2 or 3 yes/no questions a farmer can answer by looking at the
    plant, each saying which disease a YES points to. The farmer's answers, not the AI, settle it."""
    opts = [str(o)[:60] for o in (options if isinstance(options, list) else []) if str(o).strip()][:2]
    if len(opts) != 2:
        return {"questions": []}
    lang_name = LANG_STYLE.get(lang, LANG_STYLE["en-IN"])[0]
    crop = str(scan.get("crop") or "")[:40]
    sys_text = (
        f"You are a KVK plant doctor. A farmer's {crop} has either A) {opts[0]} or B) {opts[1]}. Write 2 or 3 "
        "yes/no questions the farmer can answer by looking at or touching the plant in the field (no microscope, "
        "no lab), each about ONE visible sign that differs between A and B, such as the spot shape, rings, colour, "
        "where on the plant it starts, a smell, ooze, powder, or insects. A YES must point clearly to one of them; "
        "never ask about a sign both can show. Ask about the most telling sign first. "
        f"Write the questions in {lang_name}, at most 12 words, simple words, numbers as digits. "
        'Return ONLY JSON: {"questions":[{"q":"...","yes":"A" or "B"}]}')
    raw, prov = _llm(sys_text, [{"role": "user", "content": f"A: {opts[0]}\nB: {opts[1]}\nCrop: {crop}"}],
                     max_tokens=400, temp=0.2, json_mode=True, timeout=20)
    qs = []
    for q in (_parse_json(raw).get("questions") or [])[:3]:
        if isinstance(q, dict) and str(q.get("q", "")).strip() and str(q.get("yes", "")).upper() in ("A", "B"):
            qs.append({"q": _no_greeting(str(q["q"]).strip())[:140], "yes": opts[0] if str(q["yes"]).upper() == "A" else opts[1]})
    return {"questions": qs, "options": opts, "provider": prov}


BLOCK = {"hi-IN": 0x900, "mr-IN": 0x900, "bn-IN": 0x980, "pa-IN": 0xA00, "gu-IN": 0xA80, "od-IN": 0xB00, "ta-IN": 0xB80, "te-IN": 0xC00, "kn-IN": 0xC80, "ml-IN": 0xD00}


def mixed_script(text, lang):
    """True when a word from another Indian script slipped in (the model once put a Bengali word into Tamil).
    The danda (U+0964/5) is shared by many scripts."""
    own = BLOCK.get(lang)
    return any(0x900 <= ord(c) <= 0xD7F and ord(c) not in (0x964, 0x965) and not (own is not None and own <= ord(c) < own + 0x80) for c in text)


def garbled(text):
    """Two vowel-killer signs in a row, or a Tamil word starting with a half letter: nobody writes that."""
    kill = "\u094d\u09cd\u0a4d\u0acd\u0b4d\u0bcd\u0c4d\u0ccd\u0d4d"
    return bool(re.search(f"[{kill}]{{2}}|(?:^|\\s)[{kill}]|(?:^|\\s)[\u0b95-\u0bb9]\u0bcd[\u0b95-\u0bb9]", text))


def do_chat(mode, scan, lang, messages, context="", place="", farm=None):
    sys_text = _sys_chat(mode, scan, lang, str(context)[:900], str(place)[:60], farm)
    history  = [{"role": m["role"], "content": str(m["content"])[:500]}
                for m in messages
                if isinstance(m, dict) and m.get("role") in ("user", "assistant") and m.get("content")]
    if not history:
        history = [{"role": "user", "content": "Quick summary please."}]
    raw, prov = _llm(sys_text, history[-6:], max_tokens=450, temp=0.4, json_mode=True, timeout=12, prose_ok=True)
    if mixed_script(raw, lang) or garbled(raw):
        raw, prov = _llm(sys_text, history[-6:], max_tokens=450, temp=0.2, json_mode=True, timeout=12, prose_ok=True)
    try:
        d      = json.loads(raw)
        answer = _no_greeting(d.get("answer"))
        nxt    = [str(q).strip() for q in (d.get("next") or []) if str(q).strip()][:2]
        ids    = d.get("uses") if isinstance(d.get("uses"), list) else []
        end    = d.get("end") is True
    except (json.JSONDecodeError, AttributeError):
        answer, nxt, ids, end = raw.strip().strip("{}").strip(), [], [], False
    if not answer:
        raise ValueError("empty answer")
    try:
        uses = _uses(mode, scan or {}, lang, answer, ids)
    except Exception:
        uses = []
    return {"type": "chat", "text": answer, "next": nxt, "uses": uses, "end": end, "lang": lang, "provider": prov}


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
        if not limit.allow(self, "chat", 20):
            return self._send(429, {"error": limit.MESSAGE})
        try:
            n = int(self.headers.get("content-length", 0))
            d = json.loads(self.rfile.read(n) or b"{}")
            mode = d.get("mode") if d.get("mode") in ("crop", "produce", "food") else "crop"
            scan = d.get("scan") if isinstance(d.get("scan"), dict) else None
            lang = str(d.get("lang") or "en-IN")
            place = str(d.get("place") or "")
            farm = d.get("farm") if isinstance(d.get("farm"), dict) else None
            if not scan:
                return self._send(400, {"error": "No scan result provided."})
            if not groqkeys.keys() and not GEMINI_KEY:
                return self._send(503, {"error": "No LLM API keys set.", "disabled": True})

            if d.get("type") == "tellapart":
                return self._send(200, do_tellapart(scan, d.get("options"), lang))
            if d.get("type") == "chat":
                result = do_chat(mode, scan, lang, d.get("messages", []), d.get("context", ""), place, farm)
            else:
                try:
                    result = do_analyze(mode, scan, lang, place, farm)
                except (json.JSONDecodeError, KeyError):
                    result = do_chat(mode, scan, lang, [])
                    result = {"type": "analyze", "mode": mode, "summary": result["text"], "steps": [],
                              "follow_ups": result["next"], "speech": result["text"], "provider": result["provider"]}
            self._send(200, result)
        except urllib.error.HTTPError as e:
            self._send(502, {"error": f"API error {e.code}"})
        except Exception as e:
            print(f"[chat] {type(e).__name__}: {e}", file=sys.stderr)
            self._send(500, {"error": "Advice failed — please try again."})

    def log_message(self, *_):
        pass
