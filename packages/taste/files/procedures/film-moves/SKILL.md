---
name: film-moves
description: "Run when a shot is made of layers instead of a photo: designing it like a slide, and saying how each layer, the camera and the next shot move."
---

# Shots made of layers

Design the shot the way you design a slide, then say how it moves. **What you draw is how the shot looks once everything has arrived.** Interfaces, type, charts and logos are made this way, and every edge stays sharp however close the camera goes.

```js
const shot = insert({ kind: "shot", name: "Ask", beats: 8, ground: "#f5f5f2" })
const card = insert({
  parent: shot,
  kind: "frame",
  name: "Message",
  fill: "#ffffff",
  radius: 24,
  box: { x: 560, y: 420, w: 800, h: 240 },
})
const line = insert({
  parent: card,
  kind: "text",
  text: "Chart which animals sleep the most",
  size: 34,
  color: "#1b1b1b",
  box: { x: 40, y: 40, w: 640, h: 60 },
})
const send = insert({
  parent: card,
  kind: "shape",
  shape: "ellipse",
  name: "Send",
  fill: "#1b1b1b",
  box: { x: 712, y: 152, w: 56, h: 56 },
})
const hand = insert({
  parent: shot,
  kind: "path",
  name: "Pointer",
  d: "M0 0L0 .85L.22 .66L.36 .98L.5 .92L.36 .61L.66 .61Z",
  fill: "#1b1b1b",
  stroke: "#ffffff",
  box: { x: 1500, y: 900, w: 44, h: 50 },
})

const typed = act({ do: "type", target: line, at: 0.5 })
const pressed = act({ do: "press", target: send, pointer: hand, after: typed, plus: -0.6 })
animate({ target: send, after: pressed, for: 0.4, feel: "soft", to: { fill: "#ff9f1c" } })
camera({
  shot,
  moves: [
    { at: 0, see: card, fill: 0.8 },
    { after: typed, plus: -0.6, see: [card, send], fill: 0.6, feel: "guided" },
  ],
})
```

## The shot

- `insert({ kind: "shot", name, beats, ground, idea, sound, join, after })` without a photo makes one. `beats` goes in halves. `update` takes the same fields but `after`; `move` changes the order. There are 120 beats in a minute until `variables({ tempo })` says otherwise. For a ground that drifts, answers presses or changes color, read `film-grounds`.
- Everything a slide takes goes inside: `insert({ parent: shot, kind: "text" | "shape" | "frame" | "picture" | "icon" | "path" | "block", … })`, `draw`, `group`, `replace`. **A screenshot of the app becomes such layers with `split({ target, words })`: read `photo` for it.** Then its real buttons, cards and rows can press, open and move. Name each layer. Text takes `size`, `weight: "Bold"`, `lineHeight`, `letterSpacing`, `align`, `font`; shapes and paths take `stroke` and `strokeWidth`. `above: layer` or `under: layer` says where it lies, in `move` too. A layer's name works wherever its id does, while only one has it.
- `get({ target: shot })` gives every layer with its box, the camera, and `moves`, by layer: `moves[card].moves[0].id`. `get().shots` gives the beat of the film on which each shot starts, `first`. `problems` names moves that wait for something that is gone.

## One move

`animate({ target, …start, …pose })` answers `{ layer, move }`. `animate({ target: thatAnswer, feel: "heavy" })` changes that one move, and `null` takes a field out, and `remove({ target: thatAnswer })` takes it out. `targets` moves several layers alike, such as a window with its selection and the pointer.

**When.** One of `at: beat`, `after`, `with` or `before` a layer or another move, and `plus` beats beside it. Tie what is caused to its cause with `after`: a longer first move then pushes the rest along, and you count nothing. `for` is how long, in beats, 1 when left out.

`before: other` means this one **ends** as that one starts: `animate({ target: hand, before: opens, for: 0.8, to: { on: card } })`.

**From where to where.**

- `from` is an entrance: it shows that from beat 0 and ends in the design.
- `to` leaves the design. `back: true` returns.
- `steps` for three places or more, `at` counted from the move's start: `steps: [{ at: 0.5, y: -30, scale: 1.05 }, { at: 1, y: 0, scale: 1, feel: "bouncy" }]`.
- `show: 4` keeps a layer out of sight until beat 4, `hide: 6` takes it away then, alone or both at once. They take `after` too: `animate({ target: menu, show: true, after: press })`.

