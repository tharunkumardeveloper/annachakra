"""
What to use to treat a crop problem: by hand, traps, biological and organic inputs, with the dose and
how to use each one. Chemicals are NOT here: they come only from the CIB&RC table in pesticides.py.

Every dose below is copied from one of two Government of India sources (nothing is from the AI):
  NIPHM  - National Institute of Plant Health Management, "AESA based IPM packages" for tomato, brinjal,
           chilli, okra, mango and banana (https://niphm.gov.in/IPMPackages/), measures for the pests and
           diseases of leaves, fruits, shoots and roots.
  CIBRC  - CIB&RC "Major uses of bio-pesticides" (registered under the Insecticides Act 1968, upto
           31.03.2024), https://ppqs.gov.in/divisions/cib-rc/major-uses-of-pesticides
The NIPHM packages also list chemicals, some since banned (phorate, triazophos, dicofol): we take only
their cultural, mechanical and biological measures. Photos: Wikimedia Commons, credited in the app.
"""
import json, re
from pathlib import Path
from .agri import canon_crop, canon_issue

NIPHM = ("NIPHM AESA-based IPM package", "https://niphm.gov.in/IPMPackages/")
CIBRC = ("CIB&RC major uses of bio-pesticides (31.03.2024)", "https://ppqs.gov.in/divisions/cib-rc/major-uses-of-pesticides")

