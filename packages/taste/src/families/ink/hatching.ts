import { dab, flick, range, rows, technique } from "./strokes.js"

const count = range(7, 32, 18),
  weight = range(0.85, 2.25, 1.5),
  bend = range(-16, 16, 8)
export const hatching = {
  feathering: technique(
    "Feathering",
    "Flicks that pull a shadow edge into hair or fur",
    68,
    { count, length: range(26, 52, 37), curl: range(-7, 7, 4) },
    ({ count, length, curl }, r) => {
      const marks = rows(count, (t, i) => {
        const edge = 0.065 + 0.87 * t,
          x = -50 + 70 * edge + 22 * edge * edge,
          y = 24.5 - 37 * edge + 33 * edge * edge + r()
        const h = length * (0.41 + 0.61 * r()) * (i % 3 === 1 ? 0.69 : 1)
        return flick(
          x,
          y,
          x + h * 0.21,
          y - h,
          0.9 + (35 / count) * r(),
          curl * (0.5 + r() * 0.6),
          Math.min(7, 105 / count),
        )
      })
      return ["M-50 22Q-15 4 42 19L48 24Q-10 16 -50 28Z", ...marks]
    },
  ),
  "cross-contour": technique(
    "Cross-contour",
    "Bowed hatching that wraps a cheek, forearm or rounded surface",
    82,
    { count, bend, weight },
    ({ count, bend, weight }, r) =>
      rows(count, (t) => {
        const f = (t - 0.5) * 1.9,
          y = 37 * f,
          h = Math.sqrt(1 - f * f)
        return flick(-48 * h, y, 48 * h * (0.86 + r() * 0.14), y - 2, weight * (1.3 - t * 0.6), bend * h - 9 * f * h)
      }),
  ),
  "parallel-hatch": technique(
    "Parallel hatching",
    "A fading field of slanted hatching with staggered tips",
    66,
    { count, slant: range(-18, 18, 14), weight },
    ({ count, slant, weight }, r) =>
      rows(count, (t) => {
        const x = -39 + 78 * t
        return flick(
          x - slant / 2,
          27 - r() * 5,
          x + slant / 2,
          -30 + 32 * t * t + 8 * r(),
          weight * (1.2 - 0.65 * t),
          r() * 2 - 1,
        )
      }),
  ),
  "cross-hatching": technique(
    "Cross-hatching",
    "Two overlapping fields of pen strokes fading into paper",
    78,
    { count, weight, depth: range(0.48, 1, 0.72) },
    ({ count, weight, depth }, r) => [
      ...rows(count, (t) => flick(-48 + t * 61, 32 - 8 * r(), -14 + 60 * t, -31 + r() * 7, weight, 1)),
      ...rows(count * depth, (t) =>
        flick(-44 + t * 50, 23 - 53 * depth + r() * 7, -17 + t * 49, 32 - r() * 5, weight * (1 - t * 0.58), -1),
      ),
    ],
  ),
  "woven-hatch": technique(
    "Woven hatching",
    "Interlocking bundles of short strokes for a grainy half tone",
    76,
    { bundles: range(3, 6, 5), lines: range(3, 7, 4) },
    ({ bundles, lines }, r) => {
      const n = Math.round(bundles),
        step = 88 / n
      return rows(n * (n - 1), (_, i) => {
        const x = step * ((i % n) - (n - 1) / 2) + r() * 2,
          y = step * (Math.floor(i / n) - (n - 2) / 2) + r() * 2
        const dir = ((i % n) + Math.floor(i / n)) % 2 ? 1 : -1
        return rows(lines, (t) => {
          const shift = (t - 0.5) * step * 0.8,
            a = step * (0.33 + 0.16 * r())
          return flick(
            x + shift - 0.44 * a * dir,
            y + a,
            x + shift + 0.44 * a * dir,
            y - a,
            (step / lines) * 0.39,
            dir * r() * 2,
          )
        }).join("")
      })
    },
  ),
  "fan-hatch": technique(
    "Fan hatching",
    "A fan of fine cuts from a pinch or compression fold",
    82,
    { count, spread: range(0.45, 1.55, 1), weight },
    ({ count, spread, weight }, r) =>
      rows(count, (t) => {
        const a = (t - 0.5) * spread,
          h = 41 + 37 * r()
        return flick(
          -38 + 4 * r(),
          19 + 9 * t,
          -38 + h * Math.cos(a),
          10 + h * Math.sin(a - 0.19) * 0.78,
          weight * (0.6 + 0.5 * r()),
          -4 + 6 * t,
        )
      }),
  ),
  "stipple-gradient": technique(
    "Stipple gradient",
    "Irregular dots thinning from a deep shadow into light",
    64,
    { count: range(100, 370, 245), radius: range(1.1, 2.3, 1.8), falloff: range(1, 3, 1.6) },
    ({ count, radius, falloff }, r) =>
      rows(count, () => {
        const t = r() ** falloff,
          a = radius * (1 - t * 0.78) * (0.55 + r() * 0.6)
        return dab(94 * t - 47, 58 * r() - 29, a, a * (0.7 + r() * 0.5))
      }),
  ),
  scumbling: technique(
    "Scumbling",
    "Loose coils of pen shading for rough stone or tangled foliage",
    62,
    { count: range(8, 42, 21), weight },
    ({ count, weight }, r) =>
      rows(count, (t) => {
        const x = 80 * t - 40,
          y = 24 * r() - 12,
          a = 6 + 8 * r()
        return flick(x - a, y, x + 3, y + a, weight, -a * 1.9) + flick(x + 3, y + a, x - 3, y - 5, weight * 0.64, -a)
      }),
  ),
}
