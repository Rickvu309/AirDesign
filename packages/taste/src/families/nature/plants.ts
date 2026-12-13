import { type Lobe, barkOn, crown, limb, packed, wedge, wood } from "./crown.js"
import { blade, choice, nature, pt, range, series, stamp, wind } from "./ink.js"

const light = choice("dappled", "sunlit", "shadow")

const canopy = nature(
  "A mass of tree canopy in leaf clumps, for overhead branches or a forest roof",
  [120, 80],
  { light, leaf: choice("broad", "needle", "blossom"), spread: range(0.5, 1, 0.85) },
  (b, { light, leaf, spread }) => {
    const { random: r } = b
    const s = Number(spread)
    const lobes: Lobe[] = series(12, (i) => {
      const t = i / 11
      const x = (t - 0.5) * 100 * s + r(-6, 6)
      const y = r(-20, 18) * (1 - Math.abs(t - 0.5))
      const size = r(13, 20)
      return { x, y, rx: size, ry: size * r(0.75, 0.95) }
    }).toSorted((p, q) => p.y - q.y)
    crown(b, lobes, { leaf: leaf as "broad", light: String(light), dark: leaf === "blossom" ? 0.45 : 1 })
  },
)

const trunk = nature(
  "A thick tree trunk with plated bark, a knot hole and spreading roots",
  [60, 130],
  { girth: range(0.5, 1, 0.8), roots: { kind: "flag", default: true }, light },
  (b, { girth, roots, light }) => {
    const { random: r, paint } = b
    const g = Number(girth) * 34
    if (roots)
      wood(
        b,
        [
          [-g * 0.36, 38, -g * 0.48, 60, -g * 0.95, 65, 13, 2],
          [g * 0.36, 40, g * 0.5, 60, g * 0.9, 65.5, 13, 2],
          [g * 0.05, 50, g * 0.12, 62, g * 0.25, 66, 9, 2],
        ],
        1.6,
        3,
      )
    wood(b, [[0, 62, r(-3, 3), 0, r(-4, 4), -65, g, g * 0.82]], 2, 0)
    if (light === "shadow") paint("Shadow side", limb(g * 0.05, 62, 0, 0, 0, -65, g * 0.6, g * 0.5), "shade")
    paint(
      "Bark plates",
      packed(
        series(34 * b.density, () => {
          const y = r(-62, 56)
          const x = r(-0.42, 0.46) * g
          const h = r(10, 26)
          const w = r(0.7, 1.6) * (x > 0 ? 1.5 : 0.8)
          return (
            "M" +
            pt(x, y) +
            "Q" +
            pt(x + w, y + h * 0.5) +
            " " +
            pt(x + r(-1, 1), y + h) +
            "Q" +
            pt(x - w * 0.2, y + h * 0.5) +
            " " +
            pt(x, y) +
            "Z"
          )
        }),
      ),
    )
    paint("Bark", packed(barkOn(b, 0, -60, 0, 58, g, g, 14)), "paper")
    const kx = r(-0.15, 0.1) * g,
      ky = r(-25, 5)
    paint(
      "Knot rim",
      stamp(kx, ky, 0, g * 0.16, g * 0.24)("M0 -1Q1 -1 1 0Q1 1 0 1Q-1 1 -1 0Q-1 -1 0 -1Z"),
      "paper",
      1.4,
    )
    paint("Knot hole", stamp(kx + 0.6, ky + 1, 0, g * 0.1, g * 0.17)("M0 -1Q1 -1 1 0Q1 1 0 1Q-1 1 -1 0Q-1 -1 0 -1Z"))
    paint("Ground", blade(-g * 1.1, 66, g * 2.2, 0, 2, -1))
  },
)

