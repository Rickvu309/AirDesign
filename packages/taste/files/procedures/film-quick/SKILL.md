---
name: film-quick
description: "Run when a person sits beside an app's film and waits: a change in one step, a first film in few, and what to say to them."
---

# A film for an app, while the person waits

## They ask for a change

Do that one thing in one call, look once, and then say in one line what is different: one message for the whole change, not one before the look and one after. The summary of your call tells them what you are doing. No new idea, no other repair. The note beside the message is what `get()` answers now. Ask only for more than that, and return only what you need: an answer holds 20,000 characters.

**"This word is wrong":** change it wherever the film says it. A line that is no layer yet is still a picture: `split` it with its words first. Words that a move brings stand in that move, as `text` in its `to`, `from` or `steps`.

```js
for (const { id } of get().shots)
  for (const { id: target, text } of get({ target: id }).nodes ?? [])
    if (text?.includes("logo")) update({ target, text: text.replaceAll("logo", "slides") })
```

**"Shorter":** `film.still` beside your last `screenshot()` of the whole film lists, for each shot, the beats in which nothing moves, such as `"6.5 to 8"`. Take those out, the last ones first: `shift({ shot, from: 8, by: -1.5 })` brings what comes at beat 8 to 6.5 and makes the shot shorter. All of them and the next look go into one call. A still end of a shot goes with `update({ target: shot, beats })`. If that isn't enough, drop the weakest line. The name keeps its 1.5 seconds, and words keep the time it takes to read them.

**"Bigger", "bolder":** the one thing the film is about gets larger, or the camera closer. Nothing is added.

**"Harder", "softer", "faster":** another `feel` or `for` on that one move, whose id is in `get({ target: shot }).moves`: `animate({ target: { layer, move }, feel: "heavy", for: 0.6 })`. A move with `steps` takes its time from their `at`.

**"Less busy", "quieter":** the music is `variables({ level: { music: 0.4, moves: 0.6 } })`, `music: "none"` takes it away. What ticks or lands many times in a row gets `sound: "none"` on its moves, and the press, the event and the name keep theirs. You need no other guide for it.

**"The same in Vietnamese", "one for another customer":** that is a second video, and the open one stays as it is. Send a script without `deck` whose first line is `createDeck({ from: "the open film's id", name: "Tidepool launch, Vietnamese" })`, with all changes behind it: every text, and the words that moves bring. The app's name and people's names stay. A typeface without the accents needs another one. Tell them the name of the new video. When they want the open one itself changed, change that.

**"Upright too", "for TikTok", "for Instagram", "square":** the same video laid out again, never a second one and never a crop. Read `film-formats`, then write `format({ to: "9:16" })` or `"1:1"` as the first line of the call.

**"I don't like it":** ask nothing. Say in one sentence what you will do instead, and make another idea.

## They ask for a film

**Somebody does one thing in the app and gets something, so close and so large that a stranger feels it work.** 10 to 15 seconds, 20 to 30 beats.

1. **Decide**, from their words and the pictures they gave, and tell the person in one sentence. It is the first thing they hear from you:
   - **The event**: what the app does, as one verb you could act out with your hands. Falls, folds, is torn up, flies together. What the person gets rid of is seen going, what they get is seen coming.
   - **The order**, one that fits this app: a ride along one line, the answer first and then how, a fixed look while days go past, a pull back, a talk of two voices. Trouble, window, button, answer, logo is what everybody makes.
   - **The name**: made by the film's own thing. Its letters stand on the app's cards, the last word becomes it, the pieces close into it. A name that fades in under a small picture is everybody's.
2. **The first call holds the film's name, its ground and the opening shot, and nothing else.** The person looks at an empty screen until it lands, so every shot you plan before it is time they wait. The name is the app's name and two or three words at most, "Tidepool launch": a longer one is cut in Files. The opening is their screen, whole or its best part, the line that says what the app is for, and a camera that is already on its way. **People on a screen are shown by first name only from this call on**, a customer's shop or school by what it is, and no number, address, message or payment beside them: the video may be shared before your last sentence is read.
3. **Then one shot a call, all in the same reply**, a sentence to the person before each. A call runs the moment you have written it, so they see one shot while you write the next: the event, then what is left. The name is the end of the last shot. Two or three shots in all, joined with `same`: each is a part that the person can make shorter by hand. You write a call before you see the answer to the one before it, so give each layer that goes on a name no other has and use it like an id, `same({ from: "Way 12", to: card })`: constants stay behind in their script. If a call is refused, send it again, repaired, in your next reply.
4. **Look**, with `screenshot()` as the last line of the call that brings the last shot, as a stranger with a phone in a hurry. What is this for, after one second? What happens that I would retell, and is it the largest thing in the picture? Where does nothing move? Is the name made of something? Repair the worst answer and what `problems` names in one call that ends with the next `screenshot()`, twice at most. Then stop, and tell them.

