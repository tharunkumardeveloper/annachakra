"""Where is the farm? Farmers say cities, towns, old names and short names; our records are by official district.
Known names are looked up here; any other town is placed on the map and gets its nearest district."""
import json, re, sys, urllib.parse, urllib.request

key = lambda x: re.sub(r"[^a-z]", "", str(x).lower())

# What people say -> the district on our list (spelling as in districts.json) and its state
_A = """
Bengaluru, Bangalore, Bengaluru City, Bangalore City = Bengaluru Urban | Karnataka
Mysore = Mysuru | Karnataka
Mangalore, Mangaluru = Dakshina Kannada | Karnataka
Hubli, Hubballi = Dharwad | Karnataka
Trichy, Tiruchi, Tiruchchirappalli = Tiruchirappalli | Tamil Nadu
Tanjore = Thanjavur | Tamil Nadu
Kovai, Pollachi = Coimbatore | Tamil Nadu
Allahabad = Prayagraj | Uttar Pradesh
Gurgaon = Gurugram | Haryana
Trivandrum = Thiruvananthapuram | Kerala
Calicut = Kozhikode | Kerala
Kochi, Cochin = Ernakulam | Kerala
Vizag, Vishakhapatnam = Visakhapatnam | Andhra Pradesh
Baroda = Vadodara | Gujarat
Hoshangabad = Narmadapuram | Madhya Pradesh
Osmanabad = Dharashiv | Maharashtra
Ahmednagar, Ahmadnagar = Ahilyanagar | Maharashtra
Aurangabad = Chhatrapati Sambhajinagar | Maharashtra
Baramati = Pune | Maharashtra
Bhubaneswar, Bhubaneshwar = Khordha | Odisha
Cuttack, Katak = Kataka | Odisha
Burdwan, Bardhaman, Barddhaman = Purba Bardhaman | West Bengal
Goa, Panaji, Panjim, Margao = South Goa | Goa
Mohali = S.A.S Nagar | Punjab
"""
ALIAS = {}
for _line in _A.strip().splitlines():
    _names, _to = _line.split("=")
    for _n in _names.split(","):
        ALIAS[key(_n)] = [x.strip() for x in _to.split("|")]

# Big cities with no farm district of their own on our list, and Delhi, which people name without a state
POINT = {"mumbai": (19.08, 72.88), "bombay": (19.08, 72.88), "delhi": (28.65, 77.2), "newdelhi": (28.6, 77.2), "chennai": (13.08, 80.27), "madras": (13.08, 80.27),
         "hyderabad": (17.38, 78.47), "kolkata": (22.57, 88.36), "calcutta": (22.57, 88.36), "vijayawada": (16.51, 80.65), "bezawada": (16.51, 80.65), "tirupati": (13.63, 79.42),
         "guwahati": (26.14, 91.74), "siliguri": (26.73, 88.4), "asansol": (23.68, 86.98), "noida": (28.54, 77.39), "greaternoida": (28.47, 77.5),
         "puducherry": (11.93, 79.83), "pondicherry": (11.93, 79.83), "chandigarh": (30.73, 76.78), "cuttack": (20.46, 85.88), "secunderabad": (17.44, 78.5)}
_seen = {}


def locate(name, state=""):
    """(lat, lon, state) of an Indian town, or None. Only the place name is sent."""
    k = (key(name), key(state))
    if k[0] in POINT and not state:
        return POINT[k[0]]
    if k in _seen:
        return _seen[k]
    try:
        q = urllib.parse.urlencode({"name": name, "count": 10, "countryCode": "IN", "language": "en"})
        req = urllib.request.Request("https://geocoding-api.open-meteo.com/v1/search?" + q, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=3) as r:
            hits = json.loads(r.read()).get("results") or []
    except Exception as e:
        print(f"[places] {type(e).__name__}", file=sys.stderr)
        return POINT.get(k[0])
    if state:
        hits = [h for h in hits if key(h.get("admin1")) == key(state)] or []
    # Small places share names across states: only a town with a known population, or a single match, is certain
    sure = sorted((h for h in hits if h.get("population")), key=lambda h: -h["population"]) or (hits if len(hits) == 1 or state else [])
    out = (sure[0]["latitude"], sure[0]["longitude"], sure[0].get("admin1") or "") if sure else POINT.get(k[0])
    if len(_seen) > 500:
        _seen.clear()
    _seen[k] = out
    return out
