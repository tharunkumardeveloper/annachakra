// One colour language for all three lenses
export const STATUS = {
  good:   { color: '#22c55e', glow: 'rgba(34,197,94,.24)',  soft: 'rgba(34,197,94,.1)',  emoji: '✅' },
  watch:  { color: '#eab308', glow: 'rgba(234,179,8,.24)',  soft: 'rgba(234,179,8,.1)',  emoji: '👀' },
  act:    { color: '#f97316', glow: 'rgba(249,115,22,.24)', soft: 'rgba(249,115,22,.1)', emoji: '⚠️' },
  danger: { color: '#ef4444', glow: 'rgba(239,68,68,.24)',  soft: 'rgba(239,68,68,.1)',  emoji: '🛑' },
  none:   { color: '#8b5cf6', glow: 'rgba(139,92,246,.22)', soft: 'rgba(139,92,246,.1)', emoji: '🤔' },
}

// One camera, three lenses — seed → harvest → plate → (compost) → soil
export const MODES = [
  { id: 'crop',    emoji: '🌱', name: 'Crop Doctor',   who: 'Farmers',          color: '#22c55e',
    prompt: 'Show me a sick leaf',      hint: 'Photograph one affected leaf or plant up close, in daylight.',
    loop: 'Seed → Field' },
  { id: 'produce', emoji: '🧺', name: 'Harvest Grade', who: 'Farmers · FPOs · Buyers', color: '#eab308',
    prompt: 'Show me your harvest',     hint: 'Photograph a crate or heap of harvested produce.',
    loop: 'Field → Market' },
  { id: 'food',    emoji: '🍲', name: 'Food Saver',    who: 'Homes · Hostels · Vendors', color: '#f97316',
    prompt: 'Show me food to save',     hint: 'Photograph leftovers, ripe fruit or anything about to go off.',
    loop: 'Plate → Soil' },
]
export const MODE = Object.fromEntries(MODES.map(m => [m.id, m]))

export const SEVERITY = {
  none:     { label: 'Healthy',  pct: 4 },
  mild:     { label: 'Mild',     pct: 30 },
  moderate: { label: 'Moderate', pct: 62 },
  severe:   { label: 'Severe',   pct: 95 },
}

export const GRADE = {
  A: { label: 'Grade A · Premium', color: '#22c55e' },
  B: { label: 'Grade B · Good',    color: '#eab308' },
  C: { label: 'Grade C · Fair',    color: '#f97316' },
  R: { label: 'Reject · Not for fresh sale', color: '#ef4444' },
}

// Food-waste hierarchy: keep the highest-value use of every kilo
export const PRODUCE_ROUTES = [
  { id: 'sell_now', sk: 'rs_sell_now',   k: 'r_sell_now', emoji: '💰', label: 'Sell fresh today',   sub: 'Mandi · eNAM · direct buyers' },
  { id: 'store_cool', sk: 'rs_store_cool', k: 'r_store_cool', emoji: '❄️', label: 'Store cool, sell later', sub: 'Zero-energy cool chamber · cold store' },
  { id: 'process', sk: 'rs_process',    k: 'r_process', emoji: '🫙', label: 'Process & add value', sub: 'Pickle · puree · dry · juice' },
  { id: 'donate', sk: 'rs_donate',     k: 'r_donate', emoji: '🤝', label: 'Donate',             sub: 'Food banks · community kitchens' },
  { id: 'compost', sk: 'rs_compost',    k: 'r_compost', emoji: '🌱', label: 'Compost → back to soil', sub: 'Feeds the next crop' },
]
export const FOOD_ROUTES = [
  { id: 'eat', sk: 'rs_eat',       k: 'r_eat', emoji: '🍽️', label: 'Eat it today',       sub: 'Still fresh and safe' },
  { id: 'repurpose', sk: 'rs_repurpose', k: 'r_repurpose', emoji: '👩‍🍳', label: 'Cook it into something new', sub: 'Zero-waste recipes' },
  { id: 'donate', sk: 'rs_share',    k: 'r_share', emoji: '🤝', label: 'Share or donate',     sub: 'Neighbours · community fridge · food bank' },
  { id: 'compost', sk: 'rs_compost_food',   k: 'r_compost', emoji: '🌱', label: 'Compost → back to soil', sub: 'Closes the AnnaChakra loop' },
  { id: 'discard', sk: 'rs_discard',   k: 'r_discard', emoji: '🗑️', label: 'Discard safely',      sub: 'Mouldy meat, dairy or oily food' },
]


