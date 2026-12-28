---
name: film-examples
description: "Run after writing your own ideas for an app's film: three finished films with three skeletons, told and with their scripts."
---

# Three films for apps, with their scripts

Three apps, each filmed from two screenshots with the words of `film-moves` and `split`. **They share a way of working and nothing else**: not the skeleton, not the look, not the ground. Take from them how large things are, how one thing leads to the next, how the name is made, and how a script is laid out. Their ideas are used up.

The script of the first is here, those of the other two in `film-scripts`. Each film is two calls. The first brings the screens in and takes them apart. The second does all the rest, so that you can undo it and send it again. `photos` are the person's screenshots, `get().photos`.

## 1. One ride: Umfell

It drops every "um" from a podcast. **The verb: the word falls out of the sentence.** 9.5 seconds, 16:9, on the app's own yellow page.

- 0 to 7: so close to one spoken line that you read along with the camera. Each filler falls as your eye gets there, and the words close up.
- 7 to 10: the camera pulls back, and the other four fall together. It is the real window, for less than a second. The line of sound loses the same bars, and 38:12 becomes 31:05.
- 10.6 to 19: down to the floor of the page, where one "um" lies apart. "fell" drops beside it: **Umfell**.

```js
const shot = insert({ kind: "shot", name: "Umfell", beats: 19, ground: "#ffd95a" })
const screen = (photo, name, words) =>
  split({
    target: insert({
      parent: shot,
      kind: "shape",
      shape: "rect",
      name,
      fill: { image: photo.image },
      box: { x: 0, y: 0, w: 1920, h: 1080 },
    }),
    words,
  })
const [before, after] = get().photos
screen(before, "raw", ["Umfell", "So", "um", "one oven and,", "Drop 143 fillers", "38:12", "143 fillers found"])
screen(after, "clean", ["Umfell", "Export 31:05", "31:05", "143 fillers dropped, 7 minutes shorter"])
```

```js
const shot = get().shots[0].id
const all = get({ target: shot }).nodes
const [raw, clean] = ["raw", "clean"].map((n) => all.find((l) => l.name === n).id)
const part = (top, name) => all.find((l) => l.name === name && l.parent === top).id
const ink = "#1d1a2b"

// ---- the sentence, set again in the app's own type at its own places, so that it is sharp from this close
const card = part(raw, "Card So")
for (const l of all.filter((l) => l.parent === card)) remove({ target: l.id })
const type = { font: "Newsreader", weight: "Medium", size: 58.67, letterSpacing: -1.47, lineHeight: 1.3 }
const say = (text, x, line) =>
  insert({
    parent: shot,
    kind: "text",
    name: text,
    text,
    ...type,
    color: ink,
    box: { x, y: 219 + line * 106, w: 520, h: 77 },
  })
const chip = (text, x, line, w) => {
  const box = insert({
    parent: shot,
    kind: "frame",
    name: "Filler " + text,
    fill: "#ff6b57",
    radius: 16,
    box: { x, y: 213 + line * 106, w, h: 88 },
  })
  insert({
    parent: box,
    kind: "text",
    name: "Said",
    text,
    ...type,
    color: "#ffffff",
    align: "center",
    box: { x: 0, y: 6, w, h: 77 },
  })
  return box
}
say("So", 144, 0)
const words = [
  // words, their place in the first screen, how far they go to their place in the second, when
  ["the first shop was,", 353, 0, -132, 0, 2.1],
  ["a garage. We had", 921, 0, -270, 0, 4.5],
  ["one oven and,", 1443, 0, -385, 0, 6.5],
  ["no money. And", 426, 1, 966, -106, 8.3],
  ["my mother said,", 935, 1, -792, 0, 8.4],
  ["just open the door,", 143, 2, 384, -106, 8.5],
  ["people will smell it.", 721, 2, 247, -106, 8.6],
].map(([text, x, line, dx, dy, at]) => ({ id: say(text, x, line), dx, dy, at }))
// While the first fillers go, everything after them on the line moves up too
animate({ target: words[0].id, at: 2.1, for: 0.7, feel: "guided", to: { x: -132 } })
animate({
  target: words[1].id,
  at: 2.1,
  for: 3.1,
  steps: [
    { at: 0.7, x: -132, feel: "guided" },
    { at: 2.4, x: -132 },
    { at: 3.1, x: -270, feel: "guided" },
  ],
})
animate({
  target: words[2].id,
  at: 2.1,
  for: 5.1,
  steps: [
    { at: 0.7, x: -132, feel: "guided" },
    { at: 2.4, x: -132 },
    { at: 3.1, x: -270, feel: "guided" },
    { at: 4.4, x: -270 },
    { at: 5.1, x: -385, feel: "guided" },
  ],
})
for (const { id, dx, dy, at } of words.slice(3))
  animate({ target: id, at, for: 1, feel: "guided", to: { x: dx, y: dy } })

// ---- the fillers fall to the floor of the page. A chip further along the line has moved up before it falls
const floor = 694
const fall = (id, [x, y], at, [toX, toY, turn], early = []) =>
  animate({
    target: id,
    at: early.length ? 2.1 : at,
    for: at - (early.length ? 2.1 : at) + 1.5,
    steps: [
      ...early,
      { at: at - (early.length ? 2.1 : at) + 0.25, x: early.at(-1)?.x ?? 0, y: -14, rotate: -4, feel: "snappy" },
      { at: at - (early.length ? 2.1 : at) + 1.25, x: toX - x, y: toY - y, rotate: turn, feel: "heavy" },
    ],
  })
const fillers = [
  ["um", 221, 0, 113, 1.6, [1330, floor, 0]],
  ["like", 782, 0, 119, 4, [560, floor, 0], [{ at: 0.7, x: -132, feel: "guided" }]],
  [
    "uh",
    1326,
    0,
    97,
    6,
    [790, floor - 3, 6],
    [
      { at: 0.7, x: -132, feel: "guided" },
      { at: 2.4, x: -132 },
      { at: 3.1, x: -270, feel: "guided" },
    ],
  ],
  ["you know", 144, 1, 264, 7.6, [330, floor, 0]],
  ["um", 804, 1, 112, 7.8, [672, floor - 2, -4]],
  ["uh", 1318, 1, 99, 7.95, [440, floor - 90, -7]],
  ["like", 585, 2, 119, 8.1, [628, floor - 92, 8]],
]
const fallen = fillers.map(([text, x, line, w, at, to, early]) => {
  const id = chip(text, x, line, w)
  fall(id, [x + w / 2, 257 + line * 106], at, to, early)
  return id
})

// ---- the line of sound loses the same fillers: the coral bars fall, the rest closes up
const bars = (top) =>
  all.filter((l) => l.parent === top && l.kind === "shape" && l.box.h < 130).sort((a, b) => a.box.x - b.box.x)
const said = bars(raw).filter((l) => l.fill?.toLowerCase().startsWith("#ff"))
const kept = bars(raw).filter((l) => !said.includes(l))
const target = bars(clean)
for (const [i, l] of said.entries())
  animate({ target: l.id, at: 7.8 + i * 0.02, for: 0.7, feel: "heavy", to: { y: 160, opacity: 0 } })
kept.forEach((l, i) =>
  animate({ target: l.id, at: 8.5, for: 1.2, feel: "guided", to: { x: (target[i] ?? target.at(-1)).box.x - l.box.x } }),
)
const clock = part(raw, "38:12")
update({ target: clock, text: "38:12", weight: "Bold" })
animate({ target: clock, at: 8.5, for: 1.2, feel: "guided", to: { text: "31:05" } })
const swap = (a, b) => {
  const { x, y } = all.find((l) => l.id === b).box
  move({ target: b, parent: shot, box: { x, y } })
  animate({ target: a, at: 9.6, for: 0.3, feel: "soft", to: { opacity: 0 } })
  animate({ target: b, at: 9.7, for: 0.4, feel: "soft", from: { opacity: 0 } })
}
swap(part(raw, "143 fillers found"), all.find((l) => l.parent === clean && l.name.startsWith("143 fillers dropped")).id)
swap(part(raw, "Button Drop 143 fillers"), part(clean, "Button Export 31:05"))
remove({ target: clean })

// ---- the first "um" lies apart. "fell" falls beside it: the name
const fell = insert({
  parent: shot,
  kind: "text",
  name: "fell",
  text: "fell",
  ...type,
  color: ink,
  box: { x: 1388, y: 656, w: 110, h: 77 },
})
animate({ target: fell, show: 13 })
const lands = animate({ target: fell, at: 13, for: 0.8, feel: "heavy", from: { y: -150, rotate: 14 } })
const um = get({ target: fallen[0] }).nodes.find((l) => l.name === "Said").id
animate({ target: um, after: lands, for: 0.5, feel: "snappy", to: { text: "Um" } })

camera({
  shot,
  moves: [
    { at: 0, x: 410, y: 285, w: 620 },
    { at: 1.7, for: 5, feel: "even", x: 1075, y: 285, w: 620 },
    { at: 7.2, for: 1.6, feel: "guided", x: 960, y: 540, w: 1920 },
    { at: 10.6, for: 1.8, feel: "guided", x: 1384, y: 684, w: 330 },
  ],
})
update({ target: shot, beats: 19 })
screenshot()
```

