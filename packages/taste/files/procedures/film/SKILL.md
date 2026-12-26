---
name: film
description: "Run when making a film: the brief, five ideas, a board in beats, building a shot, looking, and what a client takes."
---

# Film

## 1. The brief, in five lines

Write them down, short: who meets this film and where; the one thing they should remember; what this product **does** or **is** that a rival's is not; the name, letter for letter; the next step, if one was given. Then list every fact, word for word. Search the messages, the photos and the page before you call a fact missing.

A film may exaggerate in a way nobody takes literally. It never invents a price, a date, a claim, a review, a feature or a logo.

**Look at each photo and write what you see**, because the film is made from it: its shape in three words; the one or two parts a hand or an eye goes to; how it stands, hangs, opens, stacks, folds or rolls; what is cut off by the photo's edge; its two or three colours. A product cropped by its photo may never show that edge: keep the cut side outside the picture. Another maker's logo stays out of close shots, and you name it in your reply.

## 2. Five ideas before any shot

One line each: **what happens to the product**, in a sentence that has the product in it. Take each from a different device:

- **What it does when there are many.** Cups stack into towers. Chairs fill a hall. Shoes march. Bottles roll like a wave. Never "many of it float".
- **One awake among the sleeping.** A crowd in the colour of the ground, and one real one. Then all of them.
- **It is a letter.** The product stands in a word taken from the name or the person's own line, as the I, the O or the thing the word counts.
- **The size is wrong.** It is a building, a planet, a road, a seed.
- **The day passes over it.** One place, one product, and the light goes from first sun to night. For things that wait for people: a chair, a lamp, a bed.
- **What is inside.** It comes apart in slices and shuts again. Only for things with an inside, such as fruit, bread, soap, a watch.
- **It leaves the photo.** The print lies on a table, and the product gets up out of it.
- **The line, taken at its word.** "Two cups. One morning." is a night full of sleeping cups, and then a morning.

Drop an idea when a rival could sign it with their own name: put another product in the sentence, and if it still works, the idea is not yours. Drop it when it needs the word "and then", when it needs a photo you don't have, or when it is only a mood. Choose the one that can carry a second nobody could photograph. Keep the runner-up for step 6.

## 3. The board, in beats

Everything is counted in beats. At 112 a minute a beat is just over half a second. A launch film is 24 to 40 beats, 8 to 12 shots. Write one line per shot: beats, what is seen, what moves, the ground, the words, the sound.

- **Shot 1 shows the whole product, sharp and large, before one second has passed.** A stranger could name the thing from the frame at 1.0 s.
- **One great moment**, near 60 to 70% of the length. Everything before it holds something back: a colour, the number, the size, the light. The moment lets it go, all at once, on a beat. If two shots could both be the moment, one of them is too loud.
- **A breath just before it.** One or two beats, one product, close, the music down.
- **Lengths differ.** 1 to 2 beats for a detail, 3 for a shot that is read, 4 to 6 for the moment, 6 to 8 for the ending. Four shots of the same length in a row is a slideshow.
- **Two shots side by side are never alike.** Change at least two of size, angle, count and place. Or cut on one thing that stays exactly where it was while all else changes: the same crowd asleep, then awake.
- **Colour changes once**, at the great moment. One ground before it, one after. Both come from the product, or stand clearly against it. A colour from nowhere is the first thing a client takes out.
- **Words are few**: the person's own line cut into two or three pieces, and the name. Never a claim of yours. One thing to read at a time, and at least 2 beats for a word, 3 for three words.
- **The ending holds 6 beats or more**: the name, whole and sharp, with the product beside it. Something lands there, and it is the last thing to move.

## 4. Building a shot

The photos the person gave are in the film already, cut out: `get().photos` lists them with their ids. Add one more with `insert({ kind: "photo", name, image })`, where `image` is a picture's https address. Land one shot in each call, so the person sees it at once. A name you give in one call is gone in the next, so read the ids again with `get()`: it lists the photos and the shots in order, and `get({ target })` gives one shot whole.

