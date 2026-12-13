import { hatching } from "./hatching.js"
import { brushwork } from "./brushwork.js"
import { dab, flick, range, rows, technique } from "./strokes.js"
import type { ShapeDef } from "../shapes/index.js"

const count = range(4, 21, 10),
  weight = range(1, 6, 3),
  bend = range(-24, 24, -12)

export const shapes: Readonly<Record<string, ShapeDef>> = {
  ...hatching,
  ...brushwork,
  "white-out": technique(
    "White-out",
    "Opaque paper dragged across a black patch with stray bristles",
    64,
    { count, width: range(10, 38, 25), bend },
    ({ count, width, bend }, r) => [
      flick(-41, 4, 44, -4, width, bend, width * 0.84),
      ...rows(count, (t) => {
        const y = (t - 0.5) * width
        return flick(-48 + r() * 9, y + 4, 47 - r() * 16, y - 3, 0.65 + 3 * r(), bend + r() * 5 - 2)
      }),
    ],
    "paper",
  ),
  "scratch-highlight": technique(
    "Scratch highlight",
    "Sharp crossed glints and fine scratches on black metal or glass",
    82,
    { count, weight, flare: range(6, 33, 22) },
    ({ count, weight, flare }, r) => [
      flick(-49, 22, 49, -22, weight, -2),
      flick(-23, -flare + 6, -7, flare + 6, weight * 0.9, 1),
      dab(-15, 6, weight, weight * 1.2),
      ...rows(count, () => {
        const x = -42 + 61 * r(),
          y = -x * 0.45 + 21 * r() - 9,
          h = 6 + 28 * r()
        return flick(x, y, x + h, y - h * 0.48, 0.4 + weight * r() * 0.42)
      }),
    ],
    "paper",
  ),
  "rim-light": technique(
    "Rim light",
    "A sliver of paper following a backlit silhouette",
    60,
    { weight, bend, breaks: range(2, 10, 4) },
    ({ weight, bend, breaks }, r) => [
      flick(-50, 3, 47, 1, weight, bend),
      ...rows(breaks, (t) => {
        const x = t * 86 - 47,
          h = 4 + 10 * r(),
          arc = (a: number) => bend * 0.75 * (1 - (a * a) / 2500)
        return flick(x, arc(x) + 7, x + h, arc(x + h) + 6, weight * (0.18 + r() * 0.23))
      }),
    ],
    "paper",
  ),
  "shine-band": technique(
    "Shine band",
    "A broken ribbon of paper cuts across a mass of black hair",
    62,
    { count: range(9, 37, 23), length: range(9, 36, 22), bend },
    ({ count, length, bend }, r) =>
      rows(count, (t) => {
        const x = t * 88 - 44,
          y = bend * (t * (1 - t) * 4 - 0.5),
          h = length * (0.28 + 0.72 * r())
        return flick(x + 3, y - h * 0.5, x - 4, y + h * 0.5, (94 / count) * (0.48 + 1.4 * r()), 2)
      }),
    "paper",
  ),
  "reflected-light": technique(
    "Reflected light",
    "Broken horizontal flecks of light beneath a bright reflection",
    94,
    { count: range(9, 56, 28), weight, spread: range(8, 39, 23) },
    ({ count, weight, spread }, r) =>
      rows(count, (t) => {
        const x = spread * (r() - 0.5),
          y = 82 * t - 41,
          h = (12 + r() * 48) * (1.1 - 0.6 * t)
        return flick(x - h * 0.5, y, x + h * 0.5, y - 1 + r() * 2, weight * (0.4 + r()), r() * 2 - 1)
      }),
    "paper",
  ),
  "white-spatter": technique(
    "White spatter",
    "Fine paper spray for foam or flecks of dust against a dark ground",
    88,
    { drops: range(20, 160, 82), radius: range(0.7, 3.1, 1.8) },
    ({ drops, radius }, r) =>
      rows(drops, () => {
        const x = r() * 94 - 47,
          y = -x * 0.42 + (r() - 0.5) * (10 + 43 * r()),
          w = radius * (0.24 + r() ** 3)
        return dab(x, y, w, w * (0.8 + 0.6 * r()), w * 0.33)
      }),
    "paper",
  ),
}
