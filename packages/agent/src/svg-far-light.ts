import * as doom from "@airdesign/doom"

import { furthestCenter, type Gradient, type Radial, radialAt, type Rect } from "./svg-paint.js"

const flatFrom = 5
const thinnest = 1e-6

function outOfReach({ matrix, focus }: Radial, { x, y, w, h }: Rect): boolean {
  const light = doom.applyMatrix(matrix, focus)
  const past = (share: number) => share < -furthestCenter || share > furthestCenter
  return past((light.x - x) / Math.max(w, thinnest)) || past((light.y - y) / Math.max(h, thinnest))
}

function flattened(gradient: Radial, { x, y, w, h }: Rect): Gradient | undefined {
  const middle = { x: x + w / 2, y: y + h / 2 }
  const light = doom.applyMatrix(gradient.matrix, gradient.focus)
  const size = Math.hypot(w, h)
  if (Math.hypot(middle.x - light.x, middle.y - light.y) < flatFrom * size) return undefined
  const back = doom.invertMatrix(gradient.matrix)
  const along = (dx: number, dy: number) =>
    radialAt(
      gradient,
      doom.applyMatrix(back, {
        x: middle.x + dx * size,
        y: middle.y + dy * size,
      }),
    )
  const slope = {
    x: (along(0.5, 0) - along(-0.5, 0)) / size,
    y: (along(0, 0.5) - along(0, -0.5)) / size,
  }
  const steep = slope.x ** 2 + slope.y ** 2
  const run = { x: slope.x / steep, y: slope.y / steep }
  const start = along(0, 0)
  const from = { x: middle.x - start * run.x, y: middle.y - start * run.y }
  const { stops, spread } = gradient
  return {
    kind: "linear",
    matrix: [1, 0, 0, 1, 0, 0],
    from,
    to: { x: from.x + run.x, y: from.y + run.y },
    stops,
    spread,
  }
}

export function nearLight(gradient: Radial, box: Rect): Gradient | undefined {
  const [a, b, c, d] = gradient.matrix
  if (gradient.radius <= 0 || Math.abs(a * d - b * c) < 1e-12) return gradient
  return outOfReach(gradient, box) ? flattened(gradient, box) : gradient
}
