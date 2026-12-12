// FSSAI's own household and food-recovery guidance, applied to what the user tells us.
// A photo can show mould or slime; it cannot show bacteria. So for cooked food, dairy and meat
// the verdict comes from time and temperature, and the photo can only make it stricter.
//
// Sources (FSSAI, Government of India):
//  - Eat Right India, "Food safety at home": do not keep cooked food at room temperature for more
//    than 2 hours; keep it cold (< 5 °C) or hot (> 65 °C).
//  - Save Food Share Food, guidance for food recovery agencies: cooked food kept refrigerated is fit
//    to share for 12–24 hours; reheat to 74 °C before serving.
export const FSSAI_URL = 'https://sharefood.fssai.gov.in/guidance-for-row-food.html'

export const WHEN = ['lt2h', 'today', 'yesterday', 'older']     // when it was cooked / opened
export const KEPT = ['fridge', 'room', 'hot']                    // how it has been kept since

export function foodVerdict(cls, when, kept) {
  const photo = cls.photo_safe === 'no' || cls.safe === 'no' ? 'no' : cls.photo_safe === 'check' ? 'check' : 'yes'
  let safe, rule, donate = false
  if (photo === 'no') {
    safe = 'no'; rule = 'photo_spoiled'
  } else if (when === 'older') {
    safe = 'no'; rule = kept === 'fridge' ? 'fridge_old' : 'too_old'           // 2+ days: never safe, however it was kept
  } else if (kept === 'room' && when !== 'lt2h') {
    safe = 'no'; rule = 'room_2h'
  } else if (when === 'yesterday') {
    safe = 'check'; rule = kept === 'hot' ? 'hot_overnight' : 'fridge_reheat'   // eat yourself after reheating; never donate
  } else {
    safe = photo; rule = kept === 'room' ? 'room_ok' : kept === 'hot' ? 'hot_ok' : 'fridge_ok'
    donate = safe === 'yes'                                // fresh enough to share with others today
  }
  const route = safe === 'no' ? 'compost' : donate && cls.route === 'donate' ? 'donate' : cls.route === 'donate' ? 'eat' : cls.route
  return { safe, rule, donate, route }
}

// English facts for the advice model, whatever the UI language
export const HISTORY_EN = {
  lt2h: 'cooked less than 2 hours ago', today: 'cooked earlier today', yesterday: 'cooked yesterday', older: 'cooked 2 or more days ago',
  fridge: 'kept in a fridge below 5 °C', room: 'left at room temperature', hot: 'kept hot above 65 °C',
}
export const RULE_EN = {
  photo_spoiled: 'visible spoilage, so it is not safe whatever the timing',
  room_2h: 'FSSAI: cooked food left at room temperature for over 2 hours is not safe to eat or share',
  fridge_old: 'FSSAI food-recovery guidance: refrigerated cooked food is fit for 12-24 hours; this is older, so do not eat or share it',
  fridge_reheat: 'refrigerated under 24 hours: eat it yourself only after reheating until steaming hot (74 °C); do not donate',
  too_old: 'cooked 2 or more days ago: not safe to eat or share, however it was kept; compost it',
  hot_overnight: 'kept hot since yesterday: only if it stayed above 65 °C the whole time; reheat to 74 °C, eat it yourself, do not donate, and if unsure throw it out',
  room_ok: 'within the 2-hour window: eat now or refrigerate right away',
  hot_ok: 'kept hot above 65 °C: safe to serve or share today',
  fridge_ok: 'refrigerated and fresh: reheat to 74 °C before eating; fine to share today',
}
