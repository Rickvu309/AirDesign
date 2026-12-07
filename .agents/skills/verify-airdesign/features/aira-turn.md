# Ask Aira through the server

After: delete-account

`apps/api/src/aira.test.ts`, `aira-stop.test.ts` and `aira-stop-order.test.ts` hold every refusal, the next turn, the ledger and the stop; journey `aira-panel` drives a turn from the browser.

## Driving it with verify-airdesign

- The model is the stand-in `../bin/scripted-aira.mjs`; `kit.aira([{ name, fill }])` picks streams from `apps/api/src/testing/aira-streams/`, one per model call, the last one repeating.
- The front server adds `visitor-country: US` only when the request has none, so `post(route, body, cookie, { [countryHeader]: "CN" })` drives the 403 `country` refusal.
- The stack sends no forward secret, so `apps/api/src/platform/forward-secret.ts` is not exercised here.
