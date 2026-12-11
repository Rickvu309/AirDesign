import { forwardedHeaderFaults, hostedAiraFaults, siteFrontFaults } from "./hosted-aira.mjs"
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

const vouched = { status: 200, json: { ok: true, frontVouched: true, available: true } }
const refusedForgery = { status: 200, json: { ok: true, frontVouched: false, available: false } }

same(
  "a front the API believes and a forgery it does not has no fault",
  forwardedHeaderFaults(vouched, refusedForgery),
  [],
)

same(
  "a front the API does not believe names the secret to check",
  forwardedHeaderFaults({ status: 200, json: { ok: true, frontVouched: false } }, refusedForgery),
  [
    "The hosted API does not believe the visitor country its own front server passes on, so Aira serves no one. Check that FORWARD_SECRET on Railway is set and equals the web worker's FORWARD_SECRET.",
  ],
)

same(
  "an answer from an API that reports nothing about its front counts as not believed",
  forwardedHeaderFaults({ status: 200, json: { ok: true } }, refusedForgery).length,
  1,
)

same(
  "a forged country that is believed is a fault",
  forwardedHeaderFaults(vouched, { status: 200, json: { ok: true, frontVouched: true, available: true } }),
  ["The hosted API believes a visitor country and address that a caller forged without the front server's secret."],
)

same(
  "a refused forged request is named by its status",
  forwardedHeaderFaults(vouched, { status: 401, json: { ok: false } }),
  ["The forged usage answer was refused with status 401, so whether forged headers are believed could not be read."],
)

same("a site front the API believes has no fault", siteFrontFaults({ status: 200, json: { frontVouched: true } }), [])

same(
  "a site front the API does not believe names the landing worker's secret",
  siteFrontFaults({ status: 200, json: { frontVouched: false } }),
  [
    "The hosted API does not believe the site's front server, so sign-in mail started from the site is not capped per visitor. Check that FORWARD_SECRET on the airdesign-landing worker is set and equals Railway's.",
  ],
)

same(
  "a site that does not forward the front check is named by its status",
  siteFrontFaults({ status: 404, json: {} }),
  [
    "The site's front check answered status 404, so whether the hosted API believes the site's front server could not be read. Check that the site serves the deployed commit.",
  ],
)
