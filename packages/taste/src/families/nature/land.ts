import { along, packed, wedge } from "./crown.js"
import { blade, choice, nature, pt, range, series, stamp, wind } from "./ink.js"

const blades = (
  r: (min?: number, max?: number) => number,
  count: number,
  x0: number,
  x1: number,
  base: (x: number) => number,
  tall: number,
  lean: number,
) =>
  series(count, () => {
    const x = r(x0, x1)
    const h = tall * r(0.45, 1)
    return wedge(x, base(x) + 1, lean * h * 0.5 + r(-2, 2), -h, r(0.6, 1.4), r(-1, 1) + lean)
  })

const bank = nature(
  "A grassy bank or slope with blades along its crest and a shaded face",
  [140, 60],
  { slope: range(0.2, 1, 0.6), wind },
  (b, { slope }) => {
    const { random: r, paint, wind: gust, density } = b
    const k = Number(slope)
    const crest = (x: number) => -6 - k * 18 * Math.cos((x / 70) * Math.PI * 0.5) + Math.sin(x * 0.11 + r(0, 0.2)) * 1.5
    const ridge = series(29, (i) => [-70 + i * 5, crest(-70 + i * 5)] as const)
    const line = ridge.map((p) => pt(...p))
    paint("Bank", "M" + line.join("L") + "L70 28L-70 28Z", "paper")
    paint("Crest", along(ridge, 2))
    const fold = series(29, (i) => pt(-70 + i * 5, crest(-70 + i * 5) + 8 + 5 * Math.sin(i * 0.6)))
    paint("Face", "M" + fold.join("L") + "L70 28L-70 28Z", "tone")
    paint("Foot", "M-70 22Q0 18 70 22L70 28L-70 28Z")
    paint("Crest grass", packed(blades(r, 90 * density, -70, 70, crest, 13, gust + 0.2)))
    paint(
      "Slope strokes",
      packed(
        series(40 * density, () => {
          const x = r(-66, 66)
          const y = r(crest(x) + 5, 18)
          return blade(x, y, r(1, 4), r(-7, -3), r(0.4, 0.8), r(-1, 1))
        }),
      ),
    )
    paint("Slope light", packed(blades(r, 30 * density, -66, 66, (x) => crest(x) + r(10, 18), 6, gust)), "paper")
  },
)

const lawn = nature(
  "A strip of short lawn grass to set along the ground",
  [140, 26],
  { height: range(0.4, 1, 0.7), wind },
  (b, { height }) => {
    const { random: r, paint, wind: gust, density } = b
    const h = 20 * Number(height)
    paint("Grass", packed(blades(r, 120 * density, -70, 70, () => 12, h, gust + 0.1)))
    paint("Root line", blade(-70, 12.5, 140, 0, 1.2, -0.4))
    paint("Light blades", packed(blades(r, 26 * density, -66, 66, () => 12, h * 0.5, gust)), "paper")
  },
)