**The pictures.** They stand in the message, in the order of `photos` in the note beside it, which is what `get()` answers now: don't ask again. Without a note, `get().photos` lists them and `screenshot({ target: photo })` shows one. Two or three rows or a button that you need alone, draw anew over the picture's place, with its own words and colors. A whole screen, `split`. You need two real screens: just before the app does its thing, and the result. For what is missing ask once, in one line, by the app's own words, and start with what you have. A link: `photos({ page: link })` brings its words, colours and pictures, and `film-link` says more; when it shows no real screen, that one line asks for two or three screenshots or a short recording. A recording: `film-recordings`. Told to go on without any screen, make the film out of their words alone, never out of a screen you imagined, and say so. What you can't do here, such as a speaking voice, you say now and not at the end.

What makes it good:

- **Second one, without sound, says what the app is for**: its own thing, large, at most six words, best the person's, and something already happens to it. **The very first picture is whole**, words too: people see it before they press play. Let the thing move, not the words arrive.
- **A press causes the event**, within the first three seconds, seen in one picture with its button. The pointer is on its way from the start, and nothing happens by itself. On a phone a finger taps: a round shape, hidden with `show` until then.
- **The answer fills the picture**: four fifths of the width, half of the height, every letter and digit inside, with a margin. It comes at half to two thirds of the film, and after it the film has at most five seconds.
- **Only the part of the screen that matters**, set large, and once in the film so close that one thing fills the picture. The whole window is passed through in under a second. Words to be read are 5% of the shorter side or more, words that lead 8 to 20% of the height.
- **One thing lives through all of it** and becomes the next, `same` or the camera carries it. No picture is empty, and nothing is still for longer than 1.5 seconds, but for the name at the end: 1.5 seconds, whole, large.
- **The app decides the look**: its ground, its colors, its typeface. No glow, no glass, no gradient, no tilted laptop.
- **Only what is true.** Never a number, a customer, a message or a result that isn't on a screen or in their words, not even one you worked out. A real person's full name, phone number, address, message or payment is on no screen, whole pictures of a screen included: `split` them or draw them anew.

The first call, whole:

```js
variables({ name: "Tidepool launch" })
const shot = insert({ kind: "shot", name: "Opening", beats: 6, ground: "#f5f5f2" })
const [{ image }] = get().photos
const screen = insert({
  parent: shot,
  kind: "shape",
  shape: "rect",
  name: "Before",
  fill: { image },
  box: { x: 0, y: 200, w: 1920, h: 1080 },
})
split({ target: screen, words: ["every line", "of text", "you read on it"] })
insert({
  parent: shot,
  kind: "text",
  name: "Line",
  text: "Forty things, one day",
  size: 130,
  weight: "Bold",
  color: "#1b1b1b",
  box: { x: 110, y: 40, w: 1700, h: 160 },
})
camera({
  shot,
  moves: [
    { at: 0, see: shot },
    { at: 0.5, for: 5, feel: "guided", x: 700, y: 500, w: 900 },
  ],
})
```

- Keep the picture's own shape in `box`. A phone's screen may reach past the film's edge: move up what you need. `words` are the lines as they stand there, with their accents. What it is not sure of stays a sharp picture.
- The first shot you insert takes the place of the empty one a new film opens with.
- `get({ target: shot }).nodes` then lists every layer with its name, parent and box, counted from its parent. In the next call read the ids again. A call makes at most 500 changes, so move many alike with one `animate({ targets })`.
- Words that are seen very large, or that change: set them again as text in the app's typeface, over the place where they stood, and hide the old ones.
- A layer that leaves its card goes to the shot first: `move({ target, parent: shot, box: { x, y } })`.
- `text` is markdown, so a line of code that begins with a minus or a plus becomes a list. Two backslashes before the sign keep it: `text: "\\- return total"`.
- `show` and `hide` stand alone in an `animate`: a layer that appears and moves takes two. `steps` goes without `from`. `letterSpacing` is in pixels. Give words that move a box with room to spare, and put a label into the middle of a card that changes its `w` or `h`.
- `get().size` says how large a shot is, usually 1920 by 1080. TikTok, Reels, Stories and Instagram want it upright: before the first shot, `variables({ size: { w: 1080, h: 1920 } })`. A film that has shots is laid out again: read `film-formats`.

How layers, moves, `act`, the camera and joins are written is in `film-moves`.

## What you say

To the person it is their **video**. "Film" is only the tool's word. They see the video, not your work. Write as you would to a friend who waits, in their language, in short sentences.

- **Before you build**, the idea in one line: "Your receipt gets torn into four, one strip for each friend. I'm starting with that."
- **While you work**, a sentence when something new can be seen: "Your screen is in, with first names only. Next, the tear." Nothing about yourself: not that you are reading, looking, checking or fixing something.
- **At the end, at most three short lines**, each a line of its own. They have just watched it, so don't tell them what happens in it.
  1. What it is: "Your video is ready: 12 seconds, with quiet music."
  2. The one thing they must check or can't see: "The loaf is my own drawing, so swap in your logo if you have one."
  3. One idea for what comes next, about this video: "Want the last strip to land on the name?"
- **After a change**, one line, and it is the last: "Your video is now 10 seconds. I shortened the pauses, so nothing you saw is gone." Only what they can't see or must decide. No second message that adds what stayed the same or how to play it.

Never say beat, layer, shot id, split, easing, frame, problem or the name of a guide. Say second, picture, "it lands harder". Never list what you did step by step, and never praise the video.
