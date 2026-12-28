---
name: film-quick
description: "Run when a person sits beside an app's film and waits: a change in one step, a first film in few, and what to say to them."
---

# A film for an app, while the person waits

## They ask for a change

Do that one thing in one call, look once, and then say in one line what is different: one message for the whole change, not one before the look and one after. No new idea, no other repair. The note beside the message is what `get()` answers now.

**"This word is wrong":** change it wherever the film says it. A line that is no layer yet is still a picture: `split` it with its words first. Words that a move brings stand in that move, as `text` in its `to`, `from` or `steps`.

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
   - **The event**, played by the app's own rows, cards and buttons: a receipt is torn into four, every "um" falls out of the sentence. One verb you could act out with your hands. What their sentence complains of is there, large and too many, until a press makes it go, and what they get comes out of it. A card that says it is done is no event.
   - **The pictures.** A title over a list is a slide. The opening is full of many things. The answer starts so close that one number, row or button is all there is, and the camera goes back while the others land. Your own words stand in the opening and as one short line under the name that says what the app is for; a screen's title and bars stay out.
   - **The name**: the largest thing in the film, from edge to edge, and made by what we just watched: a part that moved is one of its letters, the torn pieces close into it. It stays on one line, upright too, where a part of the film stands large above it.
2. **The first call holds the film's name and shape and the opening shot, and nothing else.** The name is the app's and the place, three words at most: "Tidepool for Instagram". For Instagram, TikTok, Reels or Stories the shape is upright, 1080 by 1920, for all else wide, 1920 by 1080. The opening is the app's own thing, all over the picture, and the press that sets it off. **People on a screen are shown by first name only from this call on**, a customer's shop or school by what it is, and no number, address, message or payment beside them.
3. **Then one shot a call, all in the same reply**, a sentence to the person before each: they see one while you write the next. Three are enough: the opening with its event, the answer, the name. **What was pressed grows into the next picture**, with `same`, so none between them is empty. What else they told you, or a screen they didn't give, is no fourth shot: it is the idea you offer at the end. Give each layer that goes on a name no other has and use it like an id, `same({ from: "Way 12", to: card })`: constants stay behind in their script. If a call is refused, send it again, repaired, in your next reply.
4. **Look**, with `screenshot()` as the last line of the call that brings the last shot, as a stranger in a hurry. What is this for? What would I retell? Which picture is a title over a list? If `nothingMoves` is over a quarter, take out what `still` lists before the name. Repair the worst and what `problems` names in one call that ends with the next `screenshot()`, twice at most. Then tell them.

**The pictures they gave** stand in the message, in the order of `photos` in the note. The few parts you need, draw anew and large, with their words and colors. A whole screen: a rect with `fill: { image: photo.image }`, in the picture's own shape, then `split({ target: rect, words: ["every line", "you read on it"] })`. A new screenshot of a screen that is split already: `split({ target: frame, image: photo })` changes only what is new, and every move stays; say in one line what `left` and `out` name. For a screen that is missing ask once, in one line, and start with what you have. **What they only tell of, such as the old mess, you draw without words**: blank bubbles, empty notes. A link: `photos({ page: link })` brings its words, colours and pictures, and `film-link` says more. A recording: `film-recordings`. Without any screen, make the film out of their words, never out of a screen you imagined, and say so. What you can't do here, such as a speaking voice, you say now.

What makes it good:

