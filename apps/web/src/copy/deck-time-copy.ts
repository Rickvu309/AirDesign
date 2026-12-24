const dayLength = 86400000
const hourLength = 3600000
const trashDays = 30
const monthDay = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
const withYear = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})

export function age(then: number, now: number) {
  const days = Math.max(0, Math.floor((now - then) / dayLength))
  const hours = Math.max(0, Math.floor((now - then) / hourLength))
  if (days >= 30) return "last month"
  if (days >= 14) return `${Math.floor(days / 7)} weeks ago`
  if (days >= 7) return "last week"
  if (days >= 2) return `${days} days ago`
  if (days === 1) return "yesterday"
  if (hours === 1) return "1 hour ago"
  if (hours > 1) return `${hours} hours ago`
  return "just now"
}

function shortAge(then: number, now: number) {
  const hours = Math.max(0, Math.floor((now - then) / hourLength))
  const days = Math.floor(hours / 24)
  if (days >= 7) return `${Math.floor(days / 7)}w ago`
  if (days >= 1) return `${days}d ago`
  return hours >= 1 ? `${hours}h ago` : "Just now"
}

export function deckTime(iso: string, now: number) {
  const time = Date.parse(iso)
  const words = age(time, now)
  const format = new Date(time).getUTCFullYear() === new Date(now).getUTCFullYear() ? monthDay : withYear
  const date = format.format(time)
  const older = now - time >= 30 * dayLength
  const left = Math.max(0, trashDays - Math.floor(Math.max(0, now - time) / dayLength))
  return {
    row: older ? date : `${words.charAt(0).toUpperCase()}${words.slice(1)}`,
    card: older ? `Edited on ${date}` : `Edited ${words}`,
    short: older ? date : shortAge(time, now),
    created: date,
    trash: `Deleted ${words}, ${left} ${left === 1 ? "day" : "days"} left`,
  }
}