const boulder = nature(
  "A heavy boulder with broad planes, cracks and grass at its foot",
  [100, 80],
  { form: choice("round", "flat", "tall"), moss: { kind: "flag", default: true }, light: choice("dappled", "shadow") },
  (b, { form, moss, light }) => {
    const { random: r, paint, density } = b
    const [w, h] = form === "flat" ? [48, 22] : form === "tall" ? [30, 38] : [42, 32]
    const base = 34
    const n = 11
    const top = series(n + 1, (i) => {
      const t = i / n
      const a = Math.PI * (1 + t)
      const k = r(0.88, 1.04)
      return [Math.cos(a) * w * k, base - 4 + Math.sin(a) * h * 2 * k * (form === "flat" ? 0.9 : 1)] as const
    })
    const outline =
      "M" +
      top.map(([x, y]) => pt(x, Math.min(base, y))).join("L") +
      "Q" +
      pt(w * 0.9, base + 3) +
      " " +
      pt(0, base + 1) +
      "Q" +
      pt(-w * 0.9, base + 3) +
      " " +
      pt(...top[0]!) +
      "Z"
    paint("Boulder", outline, "paper", 1.6)
    const ridge = top.map(([x, y]) => [x * 0.55 + w * 0.12, y * 0.6 + base * 0.4 + 3] as const)
    paint(
      "Shade plane",
      "M" +
        pt(...ridge[3]!) +
        ridge
          .slice(4)
          .map(([x, y]) => "L" + pt(x, y))
          .join("") +
        top
          .slice(-3)
          .map(([x, y]) => "L" + pt(x, Math.min(base, y)))
          .join("") +
        "Q" +
        pt(w * 0.9, base + 3) +
        " " +
        pt(0, base + 1) +
        "Q" +
        pt(-w * 0.4, base + 2) +
        " " +
        pt(-w * 0.5, base - 2) +
        "Z",
      light === "shadow" ? "shade" : "tone",
    )
    paint(
      "Underside",
      "M" +
        pt(-w * 0.8, base - 1) +
        "Q" +
        pt(0, base - 7) +
        " " +
        pt(w * 0.98, base - 2) +
        "Q" +
        pt(w * 0.9, base + 3) +
        " " +
        pt(0, base + 1) +
        "Q" +
        pt(-w * 0.9, base + 3) +
        " " +
        pt(-w * 0.8, base - 1) +
        "Z",
    )
    paint(
      "Plane edge",
      packed([
        series(6, (i) => "L" + pt(...ridge[i + 2]!))
          .join("")
          .replace(/^L/, "M") +
          series(6, (i) => "L" + pt(ridge[7 - i]![0] + 0.9, ridge[7 - i]![1] + 0.6)).join("") +
          "Z",
      ]),
    )
    const cx = r(-w * 0.3, w * 0.2)
    paint(
      "Crack",
      blade(cx, base - h * 1.4, r(-4, 4), h * 0.7, 1.1, r(-2, 2)) +
        blade(cx + r(-2, 2), base - h * 0.9, r(5, 9), r(3, 7), 0.7, 1),
    )
    paint(
      "Stone grain",
      packed(
        series(22 * density, () => {
          const x = r(-w * 0.7, w * 0.7)
          const y = r(base - h * 1.6, base - 3)
          return blade(x, y, r(2, 6), r(-1.5, 1.5), r(0.3, 0.7), r(-1, 1))
        }),
      ),
    )
    paint(
      "Highlights",
      packed(series(5, () => blade(r(-w * 0.7, -w * 0.1), r(base - h * 1.7, base - h), r(4, 9), r(-2, 2), 0.9, -1))),
      "paper",
    )
    if (moss) paint("Foot grass", packed(blades(r, 40 * density, -w * 1.1, w * 1.1, () => base + 2, 9, 0.1)))
  },
)

const pebbles = nature(
  "A scatter of pebbles and small stones on the ground",
  [100, 30],
  { count: range(4, 20, 11) },
  (b, { count }) => {
    const { random: r, paint } = b
    const stones = series(Number(count), () => {
      const x = r(-44, 44),
        y = r(-6, 8)
      const s = r(2.5, 7)
      const shape = stamp(x, y, r(-0.4, 0.4), s * r(1, 1.5), s * r(0.6, 0.9))
      return {
        body: shape("M-1 0.6Q-1.1 -0.6 -0.2 -0.9Q0.9 -1 1 0Q1.1 0.8 0 0.9Q-0.8 1 -1 0.6Z"),
        shade: shape("M0.95 -0.1Q1.1 0.8 0 0.9Q-0.8 1 -1 0.6Q-0.2 0.6 0.4 0.3Q0.8 0.1 0.95 -0.1Z"),
        y,
      }
    }).toSorted((p, q) => p.y - q.y)
    for (const stone of stones) {
      paint("Stone", stone.body, "paper", 0.9)
      paint("Stone shade", stone.shade)
    }
  },
)

