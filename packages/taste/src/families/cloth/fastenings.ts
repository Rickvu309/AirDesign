import {
  bend,
  choice,
  cloth,
  direction,
  edge,
  fit,
  hatch,
  ink,
  length,
  light,
  material,
  pen,
  range,
  repeat,
  screen,
  tension,
} from "./ink.js"

const button = cloth(
  "Sewn button centred on its thread, with a recessed rim",
  [96, 96],
  { holes: choice("four", "two"), finish: choice("shell", "horn", "metal"), tilt: range(0, 0.7, 0) },
  (p) => {
    const four = p.holes === "four"
    const rim = "M-46 0C-46 -60 44 -63 45 -1C46 57 -45 61 -46 0Z"
    const face = "M-35 0C-35 -46 35 -48 35 0C35 45 -35 47 -35 0Z"
    const stitches = four ? "M-11 -11L11 11M-11 11L11 -11" : "M-13 -1L13 1"
    const holes = four
      ? ([
          [-11, -11],
          [11, 11],
          [-11, 11],
          [11, -11],
        ] as const)
      : ([
          [-13, -1],
          [13, 1],
        ] as const)
    const art = [
      ink("Cast shadow", "M-42 -3C-45 65 54 62 47 -1Q45 -22 30 -30Z"),
      edge("Rim", rim, 2.4),
      screen("M-45 3C-39 50 33 58 44 -6Q48 38 9 44Q-36 49 -45 3Z", true),
      edge("Button face", face, 1.15),
      ...(p.finish === "metal"
        ? [screen("M-35 0Q-33 -37 6 -34L-32 13ZM-28 20L24 -25L32 -13L-17 30ZM-6 34L32 -3L17 29Z", true)]
        : p.finish === "horn"
          ? [
              screen(face, true),
              ink("Horn grain", "M-24 20Q-6 28 26 -21Q12 12 -16 30L-29 17ZM-33 10Q-4 2 10 -32Q0 -4 -33 16Z"),
            ]
          : [screen("M-34 3Q-23 32 12 30Q36 24 35 -2Q35 32 4 35Q-29 35 -34 3Z")]),
      ink(
        "Bevel",
        "M-34 8C-47 -31 9 -55 30 -19Q8 -42 -19 -25Q-31 -18 -34 8ZM-44 4Q-39 36 -8 43Q-41 40 -44 4ZM22 30Q40 19 40 -6Q47 16 22 30Z" +
          hatch(2, 42, 8, 6, -7),
      ),
      light("M-33 -8Q-26 -30 3 -30Q-20 -25 -28 -10ZM-27 -6L-21 -14L-23 -7ZM13 30L27 17L23 25ZM28 15L32 8L31 13Z"),
      ink(
        "Needle holes",
        holes.map(([a, b]) => bend("M-6 0C-6 -8 6 -8 6 0C6 8 -6 8 -6 0Z", (x, y) => [a + x, b + y])).join(""),
      ),
      pen("Thread shadow", stitches, 5),
      { name: "Thread", d: stitches, stroke: "paper" as const, width: 2.4 },
      pen("Thread twist", four ? "M-9 -10L-3 -3M3 4L9 10M-10 9L7 -8" : "M-11 -2L4 1M-5 -1L11 2", 0.65),
    ]
    return fit(art, (x, y) => [x, y * (1 - Number(p.tilt))])
  },
)

const teeth = cloth(
  "Zipper teeth running down from the first pair, opening at the top",
  [22, 100],
  { count: range(4, 15, 10), opening: range(0, 0.8, 0), finish: choice("metal", "black") },
  (p) => {
    const n = Math.round(Number(p.count))
    const open = Number(p.opening)
    const row = (d: string) =>
      repeat(n * 2, (i) =>
        bend(d, (x, y) => {
          const t = (i * 0.5 + y / 10) / n
          const gap = Math.max(0, open - t)
          return [(i % 2 ? 1 : -1) * (x + gap * gap * 45), 100 * t]
        }),
      )
    const tooth = row("M10 0L10 7L4 7L2 5L-1 6L-2 3L0 1L4 2Z")
    const base = row("M8 1L11 0L11 9L8 9Z")
    return [
      ink("Zipper tape", base),
      edge("Teeth", tooth, 1.15),
      ...(p.finish === "black" ? [screen(tooth, true)] : []),
      ink("Recess", row("M9 4L9 7L5 7L2 5Z")),
      light(row("M1 2L8 1L6 3Z")),
    ]
  },
)

