import type { Paint } from "../shapes/index.js"
import { choice, creature, flag, moved, place, range, taper, type Pen } from "./ink.js"

const feather = (length: number, width: number) =>
  `M0 ${-width * 0.3}C${length * 0.4} ${-width} ${length * 0.9} ${-width * 0.8} ${length} 0C${length * 0.9} ${width * 0.6} ${length * 0.4} ${width} 0 ${width * 0.3}Z`

function wing(
  pen: Pen,
  x: number,
  y: number,
  angle: number,
  length: number,
  count: number,
  spread: number,
  paint: Paint,
  name = "Wing",
) {
  const seam = paint === "ink" ? "paper" : "ink"
  for (let i = count - 1; i >= 0; i--) {
    const a = angle + (i - (count - 1) / 2) * spread
    const l = length * (1 - Math.abs(i - (count - 1) * 0.3) / (count * 1.6))
    const move = place(x, y, 1, a)
    pen.body(name, moved(feather(l, length * 0.16), move), paint, 1)
    pen.line(name + " shaft", moved(`M${l * 0.12} 0L${l * 0.8} ${length * 0.02}`, move), 0.45, seam)
  }
}

const perch = (pen: Pen, y: number, w: number) => {
  pen.body("Branch", `M${-w} ${y}Q0 ${y - 4} ${w} ${y + 2}L${w} ${y + 8}Q0 ${y + 3} ${-w} ${y + 7}Z`, "tone", 1.4)
  pen.line("Bark", `M${-w + 8} ${y + 3}l10 0.6M${-w * 0.2} ${y + 2.6}l14 0M${w * 0.4} ${y + 4}l9 0.8`, 0.6)
}

const eye = (pen: Pen, x: number, y: number, r: number, ring: Paint, angry = false) => {
  pen.fill("Eye", `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}Z`, ring)
  pen.fill(
    "Pupil",
    `M${x - r * 0.6} ${y}A${r * 0.6} ${r * 0.6} 0 1 0 ${x + r * 0.6} ${y}A${r * 0.6} ${r * 0.6} 0 1 0 ${x - r * 0.6} ${y}Z`,
    ring === "ink" ? "paper" : "ink",
  )
  pen.fill("Glint", `M${x} ${y - r * 0.5}l${r * 0.4} 0l0 ${r * 0.4}l${-r * 0.4} 0Z`, ring === "ink" ? "ink" : "paper")
  if (angry)
    pen.fill(
      "Brow",
      taper(
        [
          [x - r * 2, y - r * 2],
          [x, y - r * 1.2],
          [x + r * 1.6, y - r * 0.4],
        ],
        r * 0.9,
      ),
    )
}

const pose = choice("perch", "call", "flight")