const path = nature(
  "The edge of a garden path: set stones, gravel and grass along a border",
  [140, 34],
  { stones: range(4, 10, 6), wind },
  (b, { stones }) => {
    const { random: r, paint, wind: gust, density } = b
    paint(
      "Gravel",
      packed(
        series(70 * density, () => {
          const x = r(-68, 68),
            y = r(8, 16)
          return stamp(x, y, r(0, 3), r(0.5, 1.2), r(0.4, 0.8))("M-1 0L0 -1L1 0L0 1Z")
        }),
      ),
    )
    const n = Math.round(Number(stones))
    const span = 136 / n
    for (let i = 0; i < n; i++) {
      const x = -68 + span * (i + 0.5) + r(-2, 2)
      const w = span * 0.46,
        h = r(5, 7)
      const stone = stamp(x, 3, r(-0.05, 0.05), w, h)
      paint("Edging stone", stone("M-1 0.9L-0.95 -0.7Q-0.9 -1 -0.6 -1L0.7 -1Q0.98 -0.95 1 -0.6L1 0.9Z"), "paper", 1.4)
      paint("Stone face", stone("M-1 0.9L-0.98 -0.1Q0 0.1 1 -0.15L1 0.9Z"), "tone")
      paint("Stone chips", stone("M-0.5 -1L-0.35 -0.6L-0.2 -0.95ZM0.6 0.2L0.75 0.7L0.85 0.3Z"))
    }
    paint("Path line", blade(-70, 17, 140, 0, 1, 0))
    paint("Border grass", packed(blades(r, 70 * density, -70, 70, () => -3, 12, gust + 0.15)))
  },
)

const paddy = nature(
  "Rice paddy: rows of seedlings in still water, running toward the horizon",
  [140, 70],
  { rows: range(5, 14, 9), growth: range(0.3, 1, 0.6) },
  (b, { rows, growth }) => {
    const { random: r, paint } = b
    const n = Math.round(Number(rows))
    const g = Number(growth)
    paint("Water", "M-70 -18L70 -18L70 34L-70 34Z", "paper")
    paint("Dike", "M-70 -18L70 -18L70 -24Q0 -28 -70 -24Z", "tone")
    paint(
      "Dike edge",
      along(
        series(15, (i) => [-70 + i * 10, -18 - Math.sin(i * 0.9) * 0.6] as const),
        1.4,
      ),
    )
    paint("Dike grass", packed(blades(r, 60, -70, 70, () => -24, 5, 0.1)))
    const seedlings: string[] = [],
      glints: string[] = []
    for (let i = 0; i < n; i++) {
      const vx = r(-1, 1)
      const per = 12
      for (let j = 0; j < per; j++) {
        const t = j / (per - 1)
        const depth = 0.25 + 0.75 * t
        const y = -16 + 50 * t * t
        const x = ((i + 0.5) / n - 0.5) * 140 * (0.35 + 0.65 * depth) + vx
        const h = (3 + 9 * depth) * g
        seedlings.push(
          series(3, (k) => blade(x, y, (k - 1) * h * 0.35, -h * r(0.7, 1), 0.25 + 0.35 * depth, (k - 1) * 0.6)).join(
            "",
          ),
        )
        if (r() < 0.3) glints.push(blade(x - h * 0.6, y + 1, h * 1.2, 0, 0.35, 0))
      }
    }
    paint("Reflections", packed(series(24, () => blade(r(-68, 68), r(-12, 32), r(6, 18), 0, 0.4, 0))), "tone")
    paint("Seedlings", packed(seedlings))
    paint("Ripples", packed(glints))
  },
)

const distantTrees = nature(
  "A distant tree line: a bumpy band of woods that sets depth behind a scene",
  [160, 40],
  { distance: choice("near", "far"), dense: range(0.5, 1.5, 1) },
  (b, { distance, dense }) => {
    const { random: r, paint } = b
    const far = distance === "far"
    const n = Math.round(22 * Number(dense))
    const crowns = series(n + 1, (i) => [-80 + (160 * i) / n, -6 - r(0, 12) - (r() < 0.2 ? r(4, 10) : 0)] as const)
    const edge: (readonly [number, number])[] = []
    for (const [i, [x, y]] of crowns.entries()) {
      if (i > 0) {
        const [px, py] = crowns[i - 1]!
        const bump = r(3, 6)
        for (const t of [0.15, 0.3, 0.5, 0.7, 0.85])
          edge.push([px + (x - px) * t, py + (y - py) * t - Math.sin(Math.PI * t) * bump])
      }
      edge.push([x, y])
    }
    const band = "M-80 18L" + edge.map((p) => pt(...p)).join("L") + "L80 18Z"
    paint("Tree line", band, far ? "tone" : "paper")
    if (!far) paint("Canopy edge", along(edge, 0.7))
    if (!far) paint("Woods", "M-80 24L" + edge.map(([x, y]) => pt(x, y + 6)).join("L") + "L80 24Z", "tone")
    paint("Base", "M-80 10Q0 6 80 10L80 18L-80 18Z", far ? "tone" : "shade")
    paint(
      "Trunks",
      packed(series(16 * Number(dense), () => blade(r(-76, 76), 18, r(-0.5, 0.5), r(-10, -5), far ? 0.35 : 0.6, 0))),
      far ? "tone" : "ink",
    )
    paint(
      "Crown ticks",
      packed(
        series(30 * Number(dense), () => {
          const x = r(-76, 76)
          return blade(x, r(-10, 4), r(-2, 2), r(2, 4), 0.4, 0)
        }),
      ),
      far ? "tone" : "ink",
    )
  },
)