const buckle = cloth(
  "Belt buckle centred on the pin hinge, pointing right",
  [102, 70],
  { finish: choice("steel", "brass", "black"), width: range(0.65, 1.3, 1), pin: { kind: "flag", default: true } },
  (p) => {
    const frame =
      "M-5 -23Q-5 -33 6 -33L77 -33Q92 -33 92 -17L92 20Q92 32 80 32L7 32Q-5 32 -5 21ZM6 -19L6 19Q6 22 11 22L77 22Q81 22 81 17L81 -18Q81 -23 76 -23L10 -23Q6 -23 6 -19Z"
    const strokes = [
      ink(
        "Back rim",
        "M-6 12L-3 25L5 29L82 29L91 15L92 -15Q100 29 85 35L5 35Q-6 34 -6 12ZM6 -20L78 -23L81 -17L10 -18L10 21L5 22Z",
      ),
      edge("Frame", frame, 2.4),
      ...(p.finish === "steel" ? [] : [screen(frame, p.finish === "black")]),
      ink(
        "Polished edges",
        "M-4 -19Q-3 -30 7 -31L24 -31L5 -28ZM7 -23L20 -32L11 -23ZM15 -23L30 -32L25 -24ZM43 -23L60 -32L53 -25L78 -23ZM82 -26Q94 -20 89 11L87 -16ZM80 -3L91 -10L81 4ZM81 8L91 -1L82 13ZM1 31L18 23L13 31ZM24 31L33 24L58 23L46 31ZM66 30Q92 29 91 14L88 29ZM-4 -9L5 -17L5 -4L-4 5Z" +
          hatch(47, 31, 6, 6, -7),
      ),
      light("M18 -26L48 -31L39 -26ZM44 30L62 23L51 29ZM85 16L90 5L87 16Z"),
    ]
    if (p.pin)
      strokes.push(
        edge("Prong", "M-6 -6Q0 -10 8 -5L76 -3Q96 -10 95 0Q93 5 79 5L8 5Q-4 12 -6 4Z", 2),
        ink("Hinge", "M-5 -3L6 -6L2 6L-4 6ZM9 1L81 3L11 5ZM83 -3Q92 -9 94 1L88 -2Z"),
        light("M-3 -2L4 -4L0 0Z"),
      )
    return fit(strokes, (x, y) => [x * Number(p.width), y])
  },
)

const lace = cloth(
  "Shoelace bow anchored at the knot between the loops",
  [120, 85],
  { length, direction, tension, material },
  (p) => {
    const loops = "M-4 -6C-78 -69 -63 15 -4 2L-3 9C-81 25 -75 -85 2 -9ZM4 -7C67 -56 82 13 5 6L6 0C69 6 60 -40 8 -1Z"
    const ends = "M-3 4C-11 27 -40 8 -44 41L-38 42C-33 16 -4 34 3 6ZM3 4Q17 40 48 31L46 25Q23 32 9 2Z"
    const d = loops + ends
    const art = [
      edge("Laces", d),
      ...(p.material === "cotton" ? [] : [screen(d, p.material !== "silk")]),
      ink(
        "Twists",
        "M-6 1Q-36 8 -46 -9Q-41 7 -6 6ZM-38 -25Q-25 -25 -6 -5L-5 -10Q-23 -29 -38 -25ZM6 0Q35 4 48 -9Q44 4 7 6ZM5 6Q9 27 31 30Q12 24 11 11ZM-7 7L-25 18L-12 17L0 9Z",
      ),
      ...(p.material === "leather"
        ? [light("M-34 -26Q-26 -28 -15 -19L-29 -25ZM15 4L33 0L23 4ZM19 23L34 29L24 27Z")]
        : []),
      edge("Lace tips", "M-44 35L-37 37L-40 49L-46 48ZM41 25L53 22L55 28L43 32Z", 1.4),
      ink("Tips", "M-40 36L-37 37L-40 49L-45 48L-41 47ZM42 30L54 25L55 28L43 32Z"),
      edge("Knot", "M-12 -6Q-9 -15 6 -10Q16 -6 9 7Q6 12 -9 8Q-15 6 -12 -6Z"),
      ink("Underpass", "M-12 -4L-6 2L1 -10Q-4 2 -2 9L-9 8ZM1 9Q8 8 10 -6Q14 9 1 9Z"),
      light("M-9 -5L-3 -10L-6 -4ZM2 -4L7 -8L4 -3Z"),
    ]
    return fit(art, (x, y) => [
      x * (1 + (Number(p.tension) - 0.5) * 0.36) + Number(p.direction) * y * 0.3,
      y > 10 ? 10 + (y - 10) * Number(p.length) : y,
    ])
  },
)
export const fastenings = { button, "zipper-teeth": teeth, buckle, "lace-bow": lace }