const stump = nature(
  "A cut tree stump with growth rings on its face and roots gripping the ground",
  [90, 70],
  { age: range(4, 14, 9), moss: { kind: "flag", default: false } },
  (b, { age, moss }) => {
    const { random: r, paint } = b
    const top = (k: number, dy = 0) =>
      stamp(0, -14 + dy, 0, 32 * k, 9 * k)("M-1 0Q-1 -1 0 -1Q1 -1 1 0Q1 1 0 1Q-1 1 -1 0Z")
    const body = "M-34 -14L-35 22Q-36 30 -44 34L-20 32Q0 36 20 32L44 34Q36 30 35 22L34 -14Q0 2 -34 -14Z"
    wood(
      b,
      [
        [-28, 14, -34, 32, -50, 35, 14, 2],
        [28, 14, 34, 32, 49, 35, 14, 2],
      ],
      1.5,
      2,
    )
    paint("Stump outline", body, "paper", 2)
    paint("Stump shade", "M8 -6Q24 -8 34 -14L35 22Q36 30 44 34L20 32Q14 30 12 20Z", "tone")
    paint(
      "Bark",
      packed(
        series(26 * b.density, () => {
          const x = r() < 0.6 ? r(6, 33) : r(-33, 6)
          const top = r(-6, 6) + Math.abs(x) * 0.12
          return wedge(x, top, x * 0.04 + r(-1, 1), r(14, 30), x > 6 ? r(0.6, 1.2) : r(0.35, 0.7), r(-1, 1))
        }),
      ),
    )
    paint("Cut face", top(1.04), "paper", 2)
    paint(
      "Rings",
      packed(
        series(Number(age), (i) => {
          const k = (i + 1) / (Number(age) + 1)
          const ring = stamp(r(-1, 1) * k, -14 + r(-0.4, 0.4), 0, 32 * k * 0.95, 9 * k * 0.95)
          return ring(
            "M-1 0Q-1 -1 0 -1Q1 -1 1 0Q1 0.95 0 0.95Q-0.95 1 -1 0ZM-0.97 0Q-0.96 0.92 0 0.92Q0.96 0.92 0.97 0Q0.98 -0.95 0 -0.96Q-0.98 -0.96 -0.97 0Z",
          )
        }),
      ),
    )
    paint("Cracks", blade(0, -14, 24, -4, 0.7, 1) + blade(0, -14, -14, 5, 0.6, -1))
    if (moss)
      paint("Moss", packed(series(18, () => blade(r(-36, 36), r(30, 34), r(-2, 2), r(-6, -2), r(0.6, 1.2), r(-1, 1)))))
    paint("Ground", blade(-52, 35, 104, 0, 1.6, -1))
  },
)

const bush = nature(
  "A low leafy bush sitting on the ground, with flowers if asked",
  [100, 60],
  { light, flowers: { kind: "flag", default: false } },
  (b, { light, flowers }) => {
    const { random: r, paint } = b
    const lobes: Lobe[] = series(8, (i) => {
      const t = i / 7
      const size = r(13, 18) * (1 - Math.abs(t - 0.5) * 0.7)
      return {
        x: (t - 0.5) * 60 + r(-4, 4),
        y: 25 - size * 0.85 - Math.sin(Math.PI * t) * 15 + r(-2, 1),
        rx: size,
        ry: size * 0.85,
      }
    }).toSorted((p, q) => p.y - q.y)
    crown(b, lobes, { light: String(light), rim: 1.5 })
    if (flowers)
      paint(
        "Flowers",
        packed(
          series(14, () => {
            const x = r(-36, 36)
            const y = r(-14, 6) * (1 - (x * x) / 2400)
            return series(5, (i) =>
              stamp(x, y, (i * Math.PI * 2) / 5, 1.6, 1.6)("M0 0Q-0.9 -1.2 0 -2Q0.9 -1.2 0 0Z"),
            ).join("")
          }),
        ),
        "paper",
        0.4,
      )
    paint("Ground shadow", "M-46 26Q0 20 46 26Q0 32 -46 26Z")
  },
)