const hills = nature(
  "Rolling hills in two or three ranges, fading toward the back",
  [160, 50],
  { ranges: range(2, 3, 3), grass: { kind: "flag", default: true } },
  (b, { ranges, grass }) => {
    const { random: r, paint } = b
    const n = Math.round(Number(ranges))
    for (let i = 0; i < n; i++) {
      const back = n - 1 - i
      const y0 = 4 - back * 9
      const phase = r(0, 6)
      const ridge = (x: number) => y0 - 8 - Math.sin(x * 0.03 + phase) * 6 - Math.sin(x * 0.071 + phase * 2) * 3
      const points = series(33, (j) => [-80 + j * 5, ridge(-80 + j * 5)] as const)
      paint("Hill", "M" + points.map((p) => pt(...p)).join("L") + "L80 25L-80 25Z", back === 2 ? "tone" : "paper")
      if (back < 2) paint("Ridge", along(points, back === 0 ? 1.6 : 0.9))
      const shade = series(32, (j) => {
        const x = -80 + j * 5
        const slope = ridge(x + 2) - ridge(x - 2)
        return slope < 0
          ? ""
          : blade(x + r(-2, 2), ridge(x) + r(2, 4), r(-1, 1), r(3, 8) * (back === 0 ? 1 : 0.6), 0.35, 0)
      }).filter(Boolean)
      if (back < 2) paint("Slope hatching", packed(shade), back === 0 ? "ink" : "tone")
      if (back === 0 && grass) paint("Hill grass", packed(blades(r, 70, -78, 78, ridge, 4, 0.1)))
    }
  },
)

const mountains = nature(
  "A mountain range with snow caps, shaded flanks and ridge lines",
  [160, 70],
  { snow: { kind: "flag", default: true }, peaks: range(2, 5, 3) },
  (b, { snow, peaks }) => {
    const { random: r, paint } = b
    const n = Math.round(Number(peaks))
    const tops = series(n, (i) => ({
      x: -60 + (120 * (i + 0.5)) / n + r(-8, 8),
      y: -30 + r(-4, 14),
      w: r(28, 40),
    })).toSorted((p, q) => q.y - p.y)
    for (const { x, y, w } of tops) {
      const left = x - w,
        right = x + w
      const flank = (s: number) =>
        series(5, (k) => {
          const t = (k + 1) / 5
          return pt(x + s * w * t + r(-2, 2), y + (34 - y) * t * (0.8 + 0.2 * t) + r(-2, 2))
        })
      const lf = flank(-1),
        rf = flank(1)
      paint(
        "Mountain",
        "M" +
          pt(x, y) +
          "L" +
          rf.join("L") +
          "L" +
          pt(right, 34) +
          "L" +
          pt(left, 34) +
          "L" +
          lf.toReversed().join("L") +
          "Z",
        "paper",
        1.4,
      )
      paint(
        "Flank shade",
        "M" +
          pt(x, y) +
          "L" +
          rf.join("L") +
          "L" +
          pt(x + r(-4, 6), 34) +
          "Q" +
          pt(x + 2, y + 20) +
          " " +
          pt(x, y) +
          "Z",
        "tone",
      )
      paint("Ridges", packed(series(4, (k) => blade(x + 1, y + 4 + k * 6, w * 0.3 + k * 3, 14 + k * 4, 0.5, 2))))
      if (snow) {
        const cap =
          "M" +
          pt(x, y) +
          "L" +
          pt(x + w * 0.28, y + 11) +
          "L" +
          pt(x + w * 0.16, y + 9) +
          "L" +
          pt(x + w * 0.05, y + 13) +
          "L" +
          pt(x - w * 0.08, y + 9) +
          "L" +
          pt(x - w * 0.2, y + 12) +
          "L" +
          pt(x - w * 0.3, y + 10) +
          "Z"
        paint("Snow cap", cap, "paper", 0.8)
      }
    }
    paint("Haze line", blade(-80, 34, 160, 0, 1, 0))
  },
)