```js
variables({ name: "Duo", tempo: 112, key: 2, music: "juice" })
const cups = get().photos[0].id
insert({
  kind: "shot",
  name: "Pair",
  beats: 3,
  ground: "#2450b0",
  sound: "hit",
  actors: [{ photo: cups }],
  camera: { from: { az: -9, el: 6, far: 4.4, y: 0.56 }, to: { az: 5, far: 4, y: 0.56 } },
})
```

- **Size.** At size 1 a tall product is 1.25 high and a wide one 2 across. A 50 mm camera sees 0.4 of its distance in height and 0.72 in width, so a tall product at `far` 4.4 fills 70% of the picture. **Alone, the product fills 45 to 80% of the height**, or it is a close-up that runs off the edges on purpose. Small is for one shot, the one that shows the whole crowd.
- **Nothing is still for longer than a beat.** The camera creeps, the product lands, or the light crosses. A creep is 8 to 14 degrees or a tenth of the distance over the shot, never zero.
- **One big mover per shot.** When the crowd dances, the camera glides. When the camera flies, the crowd holds.
- **A solid is made from one photo, seen from the front.** Keep `az` within 15 degrees of 0, and 10 when it fills the picture. From higher than 20 degrees a lone product looks like a paper cut. Crowds may be seen from 40.
- **Two photos make a body.** Photos of one product from other sides belong together: `update({ target: front, sides: [{ photo: other, turn: 90 }] })`. `turn` is where each was taken from: 90 from the right of the front photo, 180 from behind, -90 from the left. With a photo from the side the camera may go all the way round. With the front and the back alone it may too, but only inside a fast turn. `screenshot({ target: photo })` shows a photo and the product lifted out of it: look at each before you build, and join what is the same product.
- **Real, never dressed up.** No glow, sparkle, smoke, flare or spinning for its own sake. If you froze the frame, it should hang on a wall as a poster.

**Changing and ordering**

- `insert({ kind: "shot", after: id, … })` puts a shot behind another, and `after: null` puts it first. Without `after` it goes last. So the great moment can be built first and the rest laid around it.
- `update({ target: id, … })` changes only what you name. `actors: [{ x: 1 }]` changes the first actor and keeps the others, `null` in the list takes one out, and `words: null` takes the words off.
- `move({ target: id, after: other })`, `const [twin] = copy({ target: id })` and `remove({ target: id })` move, copy and take out a shot.
- A photo is changed by its own id: `update({ target: photo, thick, core, name })`. `thick` is how deep the product is, `core` the colour inside it.
- A photo with several things in it is cut out with all of them, and they move as one. Point at the one you want: `update({ target: photo, cutOut: { box: { x, y, w, h } } })`, in shares of the photo from 0 to 1, close around the thing. `insert` with the same `image` and another box gives a second thing of its own.

**Fields of an actor**, all optional but `photo`:

- `form`: `solid` (default), `cuts` (slices along its height), `print` (the photo on paper), `world`, or `photo`, which goes only with the moves `out`, `back` and `still`.
- `clone: { how, n, gap, paint }`. `how`: `rows` on the floor, `wall` facing you, `stack` in towers, `line`, `ring`, `sun` (circles, face on), `sphere`, `spiral`, `tunnel` (you fly through), `swarm`, `rain`, `avalanche`, `table`, or `word`, which spells the letters in `word: "KITE"`, 14 at most. `gap` 1 is loose, and close looks better: in `rows`, `.5` for a tall thing and `.9` for a wide one such as a shoe, which runs into its neighbour below that. A wide thing needs 1.6 in a `line` or on a `table`. `paint: "#…"` paints every copy but the first, so one real product stands among them. Fill the picture: `rows` need 600 to 1,200 to reach the horizon.
- `move: { how, amount, every }`. For one: `drop` lands on beat 1, `turn`, `spin`, `flip`, `open` for slices. For many: `hop`, `wave` (keep `amount` under .5), `double` (twice as many each `every` beats), `gather`, `burst`, `chase`. `every` is in beats: 1 is on each beat.
- `size`, `turn`, `tilt`, `x`, `y`, `z`, and `at`, the beat it arrives.