**What changes.** Say only what differs from the design:

- `x` `y`, always counted from the design. `place: [960, 540]` sends its middle to a point of the shot instead, with `x` and `y` from there.
- `scale` `scaleX` `scaleY` `rotate` `opacity` `blur` `fill` `ink` `stroke` `lift` (height above the page, in its shadow).
- `w` `h` `radius` change the box itself: corners stay true, what is inside keeps its size. It grows from the middle, or from `pivot`: `[0, 0.5]` keeps the left edge still. `pin: [0, 0]` holds the inside at the top left.
- `typed` 0 to 1, with `caret: true` beside `from`, not in it; `count`, best beside `for`: `count: "1,904"` counts from 0 to the number that the design shows, `count: "9:45"` runs a time down to 0:00, and another number is where it goes; or put it in `from` or `to`. The design decides the form; `text`, other words of which only the changed letters roll; `reveal` 0 to 1 from a `side`; `mask: true` rises out of its own line; `mark` a marker behind the words; `weight`, a number or `"Bold"`; `scroll`.
- `on: layer`: goes to the middle of that layer and keeps its size, with `x` and `y` from there. For a pointer or a dragged thing. `stay: true` beside it holds on when that layer moves later, until the next move that gives a place. `word: "now"` beside it goes to that word of a text.
- `as: layer`: **becomes** that layer's box, corners and colour. `from: { as: button }` opens a card out of its button.

**How it feels.** `soft` for most arrivals, `guided` for the camera, `snappy` for a press, `heavy` for something big, `bouncy` once a film, `whip` for a fast pass, `even` for typing, `cut`. `bend: 0.3` beside the feel turns the straight way into an arc, a minus bends it to the other side: right for a hand, a thrown card, a dragged row.

**Out of its frame.** A frame with `clip` cuts what leaves it. `out: true` beside a move lifts the layer above everything while it travels: a photo out of its album, a row out of its list. With `back: true` it slips in again.

**Many at once.** `by: "letter" | "word" | "line" | "child"` with `every` beats between them, `order` (`first` `last` `middle` `edges` `mixed`) or `near: layer`, a ripple from there. `part: "faster"` moves one piece of a text. `pivot: [0, 0]` turns and grows around a corner.

**A list of rows.** `targets` with `every` come one after another, in the same `order` or `near`: `const come = animate({ targets: rows, at: 1, every: 0.12, from: { y: 40, opacity: 0 } })`. The others are tied to the first, so a new start for `come[0]` takes all along, and `after: come` waits for the last.

**Leave the way it came.** `animate({ targets: rows, leave: 6 })` sends layers back through their own entrance, a little faster. `leave: true` goes beside `after`, `with` or `before`.

## What interfaces do

`act({ do, target, …start })` plays what a person or an app does, with the times real apps have. It makes ordinary moves that you can change. The start is `at`, `after` or `with`, and `plus`. The start is when the hand sets off: it presses one to two beats later. So after typing, `plus: -0.6`.

- `press` takes `pointer`, an arrow. It comes, stops beside the words, dips, and the button gives way. `tap` takes a round finger, which appears in place and is gone again: `show` keeps it away until then. Without `pointer` only the layer gives way.
- `drag` takes `pointer` and `to`, a layer or a point such as `[960, 540]`. `carry` goes along. The way is an arc, sideways first. In one column or line of like layers, the ones it passes make room. Name them in `over` for anything else, `over: []` for none. To go from one frame to another, the layer lies straight in the shot, above both.
- `selects` beside `press` or `drag` is the selection you drew around the layer: it shows when the pointer goes down, and `drag` takes it along.
- `type` types a text you wrote whole, with rests after sentences, and the caret stays a while. `rate` is letters in a beat, 16 when left out. `hint` is the grey text it replaces.
- `answer` brings in an app's words one after another, `every` beats.
- `open` grows a menu `from` its button, `close` takes it away.
- `toggle` sends the last layer in a switch to its other end. `fill` is the switch's new color.
- `add` puts a designed row into its list: the ones under it move down, or name them in `below`, and a `holder` grows with it. Several rows come one by one, each with its own `add`.
- `scroll` brings a frame's content `to` a layer.

