---
name: film-scripts
description: "Run after film-examples to see how its second and third film were built."
---

# The scripts of Dividl and Starwhen

`film-examples` tells both films. Take the way of building from here, never the idea.

## Dividl: sheets that shrink, grow and close

```js
const shot = insert({ kind: "shot", name: "Dividl", beats: 24, ground: "#f6ede3" })
split({
  target: insert({
    parent: shot,
    kind: "shape",
    shape: "rect",
    name: "receipt",
    fill: { image: get().photos[0].image },
    box: { x: 710, y: 0, w: 499, h: 1080 },
  }),
  words: [
    "Tonkotsu ramen",
    "Spicy miso ramen",
    "Veggie ramen",
    "Curry udon",
    "Gyoza x 2",
    "Karaage",
    "Kirin x 2",
    "Tax and tip",
  ],
})
```

```js
const shot = get().shots[0].id
const all = get({ target: shot }).nodes
const find = (name) => all.find((l) => l.name === name || l.text === name || l.text === "**" + name + "**")
// where a layer stands in the shot, not in its parent
const at = (l) => {
  let [x, y] = [l.box.x, l.box.y]
  for (let p = all.find((q) => q.id === l.parent); p; p = all.find((q) => q.id === p.parent))
    [x, y] = [x + p.box.x, y + p.box.y]
  return { x, y }
}
const sans = { font: "Bricolage Grotesque", weight: "Bold", color: "#fffdf8", lineHeight: 1.1 }
const mono = { font: "JetBrains Mono", weight: "Medium", size: 32, color: "#fffdf8", lineHeight: 1.3 }

// three places for each sheet: full, on its face, and at the side while the dishes land
const [W, H, gap, side] = [957, 537, 6, 690]
const faces = [762 + 33.5, 872 + 33, 982 + 32.5, 1091 + 32.5]
const people = [
  ["Mia", "#f2613f", 0, 0, "$28.20", ["Tonkotsu ramen", "Gyoza x 2", "Karaage", "Tax and tip"]],
  ["Jonas", "#2f6f62", 1, 0, "$36.60", ["Spicy miso ramen", "Gyoza x 2", "Karaage", "Kirin x 2", "Tax and tip"]],
  ["Ada", "#e9a820", 0, 1, "$21.60", ["Veggie ramen", "Gyoza x 2", "Tax and tip"]],
  ["Tom", "#3b5fc0", 1, 1, "$30.00", ["Curry udon", "Gyoza x 2", "Kirin x 2", "Tax and tip"]],
]
const dishes = [
  "Tonkotsu ramen",
  "Spicy miso ramen",
  "Veggie ramen",
  "Curry udon",
  "Gyoza x 2",
  "Karaage",
  "Kirin x 2",
  "Tax and tip",
]
const goes = (dish) => 9.8 + dishes.indexOf(dish) * 0.42
const sheets = people.map(([name, fill, col, row, owes, had], i) => {
  const [x, y] = [col * (W + gap), row * (H + gap)]
  const sheet = insert({ parent: shot, kind: "frame", name: "Sheet " + name, fill, box: { x, y, w: W, h: H } })
  const small = { x: faces[i] - (x + W / 2), y: 872.5 - (y + H / 2), w: 66, h: 66, radius: 33 }
  const aside = { x: (col ? 1920 - side / 2 : side / 2) - (x + W / 2), y: 0, w: side, h: H, radius: 0 }
  animate({
    target: sheet,
    at: 4,
    for: 10.9,
    steps: [
      { at: 0 },
      { at: 1.3, ...small, feel: "guided" },
      { at: 4.4 + i * 0.12, ...small },
      { at: 5.4 + i * 0.12, ...aside, feel: "guided" },
      { at: 9.9, ...aside },
      { at: 10.9, x: 0, y: 0, w: W, h: H, radius: 0, feel: "heavy" },
    ],
  })
  // the words lie in the shot, so that a sheet can shrink without squeezing them
  const shiftX = col ? 1920 - side - x : 0
  const words = [
    insert({
      parent: shot,
      kind: "text",
      name: name + " name",
      text: name,
      ...sans,
      size: 72,
      box: { x: x + 56, y: y + 34, w: 500, h: 84 },
    }),
    insert({
      parent: shot,
      kind: "text",
      name: name + " owes",
      text: owes,
      ...sans,
      size: 190,
      letterSpacing: -7,
      box: { x: x + 46, y: y + 330, w: 900, h: 210 },
    }),
  ]
  animate({ target: words[1], at: 0, for: 0.6, plus: i * 0.12, feel: "soft", from: { mask: true } })
  words.forEach((id, k) =>
    animate({
      target: id,
      at: 4,
      for: 11,
      steps: [
        { at: 0.25, opacity: 0, feel: "soft" },
        { at: (k ? 9.1 : 5.2) - 0.02, opacity: 0, x: shiftX },
        { at: k ? 9.4 : 5.6, opacity: 1, x: shiftX, feel: "snappy" },
        { at: 9.9, x: shiftX, opacity: 1 },
        { at: 10.9, x: 0, opacity: 1, feel: "heavy" },
      ],
    }),
  )
  had.forEach((dish, k) => {
    const line = insert({
      parent: shot,
      kind: "text",
      name: name + " " + dish,
      text: dish,
      ...mono,
      box: { x: x + 58, y: y + 122 + k * 40, w: 420, h: 44 },
    })
    const from = at(find(dish))
    animate({ target: line, show: goes(dish) })
    animate({
      target: line,
      at: goes(dish),
      for: 15 - goes(dish),
      pivot: [0, 0],
      steps: [
        { at: 0, x: from.x - (x + 58), y: from.y - (y + 122 + k * 40), scale: 0.6, ink: "#2a211b" },
        { at: 0.8, x: shiftX, y: 0, scale: 1, ink: "#fffdf8", feel: "guided" },
        { at: 13.9 - goes(dish), x: shiftX },
        { at: 14.9 - goes(dish), x: 0, feel: "heavy" },
      ],
    })
    words.push(line)
  })
  return { sheet, words, col, row, x, y }
})

// the receipt gets emptier with every dish that goes
const prices = ["15.50", "16.00", "14.50", "15.00", "14.00", "9.00", "13.00", "19.40"]
dishes.forEach((dish, i) => {
  const line = find(dish)
  const faces = all.filter(
    (l) =>
      l.parent === line.parent &&
      l.kind === "frame" &&
      Math.abs(l.box.y + l.box.h / 2 - line.box.y - line.box.h / 2) < 12,
  )
  animate({ targets: [line.id, find(prices[i]).id, ...faces.map((l) => l.id)], hide: goes(dish) })
})
animate({ target: find("receipt").id, hide: 14.9 })

// each sheet holds the whole name, and shows its quarter of it
sheets.forEach(({ sheet, words, col, row, x, y }) => {
  animate({ targets: words, at: 18, for: 0.5, feel: "snappy", to: { opacity: 0, y: row ? 60 : -60 } })
  const name = insert({
    parent: sheet,
    kind: "text",
    name: "Name",
    text: "Dividl",
    ...sans,
    size: 620,
    letterSpacing: -26,
    align: "center",
    box: { x: 0 - x, y: 200 - y, w: 1920, h: 680 },
  })
  animate({ target: name, show: 18.2 })
  animate({ target: name, at: 18.2, for: 1.5, feel: "heavy", from: { x: row ? 1500 : -1500 } })
})
camera({
  shot,
  moves: [
    { at: 0, x: 960, y: 540, w: 1920 },
    { at: 5.6, for: 1.2, feel: "guided", x: 960, y: 470, w: 1100 },
    { at: 8.2, for: 1.1, feel: "guided", x: 960, y: 540, w: 1920 },
  ],
})
screenshot()
```

