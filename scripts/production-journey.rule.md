# Production passes the journey after every deploy

`.github/workflows/production-journey.yml` runs `tests/browser/editor.spec.ts` after each deploy and opens the `production journey failed` issue on failure. `scripts/deploy.test.mjs` fails when that spec is gone.