export const HELPLINES = [
  { name: 'Kisan Call Centre', number: '1800-180-1551', note: 'Free · 6 am–10 pm · 22 languages' },
]

// Anna's voice until the farmer picks another one in Settings
export const VOICE = 'roopa'
export const VOICES = [
  // ── Male ──────────────────────────────────────────────────────
  { id: 'shubh',    name: 'Shubh',    gender: 'Male',   tone: 'Warm & clear',       emoji: '👨' },
  { id: 'aditya',   name: 'Aditya',   gender: 'Male',   tone: 'Young & energetic',  emoji: '👦' },
  { id: 'advait',   name: 'Advait',   gender: 'Male',   tone: 'Deep & steady',      emoji: '🧑' },
  { id: 'anand',    name: 'Anand',    gender: 'Male',   tone: 'Friendly & bright',  emoji: '😊' },
  { id: 'rahul',    name: 'Rahul',    gender: 'Male',   tone: 'Casual & natural',   emoji: '🙂' },
  { id: 'rohan',    name: 'Rohan',    gender: 'Male',   tone: 'Smooth & confident', emoji: '😎' },
  { id: 'amit',     name: 'Amit',     gender: 'Male',   tone: 'Bold & clear',       emoji: '💪' },
  { id: 'dev',      name: 'Dev',      gender: 'Male',   tone: 'Crisp & modern',     emoji: '⚡' },
  { id: 'kabir',    name: 'Kabir',    gender: 'Male',   tone: 'Rich & warm',        emoji: '🎙️' },
  { id: 'mani',     name: 'Mani',     gender: 'Male',   tone: 'Relaxed & friendly', emoji: '🌿' },
  { id: 'gokul',    name: 'Gokul',    gender: 'Male',   tone: 'Cheerful & clear',   emoji: '☀️' },
  { id: 'tarun',    name: 'Tarun',    gender: 'Male',   tone: 'Youthful & sharp',   emoji: '🔥' },
  { id: 'sunny',    name: 'Sunny',    gender: 'Male',   tone: 'Bright & upbeat',    emoji: '🌞' },
  { id: 'soham',    name: 'Soham',    gender: 'Male',   tone: 'Calm & measured',    emoji: '🧘' },
  { id: 'rehan',    name: 'Rehan',    gender: 'Male',   tone: 'Smooth & expressive',emoji: '🎤' },
  { id: 'mohit',    name: 'Mohit',    gender: 'Male',   tone: 'Strong & steady',    emoji: '🏋️' },
  { id: 'varun',    name: 'Varun',    gender: 'Male',   tone: 'Easy-going & warm',  emoji: '🌊' },
  { id: 'manan',    name: 'Manan',    gender: 'Male',   tone: 'Thoughtful & clear', emoji: '💭' },
  { id: 'sumit',    name: 'Sumit',    gender: 'Male',   tone: 'Authoritative',      emoji: '📢' },
  { id: 'aayan',    name: 'Aayan',    gender: 'Male',   tone: 'Lively & fresh',     emoji: '🌱' },
  { id: 'ashutosh', name: 'Ashutosh', gender: 'Male',   tone: 'Professional & clear',emoji: '🎯' },
  { id: 'ratan',    name: 'Ratan',    gender: 'Male',   tone: 'Mature & trustworthy',emoji: '🏅' },
  { id: 'vijay',    name: 'Vijay',    gender: 'Male',   tone: 'Bold & confident',   emoji: '🏆' },
  // ── Female ────────────────────────────────────────────────────
  { id: 'ishita',   name: 'Ishita',   gender: 'Female', tone: 'Friendly & bright',  emoji: '👩' },
  { id: 'priya',    name: 'Priya',    gender: 'Female', tone: 'Soft & expressive',  emoji: '👧' },
  { id: 'neha',     name: 'Neha',     gender: 'Female', tone: 'Sweet & clear',      emoji: '🌸' },
  { id: 'pooja',    name: 'Pooja',    gender: 'Female', tone: 'Warm & soothing',    emoji: '🌺' },
  { id: 'simran',   name: 'Simran',   gender: 'Female', tone: 'Natural & calm',     emoji: '🌼' },
  { id: 'kavya',    name: 'Kavya',    gender: 'Female', tone: 'Lively & cheerful',  emoji: '✨' },
  { id: 'shreya',   name: 'Shreya',   gender: 'Female', tone: 'Clear & confident',  emoji: '💫' },
  { id: 'roopa',    name: 'Roopa',    gender: 'Female', tone: 'Warm & motherly',    emoji: '🤗' },
  { id: 'tanya',    name: 'Tanya',    gender: 'Female', tone: 'Crisp & modern',     emoji: '⚡' },
  { id: 'shruti',   name: 'Shruti',   gender: 'Female', tone: 'Melodic & gentle',   emoji: '🎵' },
  { id: 'suhani',   name: 'Suhani',   gender: 'Female', tone: 'Pleasant & smooth',  emoji: '🌙' },
  { id: 'kavitha',  name: 'Kavitha',  gender: 'Female', tone: 'Deep & expressive',  emoji: '🎭' },
  { id: 'rupali',   name: 'Rupali',   gender: 'Female', tone: 'Rich & warm',        emoji: '🌹' },
  { id: 'ritu',     name: 'Ritu',     gender: 'Female', tone: 'Bright & upbeat',    emoji: '🌟' },
]

