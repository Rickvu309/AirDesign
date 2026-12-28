---
name: film-quick
description: "Run when a person sits beside an app's film and waits: a change in one step, a first film in few, and what to say to them."
---

# A film for an app, while the person waits

## They ask for a change

Do that one thing in one call, look once, and then say in one line what is different, in one message. No new idea, no other repair. The note beside the message is what `get()` answers.

**"This word is wrong":** change it wherever the film says it. A line that is no layer yet is still a picture: `split` it with its words first. Words that a move brings stand in its `to`, `from` or `steps`, as `text`.

```js
for (const { id } of get().shots)
  for (const { id: target, text } of get({ target: id }).nodes ?? [])
    if (text?.includes("logo")) update({ target, text: text.replaceAll("logo", "slides") })
```

**"Shorter":** `film.still` beside your last `screenshot()` of the whole film lists, for each shot, the beats in which nothing moves, such as `"6.5 to 8"`. Take those out, the last ones first, all in one call with the next look: `shift({ shot, from: 8, by: -1.5 })` brings what comes at beat 8 to 6.5 and makes the shot shorter. A still end of a shot goes with `update({ target: shot, beats })`. If that isn't enough, drop the weakest line. The name keeps its 1.5 seconds, and words keep the time it takes to read them.

**"Bigger", "bolder":** the one thing the film is about gets larger, or the camera closer. Nothing is added.

**"Harder", "softer", "faster":** another `feel` or `for` on that one move, whose id is in `get({ target: shot }).moves`: `animate({ target: { layer, move }, feel: "heavy", for: 0.6 })`. A move with `steps` takes its time from their `at`.

**"Less busy", "quieter":** the music is `variables({ level: { music: 0.4, moves: 0.6 } })`, `music: "none"` takes it away. What ticks or lands many times in a row gets `sound: "none"` on its moves, and the press, the event and the name keep theirs.

**"The same in Vietnamese", "one for another customer":** that is a second video, and the open one stays as it is. Send a script without `deck` whose first line is `createDeck({ from: "the open film's id", name: "Tidepool launch, Vietnamese" })`, with all changes behind it: every text, and the words that moves bring. The app's name and people's names stay. A typeface without the accents needs another one. Tell them the new video's name.

**"Upright too", "for TikTok", "for Instagram", "square":** the same video laid out again, never a second one and never a crop. Read `film-formats`, then write `format({ to: "9:16" })` or `"1:1"` as the first line of the call.

**"I don't like it":** ask nothing. Say in one sentence what you will do instead, and make another idea.

## They ask for a film

**The app's own parts do what no other app could do, so large that a stranger feels it.** 10 to 15 seconds, 20 to 30 beats.

1. **Decide**, from their words and the pictures they gave, and tell the person in one sentence:
   - **The event**, played by the app's own rows, cards and buttons: a receipt is torn into four, every "um" falls out of the sentence. One verb you could act out with your hands, and what they get comes out of it. A card that says it is done is no event.
   - **The form.** Start from what the app is about, a mouth, a wave, a receipt, not from a screen that somebody presses. Find two that fit, and take the one fewer other apps could have:
     - _One way_: the camera rides along a line of the app, a route, a wave, a row of days, and things happen where it passes. At the end it backs off, and the way is the picture.
     - _It becomes_: a thing as large as the picture turns into the next, and that into another, without a cut: a receipt, four strips, four friends, the name.
     - _Step back_: so close that it is only a shape. Each step back shows what it is a part of, and the last is the answer.
     - _The talk_: words as large as the picture, each the answer to the one before, and the app's own thing among them once.
     - _By hand_: somebody draws, drags or types, huge, and what they make fills the picture.
     - _The mess goes_: what they complain of is all over the picture until a press clears it. Only for what piles up.
   - **The name** is what the film has just made, and nobody can miss it: a row widens into it, it is typed where they type, the pieces turn into its letters, the camera backs off and it was there all along. It stands on one line where that happened, also low, along an edge or beside what made it, and from edge to edge when nothing else is left. Never the dot of an i, never a card over the name.