**Why it works.** The film is the sentence, from the first picture to the last. The camera moves at the pace of reading, so nobody has to look for anything. The sound, the clock and the button change because words fell, not beside it.

## 2. The answer first: Dividl

It splits a receipt among friends. **The verb: the receipt is torn up among four people.** 12.5 seconds, 16:9, in the four colors that the app gives to people.

- 0 to 4: four colors fill the picture. What each one owes, huge. Why so much?
- 4 to 8: the four sheets shrink onto the four faces under a long receipt, and the camera goes close: the gyoza, four faces beside them, and the total. One large part of the real screen.
- 8 to 9.4: down to the four faces, and a finger presses "Split it".
- 9.4 to 15: that press makes the faces sheets again, left and right, and every dish goes to who had it. The gyoza go to all four.
- 15 to 19: the sheets close over the empty receipt. The same four amounts, and now you know why.
- 19 to 25: the cuts between the sheets cut the name too, and it closes: **Dividl**.

**Why it works.** The same picture comes twice and means more the second time. No amount is counted up on the way, because a number that is on no screen would be made up. Every sheet holds the whole name and shows its quarter of it.

## 3. A fixed look: Starwhen

It says which stars you see, and when they are back. **The verb: the sky turns, once.** The camera never moves. 13.5 seconds, 9:16, one night blue from start to end.

- 0 to 4: a sky full of stars, and the question from the first screen, large.
- 4 to 10.5: lines run from star to star. Orion. The real screen.
- 10.5 to 15: the whole sky turns, and Orion goes down behind the hills. "Gone from May." An empty sky.
- 15 to 20.5: it turns on, and Orion comes up on the other side, to the same place. "Back in November."
- 20.5 to 27: the stars of Orion fly together, and each opens into a letter: **Starwhen**.

**Why it works.** What the app knows, that Orion comes back, is something you see happen. The stars that the screen has are used as they are, and more are added only where the screen ends. The large captions are words from the screen.
