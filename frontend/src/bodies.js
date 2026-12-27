// The Indian bodies behind each answer, picked for THIS case: the crop's own ICAR institute, the body
// whose rules the shown products follow, the state university, insurance when the damage is severe.
const ICAR = '/bodies/icar.svg'
const B = {
  kvk:    { logo: ICAR, name: 'ICAR · Krishi Vigyan Kendra', role: 'Your district KVK diagnoses crop problems in the field, free.', url: 'https://kvk.icar.gov.in' },
  niphm:  { mark: 'NIPHM', name: 'NIPHM · IPM packages', role: 'Government IPM packages: every by-hand, trap and bio dose shown here comes from them.', url: 'https://niphm.gov.in/IPMPackages/' },
  cibrc:  { mark: 'CIB&RC', name: 'CIB&RC · PPQS', role: 'Registers every pesticide and fixes its dose and waiting days; keeps the banned list.', url: 'https://ppqs.gov.in/divisions/cib-rc/major-uses-of-pesticides' },
  npss:   { mark: 'NPSS', name: 'National Pest Surveillance System', role: 'Government pest-reporting app; outbreaks are tracked district by district.', url: 'https://ppqs.gov.in' },
  imd:    { logo: '/bodies/imd.png', name: 'IMD · Gramin Krishi Mausam Sewa', role: 'District weather advisories for spraying and sowing.', url: 'https://mausam.imd.gov.in' },
  pmfby:  { mark: 'PMFBY', name: 'PM Fasal Bima Yojana', role: 'Crop insurance. If your crop is insured, keep dated photos of the damage; helpline 14447.', url: 'https://pmfby.gov.in' },
  vistaar: { mark: 'VISTAAR', name: 'Bharat-VISTAAR · 155261', role: 'Government AI helpline, 24 hours, from any phone: crop advice, schemes and mandi prices.', url: 'tel:155261' },
  kcc:    { mark: 'KCC', name: 'Kisan Call Centre · 1800-180-1551', role: 'Free experts in 22 languages, 6 am to 10 pm.', url: 'tel:18001801551' },
  agmark: { logo: '/bodies/agmark.png', name: 'AGMARK · DMI', role: 'National grade standards for fruits, vegetables and grains.', url: 'https://dmi.gov.in' },
  enam:   { logo: '/bodies/enam.png', name: 'eNAM', role: 'Online trading across 1,000+ mandis, with quality assaying.', url: 'https://enam.gov.in' },
  apeda:  { logo: '/bodies/apeda.png', name: 'APEDA', role: 'Export traceability (HortiNet) for this produce.', url: 'https://apeda.gov.in' },
  nhb:    { mark: 'NHB', name: 'National Horticulture Board', role: 'Subsidy for cold storage and pack-houses that keep produce longer.', url: 'https://nhb.gov.in' },
  fssai:  { logo: '/bodies/fssai.png', name: 'FSSAI', role: 'Food safety and traceability law.', url: 'https://fssai.gov.in' },
  sfsf:   { logo: '/bodies/fssai.png', name: 'FSSAI · Save Food Share Food', role: 'Links surplus food to recovery groups near you.', url: 'https://sfsf.fssai.gov.in' },
  sbm:    { mark: 'SBM', name: 'Swachh Bharat Mission', role: 'Wet-waste segregation and composting rules.', url: 'https://sbmurban.org' },
}

