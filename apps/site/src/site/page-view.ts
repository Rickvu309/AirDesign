import type { BeforeSendFn } from "posthog-js"

const urlProperties = ["$current_url", "$referrer", "$initial_referrer"]
const pageViewProperties = new Set([
  ...urlProperties,
  "$host",
  "$pathname",
  "$referring_domain",
  "title",
  "$browser",
  "$browser_version",
  "$raw_user_agent",
  "$os",
  "$os_version",
  "$device_type",
  "$screen_width",
  "$screen_height",
  "$viewport_width",
  "$viewport_height",
  "$browser_language",
  "$timezone",
  "$timezone_offset",
  "token",
  "distinct_id",
  "$session_id",
  "$pageview_id",
  "$insert_id",
  "$lib",
  "$lib_version",
  "$process_person_profile",
  "$geoip_disable",
])

export const pageView: BeforeSendFn = ({ event, properties, timestamp, uuid }) => {
  if (event !== "$pageview") return null
  const allowed = Object.fromEntries(Object.entries(properties).filter(([key]) => pageViewProperties.has(key)))
  for (const key of urlProperties) {
    const value = allowed[key]
    if (typeof value === "string") allowed[key] = value.split(/[?#]/, 1)[0]
  }
  return { event, properties: allowed, ...(timestamp === undefined ? {} : { timestamp }), uuid }
}
