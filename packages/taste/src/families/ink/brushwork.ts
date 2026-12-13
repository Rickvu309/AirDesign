import { dab, flick, range, rows, technique, pt, type Noise } from "./strokes.js"

const count = range(9, 42, 23),
  width = range(7, 32, 18),
  bend = range(-20, 20, -12)

function spray(n: number, spread: number, r: Noise) {
  return rows(n, () => {
    const a = r() * Math.PI * 2,
      t = r() ** 0.82,
      h = spread * t
    const x = h * Math.cos(a),
      y = h * Math.sin(a)
    const radius = 0.36 + (1.24 - t) * r() ** 2 * 3.5
    return dab(x, y, radius, radius * (0.7 + r() * 0.55), 0.35 * radius)
  })
}

function pool(radius: number, roughness: number, r: Noise) {
  const outline = rows(48, (t) => {
    const a = t * 6.2832,
      h = radius * (0.82 + roughness * r() ** 3 + 0.09 * Math.cos(5 * a))
    return pt(h * Math.cos(a), h * Math.sin(a))
  })
  return "M" + outline.join("L") + "Z"
}

export const brushwork = {
  splatter: technique(
    "Splatter",
    "Wet ink burst with a ragged centre and small satellite drops",
    100,
    { drops: range(23, 115, 72), radius: range(5, 20, 13), rays: range(3, 15, 7) },
    ({ drops, radius, rays }, r) => [
      pool(radius, 0.56, r),
      ...rows(rays, () => {
        const a = r() * Math.PI * 2,
          x = Math.cos(a),
          y = Math.sin(a),
          h = radius + 5 + (40 - radius) * r()
        return (
          flick(0, 0, x * h, y * h, radius * (0.07 + r() ** 2 * 0.36), r() * 3 - 1) + dab(x * h, y * h, 0.5 + r() * 1.5)
        )
      }),
      ...spray(drops, 48, r),
    ],
  ),
  "ink-bleed": technique(
    "Ink bleed",
    "A spreading blot with tiny veins where ink soaks into paper",
    100,
    { count: range(30, 96, 66), spread: range(8, 27, 17) },
    ({ count, spread }, r) => [
      pool(22, 0.26, r),
      ...rows(count, () => {
        const a = r() * 6.2832,
          x = Math.cos(a),
          y = Math.sin(a),
          h = 20 + spread * r() ** 3
        return (
          flick(x * 12, y * 12, x * h, y * h, 2 + 3 * r(), r() * 5) + flick(x * 19, y * 19, x * h - 3, y * h + 3, 1.2)
        )
      }),
    ],
  ),
  "ink-drip": technique(
    "Ink drip",
    "Uneven runs pooling into heavy beads under a wet edge",
    100,
    { count: range(3, 10, 5), length: range(28, 79, 63) },
    ({ count, length }, r) => [
      "M-50 -34Q-20 -42 5 -37T50 -38L48 -33Q27 -35 9 -28Q-30 -37 -50 -31Z",
      ...rows(count, (t) => {
        const x = 80 * t - 40,
          y = -34 + length * (0.27 + r() * 0.73),
          a = 1.4 + 2.7 * r()
        return (
          "M" +
          pt(x + a * 2, -35) +
          "Q" +
          pt(x + a * 0.14, -31) +
          " " +
          pt(x + a, y) +
          "Q" +
          pt(x, y + 2 * a) +
          " " +
          pt(x - a, y) +
          "L" +
          pt(x - a * 0.65, y - 4) +
          "Q" +
          pt(x, -31) +
          " " +
          pt(x - a * 2, -35) +
          "Z" +
          dab(x, y, a, a * 1.4)
        )
      }),
    ],
  ),
  "ink-pool": technique(
    "Ink pool",
    "A low black puddle with a broken edge and scattered flecks",
    42,
    { count, width },
    ({ count, width }, r) => [
      dab(-5, 0, 38, width / 2, 4),
      ...rows(count, () => {
        const x = 84 * r() - 42,
          y = (r() - 0.5) * width
        return dab(x, y, 1 + 7 * r(), 0.5 + 2 * r(), 1)
      }),
    ],
  ),
  "dry-brush-sweep": technique(
    "Dry brush sweep",
    "A broad stroke splitting into dry, skipping bristles",
    64,
    { count, width, bend },
    ({ count, width, bend }, r) =>
      rows(count, (t, i) => {
        const y = (t - 0.5) * width,
          w = (width / count) * (0.3 + r() * 2.3)
        const x = -48 + 12 * r(),
          u = 49 - 15 * r() - Math.abs(y) * 0.47
        if (i % 4 === 0)
          return (
            flick(x, y, -4, y + bend * 0.72, w, bend * 0.16) + flick(5, y + bend * 0.7, u, y - 3, w * 0.72, bend * 0.2)
          )
        return flick(x, y, u, y - 4 + r() * 4, w, bend + r() * 2, w * 0.68)
      }),
  ),
  "smudge-shadow": technique(
    "Smudged shadow",
    "Charcoal dragged sideways from a dark contact shadow",
    54,
    { count: range(18, 64, 40), width },
    ({ count, width }, r) => [
      flick(-38, 3, 40, -1, width * 0.48, 1),
      ...rows(count, () => {
        const y = (r() - 0.5) * width,
          x = 48 - r() * 17 - Math.abs(y)
        return flick(-x, y, x * r(), y + 2 * r(), 0.45 + 2.3 * r(), r() * 4 - 2)
      }),
      ...rows(count, () => dab(92 * r() - 46, (r() - 0.5) * width * 1.35, 0.2 + r() * 0.7)),
    ],
  ),
  "split-nib": technique(
    "Split nib",
    "Two trails parting under pressure and meeting again at the tip",
    58,
    { gap: range(1, 10, 4), bend },
    ({ gap, bend }, r) => [
      flick(-49, 0, 49, -2, 3.8, bend - gap),
      flick(-49, 0, 49, -2, 2.5, bend + gap),
      ...rows(4, () => flick(-48, 0, -24 + r() * 30, bend * 0.66, 0.5 + r(), bend * 0.22)),
    ],
  ),
  "ink-flick": technique(
    "Ink flick",
    "A loaded brush flick with a swollen heel and a trail of droplets",
    64,
    { width, bend, drops: range(3, 17, 9) },
    ({ width, bend, drops }, r) => [
      dab(-38, 3, width * 0.32, width * 0.53, 2),
      flick(-40, 3, 44, -7, width, bend, width),
      ...rows(drops, (t) => dab(23 + t * 26, -6 + bend * (1 - t) * 0.5 + r() * 7, 0.4 + r() * 1.8)),
    ],
  ),
  "brush-hook": technique(
    "Brush hook",
    "A pressed downstroke turning into a sharp calligraphic hook",
    100,
    { width, lift: range(12, 54, 35) },
    ({ width, lift }, r) => [
      "M-30 -48Q" +
        pt(-27 + width * 0.6, 27) +
        " 1 29Q21 29 " +
        pt(44, 32 - lift) +
        "Q17 42 -10 38Q" +
        pt(-25 - width * 0.72, 25) +
        " -30 -48Z",
      ...rows(5, () => flick(-36 + r() * 8, -40 + r() * 16, -13, 33, 0.4 + r(), 6 + r() * 5)),
    ],
  ),
  "broken-outline": technique(
    "Broken outline",
    "A contour that catches the light in brief, irregular gaps",
    52,
    { count: range(3, 12, 6), bend, weight: range(1, 3.5, 2.3) },
    ({ count, bend, weight }, r) => {
      const n = Math.round(count),
        y = (t: number) => bend * (4 * t * (1 - t) - 0.5)
      return rows(n, (_, i) => {
        const a = i / n,
          b = (i + 1 - 0.36 * r()) / n
        return flick(98 * a - 49, y(a), 98 * b - 49, y(b), weight * (0.48 + r() * 0.7), bend / (n * n))
      })
    },
  ),
  "shadow-wedge": technique(
    "Shadow wedge",
    "A deep black crease fraying into fine strokes at the edge",
    68,
    { count, width, bend },
    ({ count, width, bend }, r) => [
      flick(-47, 8, 49, -5, width * 0.76, bend, width),
      ...rows(count, (t) =>
        flick(-46, 8 + t * width - width / 2, -26 + 69 * r(), 10 - 28 * t + r() * 9, 0.5 + r() * 1.8, bend * 0.5),
      ),
    ],
  ),
}
