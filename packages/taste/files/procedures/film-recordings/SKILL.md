---
name: film-recordings
description: "Run when the person gives a screen recording of their app: reading it with recording, choosing what matters, and building the film from its real screens."
---

# From a screen recording to a film

**A recording is where you find the story. It is not the film.** People wait in it, press the wrong thing, correct their typing and wander about. Take the few real screens and the one thing that happens, and build the film from them as `film-apps` says.

## Read it

Get the file's hash and size on the machine that has it, with `shasum -a 256 demo.mov` and `wc -c demo.mov`:

```js
recording({ sha256: "<64 letters>", bytes: 5120000 })
```

The first answer has a `send` command. Run it with the file's real name, then make the same call again. If the answer says the recording is still being read, wait and make the call once more.

It takes an MP4 or MOV with H.264, up to 60 seconds, 200 MB and 3840 by 2160. For anything else the refusal says how to change the file. Ask the person for a shorter part when the recording is longer.

You get:

- `screens`: every screen that stood still, once, with `seen`, the times it was there. `image` is the sharp picture, with the pointer taken out where that could be done truly. `pointer` says where it is still there. They are also shown to you as a sheet, in the same order.
- `happened`: what went on between them, in order: a press and on what, text that came bit by bit and what the line then reads, a scroll and how far, a change, something small under the pointer such as a switch, and time that was only waiting.
- `private`: details a stranger must not read, with their places.

Need a second that is not a screen, such as the middle of an animation? `recording({ sha256, bytes, at: [12.4, 12.8] })` gives the pictures at those seconds.

## Choose

Look at the sheet first. Then write one sentence: what does this person do, and what do they get? Keep the screens that this sentence needs, often two or three. Leave out:

- **Waiting.** The answer follows its press within 0.4 seconds in the film.
- **Mistakes.** A page that was opened and left with nothing done on it, a wrong button, letters that were typed and taken back. Show the line as it ends.
- **The way there**, such as sign-in, menus and settings, unless the way is the story.

Say in your reply what you left out, in one line.

## Never guess

- When `happened` says that no press can be seen, or that a button only changed its look, you don't know that there was one. Look at the screens before and after. Show a press only when the change can come from nothing else, or ask.
- Text that came bit by bit was typed by the person, or written by the app, as an AI's answer is. The screens tell you which.
- Lines in `unsure`, and words "not read for sure", may be wrong. Look at the picture, close, before you use one.
- **Hide what `private` lists before the camera shows that screen**, and look for more yourself: names beside amounts, messages, addresses. Say what you hid.
- Never add a step, a number or a result that the recording does not show.

## Build

Insert each chosen screen as a picture layer at the size it will have, then split it:

```js
const first = insert({ parent: shot, kind: "picture", name: "Plants", fill: { image: screens[0].image }, box });
const before = split({ target: first, words: ["Plants", "Add plant"] });
const after = split({ target: second, words: [...], like: before.id });
```

`words` of `split` are the lines you read on the picture. `screens` gives you most of them: a line that an earlier screen already has is not listed again. `like` gives the same thing the same name on both screens, so it can carry over. A scroll in the recording is a list that moves: move the list, don't cut between the two screens.

Then go on with `film-apps`: the idea, the stills, the moves, the end. The film may show another order, another size and only a part of a screen. The words, the numbers and what a press does stay as recorded.