# kind: hand (by hand / growing conditions), trap, bio (living organisms), neem (botanical)
ITEMS = {
    "remove_leaves": dict(kind="hand", name="Pick off sick leaves",
        what="Removes the source of new spores before they spread to healthy leaves.",
        use="Pick spotted leaves, starting with the lower ones. Put them in a bag and bury deep, away from the field. Never burn.",
        dose="Every 2-3 days", src=NIPHM),
    "remove_fruit": dict(kind="hand", name="Remove damaged fruits and shoots",
        what="Each rotten, bored or wilting fruit and shoot carries the fungus or the larva to the next ones.",
        use="Pick every damaged fruit and the wilted shoot tips. Bag them and bury deep, away from the field. Do this until the last harvest.",
        dose="At regular intervals till final harvest", src=NIPHM),
    "water_base": dict(kind="hand", name="Water at the base, mulch the soil",
        what="Wet leaves and soil splashing onto them spread leaf and fruit diseases.",
        use="Water at the root in the morning, never over the leaves. Spread straw or black mulch sheet (30 micron) so soil does not splash up.",
        dose="Mulch once; water daily at base", src=NIPHM),
    "rogue": dict(kind="hand", name="Pull out virus-sick plants",
        what="A virus cannot be cured. A sick plant keeps feeding the insects that carry it to healthy plants.",
        use="Uproot plants with curled, yellow or mosaic leaves early, bag and bury them. Control whitefly, aphids or thrips at the same time.",
        dose="As soon as seen", src=NIPHM),
    "hot_water_seed": dict(kind="hand", name="Hot-water seed treatment",
        what="Kills the fungus carried inside the seed (Phomopsis in brinjal).",
        use="Take seed from healthy fruits only. Soak in hot water at 50 °C for 30 minutes, then dry in shade before sowing.",
        dose="50 °C for 30 minutes", src=NIPHM),
    "solarise": dict(kind="hand", name="Soil solarisation",
        what="The sun under a plastic sheet heats the soil enough to kill soil-borne fungi, nematodes and insect stages.",
        use="Wet the nursery bed, cover it tightly with a clear 45-gauge (0.45 mm) polythene sheet for three weeks before sowing.",
        dose="3 weeks before sowing", src=NIPHM),
    "fruit_hot_water": dict(kind="hand", name="Hot-water dip after harvest",
        what="Stops anthracnose and stem-end rot from appearing on mangoes while they ripen.",
        use="Dip harvested mangoes in hot water at 52 °C for 4-5 minutes, then dry them in shade.",
        dose="52 °C for 4-5 minutes", src=NIPHM),
    "neem_cake": dict(kind="neem", name="Neem cake in the soil",
        what="Pressed neem seed. In the soil it cuts nematodes and borer damage and also feeds the crop.",
        use="Mix into the soil at transplanting, beside each row.",
        dose="100 kg per acre", src=NIPHM),
    "nske": dict(kind="neem", name="Neem seed kernel extract (NSKE 5%)",
        what="A home-made neem spray that stops insects feeding and laying eggs. Works best on eggs and young larvae and on sucking pests.",
        use="Pound 50 g of dried neem seed kernels per litre of water, soak overnight, filter, add a little soap and spray in the evening.",
        dose="5% (50 g per litre)", src=NIPHM),
    "azadirachtin": dict(kind="neem", name="Azadirachtin 1% EC (neem, 10000 ppm)",
        what="A registered neem insecticide: stops borer larvae feeding and moths laying eggs.",
        use="Spray on the plants in the evening, covering the shoots and young fruits.",
        dose="400-600 ml per acre in 400 L water (1-1.5 ml per litre)", src=NIPHM),
    "neem_powdery": dict(kind="neem", name="Neem oil EC (Azadirachtin 0.03%, 300 ppm)",
        what="A registered neem product for powdery mildew on okra.",
        use="Spray evenly on both sides of the leaves.",
        dose="2-2.5 L per ha in 500 L water (4-5 ml per litre); wait 3 days before picking", src=CIBRC),
    "trichoderma": dict(kind="bio", name="Trichoderma viride 1% WP",
        what="A friendly fungus that grows around the roots and crowds out wilt, root-rot and damping-off fungi.",
        use="Seed: coat 5 g per kg seed. Seedlings: dip roots in 10 g per litre for 15 minutes. Field: mix 1 kg with 25 kg farmyard manure, spread over one acre and water.",
        dose="5 g/kg seed · 10 g/L root dip · 1 kg/acre with FYM", src=NIPHM),
    "pseudomonas_soil": dict(kind="bio", name="Pseudomonas fluorescens 1% WP",
        what="Friendly bacteria that protect roots against wilt and soil-borne disease.",
        use="Treat seed before sowing and apply to the soil with farmyard manure.",
        dose="10 g/kg seed · 2 kg per acre in soil", src=CIBRC),
    "pseudomonas_leaf": dict(kind="bio", name="Pseudomonas fluorescens 1.75% WP (foliar)",
        what="Friendly bacteria registered as a spray against tomato early blight. They slow the disease; they do not cure spots already there.",
        use="Spray evenly on the crop when the first spots appear.",
        dose="3 kg per ha in 500 L water (6 g per litre)", src=CIBRC),
    "ampelomyces": dict(kind="bio", name="Ampelomyces quisqualis 2% WP",
        what="A fungus that feeds on powdery mildew. Registered for okra.",
        use="Spray on the leaves when the white powder first appears.",
        dose="2.5 kg per ha in 500 L water (5 g per litre)", src=CIBRC),
    "bacillus_subtilis": dict(kind="bio", name="Bacillus subtilis 1.5% LF",
        what="Friendly bacteria registered against Sigatoka leaf spot of banana.",
        use="Spray on the leaves.",
        dose="5 L per ha in 750 L water (about 7 ml per litre)", src=CIBRC),
    "beauveria": dict(kind="bio", name="Beauveria bassiana 1% WP",
        what="A fungus that infects and kills insects such as whitefly, aphids, jassids and young larvae.",
        use="Spray in the evening or on a cloudy day; it needs humidity to work.",
        dose="1.5-2 kg per acre in 160-200 L water", src=NIPHM),
    "bt": dict(kind="bio", name="Bt (Bacillus thuringiensis)",
        what="Bacteria that kill only caterpillars (fruit borer, armyworm) that eat the sprayed leaves; safe for bees and people.",
        use="Spray in the evening on young larvae, covering the fruits and growing tips.",
        dose="400-600 g per acre in 200 L water (2-3 g per litre)", src=NIPHM),
    "ha_npv": dict(kind="bio", name="HaNPV (Helicoverpa virus)",
        what="A virus that kills only the fruit borer caterpillar (Helicoverpa).",
        use="Spray after 5 pm with 1 kg jaggery, when eggs or young larvae are seen; repeat every 10-15 days.",
        dose="NPV 2% AS: 100-200 ml per acre in 200 L water", src=NIPHM),
    "trichogramma": dict(kind="bio", name="Trichogramma egg cards",
        what="Tiny wasps that lay their eggs inside borer eggs, so the borer never hatches.",
        use="Tie the cards to sticks 4-5 m apart in the evening, from 3 weeks after transplanting.",
        dose="20,000 per acre every week", src=NIPHM),
    "chrysoperla": dict(kind="bio", name="Green lacewing larvae (Chrysoperla)",
        what="A predator: each larva eats dozens of aphids a day.",
        use="Release the first-stage larvae on the infested plants.",
        dose="4,000 per acre", src=NIPHM),
    "pheromone": dict(kind="trap", name="Pheromone trap with lure",
        what="The lure smells like a female moth and traps the males, so fewer eggs are laid. Use the lure made for your pest.",
        use="Fix traps at or just above the crop canopy from 20 days after transplanting; change the lure as the packet says.",
        dose="4-5 per acre to watch, 10 per acre to trap", src=NIPHM),
    "fruitfly_trap": dict(kind="trap", name="Fruit fly trap (methyl eugenol / cue-lure)",
        what="Lures and kills male fruit flies before they sting the fruit. Methyl eugenol for mango and guava, cue-lure for gourds.",
        use="Hang the traps in the shade of the tree or at crop height; also pick and bury every fallen fruit.",
        dose="4 per acre", src=NIPHM),
    "yellow_trap": dict(kind="trap", name="Yellow sticky trap",
        what="Whitefly, aphids and leaf miners fly to yellow and stick. Also shows when numbers are rising.",
        use="Hang just above the crop canopy, spread across the field.",
        dose="10 per acre", src=NIPHM),
    "blue_trap": dict(kind="trap", name="Blue sticky trap",
        what="Thrips are drawn to blue and stick.",
        use="Hang just above the crop canopy.",
        dose="4-5 per acre", src=NIPHM),
    "light_trap": dict(kind="trap", name="Light trap",
        what="Draws night-flying moths of borers and armyworms away from the crop.",
        use="Run it from 6 pm to 10 pm, about 15 cm above the crop.",
        dose="1 per acre", src=NIPHM),
}
PHOTO = {k: f"/treat/{k}.jpg" for k in ITEMS}
# Photos that show one crop: on another crop the card shows its icon instead (a tomato leaf on a potato result misleads)
PHOTO_CROP = {"remove_leaves": "tomato"}

