// Dates on the phone's own calendar. toISOString() is UTC: in India it still says "yesterday" until 5:30 am,
// exactly when farmers check, so a crop's day count and "today" keys were a day behind.
const pad = (n) => String(n).padStart(2, '0')

// 'YYYY-MM-DD' of the local day containing ms (default now)
export const localDay = (ms = Date.now()) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// 'YYYY-MM-DD' -> local midnight of that day
export const fromDay = (ymd) => {
  const [y, m, d] = String(ymd).slice(0, 10).split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

// Whole local days from ymd to today (0 on the same day); daylight-saving safe through Math.round
export const daysSince = (ymd) => {
  const now = new Date(); now.setHours(0, 0, 0, 0)
  return Math.round((now - fromDay(ymd)) / 864e5)
}