const hedge = nature(
  "A clipped hedge block with a leafy top, a toned face and a dark foot",
  [140, 60],
  { height: range(0.5, 1, 0.75), light },
  (b, { height, light }) => {
    const { random: r, paint } = b
    const h = 52 * Number(height)
    const base = 28
    const topY = base - h
    const ragged = (x0: number, y0: number, x1: number, y1: number, n: number, out: number) =>
      series(n, (i) => {
        const t0 = i / n,
          t1 = (i + 1) / n
        const mx = x0 + ((x1 - x0) * (t0 + t1)) / 2,
          my = y0 + ((y1 - y0) * (t0 + t1)) / 2
        return (
          "Q" +
          pt(mx + r(-1, 1) * out * 0.3, my - out * r(0.6, 1.3)) +
          " " +
          pt(x0 + (x1 - x0) * t1, y0 + (y1 - y0) * t1)
        )
      }).join("")
    const outline =
      "M" +
      pt(-66, base) +
      "L" +
      pt(-66, topY + 6) +
      ragged(-66, topY + 6, -58, topY - 4, 3, 2.5) +
      ragged(-58, topY - 4, 62, topY - 4, 26, 2.6) +
      ragged(62, topY - 4, 68, topY + 4, 2, 2) +
      "L" +
      pt(68, base) +
      "Z"
    paint("Hedge", outline, "paper", 2)
    paint(
      "Top plane",
      "M" +
        pt(-62, topY + 6) +
        "L" +
        pt(64, topY + 5) +
        "L" +
        pt(64, topY + 9) +
        "Q" +
        pt(0, topY + 11) +
        " " +
        pt(-62, topY + 10) +
        "Z",
      light === "shadow" ? "tone" : "paper",
    )
    paint(
      "Face",
      "M" +
        pt(-66, topY + 9) +
        ragged(-66, topY + 9, 68, topY + 8, 24, -2.2) +
        "L" +
        pt(68, base) +
        "L" +
        pt(-66, base) +
        "Z",
      light === "sunlit" ? "tone" : "shade",
    )
    paint(
      "Foot",
      "M" +
        pt(-66, base - 7) +
        ragged(-66, base - 7, 68, base - 7, 22, -2.5) +
        "L" +
        pt(68, base) +
        "L" +
        pt(-66, base) +
        "Z",
    )
    const tuft = (x: number, y: number, s: number, up: number) =>
      series(3, (i) => {
        const a = -Math.PI / 2 + (i - 1) * 0.7 + r(-0.2, 0.2)
        return blade(x, y, Math.cos(a) * s, Math.sin(a) * s * up, s * 0.17, r(-1, 1))
      }).join("")
    paint("Leaf marks", packed(series(46 * b.density, () => tuft(r(-62, 64), r(topY - 2, topY + 7), r(2.2, 3.6), 1))))
    paint(
      "Leaf light",
      packed(series(40 * b.density, () => tuft(r(-62, 64), r(topY + 12, base - 6), r(2, 3.4), -1))),
      "paper",
    )
    paint("Ground", blade(-72, base + 0.5, 144, 0, 1.8, -1))
  },
)

const fern = nature(
  "A fern clump of arching fronds with paired leaflets",
  [110, 70],
  { fronds: range(4, 9, 6), wind },
  (b, { fronds }) => {
    const { random: r, paint, wind: gust } = b
    const n = Math.round(Number(fronds))
    const dark: string[] = [],
      lit: string[] = [],
      ribs: string[] = []
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (1.08 + (0.84 * i) / (n - 1)) + r(-0.08, 0.08) + gust * 0.2
      const length = r(42, 56) * (1 - Math.abs(i / (n - 1) - 0.5) * 0.4)
      const ex = Math.cos(a) * length,
        ey = 30 + Math.sin(a) * length * 0.5 + 18
      const cx = Math.cos(a) * length * 0.45,
        cy = 30 + Math.sin(a) * length * 1.05
      const at = (t: number) =>
        [2 * (1 - t) * t * cx + t * t * ex, (1 - t) * (1 - t) * 30 + 2 * (1 - t) * t * cy + t * t * ey] as const
      ribs.push(limb(0, 30, cx, cy, ex, ey, 1.6, 0.3, 10))
      for (let j = 2; j < 16; j++) {
        const t = j / 16
        const [x, y] = at(t)
        const [u, v] = at(t + 0.02)
        const dir = Math.atan2(v - y, u - x)
        const reach = 9 * Math.sin(Math.PI * Math.min(1, t * 1.1)) + 1
        for (const side of [-1, 1]) {
          const da = dir + side * 1.2
          ;(side * Math.cos(a) > 0 ? dark : lit).push(
            blade(x, y, Math.cos(da) * reach, Math.sin(da) * reach, 1.5, side),
          )
        }
      }
    }
    paint("Leaflets", packed(dark))
    paint("Lit leaflets", packed(lit), "paper", 0.55)
    paint("Stems", packed(ribs))
  },
)