**What a person causes starts from your design:** toggle, drag, scroll. **What arrives ends in it:** open, add, type, answer. It answers the move that lands, so the next thing waits with `after`. `remove({ targets: pressed.moves })` takes all of it out. Not so for `add`, which also moves what the list did before it: there, remove every move of its rows and its `holder`, and write them again.

## The camera

`camera({ shot, moves: [{ at, for, feel, see, fill, follow }] })` writes the whole list again. `see` is a layer or a list of layers, `fill` how much of the picture they take. A look starts like a move: `at`, or `after`, `with` or `before` a move, with `plus`. `follow: true` beside `see` keeps up with that layer while it moves. A list without `at: 0` starts on the whole shot, and `see: shot` goes back to it. The camera stays inside the shot, so a layer near an edge lies off the middle: leave room around what you go close to, or give the middle and the width by hand with `x` `y` `w`. Three speeds are enough: `snappy` to an action, `guided` between things, and a long `even` drift of a few percent while something is read.

## From shot to shot

**Something carries on through every join.** `same({ from: button, to: card })` makes a layer of one shot become a layer of the next, box, corners and colour. Or `join` on the shot that comes in: `"match"` pairs layers of the same name, `fade`, `push`, `wipe`, `through`, `grow`, `back`. Without either it cuts.

- `same({ from, to, at, every, for, feel })`. Give lists to carry many: `same({ from: cells, to: tiles, every: 0.08 })` sends them off one after another.
- What is not carried leaves in the first part of the join, and the ground turns into the next one with it. So give both shots one ground, unless the ground is the event.
- **The button becomes the whole screen:** give the next shot the button's color as its ground, put a rect of that color over all of it as its lowest layer, and carry the button into that rect.
- The join starts as the shot before ends. End that shot half a beat after the press: sooner and nobody sees it, later and the answer comes late. A button that is carried itself may go right where the press lands.
- A pointer that goes on into the next shot is carried too, or it jumps.

```js
const one = insert({ kind: "shot", name: "Press", beats: 4, ground: "#ffffff" })
const button = insert({
  parent: one,
  kind: "shape",
  shape: "rect",
  name: "Create",
  radius: 40,
  fill: "#ff5a36",
  box: { x: 800, y: 500, w: 320, h: 80 },
})
animate({ target: button, at: 2, for: 0.25, feel: "snappy", to: { scale: 0.94 }, back: true })
const two = insert({ kind: "shot", name: "Card", beats: 6, ground: "#ffffff" })
const card = insert({
  parent: two,
  kind: "shape",
  shape: "rect",
  name: "Card",
  radius: 32,
  fill: "#ff5a36",
  box: { x: 360, y: 180, w: 1200, h: 720 },
})
const title = insert({
  parent: two,
  kind: "text",
  text: "Your week, planned",
  size: 88,
  color: "#ffffff",
  box: { x: 440, y: 480, w: 1040, h: 120 },
})
const opens = same({ from: button, to: card })
animate({ target: title, after: opens, plus: -0.3, by: "word", every: 0.12, feel: "soft", from: { y: 60, opacity: 0 } })
```

## Look at it as it moves

You can't judge movement from the design. Look at it moving:

- `screenshot({ target: shot })` shows the moments that matter: middles, landings, presses, the join. The beat is written over each. `screenshot()` does it for the whole film.
- `screenshot({ target: shot, beats: [2, 2.2, 2.4, 2.6] })` goes slowly through one second that feels wrong; `beats: { from: 2, to: 3 }` gives twelve. One beat gives one large picture.
- `film` beside the whole sheet says how much of the time nothing, a small part or a large part moves, what each join `carried`, and in `plays` what moves when. In good app films nothing moves for about a quarter of the time, most of it the name at the end, and a large part for more than half.
- `problems` beside a picture name what was measured: a join that carries nothing, words that jump by a few pixels, go before they are read, lie on other words, touch both sides of the picture or are cut by its edge while it rests, a press that changes nothing, an empty picture, a move nobody sees, a picture that flashes more than three times a second, something parked outside whose edge still shows, a still picture whose words are too small for a phone, no words that are ever large, an end that does not rest. Clear them, or know why not.

`shift({ shot, from: 4, by: 1 })` moves everything that starts at beat 4 or later, with all that is tied to it, and makes the shot that much longer. A rest between the `steps` of a move that began before gets longer too. A `by` below zero pulls it all forward and shortens that rest.
