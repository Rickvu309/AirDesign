import { hostedAiraFaults } from "./hosted-aira.mjs"
import { same } from "../shared/same.mjs"

const hosted = { status: 200, json: { ok: true, usage: { used: 0, allowed: 4 }, available: true, countryCheck: true } }
const uncapped = {
  status: 200,
  json: { ok: true, usage: { used: 0, allowed: null }, available: true, countryCheck: true },
}
const unchecked = {
  status: 200,
  json: { ok: true, usage: { used: 0, allowed: 4 }, available: true, countryCheck: false },
}
const bare = { status: 200, json: { ok: true, usage: { used: 0, allowed: 4 }, available: true } }

same("hosted Aira with a 4 dollar week and its country check has no fault", hostedAiraFaults(hosted), [])

same(
  "a missing weekly cap says hosted Aira has no weekly cap and names the setting to check",
  hostedAiraFaults(uncapped),
  [
    "Hosted Aira has no weekly cap: the usage answer reports no allowance where 4 dollars is expected. Check that AIRA_WEEKLY_ALLOWANCE on Railway is unset or 4.",
  ],
)

same(
  "a different cap names the amount",
  hostedAiraFaults({ ...hosted, json: { ...hosted.json, usage: { allowed: 40 } } }),
  [
    "Hosted Aira has the wrong weekly cap: the usage answer reports 40 dollars where 4 is expected. Check that AIRA_WEEKLY_ALLOWANCE on Railway is unset or 4.",
  ],
)

same("a country check that is off says so and names the setting to check", hostedAiraFaults(unchecked), [
  "Hosted Aira does not check the visitor's country. Check that AIRA_COUNTRY_CHECK on Railway is unset or on.",
])

same("an answer that does not report the country check is a fault too", hostedAiraFaults(bare), [
  "Hosted Aira does not check the visitor's country. Check that AIRA_COUNTRY_CHECK on Railway is unset or on.",
])

same(
  "both faults are named, cap first",
  hostedAiraFaults({ status: 200, json: { ok: true, usage: { allowed: null } } }).length,
  2,
)

same(
  "a refused usage answer is named by its status and not read further",
  hostedAiraFaults({ status: 401, json: { ok: false } }),
  [
    "The usage answer was refused with status 401, so the weekly cap and the country check could not be read. Check that the smoke session is still signed in.",
  ],
)
