# Production passes the journey after every deploy

`.github/workflows/production-journey.yml` runs `tests/browser/editor.spec.ts`, `tests/browser/hosted-aira.spec.ts` and `tests/browser/hosted-front.spec.ts` after each deploy and opens the `production journey failed` issue on failure. `tooling/deploy/deploy.test.mjs` fails when any of them is gone. `hosted-front.spec.ts` runs only there: the local stack has no front server, so `playwright.config.ts` ignores it.

Before them, `node tooling/deploy/production-commit.mjs <commit> web api` waits up to 15 minutes for both to serve that commit or a later one that contains it. When it gives up, it says what each serves and how many commits older, that the web app is ahead of the API when it is, and what the platform's deployment record for the commit says (`tooling/deploy/production-commit.test.mjs`).

`hosted-aira.spec.ts` only reads the smoke session's `/aira/usage` answer: no Aira run, no spend, no write. It fails when hosted Aira reports no 4 dollar weekly cap or no country check, and names the Railway variable to check (`AIRA_WEEKLY_ALLOWANCE`, `AIRA_COUNTRY_CHECK`).

`hosted-front.spec.ts` asks `/aira/usage` twice, once through the web worker and once straight to the Railway API with a forged `forward-secret`, `visitor-country` and `visitor-address`. It fails unless the first answer says `frontVouched: true` and the forged one `frontVouched: false` with `available: false`, so a run after deploy shows whether production's API holds the web worker's `FORWARD_SECRET` without anyone reading Railway's variables.
