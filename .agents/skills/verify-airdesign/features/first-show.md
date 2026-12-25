# See the show and get a first file

After: sign-in

Journey `first-show` walks it from a new account to an open file. `apps/web/src/first-show.test.tsx` holds who sees the show and where each way out leads.

## How to get to it (user POV)

- Sign in with a new email address on a wide screen: the show asks for the name, then the topic.
- Choose Make your first file on an empty All files page: the show opens at the topic.

## Driving it with verify-airdesign

- `kit.signIn(undefined, { nameless: true })` signs in without a name. A plain `signIn()` names the account, so the show never opens.
- With reduced motion, which the kit sets, each scene shows finished and the show takes about a minute without a graphics card.

## Gotchas

- With full motion and no graphics card the show finds the computer too slow and gives way to the plain name page. To film it, step the clock that `requestAnimationFrame` passes by 45 ms a frame.