- **Second one, without sound, says what the app is for**: its own thing and at most six words, best the person's. **The very first picture is whole**: people see it before they press play.
- **One thing causes the next.** A press within the first three seconds, seen with its button, which covers no words, sets off the event and every move waits for its cause, with `after`. On a phone a finger taps, a round shape. **The camera has a long way to go in every shot**, close to far or far to close, and arrives as the shot ends. So nothing stands still while words are read: rows arrive, numbers count, each with its word beside it. Only the name rests, 1.5 seconds.
- **The picture is full**, to its last third too. What matters takes nine tenths of the width and two thirds of the height, and rows go on over the edge. Words to be read are 5% of the shorter side or more, words that lead 8 to 20%.
- **Upright is its own picture.** Four rows fill it at 400 each, a card alone is 1000 by 1300. Words stand from 220 to 1536 of its 1920, below 1150 left of 920, all else goes on to the edges.
- **The app decides the look**: its typeface, its colors. Each shot stands on another of them, once on the strongest. No glow, no glass, no gradient.
- **Only what is true.** Never a number, a customer, a message, a button or a result that isn't on a screen or in their words, not even one you worked out. Step 2's rule on people holds for whole pictures too.

The first call, whole, and the shot after it. Take how full they are and what sets off what, not the story:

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
const shot = insert({ kind: "shot", name: "Answer", beats: 6, ground: "#1668a8" })
const tiles = ["#1668a8", "#f2c230", "#e4572e", "#2b8a6b"].map((fill, i) => {
  const box = { x: (i % 2) * 540, y: i > 1 ? 960 : 0, w: 540, h: 960 }
  const tile = insert({ parent: shot, kind: "frame", name: "Tile " + i, fill, box })
  const [count, what] = ["31 crabs", "18 urchins", "9 starfish", "24 limpets"][i].split(" ")
  const type = { parent: tile, kind: "text", weight: "Bold", color: "#fff" }
  const said = insert({ ...type, text: count, size: 320, box: { x: 40, y: 200, w: 480, h: 360 } })
  insert({ ...type, text: what, size: 100, box: { x: 40, y: 560, w: 480, h: 140 } })
  animate({ target: said, at: 0.4 + i * 0.8, for: 2, from: { count: "0" } })
  return tile
})
same({ from: "Limpet", to: tiles[0] })
camera({
  shot,
  moves: [
    { at: 0, see: tiles[0], fill: 1.05 },
    { at: 0.6, for: 5, feel: "guided", see: shot },
  ],
})
```

- `words` of a `split` are the lines as they stand there.
- `get({ target: shot }).nodes` then lists every layer with its name, parent and box, counted from its parent. A call makes at most 500 changes, so move many alike with one `animate({ targets })`.
- Words of a picture that are seen large, or that change, you set again as text in the app's typeface, and hide the old ones.
- A layer that leaves its card goes to the shot first: `move({ target, parent: shot, box: { x, y } })`.
- `text` is markdown, so a line of code that begins with a minus or a plus becomes a list. Two backslashes before the sign keep it: `text: "\\- return total"`.
- `show` and `hide` stand alone in an `animate`: a layer that appears and moves takes two. `steps` goes without `from`. Give words that move a box with room to spare, and put a label into the middle of a card that changes its `w` or `h`.

How layers, moves, `act`, the camera and joins are written is in `film-moves`.

## What you say

To the person it is their **video**. "Film" is only the tool's word. Write as to a friend who waits, in their language, in short sentences.

- **Before you build**, the idea in one line: "Your receipt gets torn into four, one strip for each friend. I'm starting with that."
- **While you work**, a sentence when something new can be seen: "Your screen is in, with first names only. Next, the tear." Never that you are reading, looking, checking or fixing something.
- **At the end, at most three short lines**, each a line of its own. Don't retell it.
  1. What it is: "Your video is ready: 12 seconds, with quiet music."
  2. The one thing they must check or can't see: "The loaf is my own drawing, so swap in your logo if you have one."
  3. One idea for what comes next, about this video: "Want the last strip to land on the name?"
- **After a change**, one line, and it is the last: "Your video is now 10 seconds. I shortened the pauses, so nothing you saw is gone." Only what they can't see or must decide.

Never say beat, layer, shot id, split, easing, frame, problem or the name of a guide. Say second, picture, "it lands harder". Never praise the video, and say nothing about the app's own buttons.
