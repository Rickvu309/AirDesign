import { faceArt } from "../manga/index.js"
import { choice, part, pen, range, resize, toggle, wash } from "./pen.js"

const { warp } = faceArt
const seed = range(0, 999, 7)
const depth = range(0.45, 1.45, 1)
const weight = range(0.65, 1.4, 1)
const shadow = toggle()
const lashes = range(0, 9, 4)
type PenMark = (index: number, t: number) => string
const spread = (count: number, draw: PenMark) =>
  Array.from({ length: Math.round(count) }, (_, i) => draw(i, (i + 0.5) / Math.round(count)))
const scatter = (count: number, draw: PenMark) => spread(count, draw).join("")
function clusters(name: string, count: number, draw: PenMark) {
  const strokes = spread(count, draw)
  const group = 16
  return Array.from({ length: Math.ceil(strokes.length / group) }, (_, i) =>
    wash(name, strokes.slice(i * group, (i + 1) * group).join("")),
  )
}
const variation = (salt: number) => (index: number) => {
  const n = Math.sin(index * 77.71 + salt * 41.47) * 31415.1
  return n - Math.floor(n)
}
const fleck = "M-1 .15Q-1 -.79 -.03 -1Q.78 -.96 1 -.23Q.9 .9 .08 1Q-.91 1.05 -1 .15Z"
const tapered = "M0 0Q-.5 -5 2 -10Q1 -3 0 0Z"
export const skin = {
  "under-eye": part(
    "A tired lower lid with a crescent of screen tone and pen ticks",
    [100, 42],
    { depth, shadow, lines: lashes },
    (v) => {
      const h = Number(v.depth)
      const shade = "M-48 -11Q-16 9 42 -9Q18 20 -22 11L-17 9Q-37 7 -48 -11Z"
      const ticks = scatter(Number(v.lines), (_, t) =>
        warp(tapered, (x, y) => [x - 43 + t * 42 - y * 0.4, y * (1 - t * 0.4) + 12 + 5 * t]),
      )
      return resize(
        [
          ...(v.shadow ? [wash("Tired shadow", shade, "tone")] : []),
          wash("Eye bag", "M-48 -15Q-19 4 34 -8Q-15 9 -48 -15ZM-29 7Q-12 15 21 10Q-6 19 -29 7Z" + ticks),
          pen("Outer crease", "M-49 -6Q-46 1 -41 3M31 -1L44 -7", 1.35),
        ],
        1,
        0,
        0,
        1,
        h,
      )
    },
  ),
  "brow-furrow": part(
    "Pinched brow lines with a dark crease at the bridge",
    [100, 66],
    { depth, weight, shadow },
    (v) => {
      const core = "M-9 -24Q-14 4 -38 8Q-14 11 -9 -24ZM11 -28Q14 -3 43 6Q12 5 11 -28ZM0 -10L-4 19L3 6Z"
      return resize(
        [
          ...(v.shadow ? [wash("Bridge", "M-14 -5L-7 -13L-5 26L3 3L13 -5L2 29L-7 24Z", "tone")] : []),
          wash("Furrows", core),
          pen("Tension", "M-23 -13Q-27 -1 -40 0M20 -16Q24 -7 33 -6M-5 12L-9 21", Number(v.weight) * 1.6),
        ],
        1,
        0,
        0,
        1,
        Number(v.depth),
      )
    },
  ),
  freckles: part(
    "Freckles scattered across a cheek in an uneven arc",
    [100, 44],
    { count: range(4, 32, 15), weight, seed },
    (v) => {
      const pick = variation(Number(v.seed))
      return clusters("Freckles", Number(v.count), (i, t) => {
        const r = (0.85 + pick(i + 31) * 1.6) * Number(v.weight)
        const x = (t - 0.5) * 93,
          y = (pick(i) - 0.5) * 28 + 7 * Math.cos((t - 0.5) * Math.PI) - 2
        return warp(fleck, (u, w) => [x + u * r, y + w * r * (0.6 + pick(i + 11) * 0.48)])
      })
    },
  ),
  "facial-scar": part(
    "A healed cut with tapered ends and optional cross stitches",
    [100, 44],
    { stitches: range(0, 8, 4), shadow, depth },
    (v) => {
      const seam = "M-49 1Q-28 -2 -18 0L-11 -3Q2 -7 21 -3L48 -9L22 -1Q3 -5 -11 0L-16 3Q-30 0 -49 1Z"
      const thread = scatter(Number(v.stitches), (i, t) =>
        warp("M-4 10Q-2 -1 1 -11Q1 -2 -2 10L-6 12ZM2 -12L5 -10L1 -9Z", (x, y) => [
          x + (t - 0.5) * 83 + y * (i % 2 ? 0.1 : -0.2),
          y * (0.72 + 0.34 * Math.sin(i + 1)) - (t - 0.4) * 8,
        ]),
      )
      return resize(
        [
          ...(v.shadow ? [wash("Scar tissue", "M-43 5L-14 0L1 3L38 -5Q24 5 7 6L-4 10L-2 6Z", "tone")] : []),
          wash("Seam", seam + thread),
          pen("Scar edge", "M-39 4L-29 4M-11 4L-5 3M17 1L26 0", 1.2),
        ],
        1,
        0,
        0,
        1,
        Number(v.depth),
      )
    },
  ),
  "cheek-shadow": part(
    "A soft cheekbone shadow with a feathered edge of slanting hatches",
    [100, 72],
    { depth, paint: choice(["tone", "shade", "ink"]), lines: range(4, 24, 16) },
    (v) => {
      const d = "M-48 -14Q-14 5 39 -28Q11 -3 -20 11L-16 7Q-42 9 -48 -14Z"
      const hatch = (shift: number) =>
        scatter(Number(v.lines), (i, t) => {
          const x = -47 + t * 86,
            y = -5 + 21 * t - 36 * t * t
          const height = (9 + 14 * Math.sin(Math.PI * t)) * (1 + 0.2 * Math.cos(i * 3))
          return warp("M0 0Q.25 .45 -1 1Q-.85 .36 0 0Z", (u, z) => [
            x + shift + u * 1.95 - z * height * 0.45,
            y + height * z + shift,
          ])
        })
      return resize(
        [
          wash("Cheekbone", d, v.paint as "tone" | "shade" | "ink"),
          wash("Hatching", hatch(0)),
          wash("Feather", hatch(2), "tone"),
        ],
        1,
        0,
        0,
        1,
        Number(v.depth),
      )
    },
  ),
  nosebleed: part(
    "A dark nosebleed trailing into a drop with a sliver of light",
    [38, 100],
    { length: range(0.5, 1.25, 1), drip: toggle(), weight },
    (v) => {
      const blood =
        "M-17 -42Q-6 -53 12 -47C5 -41 -4 -41 1 -22C6 -3 -5 -7 -1 6Q7 21 0 30C2 10 -8 9 -6 -6Q-2 -15 -7 -30Q-9 -43 -17 -42Z"
      return resize(
        [
          wash("Trickle", blood + (v.drip ? "M-1 30Q12 45 2 49Q-12 50 -1 30Z" : "")),
          wash(
            "Wet glint",
            "M-7 -44Q-3 -47 6 -46L-5 -43ZM-4 -24L-1 -15L-4 -19Z" + (v.drip ? "M-2 37Q-4 46 1 46Q-7 48 -2 37Z" : ""),
            "paper",
          ),
        ],
        1,
        0,
        0,
        Number(v.weight),
        Number(v.length),
      )
    },
  ),
  "cheek-bandage": part(
    "A dressing with rounded tape, gauze and small perforations",
    [100, 45],
    { pad: toggle(), holes: range(0, 4, 3), shadow },
    (v) => {
      const tape = "M-49 -6Q-49 -18 -37 -18L35 -18Q48 -18 48 -6L48 7Q48 18 36 18L-37 18Q-49 18 -49 6Z"
      const dots = [-1, 1]
        .flatMap((s) =>
          [-6, 6].map((y) =>
            scatter(Number(v.holes), (_, t) => warp(fleck, (x, z) => [s * (23 + t * 20) + x * 1.6, y + z * 1.65])),
          ),
        )
        .join("")
      return [
        pen("Tape", tape, 2.1, "paper"),
        ...(v.shadow ? [wash("Turned edge", "M-46 9L32 12Q45 13 46 4Q47 15 37 16L-39 16Z", "tone")] : []),
        ...(v.pad
          ? [
              pen("Gauze", "M-15 -14L15 -14L15 14L-15 14Z", 1.2, "tone"),
              pen("Weave", "M-12 -5L-4 -12M-12 1L1 -12M2 12L12 2M8 12L12 8", 1),
            ]
          : []),
        ...(dots ? [wash("Perforations", dots)] : []),
      ]
    },
  ),
  stubble: part(
    "Short bristles that follow the curve of a chin",
    [100, 45],
    { count: range(10, 70, 38), seed, weight },
    (v) => {
      const pick = variation(Number(v.seed))
      return clusters("Bristles", Number(v.count), (i, t) => {
        const a = t * 2 - 1
        const y = 12 - 19 * a * a + (pick(i) - 0.5) * 15
        return warp(tapered, (u, w) => [
          a * 45 + u * Number(v.weight) * 2 + w * (0.36 * a + 0.16),
          y + w * (0.52 + 0.66 * pick(i + 91)),
        ])
      })
    },
  ),
}