const water = nature(
  "A still or rippling water surface: ripple lines, glints and soft reflections",
  [140, 60],
  { calm: range(0, 1, 0.5), reflection: { kind: "flag", default: true } },
  (b, { calm, reflection }) => {
    const { random: r, paint, density } = b
    const c = Number(calm)
    paint("Water", "M-70 -30L70 -30L70 30L-70 30Z", "paper")
    if (reflection)
      paint(
        "Reflection",
        packed(
          series(10, (i) => {
            const y = -24 + i * 5.5
            const x = r(-30, 10)
            return blade(x, y, r(14, 34), r(-0.5, 0.5), 1.2 + i * 0.12, 0)
          }),
        ),
        "tone",
      )
    paint(
      "Ripples",
      packed(
        series((60 - c * 30) * density, () => {
          const y = r(-30, 30)
          const depth = (y + 30) / 60
          const length = (4 + 22 * depth) * r(0.4, 1)
          const x = r(-70, 70 - length)
          return blade(x, y, length, 0, (0.25 + 0.9 * depth) * (1.2 - c * 0.5), -(1 - c) * 1.5)
        }),
      ),
    )
    paint(
      "Glints",
      packed(
        series(16 * density, () => {
          const y = r(-26, 26)
          return blade(r(-60, 50), y, r(3, 9), 0, 0.6, 0)
        }),
      ),
      "paper",
    )
  },
)

const surf = nature(
  "The edge of the sea on a beach: a breaking wave line, foam and wet sand",
  [160, 50],
  { wave: range(0.2, 1, 0.6), wind },
  (b, { wave }) => {
    const { random: r, paint, density } = b
    const k = Number(wave)
    const edge = series(33, (i) => {
      const x = -80 + i * 5
      return [x, 2 + Math.sin(x * 0.08) * 3 * k + r(-1, 1)] as const
    })
    paint(
      "Sea",
      "M-80 -25L80 -25L" +
        edge
          .toReversed()
          .map((p) => pt(...p))
          .join("L") +
        "Z",
      "tone",
    )
    paint(
      "Swell",
      packed(
        series(14 * density, () => {
          const y = r(-24, -4)
          return blade(r(-78, 60), y, r(10, 26), 0, 0.5 + (y + 24) * 0.04, -1)
        }),
      ),
    )
    const crest = edge.map(([x, y]) => pt(x, y - 4 - k * 4))
    paint(
      "Breaker",
      "M" +
        crest.join("L") +
        "L" +
        edge
          .toReversed()
          .map((p) => pt(...p))
          .join("L") +
        "Z",
      "paper",
      1.1,
    )
    paint(
      "Breaker shadow",
      packed(
        series(10, () => {
          const x = r(-76, 70)
          return blade(x, 1 + Math.sin(x * 0.08) * 3 * k, r(6, 14), 0, 1.4, 1.5)
        }),
      ),
      "shade",
    )
    paint(
      "Foam",
      packed(
        series(40 * density, () => {
          const x = r(-78, 78)
          return stamp(
            x,
            r(4, 12) + Math.sin(x * 0.08) * 3 * k,
            0,
            r(0.8, 2.4),
            r(0.5, 1.2),
          )("M-1 0Q0 -1 1 0Q0 1 -1 0Z")
        }),
      ),
      "paper",
      0.5,
    )
    paint("Wet sand", "M-80 12Q0 16 80 12L80 16Q0 20 -80 16Z", "tone")
    paint("Sand", packed(series(50 * density, () => stamp(r(-78, 78), r(18, 24), 0, 0.5, 0.5)("M-1 0L0 -1L1 0L0 1Z"))))
  },
)

export const land = {
  "grass-bank": bank,
  "lawn-grass": lawn,
  boulder,
  pebbles,
  "path-edge": path,
  "rice-paddy": paddy,
  "tree-line": distantTrees,
  "rolling-hills": hills,
  "mountain-range": mountains,
  "water-surface": water,
  "shore-surf": surf,
}