export const LANGUAGES = [
  { code: 'en-IN', label: 'English',    name: 'English',   short: 'EN' },
  { code: 'hi-IN', label: 'हिन्दी',     name: 'Hindi',     short: 'HI' },
  { code: 'ta-IN', label: 'தமிழ்',      name: 'Tamil',     short: 'TA' },
  { code: 'te-IN', label: 'తెలుగు',     name: 'Telugu',    short: 'TE' },
  { code: 'kn-IN', label: 'ಕನ್ನಡ',      name: 'Kannada',   short: 'KN' },
  { code: 'ml-IN', label: 'മലയാളം',     name: 'Malayalam', short: 'ML' },
  { code: 'mr-IN', label: 'मराठी',      name: 'Marathi',   short: 'MR' },
  { code: 'gu-IN', label: 'ગુજરાતી',    name: 'Gujarati',  short: 'GU' },
  { code: 'bn-IN', label: 'বাংলা',      name: 'Bengali',   short: 'BN' },
  { code: 'pa-IN', label: 'ਪੰਜਾਬੀ',     name: 'Punjabi',   short: 'PA' },
  { code: 'od-IN', label: 'ଓଡ଼ିଆ',      name: 'Odia',      short: 'OD' },
]

// Voice preview phrases — unique per language, native script
export const VOICE_PREVIEWS = {
  'en-IN': "Healthy soil, healthy crops, and no food wasted.",
  'hi-IN': "स्वस्थ मिट्टी, स्वस्थ फसल, और अन्न की कोई बर्बादी नहीं।",
  'ta-IN': "நல்ல மண், நல்ல பயிர், உணவு வீணாகாமல் காப்போம்.",
  'te-IN': "మంచి నేల, మంచి పంట, ఆహారం వృథా కాకుండా చూద్దాం.",
  'kn-IN': "ಉತ್ತಮ ಮಣ್ಣು, ಉತ್ತಮ ಬೆಳೆ, ಆಹಾರ ವ್ಯರ್ಥವಾಗದಂತೆ ನೋಡಿಕೊಳ್ಳೋಣ.",
  'ml-IN': "നല്ല മണ്ണ്, നല്ല വിള, ഭക്ഷണം പാഴാക്കാതെ സൂക്ഷിക്കാം.",
  'mr-IN': "निरोगी माती, निरोगी पीक, आणि अन्नाची नासाडी नाही.",
  'gu-IN': "સારી માટી, સારો પાક, અને અન્નનો બગાડ નહીં.",
  'bn-IN': "সুস্থ মাটি, সুস্থ ফসল, আর খাবারের কোনো অপচয় নয়।",
  'pa-IN': "ਚੰਗੀ ਮਿੱਟੀ, ਚੰਗੀ ਫ਼ਸਲ, ਅਤੇ ਅੰਨ ਦੀ ਕੋਈ ਬਰਬਾਦੀ ਨਹੀਂ।",
  'od-IN': "ଭଲ ମାଟି, ଭଲ ଫସଲ, ଖାଦ୍ୟ ନଷ୍ଟ ନ ହେଉ।",
}