## Starwhen: a sky that turns, and letters out of stars

```js
const shot = insert({ kind: "shot", name: "Starwhen", beats: 27, ground: "#141d40" })
const screen = (photo, name, words) =>
  split({
    target: insert({
      parent: shot,
      kind: "shape",
      shape: "rect",
      name,
      fill: { image: photo.image },
      box: { x: 0, y: -360, w: 1080, h: 2337 },
    }),
    words,
  })
const [before, after] = get().photos
screen(before, "point", ["Starwhen", "What's that", "up there?"])
screen(after, "name", [
  "Starwhen",
  "Betelgeuse",
  "Orion",
  "Up until 4:10 tonight. Gone from May,",
  "back in the evening sky in November.",
  "Tell me when it's back",
])
```

```js
const shot = get().shots[0].id
const all = get({ target: shot }).nodes
const [point, name] = ["point", "name"].map((n) => all.find((l) => l.name === n).id)
const inName = (start) => all.find((l) => l.parent === name && l.name.startsWith(start))
const [cream, gold] = ["#f4efe2", "#ffcf6b"]
const type = { font: "Figtree", weight: "Bold", color: cream }

// Orion on the screen: where each star stands, and how wide it is
const u = 1080 / 390
const stars = [
  [128, 206, 4],
  [252, 232, 3.4],
  [166, 322, 3],
  [190, 330, 3.2],
  [214, 338, 3],
  [140, 452, 3.4],
  [262, 436, 4.6],
].map(([x, y, r]) => [x * u, y * u - 360, r * u * 2])

// the sky is one round sheet that turns around a point behind the hills
const [X, Y, R] = [540, 1500, 2200]
const sky = insert({
  parent: shot,
  under: point,
  kind: "frame",
  name: "Sky",
  box: { x: X - R, y: Y - R, w: 2 * R, h: 2 * R },
})
const inSky = (x, y) => ({ x: x - X + R, y: y - Y + R })
const small = all.filter(
  (l) =>
    l.parent === point &&
    l.box.w < 30 &&
    !stars.some(([x, y]) => Math.hypot(l.box.x + l.box.w / 2 - x, l.box.y + l.box.h / 2 - 360 - y) < 8),
)
for (let i = 0; i < small.length; i += 40) {
  const some = small.slice(i, i + 40)
  const least = (side) => Math.min(...some.map((l) => l.box[side]))
  move({ targets: some.map((l) => l.id), parent: sky, box: inSky(least("x"), least("y") - 360) })
}
// more stars where the screen has none, for when that part comes round
let seed = 7
const any = () => (seed = (seed * 16807) % 2147483647) / 2147483647
for (let n = 0; n < 330; n += 1) {
  const [far, turn, w] = [Math.sqrt(any()) * 2050, any() * 2 * Math.PI, 5 + any() * any() * 11]
  const [x, y] = [X + far * Math.cos(turn), Y + far * Math.sin(turn)]
  if (x > -20 && x < 1100 && y > -380 && y < 1420) continue
  insert({
    parent: sky,
    kind: "shape",
    shape: "ellipse",
    name: "Star",
    fill: cream,
    opacity: 0.35 + any() * 0.65,
    box: { ...inSky(x, y), w, h: w },
  })
}

// the lines draw themselves, and each star swells as they reach it
;[
  [0, 1],
  [0, 2],
  [1, 4],
  [2, 3],
  [3, 4],
  [2, 5],
  [4, 6],
  [5, 6],
].forEach(([a, b], i) => {
  const [[ax, ay], [bx, by]] = [stars[a], stars[b]]
  const long = Math.hypot(bx - ax, by - ay)
  const id = insert({
    parent: sky,
    kind: "shape",
    shape: "rect",
    name: "Line " + (i + 1),
    fill: gold,
    rotation: (Math.atan2(by - ay, bx - ax) * 180) / Math.PI,
    box: { ...inSky((ax + bx) / 2 - long / 2, (ay + by) / 2 - 2.5), w: long, h: 5 },
  })
  animate({ target: id, show: 4 + i * 0.28 })
  animate({ target: id, at: 4 + i * 0.28, for: 0.5, feel: "soft", pivot: [0, 0.5], from: { scaleX: 0 } })
  animate({ target: id, at: 20.6, for: 0.5, feel: "soft", to: { opacity: 0 } })
})
const orion = stars.map(([x, y, w], i) => {
  const id = insert({
    parent: sky,
    kind: "shape",
    shape: "ellipse",
    name: "Orion " + (i + 1),
    fill: i ? "#fffaf0" : "#ff9d6b",
    box: { ...inSky(x - w / 2, y - w / 2), w, h: w },
  })
  animate({ target: id, at: 3.8 + i * 0.3, for: 0.6, feel: "snappy", to: { scale: 1.9 }, back: true })
  return id
})

animate({
  target: sky,
  at: 10.5,
  for: 9,
  steps: [
    { at: 0, rotate: 0 },
    { at: 2.6, rotate: 118, feel: "guided" },
    { at: 4.6, rotate: 132, feel: "even" },
    { at: 8, rotate: 360, feel: "guided" },
  ],
})

insert({
  parent: shot,
  kind: "path",
  name: "Hills",
  fill: "#0a1024",
  d: "M0 0.2C0.179 0 0.333 0.08 0.487 0.17S0.821 -0.05 1 0.06V1H0Z",
  box: { x: 0, y: 660 * u - 360, w: 1080, h: 200 * u },
})
const says = (text, size, color) =>
  insert({
    parent: shot,
    kind: "text",
    name: text,
    text,
    ...type,
    size,
    color,
    lineHeight: 1.08,
    letterSpacing: size * -0.04,
    box: { x: 62, y: text.includes("\n") ? 1440 : 1405, w: 1000, h: size * 1.1 * text.split("\n").length },
  })
animate({
  target: says("What's that\nup there?", 150, cream),
  at: 4,
  for: 0.5,
  feel: "snappy",
  to: { opacity: 0, y: 40 },
})
for (const [layer, at] of [
  [inName("Up until"), 7],
  [inName("Tell me"), 7.3],
  [inName("Betelgeuse"), 6.9],
]) {
  move({ target: layer.id, parent: shot, box: { x: layer.box.x, y: layer.box.y - 360 } })
  animate({ target: layer.id, at, for: 0.6, feel: "soft", from: { y: 50, opacity: 0 } })
  animate({ target: layer.id, at: 10.4, for: 0.4, feel: "soft", to: { opacity: 0 } })
}
for (const [text, size, color, comes, goes] of [
  ["Orion", 188, gold, 6.6, 10.4],
  ["Gone\nfrom May.", 170, cream, 12.2, 15.2],
  ["Back in\nNovember.", 170, gold, 16.8, 20.4],
]) {
  const words = says(text, size, color)
  animate({ target: words, at: comes, for: 0.7, feel: "soft", by: "line", every: 0.15, from: { mask: true } })
  animate({ target: words, at: goes, for: 0.4, feel: "soft", to: { opacity: 0 } })
}
remove({ targets: [point, name] })

// a star for each letter: the seven of Orion and the brightest one near it
const size = 206
const wide = [60.7, 40.2, 53.3, 37.9, 83.5, 57, 55.4, 56.8].map((w) => (w - 3.4) * (size / 100))
const from = [...stars, [998, -186, 13]]
let x = 540 - wide.reduce((s, w) => s + w, 0) / 2
;[..."Starwhen"].forEach((letter, i) => {
  const [sx, sy, w] = [...from].sort((a, b) => a[0] - b[0])[i]
  const box = { x: x - 20, y: 720, w: wide[i] + 47, h: size * 1.2 }
  const id = insert({
    parent: shot,
    kind: "text",
    name: "Letter " + letter,
    text: letter,
    ...type,
    size,
    align: "center",
    lineHeight: 1.2,
    box,
  })
  animate({ target: id, show: 21 + i * 0.1 })
  animate({
    target: id,
    at: 21 + i * 0.1,
    for: 1.5,
    feel: "heavy",
    from: { x: sx - box.x - box.w / 2, y: sy - box.y - box.h / 2, scale: 0.08 },
  })
  x += wide[i]
})
orion.forEach((id) => animate({ target: id, hide: 21.4 }))
screenshot()
```