2. **The first call holds the film's name and shape and the opening shot, and nothing else.** The name is the app's and the place, three words at most: "Tidepool for Instagram". For Instagram, TikTok, Reels or Stories the shape is upright, 1080 by 1920, for all else wide, 1920 by 1080. The opening is the app's own thing, all over the picture, and what sets it off. A title over a list is a slide, also when it moves. **People on a screen are shown by first name only from this call on**, a customer's shop or school by what it is, and no number, address, message or payment beside them.
3. **Then one step a call, all in the same reply**, a sentence to the person before each. The form decides whether that is one long shot, with more `beats` and moves in each call, or up to three. **Between two shots what was pressed or moved grows into the next picture**, with `same`, so none is empty. What else they told you, or a screen they didn't give, is the idea you offer at the end. Give each layer that goes on a name no other has and use it like an id, `same({ from: "Way 12", to: card })`: constants stay behind in their script. If a call is refused, send it again, repaired, in your next reply.
4. **Look**, with `screenshot()` as the last line of the call that brings the last shot, as a stranger in a hurry. What is this for? What would I retell? Which picture is a title over a list? Is `nothingMoves` over a quarter? Take out all that `still` lists before the name. Repair the worst and what `problems` names in one call that ends with the next `screenshot()`, twice at most. Then tell them.

**The pictures they gave** stand in the message, in the order of `photos` in the note. The few parts you need, draw anew and large, with their words and colors. A whole screen: a rect with `fill: { image: photo.image }`, in the picture's own shape, then `split({ target: rect, words: ["every line", "you read on it"] })`. Ask once for a missing screen, in one line, and start. **What they only tell of, such as the old mess, you draw without words**: blank bubbles, empty notes. A link: `photos({ page: link })` brings its words, colours and pictures, and `film-link` says more. A recording: `film-recordings`. Without any screen, make it out of their words, never a screen you imagined, and say so. What you can't do, such as a speaking voice, you say now.

What makes it good:

- **Second one, without sound, says what the app is for**: its own thing and at most six words, best the person's, set where the eye already is. A short line near the name says it again. **The very first picture is whole**: people see it before they press play.
- **One thing causes the next**, from the first second on, and every move waits for its cause, with `after`. A press is seen with its button and covers no words; on a phone a finger taps, a round shape. **Every two seconds the whole picture is another one**: another place, ground or size. The camera or the thing itself has a long way to go and arrives as the shot ends, so nothing stands still while words are read. A list that ticks itself off is a screen, not a video. Only the name rests, 1.5 seconds. A number has its word beside it.
- **The picture is full**, to its last third too. What matters takes nine tenths of the width and two thirds of the height, and rows go on over the edge. Words to be read are 5% of the shorter side or more, words that lead 8 to 20%.
- **Upright is its own picture.** Four rows fill it at 400 each, a card alone is 1000 by 1300. Words stand from 220 to 1536 of its 1920, below 1150 left of 920, all else goes on to the edges.
- **The app decides the look**: its typeface, its colors. Each shot stands on another of them, once on the strongest. No glow, no glass, no gradient.
- **Only what is true.** Never a number, a customer, a message, a button or a result that isn't on a screen or in their words, not even one you worked out. Step 2's rule on people holds for whole pictures too.

The first call of _the mess goes_, and _one way_ whole. Take how full they are and what sets off what, not the story:

```js
variables({ name: "Tidepool for Instagram", size: { w: 1080, h: 1920 } })
const shot = insert({ kind: "shot", name: "Opening", beats: 5, ground: "#f2c230" })
const type = { kind: "text", weight: "Bold", lineHeight: 1 }
const finds = ["Crab", "Urchin", "Starfish", "Limpet"].map((text, i) => {
  const box = { x: 40, y: 220 + i * 440, w: 1000, h: 410 }
  const card = insert({ parent: shot, kind: "frame", name: text, fill: "#fff", radius: 56, box })
  insert({ parent: card, ...type, text, size: 200, color: "#123", box: { x: 60, y: 105, w: 900, h: 200 } })
  return card
})
const all = { x: -60, y: -60, w: 1200, h: 2040 }
const sea = insert({ parent: shot, kind: "frame", name: "Sea", fill: "#1668a8", box: all })
const words = { x: 110, y: 420, w: 1000, h: 660 }
insert({ parent: sea, ...type, text: "Look\nwhat the\ntide left", size: 220, color: "#fff", box: words })
const round = { shape: "ellipse", fill: "#fffa", box: { x: 760, y: 1240, w: 150, h: 150 } }
const finger = insert({ parent: shot, kind: "shape", ...round })
animate({ target: finger, show: 1 })
const tap = act({ do: "tap", target: sea, pointer: finger, at: 1 })
const falls = animate({ target: sea, after: tap, for: 3, feel: "heavy", to: { y: 2100 } })
animate({ targets: finds, with: falls, every: 0.5, feel: "bouncy", from: { y: 300 } })
camera({
  shot,
  moves: [
    { at: 0, see: shot },
    { with: falls, for: 3.6, feel: "guided", x: 510, y: 800, w: 900 },
  ],
})
```

