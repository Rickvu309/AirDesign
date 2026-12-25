# Get a first file from the show

After: sign-in

Journey `first-show` walks it from a new account to an open file. `apps/web/src/first-show.test.tsx` holds who sees the show and where each way out leads.

## How to get to it (user POV)

- Sign in with a new email address on a wide screen: the show asks for the name, then the topic.
- Choose Make your first file on an empty All files page: the show opens at the topic.

## Driving it with verify-airdesign

- `kit.signIn(undefined, { nameless: true })` signs in without a name. A plain `signIn()` names the account, so the show never opens.
- Without a graphics card the show gives way to the plain name page. The journey hides the missing card from the page. With reduced motion, which the kit sets, each scene shows finished.
- `withoutShow(page)` gives the plain name page on every machine. Use it in a walk that signs up and tests something else.

## Gotchas

- To film it with full motion and no graphics card, hide the missing card as the journey does, and step the clock that `requestAnimationFrame` passes by 45 ms a frame.
