import {
  bend,
  choice,
  cloth,
  direction,
  fit,
  hatch,
  ink,
  length,
  light,
  material,
  pen,
  edge,
  range,
  repeat,
  screen,
  seed,
  tension,
} from "./ink.js"

function seam(about: string, lip: string, shadow: string, cut: string, rows: number[]) {
  return cloth(about, [100, 17], { length, direction, material, tension }, (p) => {
    const dark = p.material === "denim" || p.material === "leather"
    const n = Math.round(12 * Number(p.length))
    const stitches = rows.map((y) =>
      repeat(n, (i) => bend("M0 0Q3 -.6 5 0L5.5 .9Q3 .6 0 1Z", (x, v) => [1 + (i * 100) / n + (x * 12) / n, y + v])),
    )
    const strokes = [screen(shadow, dark), ink("Seam", lip), light(cut)]
    for (const d of stitches) strokes.push(dark ? light(d) : ink("Topstitching", d))
    if (p.material === "denim") strokes.push(ink("Worn twill", hatch(15, 2, 7, 4, -7) + hatch(62, 1, 10, 5, -7)))
    if (p.material === "silk") strokes.push(pen("Pucker", "M4 -3Q14 -5 29 -4M54 -4Q70 -6 78 -4", 0.45))
    return fit(strokes, (x, y) => [
      x * Number(p.length),
      y * (1.2 - Number(p.tension) * 0.4) + Number(p.direction) * x * 0.22,
    ])
  })
}

function stitches(about: string, thread: string, shine: string, depth: number) {
  return cloth(
    about,
    [100, depth],
    { count: range(3, 14, 8), direction, seed, tension, thread: choice("dark", "light") },
    (p) => {
      const n = Math.round(Number(p.count))
      const row = (d: string) =>
        repeat(n, (i) =>
          bend(d, (x, y) => {
            const step = i + x / 12
            const slack = 1 - Number(p.tension)
            const phase = Number(p.seed) * 2.4
            const a = ((step + slack * 0.26 * Math.sin(step * 2.8 + phase) * Math.sin((Math.PI * step) / n)) * 100) / n
            const wobble = slack * (Math.sin(step * 2.2 + phase) * 1.6 + Math.sin((x * Math.PI) / 6) * 0.55)
            return [a, y * (0.8 + 0.4 * slack) + Number(p.direction) * a * a * 0.002 + wobble]
          }),
        )
      const d = row(thread)
      return [
        screen(row("M-.6 0Q.3 -2 2 0Q2 2 -.5 2Z"), true),
        ...(p.thread === "light"
          ? [edge("Thread", d, 0.85), ink("Twist", row(shine))]
          : [ink("Thread", d), light(row(shine))]),
      ]
    },
  )
}

export const seams = {
  "seam-plain": seam(
    "Pressed seam running right from the first stitch",
    "M0 0Q19 -3 45 -.5L100 0Q66 2 29 1ZM6 3L24 2L17 3ZM74 3L92 2L81 4Z",
    "M0 0L100 0L95 3L66 6L53 4L22 6Z",
    "M4 -1L38 0L14 1ZM48 2L81 1L64 3Z",
    [3],
  ),
  "seam-felled": seam(
    "Flat-felled jeans seam running right from the first pair of stitches",
    "M0 0Q35 -2 100 0Q63 2 0 0ZM0 12L100 12L89 15L52 13L39 15L12 14ZM7 15L31 16L21 17ZM66 16L94 16L73 17Z",
    "M0 0L100 0L100 14L52 14L34 16L0 13Z",
    "M4 1L54 1L13 2ZM52 11L94 10L91 11Z",
    [2, 9],
  ),
  "seam-piping": seam(
    "Raised piping running right from the end of the cord",
    "M0 0Q40 -4 100 0Q34 -2 0 2ZM0 7Q34 6 100 7L95 11L72 10L63 12L38 10L33 12L17 11ZM1 12L17 13L12 14ZM79 13L99 12L91 14Z",
    "M0 0Q43 -3 100 0L100 10L80 13L61 10L30 14L0 10Z",
    "M0 2Q32 -1 56 2L35 3L39 2L8 4ZM62 2L70 1L96 3L84 4Z",
    [8],
  ),
  "stitch-running": stitches(
    "Spaced stitches running right from the first needle hole",
    "M0 0Q3 -2 8 -.5L9 1Q5 .4 1 1.5Z",
    "M1 0Q3 -1 6 -.4L4 0Z",
    4,
  ),
  "stitch-back": stitches(
    "Backstitch running right in a continuous line from the first hole",
    "M0 0Q5 -2 11 -.7L12 .7Q5 .3 1 1.5Z",
    "M1 0L7 -.7L4 .1Z",
    4,
  ),
  "stitch-cross": stitches(
    "Cross stitches running right from the first upper hole",
    "M0 0Q1 -1.5 3 0L11 9L10 11ZM0 9Q6 2 10 -1L11 .5Q4 7 1 11Z",
    "M1 9L9 1L5 6Z",
    12,
  ),
  "stitch-blanket": stitches(
    "Blanket stitches running right along the edge from the first loop",
    "M0 0L1 -1Q5 1 12 0L12 1Q2 0 2 5L2 12Q0 12 0 10Z",
    "M1 .5L8 1L2 1ZM1 3L2 9L1 7Z",
    14,
  ),
  "stitch-overlock": stitches(
    "Overlock loops running right from the raw edge",
    "M0 0Q-2 -2 4 -1L12 0L11 1L3 1Q4 6 10 11Q10 14 8 12ZM9 11L11 2L12 3L11 11Z",
    "M1 0L7 0L3 .5ZM3 2L8 10L5 7Z",
    15,
  ),
}