export const TTS_SPEEDS = [
  { id: 'slow',   label: 'Slow',   pace: 0.8 },
  { id: 'normal', label: 'Normal', pace: 1.0 },
  { id: 'fast',   label: 'Fast',   pace: 1.2 },
]

export const PROV_LABEL = {
  groq:    '⚡ Groq',
  gemini:  '✦ Gemini',
  offline: 'Offline',
}


// Who governs each step in India — shown in the app as context and cited in the pitch.
// AnnaChakra is an independent project; logos identify the bodies, they do not imply endorsement.
export const BODIES = {
  crop: [
    { logo: '/bodies/icar.svg', name: 'ICAR · Krishi Vigyan Kendras', role: 'Runs 700+ district KVKs that diagnose crop problems and advise farmers in the field.', how: 'Our advice follows KVK practice: cultural & organic first, chemicals last.', url: 'https://icar.org.in' },
    { logo: '/bodies/imd.png', name: 'India Meteorological Dept (IMD)', role: 'Issues district agromet advisories (Gramin Krishi Mausam Sewa) on when to spray and sow.', how: 'Our spray window applies the same rules: no rain, low wind, daylight.', url: 'https://mausam.imd.gov.in' },
    { logo: null, mark: 'CIB&RC', name: 'Central Insecticides Board (CIB&RC, PPQS)', role: 'Registers every pesticide and fixes its label dose and pre-harvest waiting period.', how: 'We suggest only registered generic actives and show the waiting period.', url: 'https://ppqs.gov.in' },
    { logo: null, mark: 'NPSS', name: 'National Pest Surveillance System', role: 'Govt. of India (DPPQS) AI app for pest detection and expert advice, nationwide.', how: 'Our district-level disease reports can feed the same early-warning loop.', url: 'https://ppqs.gov.in' },
    { logo: null, mark: 'KCC', name: 'Kisan Call Centre · 1800-180-1551', role: 'Free expert helpline in 22 languages, every state, 6 am – 10 pm.', how: 'One tap from every diagnosis when you want a human expert.', url: 'https://mkisan.gov.in' },
  ],
  produce: [
    { logo: '/bodies/agmark.png', name: 'AGMARK · Directorate of Marketing & Inspection', role: 'Sets national grade standards for fruits, vegetables and grains.', how: 'Our A/B/C grade is an AGMARK-style guide, not an official certificate.', url: 'https://dmi.gov.in' },
    { logo: '/bodies/enam.png', name: 'eNAM · National Agriculture Market', role: 'Online trading across 1,000+ mandis with quality assaying.', how: 'A clear grade and shelf life help farmers price lots on eNAM.', url: 'https://enam.gov.in' },
    { logo: '/bodies/apeda.png', name: 'APEDA', role: 'Runs farm-to-port traceability (GrapeNet, HortiNet) for exported produce.', how: 'Farm Passport brings the same traceability to small farmers at zero cost.', url: 'https://apeda.gov.in' },
    { logo: '/bodies/fssai.png', name: 'FSSAI', role: 'Food safety law, including traceability and recall of food lots.', how: 'The passport records harvest date, inputs and every handover.', url: 'https://fssai.gov.in' },
  ],
  food: [
    { logo: '/bodies/fssai.png', name: 'FSSAI · Save Food Share Food', role: 'Connects surplus food with food-recovery groups; Eat Right India campaign.', how: 'Our “share or donate” route follows FSSAI surplus-food guidance.', url: 'https://fssai.gov.in' },
    { logo: null, mark: 'SBM', name: 'Swachh Bharat Mission (MoHUA)', role: 'Mandates source segregation and composting of wet waste in cities.', how: 'Compost guidance closes the loop back to farms.', url: 'https://sbmurban.org' },
    { logo: '/bodies/icar.svg', name: 'ICAR · Krishi Vigyan Kendras', role: 'Train farmers in vermicompost and composting that feeds the next crop.', how: 'Compost → Crop Doctor: the AnnaChakra loop.', url: 'https://icar.org.in' },
  ],
}