// The ICAR institute that researches each crop (they all use the ICAR mark)
const INSTITUTE = {
  tomato: ['ICAR-IIVR, Varanasi', 'https://iivr.icar.gov.in'], brinjal: ['ICAR-IIVR, Varanasi', 'https://iivr.icar.gov.in'],
  chilli: ['ICAR-IIVR, Varanasi', 'https://iivr.icar.gov.in'], okra: ['ICAR-IIVR, Varanasi', 'https://iivr.icar.gov.in'],
  cucurbit: ['ICAR-IIVR, Varanasi', 'https://iivr.icar.gov.in'], cabbage: ['ICAR-IIVR, Varanasi', 'https://iivr.icar.gov.in'],
  cauliflower: ['ICAR-IIVR, Varanasi', 'https://iivr.icar.gov.in'], potato: ['ICAR-CPRI, Shimla', 'https://cpri.icar.gov.in'],
  rice: ['ICAR-NRRI, Cuttack', 'https://icar-nrri.in'], wheat: ['ICAR-IIWBR, Karnal', 'https://iiwbr.icar.gov.in'],
  maize: ['ICAR-IIMR, Ludhiana', 'https://iimr.icar.gov.in'], mango: ['ICAR-CISH, Lucknow', 'https://cish.icar.gov.in'],
  banana: ['ICAR-NRCB, Tiruchirappalli', 'https://nrcb.icar.gov.in'], grape: ['ICAR-NRC Grapes, Pune', 'https://nrcgrapes.icar.gov.in'],
  citrus: ['ICAR-CCRI, Nagpur', 'https://ccri.icar.gov.in'], cotton: ['ICAR-CICR, Nagpur', 'https://cicr.org.in'],
  groundnut: ['ICAR-DGR, Junagadh', 'https://dgr.icar.gov.in'], soybean: ['ICAR-IISR, Indore', 'https://iisrindore.icar.gov.in'],
  onion: ['ICAR-DOGR, Pune', 'https://dogr.icar.gov.in'], sugarcane: ['ICAR-SBI, Coimbatore', 'https://sugarcane.icar.gov.in'],
  apple: ['ICAR-CITH, Srinagar', 'https://cith.icar.gov.in'],
}
const CROP_WORDS = {
  tomato: /tomato/, brinjal: /brinjal|eggplant|aubergine/, chilli: /chil|capsicum|pepper/, okra: /okra|bhindi/,
  cucurbit: /gourd|cucumber|pumpkin|melon|squash/, cabbage: /cabbage/, cauliflower: /cauliflower/, potato: /potato/,
  rice: /rice|paddy/, wheat: /wheat/, maize: /maize|corn/, mango: /mango/, banana: /banana/, grape: /grape/,
  citrus: /citrus|orange|lemon|lime/, cotton: /cotton/, mustard: /mustard|rapeseed/, gram: /chickpea|chana|bengal gram|^gram$/, tur: /pigeon ?pea|arhar|red gram|^tur$/, groundnut: /groundnut|peanut/, soybean: /soy/, onion: /onion/,
  sugarcane: /sugarcane/, apple: /apple/,
}
export const cropKey = (name) => Object.keys(CROP_WORDS).find(k => CROP_WORDS[k].test(String(name || '').toLowerCase())) || ''

// State farm universities, matched from the place name
const SAU = [
  [/tamil ?nadu/i, 'TNAU · Agritech portal', 'https://agritech.tnau.ac.in'], [/punjab/i, 'Punjab Agricultural University', 'https://www.pau.edu'],
  [/kerala/i, 'Kerala Agricultural University', 'https://kau.in'], [/andhra/i, 'ANGRAU', 'https://angrau.ac.in'],
  [/telangana/i, 'PJTSAU', 'https://pjtau.edu.in'], [/karnataka/i, 'UAS Bengaluru', 'https://uasbangalore.edu.in'],
  [/maharashtra/i, 'MPKV Rahuri', 'https://mpkv.ac.in'], [/gujarat/i, 'Anand Agricultural University', 'https://aau.in'],
  [/uttar pradesh/i, 'CSAUA&T Kanpur', 'https://csauk.ac.in'], [/odisha|orissa/i, 'OUAT', 'https://ouat.ac.in'],
  [/west bengal/i, 'BCKV', 'https://bckv.edu.in'], [/haryana/i, 'CCS HAU', 'https://hau.ac.in'],
]
const EXPORT = /mango|grape|banana|onion|pomegranate|potato|okra|chilli/i

export function bodiesFor(cls, ana, place) {
  if (!cls) return []
  const out = []
  const add = (b, role) => b && !out.some(x => x.name === b.name) && out.push(role ? { ...b, role } : b)
  const where = place?.name || ''
  if (cls.mode === 'crop') {
    const k = cropKey(cls.crop)
    if (INSTITUTE[k]) add({ logo: ICAR, name: INSTITUTE[k][0], role: `ICAR's research institute for ${k === 'cucurbit' ? 'gourds' : k}: varieties and disease guides.`, url: INSTITUTE[k][1] })
    add(B.kvk)
    if (ana?.treat?.length) add(B.niphm)
    if (ana?.chemical || ana?.chemical_gap) add(B.cibrc)
    if (cls.issue_type === 'pest') add(B.npss)
    if (cls.severity === 'severe') add(B.pmfby)
    const s = SAU.find(([re]) => re.test(where)); if (s) add({ mark: 'SAU', name: s[1], role: 'Your state farm university: crop guides for your region.', url: s[2] })
    if (place) add(B.imd)
    add(B.kcc); add(B.vistaar)
  } else if (cls.mode === 'produce') {
    add(B.agmark); add(B.enam); add(B.vistaar)
    if (EXPORT.test(cls.item || '')) add(B.apeda)
    if (cls.route === 'store_cool' || cls.route === 'process') add(B.nhb)
    const k = cropKey(cls.item)
    if (k === 'potato' || k === 'onion') add({ logo: ICAR, name: INSTITUTE[k][0], role: 'Storage research for this crop.', url: INSTITUTE[k][1] })
    add(B.fssai)
  } else {
    add(B.fssai)
    if (cls.route === 'donate' || cls.can_donate) add(B.sfsf)
    if (['compost', 'discard'].includes(cls.route)) add(B.sbm)
    if (cls.route === 'compost') add({ ...B.kvk, role: 'Trains families and farmers in composting that feeds the next crop.' })
  }
  return out
}
