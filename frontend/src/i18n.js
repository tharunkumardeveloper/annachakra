// UI labels in all 11 languages — so the app itself speaks the farmer's language,
// not just the AI's answers. Other languages are generated into i18n.json by
// scripts/translate_ui.py and reviewed; English is the source of truth.
import { createContext, useContext } from 'react'
import T from './i18n.json'

export const EN = {
  crop: 'Crop Doctor', produce: 'Harvest Grade', food: 'Food Saver',
  loop_crop: 'Seed → Field', loop_produce: 'Field → Market', loop_food: 'Plate → Soil',
  prompt_crop: 'Show me a sick leaf', prompt_produce: 'Show me your harvest', prompt_food: 'Show me food to save',
  hint_crop: 'Photograph one affected leaf or plant up close, in daylight.',
  hint_produce: 'Photograph a crate or heap of harvested produce.',
  hint_food: 'Photograph leftovers, ripe fruit or anything about to go off.',
  explain_aloud: 'I’ll explain it out loud, in your language.',
  take_photo: 'Take photo', upload: 'Upload', diagnose: 'Diagnose', grade_harvest: 'Grade harvest', check_food: 'Check food',
  looking: 'Looking closely…', writing: 'Writing advice…', scan_another: 'Scan another', listen: 'Listen', stop: 'Stop',
  do_today: 'Do this today', handle_right: 'Handle it right', do_now: 'What to do now',
  diagnosis: 'Diagnosis', crop_l: 'Crop', problem: 'Problem', cause: 'Cause', severity: 'Severity',
  sev_none: 'Healthy', sev_mild: 'Mild', sev_moderate: 'Moderate', sev_severe: 'Severe',
  spray_weather: 'Spray window & weather', spray_ok: 'Good time to spray', spray_wait: 'Don’t spray now',
  next_window: 'Next good window', use_location: 'Use my location',
  keeps_spreading: 'If it keeps spreading', per_tank: 'per tank', tanks_for: 'tanks needed', to_buy: 'product to buy',
  phi_wait: 'Wait before harvest', days: 'days', sprayed_this: 'I sprayed this — add to my spray log', added_log: 'Added to your spray log',
  prevent: 'Stop it coming back', human_expert: 'Need a human expert?',
  quality: 'Quality & shelf life', room_temp: 'Room temperature', cool_store: 'Cool storage',
  best_move: 'Best next move', recommended: 'Recommended', lower_grades: 'Earn from lower grades',
  passport: 'Farm Passport', create_passport: 'Create Farm Passport',
  food_safety: 'Food safety', safe: 'Safe to eat', check_first: 'Check before eating', unsafe: 'Not safe to eat',
  keep_out_bin: 'Keep it out of the bin', use_it_up: 'Use it up', closing_loop: 'Closing the loop',
  read_aloud: 'Read it aloud', stop_reading: 'Stop reading',
  ask_followup: 'Ask a follow-up', ask_placeholder: 'Type or tap the mic to ask…', hold_to_speak: 'Tap to speak', listening: 'Listening… tap to stop',
  share_whatsapp: 'Share on WhatsApp', governs: 'Who governs this in India',
  tab_today: 'Today', tab_diagnosis: 'Disease', tab_spray: 'Spray & dose', tab_quality: 'Quality', tab_safety: 'Safety', tab_next: 'Next', tab_ask: 'Ask',
  tab_weather: 'Weather', tab_prices: 'Prices', mandi_title: 'Today’s mandi prices', mandi_loading: 'Checking today’s mandi rates…', mandi_none: 'No mandi reported this item today. Try again tomorrow.', mandi_typical: 'Typical price', mandi_unit: 'Wholesale, per quintal (100 kg)', agree_2: '2 AI models agree', second_opinion: 'Second opinion', tab_dose: 'Dose', tab_prevent: 'Prevent', tab_help: 'Help', tab_ideas: 'Earn more', tab_passport: 'Trace', tab_recipes: 'Recipes', tab_loop: 'Compost',
  r_sell_now: 'Sell fresh today', r_store_cool: 'Store cool, sell later', r_process: 'Process & add value',
  r_donate: 'Donate', r_compost: 'Compost → back to soil',
  r_eat: 'Eat it today', r_repurpose: 'Cook it into something new', r_share: 'Share or donate', r_discard: 'Discard safely',
  reg_cibrc: 'Govt. registered (CIB&RC)', tank: 'Tank', field: 'Field', label_dose: 'Label dose', also_registered: 'Also registered',
  phi_unstated: 'Wait before harvest: not stated in the Govt. list. Follow the product label.',
  no_reg_match: 'No spray in the Government’s registered list matches this exact crop and problem. Don’t guess a chemical: call the free Kisan Call Centre or your KVK first.',
  call_kcc: 'Call KCC 1800-180-1551 (free)', sure_high: 'Very sure', sure_mid: 'Fairly sure', sure_low: 'Not sure',
  fc_when: 'When was it cooked?', fc_lt2h: 'Under 2 hours ago', fc_today: 'Earlier today', fc_yesterday: 'Yesterday', fc_older: '2+ days ago',
  fc_kept: 'How was it kept?', fc_fridge: 'In the fridge', fc_room: 'Room temperature', fc_hot: 'Kept hot', fc_change: 'change',
  fc_why: 'A photo can’t show germs. Two taps let us apply FSSAI’s food-safety rules.',
  auto_read: 'Read results aloud', auto_read_h: 'Speak the advice as soon as it is ready', sunlight: 'Sunlight mode', sunlight_h: 'High-contrast light screen for outdoors',
  tab_sell: 'Sell', sell_title: 'Before you sell', sell_floor: 'Don’t sell below', sell_offer: 'Trader’s offer', sell_low: 'Below today’s floor. Ask for more or try another mandi',
  sell_mid: 'Fair, but under the typical price', sell_ok: 'Good offer', sell_net: 'Best mandi after transport', sell_rate: 'Transport cost', sell_retail: 'Shop price near you',
  sell_share_a: 'You get', sell_share_b: 'of what the shopper pays', sell_km_note: 'distances are approximate road km', sell_far: 'No mandi within 250 km reported this item today.',
  al_late_blight: 'Late blight risk (tomato, potato)', al_blast: 'Rice blast risk', al_powdery_mildew: 'Powdery mildew risk', al_sucking_pest: 'Mites, thrips & whitefly risk',
  lvl_high: 'High', lvl_medium: 'Medium', al_next48: 'next 48 h', alw_smith: 'Long cool, wet spells are forecast.', alw_night_wet: 'Leaves will stay wet through warm nights.',
  alw_warm_dry: 'Warm, humid days without rain are forecast.', alw_hot_dry: 'A hot, dry spell is forecast.', al_act: 'Check leaves today and act early.',
  al_none: 'No disease alert', al_humid: 'humid hours ahead', this_month: 'This month', cal_note: 'General guide: dates vary by state. Your KVK knows your area best.',
}

export function makeT(lang) {
  const L = (T && T[lang]) || {}
  return (k) => L[k] || EN[k] || k
}

export const LangCtx = createContext('en-IN')
export const useT = () => makeT(useContext(LangCtx))
