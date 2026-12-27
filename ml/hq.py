"""Districts the geocoder does not know by name: look up their headquarters town instead. Appends to districts.csv."""
import json, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlencode
import pandas as pd
sys.path.insert(0, str(Path(__file__).resolve().parent))
from fetch_weather import CACHE, INDIA, get

HQ = {"Prakasam": "Ongole", "Nalanda": "Bihar Sharif", "Purbi Champaran": "Motihari", "Pashchim Champaran": "Bettiah", "Kaimur (Bhabua)": "Bhabua",
      "Lakhisarai": "Lakhisarai", "Palnadu": "Narasaraopet", "Dr. B.R. Ambedkar Konaseema": "Amalapuram", "Ntr": "Vijayawada", "Anakapalli": "Anakapalle",
      "Alluri Sitharama Raju": "Paderu", "Annamayya": "Rayachoti", "Parvathipuram Manyam": "Parvathipuram", "Nayagada": "Nayagarh", "Sirmaur": "Nahan",
      "Koderma": "Kodarma", "Baramulla": "Baramula", "Budgam": "Badgam", "Bandipora": "Bandipura", "East Singhbum": "Jamshedpur", "West Singhbhum": "Chaibasa",
      "Sahebganj": "Sahibganj", "Saraikela Kharsawan": "Saraikela", "North Goa": "Panaji", "South Goa": "Margao", "Cachar": "Silchar", "Kamrup": "Rangia",
      "Kamrup Metro": "Guwahati", "Baksa": "Mushalpur", "Marigaon": "Morigaon", "Sivasagar": "Sibsagar", "Dima Hasao": "Haflong", "Karbi Anglong": "Diphu",
      "Charaideo": "Sonari", "Chirang": "Kajalgaon", "Sribhumi": "Karimganj", "Mahisagar": "Lunavada", "Pauri Garhwal": "Pauri", "Malerkotla": "Maler Kotla",
      "Dadra And Nagar Haveli": "Silvassa", "Phek": "Phek", "Champhai": "Champhai", "Sarangarh-Bilaigarh": "Sarangarh", "Lohit": "Tezu", "East Siang": "Pasighat",
      "Papum Pare": "Itanagar", "Lower Subansiri": "Ziro", "West Siang": "Along", "Senapati": "Senapati"}
d = pd.read_csv(CACHE / "districts.csv")


def look(name):
    try:
        res = json.loads(get("https://geocoding-api.open-meteo.com/v1/search?" + urlencode({"name": HQ[name], "count": 10, "countryCode": "IN"}), 20)).get("results") or []
        st = d[d.district_name == name].state_name.iloc[0].lower()
        res = [x for x in res if INDIA[0] < x["latitude"] < INDIA[1]]
        hit = next((x for x in res if str(x.get("admin1", "")).lower()[:6] == st[:6]), None)
        return name, hit
    except Exception as e:
        return name, None


with ThreadPoolExecutor(5) as ex:
    for name, hit in ex.map(look, HQ):
        if hit:
            d.loc[(d.district_name == name) & d.lat.isna(), ["lat", "lon", "src"]] = [hit["latitude"], hit["longitude"], "hq"]
        else:
            print("still unknown:", name)
d.to_csv(CACHE / "districts.csv", index=False)
print(d.lat.notna().sum(), "of", len(d), "districts have coordinates")
