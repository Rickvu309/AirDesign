# Landing page on a phone

After: sign-in

`pnpm test:browser tests/browser/site-mobile.spec.ts` checks the site's phone rules; journey `landing-pages` captures the `landing-*` look states.

## Gotchas

- Chromium's phone emulation has no sticky hover, tap flash, URL-bar height, input zoom, tap delay or safe-area insets. Those need a real phone.
