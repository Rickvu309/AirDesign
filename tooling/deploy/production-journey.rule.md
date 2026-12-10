# Production passes the journey after every deploy

`.github/workflows/production-journey.yml` runs `tests/browser/editor.spec.ts` and `tests/browser/hosted-aira.spec.ts` after each deploy and opens the `production journey failed` issue on failure. `tooling/deploy/deploy.test.mjs` fails when either spec is gone.

`hosted-aira.spec.ts` only reads the smoke session's `/aira/usage` answer: no Aira run, no spend, no write. It fails when hosted Aira reports no 4 dollar weekly cap or no country check, and names the Railway variable to check (`AIRA_WEEKLY_ALLOWANCE`, `AIRA_COUNTRY_CHECK`).