**Stopping time.** `freeze: 2` holds the products from beat 2, and `thaw: 4` lets them go on from there. The camera, the light and the words go on meanwhile. What the products had planned after the pause comes that much later, so give the shot the beats back.

**Shots that are directed already.** `set: { name }` beside `photo` plays one with its own camera, so leave out `camera`, `clone` and `move`. Take one at most in a film, where it is the great moment or the opening, and **read `film-scenes` first**: it has the beats and settings of each, and when it fails.

- `leap`: the product jumps out of the person's own photo.
- `avalanche`: one product, then thousands rush past you.
- `round`: 4 to 8 round things from different photos take turns in one circle.
- `tray`: 14 to 32 of the product in a ring on a round tray that spins, stops, and dances.
- `poster`: the product stands in one giant solid word, material flies, and time stops.
- `bubbles`: a drop carries the product upside down, bursts, and the real one stands there among bubbles.
- `thread`: from inside a wall of thick thread, the product pushes out and is held by it.
- `place`: the product stands in a photo of a real place, in that place's own sun, at its real size or as tall as a house.
- `screen`: for an app, a web app or a tool. Two real screenshots, before a press and after it: the press makes the second one stand up, tear, pull straight, sort or pour, and it lands as the real screen. Read `film-apps` too.

## 5. Words are things

`words: { text, place, size, ink }`. `place: "behind"` stands solid letters on the floor behind the product, `"floor"` lays them on it. `make: "painted"` puts them on the wall as paint. `size` is their share of the picture's width.

- **`_` keeps a place for the product.** `"TWO_"` stands it after the word, `"GR_ND"` inside it, as tall as the letters. Leave out the product's `x`, `y` and `size`, and nothing can cover a letter. Use it for the name. It works once, for one product with `place: "behind"`: beside a crowd or on the floor it is written as a line. With painted letters move the camera by `far` and keep its swing under 4 degrees and the product unturned, or one can be covered.
- **Without `_` a wide product hides the word behind it.** Move the letters up with `y`, or to the side with `x`, or give the word its own shot.
- `text` takes up to three lines, split by `\n`. `line` is one small line under them, such as a date. `arrive: "whole"` brings the word in one piece instead of letter by letter.
- One typeface for the whole film: `variables({ face })` with `anton` (tall, loud), `archivo` (wide, plain), `bodoni` (fine, for perfume and fashion), `newsreader` (a book) or `geist`. Choose it like the colours, from what the product is.
- **The name is never covered, cropped or soft.** Not by a handle, not by a shadow, not at the last frame of the move. Look at the first and the last frame of every shot with words.
- A long line goes on wide letters and the camera travels along them, with the product waiting at the end like a full stop: `size: 1.4`, and `x` from left to right.
- White or cream on a strong ground, or near black on a light one. Letters in the product's colour fight with it.

## 6. Look, then fix

`screenshot({ target: shot })` gives four moments of one shot; `screenshot()` gives the whole film as one numbered sheet. Look at the first, middle and last frame of **every** shot, not one of each.

`get().problems` lists what was measured to be wrong, such as a product that arrives late or two shots alike. The `problems` beside a picture say what was measured in it, every half beat: letters behind the product or never whole, a product cut off or small, an empty picture, nothing moving. Clear all of those first. Then say what you see before you change anything, and fix the worst first:

- Is anything cut off that shouldn't be: a handle, a letter, the foot?
- Do two frames of one shot look the same? Move the camera more.
- Does the product look inflated, bent or thin? Come back to the front, or lower the photo's `thick`.
- Is the camera inside the crowd? Raise `el` or `far`.
- Is it a small thing in a big empty field? Halve `far`.
- Squint at the sheet: can you point at the great moment? If not, make the shots around it quieter.

## 7. The client looks

Watch the sheet once as the person who pays, and answer in words: What do I remember? In which second does it happen? Could my rival run this with their product? Is this my product, in its true colour, with nothing missing? Would I post it today?

If the honest answer to the last is no, the fault is nearly always the idea or the great moment, not the polish. Take the runner-up from step 2, or give the moment twice the size and half the company. One full rebuild is normal. Then take one shot out: the film is probably better.

When the person asks for one change, change that and nothing else, and say what changed.