FUNGAL_LEAF = {"early_blight", "late_blight", "septoria", "leaf_spot", "leaf_mold", "brown_spot", "northern_leaf_blight",
               "gray_leaf_spot", "sigatoka", "purple_blotch", "rust", "scab", "blast", "sheath_blight", "black_rot", "downy_mildew"}
GROUP = {**{i: "fungal_leaf" for i in FUNGAL_LEAF}, "powdery_mildew": "powdery",
         "anthracnose": "fruit_rot", "phomopsis": "fruit_rot", "fruit_rot": "fruit_rot",
         "bacterial_spot": "bacterial", "bacterial_blight": "bacterial", "canker": "bacterial",
         "leaf_curl": "viral", "mosaic": "viral", "tungro": "viral",
         "wilt": "soil", "damping_off": "soil", "nematode": "nematode",
         "sucking_pest": "sucking", "mites": "mites", "borer": "borer", "fruit_fly": "fruit_fly"}

# group -> items in the order a KVK officer would say them (by hand first)
PLAN = {
    "fungal_leaf": ["remove_leaves", "water_base"],
    "powdery": ["remove_leaves"],
    "fruit_rot": ["remove_fruit", "water_base"],
    "bacterial": ["remove_leaves", "water_base"],
    "viral": ["rogue", "yellow_trap", "nske"],
    "soil": ["trichoderma", "pseudomonas_soil", "solarise"],
    "nematode": ["neem_cake", "solarise"],
    "sucking": ["yellow_trap", "nske", "beauveria", "chrysoperla"],
    "mites": ["nske"],
    "borer": ["remove_fruit", "pheromone", "trichogramma", "nske", "light_trap"],
    "fruit_fly": ["remove_fruit", "fruitfly_trap"],
}
# Registered bio or neem products for one crop + problem (CIB&RC)
EXTRA = {
    ("tomato", "early_blight"): ["pseudomonas_leaf"],
    ("okra", "powdery_mildew"): ["ampelomyces", "neem_powdery"],
    ("banana", "sigatoka"): ["bacillus_subtilis"],
    ("brinjal", "anthracnose"): ["hot_water_seed"], ("brinjal", "phomopsis"): ["hot_water_seed"],
    ("mango", "anthracnose"): ["fruit_hot_water"],
    ("brinjal", "borer"): ["azadirachtin"],
    ("tomato", "borer"): ["ha_npv", "bt"], ("chilli", "borer"): ["ha_npv", "bt"], ("okra", "borer"): ["bt"],
}
THRIPS = re.compile(r"thrips", re.I)


def _group(issue, cause, itype, part):
    i = canon_issue(f"{issue} {cause}")
    if itype in ("healthy", "nutrient", "water_stress", "weed") or i in (None, "healthy", "deficiency"):
        return i, None
    g = GROUP.get(i)
    if g in ("fungal_leaf", "bacterial") and str(part).lower() == "fruit":
        g = "fruit_rot"                       # a leaf disease seen on the fruit: treat the fruit
    return i, g


_I18N = None
def _local(lang):
    # Hand cards in the farmer's language (scripts/translate_treat.py); English when missing
    global _I18N
    if _I18N is None:
        try: _I18N = json.loads((Path(__file__).parent / "treat_i18n.json").read_text(encoding="utf-8"))
        except Exception: _I18N = {}
    return _I18N.get(lang or "", {})


def plan(crop, issue, cause="", issue_type="", plant_part="", lang="en-IN"):
    """What to use, best first: [{id, name, kind, what, use, dose, photo, source, source_url}]."""
    c = canon_crop(crop)
    i, g = _group(issue, cause, issue_type, plant_part)
    if not g:
        return []
    ids = list(PLAN.get(g, []))
    if g == "sucking" and THRIPS.search(f"{issue} {cause}"):
        ids[0] = "blue_trap"
    extra = EXTRA.get((c, i), [])
    ids = ids[:1] + extra + ids[1:]          # registered product right after the first hand step
    seen, out = set(), []
    for k in ids:
        if k in seen or k not in ITEMS:
            continue
        seen.add(k)
        it = ITEMS[k]
        loc = _local(lang).get(k, {})
        out.append({"id": k, "kind": it["kind"], **{f: loc.get(f) or it[f] for f in ("name", "what", "use", "dose")},
                    "photo": PHOTO[k] if PHOTO_CROP.get(k, c) == c else None, "source": it["src"][0], "source_url": it["src"][1]})
    return out[:5]


def group_of(crop, issue, cause="", issue_type="", plant_part=""):
    return _group(issue, cause, issue_type, plant_part)[1]