const flowers = nature(
  "Wildflowers on thin stems among grass, daisies or bell flowers",
  [90, 70],
  { bloom: choice("daisy", "bell"), count: range(3, 12, 7), wind },
  (b, { bloom, count }) => {
    const { random: r, paint, wind: gust } = b
    const n = Math.round(Number(count))
    paint(
      "Grass",
      packed(
        series(24 * b.density, () => {
          const x = r(-40, 40)
          return blade(x, 34, x * 0.15 + gust * 10 + r(-6, 6), r(-26, -10), r(0.8, 1.6), r(-2, 2))
        }),
      ),
    )
    const heads: string[] = [],
      centres: string[] = [],
      stems: string[] = []
    for (let i = 0; i < n; i++) {
      const x = (i / Math.max(1, n - 1) - 0.5) * 70 + r(-5, 5)
      const y = r(-30, -2)
      const hx = x + gust * 8 + r(-4, 4)
      stems.push(limb(x, 34, x + (hx - x) * 0.2, (34 + y) / 2, hx, y, 1, 0.6, 6))
      stems.push(blade(x + (hx - x) * 0.5, (34 + y) / 2 + 6, r(-9, 9), r(-6, -2), 1.4, r(-2, 2)))
      if (bloom === "daisy") {
        const s = r(4, 6.5)
        heads.push(
          series(10, (k) =>
            stamp(hx, y, (k * Math.PI) / 5 + r(-0.1, 0.1), s * 0.45, s)("M0 0Q-0.9 -0.5 0 -1Q0.9 -0.5 0 0Z"),
          ).join(""),
        )
        centres.push(stamp(hx, y, 0, s * 0.3, s * 0.3)("M-1 0Q-1 -1 0 -1Q1 -1 1 0Q1 1 0 1Q-1 1 -1 0Z"))
      } else {
        const s = r(4, 6)
        heads.push(
          stamp(
            hx,
            y,
            r(-0.4, 0.4),
            s,
            s,
          )("M0 -1Q1 -1 1 0.6L0.6 0.3L0.3 0.9L0 0.4L-0.3 0.9L-0.6 0.3L-1 0.6Q-1 -1 0 -1Z"),
        )
        centres.push(stamp(hx, y, 0, s, s)("M0.2 -0.8Q0.9 -0.6 0.9 0.5L0.6 0.3L0.4 0.6Q0.6 -0.3 0.2 -0.8Z"))
      }
    }
    paint("Stems", packed(stems))
    paint("Flowers", packed(heads), "paper", 0.6)
    paint("Flower centres", packed(centres), bloom === "daisy" ? "ink" : "tone")
  },
)

const reeds = nature(
  "Reeds or rushes at the water's edge, with cattail heads",
  [70, 120],
  { wind, heads: range(0, 6, 3) },
  (b, { heads }) => {
    const { random: r, paint, wind: gust } = b
    const stalks = series(16 * b.density, (i) => {
      const x = r(-26, 26)
      const top = r(-58, -10)
      const sway = gust * 18 + r(-5, 5) + x * 0.15
      return { x, top, sway, head: i < Number(heads) }
    })
    paint(
      "Reeds",
      packed(stalks.map(({ x, top, sway }) => limb(x, 58, x + sway * 0.2, (58 + top) / 2, x + sway, top, 2, 0.2, 9))),
    )
    paint(
      "Blades",
      packed(
        series(18 * b.density, () => {
          const x = r(-28, 28)
          return limb(x, 58, x + r(-10, 10), r(10, 30), x + r(-24, 24) + gust * 14, r(-10, 30), 2.4, 0.1, 8)
        }),
      ),
    )
    const top = stalks.filter((s) => s.head)
    paint(
      "Cattails",
      packed(
        top.map(({ x, top, sway }) => {
          const hx = x + sway * 0.93,
            hy = top + 9
          return stamp(hx, hy, sway * 0.012, 2.6, 7)("M0 -1Q1 -1 1 0Q1 1 0 1Q-1 1 -1 0Q-1 -1 0 -1Z")
        }),
      ),
    )
    paint(
      "Cattail light",
      packed(top.map(({ x, top, sway }) => blade(x + sway * 0.93 - 1, top + 5, 0, 7, 0.5, 0))),
      "paper",
    )
    paint("Water line", blade(-34, 58, 68, 0, 1.4, -0.5) + blade(-22, 61, 30, 0, 0.6, 0) + blade(6, 63, 22, 0, 0.5, 0))
  },
)

export const plants = {
  "canopy-mass": canopy,
  "tree-trunk": trunk,
  "tree-stump": stump,
  bush,
  hedge,
  fern,
  wildflowers: flowers,
  "reed-clump": reeds,
}
