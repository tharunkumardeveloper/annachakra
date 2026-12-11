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
  tab_today: 'Today', tab_diagnosis: 'Diagnosis', tab_spray: 'Spray & dose', tab_quality: 'Quality', tab_safety: 'Safety', tab_next: 'Next move', tab_ask: 'Ask',
  tab_weather: 'Weather', tab_prices: 'Prices', mandi_title: 'Today’s mandi prices', mandi_loading: 'Checking today’s mandi rates…', mandi_none: 'No mandi reported this item today. Try again tomorrow.', mandi_typical: 'Typical price', mandi_unit: 'Wholesale, per quintal (100 kg)', agree_2: '2 AI models agree', second_opinion: 'Second opinion', tab_dose: 'Dose', tab_prevent: 'Prevent', tab_help: 'Help', tab_ideas: 'Earn more', tab_passport: 'Passport', tab_recipes: 'Recipes', tab_loop: 'Back to soil',
  r_sell_now: 'Sell fresh today', r_store_cool: 'Store cool, sell later', r_process: 'Process & add value',
  r_donate: 'Donate', r_compost: 'Compost → back to soil',
  r_eat: 'Eat it today', r_repurpose: 'Cook it into something new', r_share: 'Share or donate', r_discard: 'Discard safely',
}

export function makeT(lang) {
  const L = (T && T[lang]) || {}
  return (k) => L[k] || EN[k] || k
}

export const LangCtx = createContext('en-IN')
export const useT = () => makeT(useContext(LangCtx))