export const birds = {
  crow: creature(
    "A glossy black crow perched, calling or in flight, feathers cut with light",
    [164, 114],
    { pose, branch: flag(true), glare: flag(false), gloss: range(0, 1, 1) },
    (pen, v) => {
      const gloss = Number(v.gloss)
      if (v.pose === "flight") {
        wing(pen, 0, -4, -128, 54, 7, 9, "shade", "Far wing")
        wing(pen, -20, 10, 172, 36, 5, 5, "ink", "Tail")
        pen.body(
          "Body",
          "M-26 4C-12 -8 16 -10 30 -6C38 -10 46 -8 50 -2L60 2L48 4C42 10 30 12 18 12C0 14 -18 14 -26 4Z",
          "ink",
          1.4,
        )
        pen.fill(
          "Gloss",
          taper(
            [
              [-14, 2],
              [4, -4],
              [24, -4],
            ],
            1.4 * gloss + 0.3,
          ),
          "paper",
        )
        wing(pen, 4, -2, -64, 58, 7, 9, "ink", "Near wing")
        eye(pen, 42, -3, 2, "paper", Boolean(v.glare))
        return
      }
      const call = v.pose === "call"
      const tilt = call ? place(0, 0, 1, -10) : place(0, 0, 1, 0)
      if (v.branch) perch(pen, 30, 60)
      const [tx, ty] = tilt(-14, 16)
      wing(pen, tx, ty, call ? 128 : 138, 40, 5, 4, "ink", "Tail")
      pen.body(
        "Body",
        moved(
          "M28 -34C38 -36 44 -32 46 -26L46 -18C44 -12 38 -8 34 -4C30 6 18 16 4 20C-6 22 -16 20 -20 14C-24 6 -18 -6 -8 -14C2 -22 16 -30 28 -34Z",
          tilt,
        ),
        "ink",
        1.4,
      )
      pen.fill(
        "Hackles",
        moved(
          taper(
            [
              [36, -14],
              [34, -9],
              [30, -5],
            ],
            1,
          ) +
            taper(
              [
                [40, -16],
                [37, -11],
                [33, -8],
              ],
              0.8,
            ),
          tilt,
        ),
        "paper",
      )
      pen.body(
        "Wing",
        moved("M26 -18C12 -14 -4 -4 -14 8C-20 16 -26 24 -38 34C-22 30 -6 22 6 12C14 6 24 -4 26 -18Z", tilt),
        "ink",
        0.8,
      )
      pen.fill(
        "Feather light",
        moved(
          taper(
            [
              [20, -14],
              [6, -6],
              [-8, 6],
            ],
            1.4 * gloss + 0.3,
          ) +
            taper(
              [
                [14, -4],
                [0, 6],
                [-16, 18],
              ],
              1.1 * gloss + 0.3,
            ) +
            taper(
              [
                [6, 6],
                [-8, 16],
                [-26, 28],
              ],
              0.9 * gloss + 0.3,
            ),
          tilt,
        ),
        "paper",
      )
      if (call) {
        pen.fill("Upper beak", moved("M42 -31Q54 -36 63 -33L45 -24Z", tilt))
        pen.fill("Lower beak", moved("M45 -21L62 -16L44 -17Z", tilt))
        pen.fill(
          "Call lines",
          taper(
            [
              [66, -44],
              [72, -48],
              [78, -52],
            ],
            1.6,
          ) +
            taper(
              [
                [68, -34],
                [75, -34],
                [82, -34],
              ],
              1.6,
            ) +
            taper(
              [
                [66, -24],
                [72, -20],
                [78, -16],
              ],
              1.6,
            ),
        )
      } else {
        pen.fill("Beak", moved("M42 -31Q54 -31 62 -23Q52 -21 43 -18Z", tilt))
        pen.line("Beak seam", moved("M45 -23.6L58 -23", tilt), 0.5, "paper")
      }
      pen.line("Nostril bristles", moved("M42 -30L47 -29M42 -28L47 -27.6", tilt), 0.4, "paper")
      eye(pen, 36.4, -27, 2.4, "paper", Boolean(v.glare))
      pen.line("Legs", "M2 18L0 31M8 17L9 31", 1.6)
      pen.line("Talons", "M-5 32Q-1 28 3 32M5 32Q9 28 13 32", 1.1)
    },
  ),
  sparrow: creature(
    "A plump sparrow with streaked brown wings, perched, hopping or flying",
    [100, 78],
    {
      pose: choice("perch", "hop", "flight"),
      puff: range(0.8, 1, 1.25),
      branch: flag(true),
      mood: choice("calm", "chirp"),
    },
    (pen, v) => {
      const k = Number(v.puff)
      const body = place(0, v.pose === "hop" ? -4 : 0, 1, 0, k)
      if (v.branch && v.pose !== "flight") perch(pen, 22, 44)
      if (v.pose === "flight") wing(pen, 0, -6, -120, 34, 6, 10, "shade", "Far wing")
      const [tx, ty] = body(-16, 6)
      wing(pen, tx, ty, 186, 26, 4, 4, "shade", "Tail")
      pen.body(
        "Body",
        moved(
          "M14 -20C24 -20 30 -14 30 -8L36 -6L30 -3C30 8 22 18 4 18C-10 18 -20 12 -22 4C-22 -6 -10 -12 0 -14C4 -18 8 -20 14 -20Z",
          body,
        ),
        "paper",
        1.4,
      )
      pen.fill("Cap", moved("M6 -18C12 -22 24 -21 29 -12C22 -14 16 -12 10 -8Q6 -12 6 -18Z", body), "shade")
      pen.fill("Bib", moved("M24 -6Q28 0 24 6Q20 2 20 -4Z", body))
      pen.fill("Cheek", moved("M14 -10Q20 -10 20 -4Q16 -2 14 -6Z", body), "tone")
      pen.fill("Breast", moved("M-18 6C-12 14 0 17 10 15C4 12 -8 10 -18 6Z", body), "tone")
      if (v.pose !== "flight") {
        pen.body(
          "Wing",
          moved("M8 -8C0 -10 -14 -6 -20 2C-24 8 -30 10 -36 10C-26 14 -10 12 0 6C6 2 8 -2 8 -8Z", body),
          "tone",
          1,
        )
        pen.line("Wing streaks", moved("M4 -6L-6 2M-2 -6L-12 4M-8 -4L-18 6M-14 -1L-26 9", body), 0.7)
        pen.fill("Wing bar", moved("M2 -2Q-8 4 -20 6Q-10 2 2 -2Z", body), "paper")
      } else wing(pen, 2, -6, -60, 36, 6, 10, "tone", "Near wing")
      pen.fill(
        "Beak",
        moved(
          v.mood === "chirp" ? "M30 -12L38 -12L31 -9ZM30 -8L37 -5L30 -6Z" : "M29 -12Q35 -10 37 -8Q33 -7 29 -6Z",
          body,
        ),
      )
      eye(pen, 22, -12, 1.8, "ink")
      if (v.mood === "chirp")
        pen.fill(
          "Chirp",
          taper(
            [
              [40, -18],
              [44, -21],
              [48, -24],
            ],
            1.2,
          ) +
            taper(
              [
                [41, -8],
                [46, -8],
                [50, -8],
              ],
              1.2,
            ),
        )
      if (v.pose !== "flight") {
        const lift = v.pose === "hop" ? -6 : 0
        pen.line("Legs", `M2 ${16 + lift}L0 ${22 + lift}M8 ${16 + lift}L9 ${22 + lift}`, 1.2)
        pen.line(
          "Toes",
          `M-4 ${23 + lift}Q0 ${20 + lift} 4 ${23 + lift}M5 ${23 + lift}Q9 ${20 + lift} 13 ${23 + lift}`,
          0.9,
        )
      }
    },
  ),
  pigeon: creature(
    "A city pigeon with a sheen on its neck, standing, pecking or taking off",
    [120, 88],
    { pose: choice("stand", "peck", "flight"), bars: flag(true), sheen: range(0, 1, 1) },
    (pen, v) => {
      const peck = v.pose === "peck"
      if (v.pose === "flight") {
        wing(pen, -4, -8, -140, 46, 7, 9, "shade", "Far wing")
        wing(pen, -2, -6, -40, 48, 7, 9, "tone", "Near wing")
      }
      const turn = place(0, 12, 1, peck ? 34 : 0)
      const m = (d: string) =>
        moved(
          moved(d, (x, y) => [x, y - 12]),
          turn,
        )
      const [tx, ty] = turn(-20, -2)
      wing(pen, tx, ty, 172 + (peck ? 34 : 0), 34, 5, 4, "shade", "Tail")
      pen.body(
        "Body",
        m(
          "M-24 4C-20 -8 -6 -14 8 -14C14 -14 18 -18 20 -24C26 -32 36 -32 40 -26L40 -20C38 -14 34 -10 30 -4C26 8 12 18 -4 18C-16 18 -26 14 -24 4Z",
        ),
        "tone",
        1.4,
      )
      pen.fill("Neck", m("M16 -20C20 -26 32 -24 34 -16C32 -8 28 -4 22 0C16 -4 14 -12 16 -20Z"), "shade")
      pen.fill(
        "Sheen",
        m(
          taper(
            [
              [18, -18],
              [24, -14],
              [28, -8],
            ],
            2.4 * Number(v.sheen) + 0.3,
          ) +
            taper(
              [
                [22, -24],
                [28, -20],
                [31, -14],
              ],
              1.4 * Number(v.sheen) + 0.3,
            ),
        ),
        "paper",
      )
      if (v.pose !== "flight") {
        pen.body(
          "Wing",
          m("M14 -8C2 -10 -14 -6 -24 4C-30 10 -38 12 -44 12C-32 16 -12 14 2 8C10 4 14 -2 14 -8Z"),
          "paper",
          1,
        )
        if (v.bars) pen.fill("Wing bars", m("M4 -4Q-8 2 -22 6Q-8 0 4 -4ZM-2 2Q-14 8 -30 10Q-14 4 -2 2Z"))
      }
      pen.fill("Beak", m("M39.6 -27L48 -24L39.6 -21Z"))
      pen.fill("Cere", m("M38 -27Q41 -28 41 -25Z"), "paper")
      const [ex, ey] = turn(34, -38)
      eye(pen, ex, ey, 2.2, "paper")
      pen.line("Legs", "M0 16L-2 26M8 16L9 26", 1.6)
      pen.line("Toes", "M-8 27Q-2 24 3 27M3 27Q9 24 15 27", 1.1)
    },
  ),
}