```js
variables({ name: "Ferry launch" })
const shot = insert({ kind: "shot", name: "The way", beats: 17, ground: "#ffd9a0" })
const road = { d: "M0 0L1 0L1 1L0 1", stroke: "#d7263d", strokeWidth: 26 }
insert({ parent: shot, kind: "path", name: "Way", ...road, box: { x: 90, y: 90, w: 1740, h: 900 } })
const type = { parent: shot, kind: "text", weight: "Bold", lineHeight: 1 }
const low = { x: 150, y: 500, w: 1250, h: 480 }
const name = insert({ ...type, text: "Ferry", size: 460, color: "#ffc56b", box: low })
const stops = [
  ["Out at\neight", 170, 150],
  ["Lunch at\nthe mill", 1400, 150],
  ["Home\nby dark", 1480, 800],
]
stops.forEach(([text, x, y], i) => {
  const stop = insert({ ...type, text, size: 72, color: "#1b1b3a", box: { x, y, w: 380, h: 150 } })
  if (i > 0) animate({ target: stop, by: "line", every: 0.3, at: i * 3, from: { mask: true } })
})
const dot = { shape: "ellipse", fill: "#1b1b3a", box: { x: 50, y: 50, w: 80, h: 80 } }
const boat = insert({ parent: shot, kind: "shape", name: "Boat", ...dot })
const ways = [{ x: 1740 }, { y: 900 }, { x: 0 }]
ways.forEach((to, i) => animate({ target: boat, at: 0.5 + i * 3, for: 3, feel: "guided", to }))
const back = { at: 9, for: 4, feel: "guided", see: shot }
camera({ shot, moves: [{ at: 0, see: boat, fill: 0.14, follow: true }, back] })
animate({ target: name, at: 11, for: 1.5, to: { ink: "#1b1b3a" } })
```

- `get({ target: shot }).nodes` then lists every layer with its name, parent and box, counted from its parent. A call makes at most 500 changes, so move many alike with one `animate({ targets })`.
- Words of a picture that are seen large, or that change, you set again as text, and hide the old ones.
- A layer that leaves its card goes to the shot first: `move({ target, parent: shot, box: { x, y } })`.
- `text` is markdown, so a line of code that begins with a minus or a plus becomes a list. Two backslashes keep it: `text: "\\- return total"`.
- `show` and `hide` stand alone in an `animate`: a layer that appears and moves takes two. `steps` goes without `from`. Give words that move a box with room to spare, and put a label into the middle of a card that changes its `w` or `h`.

How to write all this: `film-moves`.

## What you say

To the person it is their **video**, never a film. Write as to a friend who waits, in their language, in short sentences.

- **Before you build**, the idea in one line: "Your receipt gets torn into four, one strip for each friend. I'm starting with that."
- **While you work**, a sentence when something new can be seen: "Your screen is in, with first names only. Next, the tear." Never that you read, look, check or fix.
- **At the end, at most three short lines**, each a line of its own. Don't retell it.
  1. "Your video is ready: 12 seconds, with quiet music."
  2. The one thing they must check or can't see: "The loaf is my own drawing, so swap in your logo if you have one."
  3. One idea for what comes next, about this video: "Want the last strip to land on the name?"
- **After a change**, one line, and it is the last: "Your video is now 10 seconds. I shortened the pauses, so nothing you saw is gone."

Never say beat, layer, shot id, split, easing, frame, problem or the name of a guide. Say second, picture. Never praise the video, never speak of the app's buttons.
