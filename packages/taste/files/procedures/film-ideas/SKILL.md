---
name: film-ideas
description: "Run after choosing a film's idea: six worked pictures with their numbers, why each works and when it fails."
---

# Six pictures, taken apart

These come from finished films. **Take them apart, never fill them in.** Each says what makes it work, so that you can build the one your own idea needs. A film that puts a new product into one of these boards fails the client's first question. Colours, words and beats here belong to a pair of stacked cups, a yellow chair and a sliced orange. Yours will differ.

## 1. Asleep, then awake

The line was "Two cups. One morning." Every cup but one is the colour of the night. A breath. Then the same place, and all of them are awake.

```js
const asleep = { az: -8, el: 14, far: 3.6, y: 0.3 }
insert({
  kind: "shot",
  name: "Asleep",
  beats: 4,
  ground: "#2450b0",
  light: { el: 28 },
  sound: "breath",
  actors: [{ photo: cups, clone: { how: "rows", n: 900, gap: 0.5, paint: "#2450b0" } }],
  camera: { from: { az: 8, el: 30, far: 6.6, y: 0.1 }, to: asleep, ease: "glide" },
})
insert({
  kind: "shot",
  name: "Breath",
  beats: 2,
  ground: "#2450b0",
  light: { az: -75, el: 18 },
  sound: "rise",
  actors: [{ photo: cups }],
  camera: { from: { az: -4, el: 5, far: 2.6, y: 0.6 }, to: { az: 0, far: 2.9 } },
})
insert({
  kind: "shot",
  name: "Morning",
  beats: 5,
  ground: "#ff7d55",
  sound: "drop",
  actors: [{ photo: cups, clone: { how: "rows", n: 900, gap: 0.5 }, move: { how: "hop", amount: 0.7, every: 1 } }],
  camera: { from: asleep, to: { az: 10, el: 36, far: 9.5, y: 0 }, ease: "push" },
})
```

- **Why it works.** The colour was held back, and it all comes at once. The view of the first crowd's last frame is the first frame of the second, so the eye sees one thing change: they woke up. In goes the camera, then out.
- **It fails** when the painted crowd isn't exactly the ground's colour, when the gaps show more floor than product, or with thin legs, which vanish in a crowd.
- **Change** what holds them back. Lamps that are off. Shoes that wait for a whistle. Bottles before the lid is off.

## 2. It is a letter

```js
insert({
  kind: "shot",
  name: "Two",
  beats: 3,
  ground: "#2450b0",
  words: { text: "TWO    ", size: 0.92, ink: "#fff4e2" },
  sound: "hit",
  actors: [{ photo: cups, x: 0.98 }],
  camera: { from: { az: -8, el: 4, far: 4.5, y: 0 }, to: { az: 3, far: 4.2, x: 0.04 } },
})
```

- **Why it works.** You read "two", and the cups finish the sentence. Word and product are one height and side by side, so the eye takes them for one word.
- **It fails** when the product only stands in front of the word, when one handle crosses a letter in the last frame, or when the word is a slogan that would fit anyone.
- **Change** the job of the product: a bottle is an I, a ring or a lens an O, a chair an h. It can end the name, count, or be the full stop.

## 3. What many of them do

Cups stack. So let them, as high as the picture and beyond.

```js
insert({
  kind: "shot",
  name: "Towers",
  beats: 3,
  ground: "#ff7d55",
  actors: [{ photo: cups, clone: { how: "stack", n: 120, gap: 0.75 } }],
  camera: { from: { az: -12, el: 2, far: 3.4, mm: 35, y: 0.4 }, to: { az: 8, el: -6, far: 4.6, y: 3 }, ease: "push" },
})
```

- **Why it works.** It is what this thing does at home, two at a time, done four hundred times. The camera rises with the towers and never finds the top.
- **It fails** with things that don't stack. A tower of shoes is a mistake, a street of shoes that march is not.
- **Change** the pattern to the true verb: `line` queues, `rows` waits, `ring` meets, `avalanche` pours, `wall` hangs, `tunnel` surrounds.

## 4. The day passes over it

A chair. The line was "Sit longer". The view never changes, and the sun does.

```js
;[
  ["Early", -72, 16, "#e98a5b"],
  ["Noon", -20, 52, "#f2c14e"],
  ["Late", 40, 26, "#e56b4e"],
  ["Night", 68, 14, "#27407a"],
].forEach(([name, az, el, ground], at) =>
  insert({
    kind: "shot",
    name,
    beats: at === 3 ? 4 : 2,
    ground,
    light: { az, el },
    actors: [{ photo: chair }],
    camera: {
      from: { az: -4 + 2 * at, el: 6, far: 4.4 - 0.25 * at, y: 0.56 },
      to: { az: -2 + 2 * at, far: 4.15 - 0.25 * at },
    },
  }),
)
```

- **Why it works.** The product is the only thing that stays, which is the claim, without a word of it. The camera's creep runs on through the cuts, so four shots are one.
- **It fails** when the light changes little, when the camera starts again in each shot, or with a thing nobody waits for or stays with. This is the one idea that may change the ground more than once.
- **Change** what passes: seasons, visitors, one long party.

## 5. What is inside

```js
insert({
  kind: "shot",
  name: "Open",
  beats: 4,
  ground: "#ff6a2b",
  sound: "slice",
  actors: [{ photo: orange, form: "cuts", move: { how: "open", amount: 1.2, every: 2 } }],
  camera: { from: { az: -10, el: 8, far: 4.2, y: 0.56 }, to: { az: 6, far: 3.4 }, ease: "push" },
})
```

- **Why it works.** The cut is on the beat, and what is inside is better than the outside.
- **It fails** with a hollow or a hard thing: a sliced camera has nothing in it, and a sliced phone is broken. The inside is a guess from the outside, so give the photo's `core` a true colour.

## 6. The line it travels along

A sentence as long as a street, and the product at the end of it.

```js
insert({
  kind: "shot",
  name: "One morning",
  beats: 4,
  ground: "#ff7d55",
  words: { text: "ONE MORNING    ", size: 1.4, ink: "#fff4e2" },
  actors: [{ photo: cups, x: 2.5 }],
  camera: { from: { az: -12, el: 4, far: 4.1, x: -1.6, y: 0 }, to: { az: 4, x: 1.95 }, ease: "glide" },
})
```

- **Why it works.** The camera reads at the speed of a voice, and the product is the full stop.
- **It fails** when the words are longer than 14 letters, or when the camera stops before the product stands whole in the picture.
