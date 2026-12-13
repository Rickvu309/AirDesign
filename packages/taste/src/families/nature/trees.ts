import { type Bough, type Lobe, crown, limb, packed, wood } from "./crown.js"
import { type Brush, blade, choice, nature, pt, range, series, stamp, wind } from "./ink.js"

const light = choice("dappled", "sunlit", "shadow")

function lobesOn(b: Brush, cx: number, cy: number, rx: number, ry: number, count: number, size: number) {
  const { random: r } = b
  const lobes: Lobe[] = [{ x: cx, y: cy, rx: rx * 0.55, ry: ry * 0.6 }]
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + r(-0.3, 0.3)
    const k = r(0.5, 0.78)
    const s = size * r(0.72, 1.12)
    lobes.push({ x: cx + Math.cos(a) * rx * k, y: cy + Math.sin(a) * ry * k, rx: s, ry: s * r(0.78, 0.95) })
  }
  return lobes.toSorted((p, q) => p.y - q.y)
}

const broadleaf = nature(
  "A leafy broadleaf tree with a bark trunk and a clumped, shaded crown",
  [100, 130],
  { light, form: choice("round", "tall", "spread") },
  (b, { light, form }) => {
    const { random: r } = b
    const [rx, ry, cy] = form === "tall" ? [34, 52, -18] : form === "spread" ? [50, 32, -16] : [44, 40, -22]
    const fork = cy + ry * 0.55
    const boughs: Bough[] = [
      [r(-2, 2), 65, 2, 40, 0, fork, 15, 9],
      [0, fork + 4, -rx * 0.3, fork - 4, -rx * 0.55, cy, 7, 2.5],
      [0, fork + 4, rx * 0.25, fork - 2, rx * 0.5, cy - 4, 6.5, 2.5],
      [0, fork, 1, cy + 4, r(-6, 6), cy - ry * 0.6, 6, 2],
      [-5, 63, -11, 65, -15, 66, 5, 1],
      [5, 63, 11, 64, 16, 66, 5, 1],
    ]
    wood(b, boughs)
    crown(b, lobesOn(b, 0, cy, rx, ry, form === "spread" ? 10 : 8, Math.min(rx, ry) * 0.46), { light: String(light) })
    b.paint("Root shadow", blade(-22, 66, 46, 0, 2.4, -1.5))
  },
)

const cherry = nature(
  "A cherry tree in blossom on a dark gnarled trunk, petals drifting",
  [120, 110],
  { petals: range(0, 1, 0.5), bloom: range(0.4, 1, 0.85) },
  (b, { petals, bloom }) => {
    const { random: r, paint } = b
    const k = Number(bloom)
    const boughs: Bough[] = [
      [-4, 55, 4, 30, -4, 10, 13, 8],
      [-4, 12, -20, 8, -40, -8, 7, 2],
      [-3, 12, 18, 12, 38, -2, 7, 2],
      [-4, 14, -6, -8, 4, -26, 6, 2],
      [-22, 6, -30, -2, -48, 2, 3, 1],
      [20, 8, 32, 4, 50, 8, 3, 1],
    ]
    paint("Limb outline", packed(boughs.map(([a, b2, c, d, e, f, w0, w1]) => limb(a, b2, c, d, e, f, w0 + 3, w1 + 3))))
    paint("Limbs", packed(boughs.map(([a, b2, c, d, e, f, w0, w1]) => limb(a, b2, c, d, e, f, w0, w1))), "shade")
    paint(
      "Bark rings",
      packed(series(14, () => blade(r(-9, 2), r(14, 52), r(5, 9), r(-1, 1), r(0.3, 0.7), r(-1, 1)))),
      "paper",
    )
    const lobes = lobesOn(b, 0, -14, 52, 26, 11, 15 * k + 3)
    crown(b, lobes, { leaf: "blossom", rim: 1.3, light: "sunlit", dark: 0.45 })
    const flower = (x: number, y: number, s: number) =>
      series(5, (i) =>
        stamp(
          x,
          y,
          (i * Math.PI * 2) / 5 + 0.3,
          s,
          s,
        )("M0 0Q-0.9 -1.2 -0.4 -2Q0 -1.7 0 -1.6Q0 -1.7 0.4 -2Q0.9 -1.2 0 0Z"),
      ).join("")
    paint(
      "Blossoms",
      packed(
        lobes.flatMap((l) =>
          series(5 * b.density, () => {
            const a = r(-2.9, -0.2)
            const q = r(0.3, 0.85)
            return flower(l.x + l.rx * q * Math.cos(a), l.y + l.ry * q * Math.sin(a), r(1.2, 1.9))
          }),
        ),
      ),
      "paper",
      0.35,
    )
    const drift = series(Math.round(Number(petals) * 16 * b.density), () =>
      stamp(
        r(-58, 58),
        r(12, 54),
        r(0, 6),
        1.5,
        1.9,
      )("M0 -1.4Q1.3 -1.8 1.1 0.2Q0.6 1.4 0 1.6Q-0.6 1.4 -1.1 0.2Q-1.3 -1.8 0 -1.4L0 -0.6Z"),
    )
    paint("Petals", packed(drift), "paper", 0.4)
  },
)

const pine = nature(
  "A Japanese black pine: a leaning twisted trunk under flat cloud pads",
  [120, 110],
  { lean: range(-1, 1, 0.4), pads: range(3, 7, 5) },
  (b, { lean, pads }) => {
    const { random: r } = b
    const l = Number(lean) * 22
    const n = Math.round(Number(pads))
    const top = [l * 1.4, -38] as const
    const boughs: Bough[] = [[0, 55, l * 0.2 - 10, 20, top[0], top[1], 12, 5]]
    const lobes: Lobe[] = []
    for (let i = 0; i < n; i++) {
      const t = i / Math.max(1, n - 1)
      const side = i % 2 ? 1 : -1
      const y = 18 - t * 54
      const x0 = l * (1 - t) * 0.5 + l * 1.4 * t * t
      const reach = (40 - 20 * t) * r(0.8, 1.1)
      const x = x0 + side * reach * 0.6
      boughs.push([x0, y + 2, x0 + side * reach * 0.3, y + 4 + r(-4, 4), x, y + 2, 5 - 2 * t, 1.5])
      lobes.push({ x, y: y - 3, rx: reach * 0.55, ry: 8 + r(0, 3) })
      if (r() < 0.6) lobes.push({ x: x + side * reach * 0.35, y: y - 1, rx: reach * 0.3, ry: 6 })
    }
    lobes.push({ x: top[0], y: top[1] - 2, rx: 18, ry: 9 })
    wood(b, boughs, 1.6, 14)
    crown(b, lobes, { leaf: "needle", rim: 1.5, light: "dappled", dark: 1.15 })
  },
)

const fir = nature(
  "A tall conifer in drooping tiers with needle fringes and a dark underside",
  [70, 130],
  { tiers: range(4, 9, 6), light },
  (b, { tiers, light }) => {
    const { random: r, paint } = b
    const n = Math.round(Number(tiers))
    paint("Trunk", limb(0, 65, 1, 50, 0, 38, 8, 6))
    const tiersOf = series(n, (i) => {
      const t = (i + 1) / n
      const top = -64 + 100 * (i / n) * 0.86
      const bottom = -60 + 104 * t
      const above = i === 0 ? top + 4 : -60 + (104 * i) / n + 2
      const half = 5 + 29 * t
      const teeth = 5 + i * 2
      const drop = series(teeth, () => [r(-1, 1), r(2.5, 5), r(0, 1.5)] as const)
      const fringe = (grow: number) =>
        drop
          .map(([jx, jy, jz], j) => {
            const u = (teeth - j - 0.5) / teeth
            const sag = Math.sin(Math.PI * u) * 3.5
            const end = -half - grow + ((2 * half + 2 * grow) * (teeth - j - 1)) / teeth
            return (
              "Q" +
              pt(-half + 2 * half * u + jx, bottom + grow + jy - sag) +
              " " +
              pt(end, bottom + grow - sag - (j === teeth - 1 ? 0 : jz))
            )
          })
          .join("")
      const side = (s: number, grow: number, y: number) => pt(s * (half * 0.55 + grow), y)
      const outline = (grow: number) =>
        "M" +
        pt(0, top - grow * 1.5) +
        "Q" +
        side(1, grow, (top + bottom) / 2 + 2) +
        " " +
        pt(half + grow, bottom + grow) +
        fringe(grow) +
        "Q" +
        side(-1, grow, (top + bottom) / 2 + 2) +
        " " +
        pt(0, top - grow * 1.5) +
        "Z"
      const from = light === "shadow" ? -half * 0.6 : light === "sunlit" ? half * 0.35 : 0
      const k = (above - top) / Math.max(1, bottom - top)
      const shade =
        "M" +
        pt(from * k + 1, above) +
        "L" +
        pt(half * (0.25 + 0.75 * k), above) +
        "L" +
        pt(half - 1, bottom - 1) +
        "L" +
        pt(from, bottom - 4) +
        "Z"
      const under =
        "M" +
        pt(half, bottom) +
        fringe(0).replace(/Q[^Q]*$/, "") +
        "L" +
        pt(-half, bottom) +
        "Q" +
        pt(0, bottom - 6 - (bottom - top) * 0.12) +
        " " +
        pt(half, bottom) +
        "Z"
      const needles = series(9 * b.density + i, () => {
        const v = r(0.3, 0.92)
        const y = above + (bottom - above) * v
        const x = (r() * 2 - 1) * half * ((y - top) / (bottom - top)) * 0.8
        return blade(x, y, x * 0.18 + r(-1, 1), r(3, 6.5), 0.5, 0)
      })
      return { outline, shade, under, needles }
    })
    paint("Tiers outline", packed(tiersOf.map((tier) => tier.outline(1.5))))
    paint("Tiers", packed(tiersOf.map((tier) => tier.outline(0))), "paper")
    paint("Tier shade", packed(tiersOf.map((tier) => tier.shade)), "tone")
    paint("Tier undersides", packed(tiersOf.map((tier) => tier.under)))
    paint("Needles", packed(tiersOf.flatMap((tier) => tier.needles)))
  },
)

const palm = nature(
  "A coconut palm with a ringed curving trunk and arching fronds",
  [110, 130],
  { lean: range(-1, 1, 0.35), fronds: range(5, 9, 7), wind },
  (b, { lean, fronds }) => {
    const { random: r, paint, wind: gust } = b
    const l = Number(lean) * 30
    const head = [l, -36] as const
    paint("Trunk outline", limb(0, 65, l * 0.1, 10, head[0], head[1], 13, 8))
    paint("Trunk", limb(0, 65, l * 0.1, 10, head[0], head[1], 10, 5.2), "paper")
    paint("Trunk shade", limb(2.3, 65, l * 0.1 + 2, 10, head[0] + 1.3, head[1], 4.5, 2.4), "tone")
    paint(
      "Trunk rings",
      packed(
        series(17, (i) => {
          const t = i / 17
          const u = 1 - t
          const x = u * u * 0 + 2 * u * t * l * 0.1 + t * t * head[0]
          const y = u * u * 65 + 2 * u * t * 10 + t * t * head[1]
          const w = 5 - 2.4 * t
          return (
            "M" +
            pt(x - w, y) +
            "Q" +
            pt(x, y + 2.6) +
            " " +
            pt(x + w, y - 0.6) +
            "L" +
            pt(x + w, y + 0.6) +
            "Q" +
            pt(x, y + 3.6) +
            " " +
            pt(x - w, y + 0.8) +
            "Z"
          )
        }),
      ),
    )
    const n = Math.round(Number(fronds))
    const leaves: string[] = []
    const spines: string[] = []
    const shades: string[] = []
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (1.05 + (0.9 * i) / (n - 1)) + r(-0.1, 0.1) + gust * 0.25
      const length = r(40, 54)
      const ex = head[0] + Math.cos(a) * length,
        ey = head[1] + Math.sin(a) * length * 0.45 + 26
      const cx = head[0] + Math.cos(a) * length * 0.55,
        cy = head[1] + Math.sin(a) * length * 0.9 - 6
      const at = (t: number) =>
        [
          (1 - t) * (1 - t) * head[0] + 2 * (1 - t) * t * cx + t * t * ex,
          (1 - t) * (1 - t) * head[1] + 2 * (1 - t) * t * cy + t * t * ey,
        ] as const
      spines.push(limb(head[0], head[1], cx, cy, ex, ey, 2.4, 0.4, 10))
      for (let j = 1; j < 15; j++) {
        const t = j / 15
        const [x, y] = at(t)
        const [u, v] = at(t + 0.02)
        const dir = Math.atan2(v - y, u - x)
        const reach = 15 * Math.sin(Math.PI * (0.15 + 0.85 * t)) * r(0.85, 1.1)
        for (const side of [-1, 1]) {
          const da = dir + side * 1.05 + 0.5
          const leaf = blade(
            x,
            y,
            Math.cos(da) * reach,
            Math.abs(Math.sin(da)) * reach + 3,
            side > 0 ? 1.4 : 2.4,
            side * 1.5,
          )
          ;(side > 0 ? shades : leaves).push(leaf)
        }
      }
    }
    paint("Frond shade", packed(shades))
    paint("Fronds", packed(leaves), "paper", 0.7)
    paint("Frond ribs", packed(spines))
    paint(
      "Coconuts",
      packed(
        series(4, (i) =>
          stamp(
            head[0] + (i - 1.5) * 4.6,
            head[1] + 4 + (i % 2) * 3,
            0,
            3.2,
            3.2,
          )("M-1 0Q-1 -1 0 -1Q1 -1 1 0Q1 1 0 1Q-1 1 -1 0Z"),
        ),
      ),
    )
  },
)

const willow = nature(
  "A weeping willow with long trailing strands that sway in the wind",
  [120, 130],
  { wind, strands: range(0.5, 1.5, 1) },
  (b, { strands }) => {
    const { random: r, paint, wind: gust } = b
    wood(b, [
      [0, 65, -2, 35, 2, 6, 14, 8],
      [1, 10, -14, -2, -30, -26, 6, 2],
      [2, 10, 16, 0, 30, -28, 6, 2],
      [2, 8, 3, -10, 0, -40, 5, 2],
    ])
    crown(b, lobesOn(b, 0, -36, 40, 16, 7, 14), { leaf: "fine", rim: 1.2, light: "dappled", dark: 0.7 })
    const strand = () => {
      const x = r(-48, 48)
      const y = -40 + r(-4, 16) * (1 - (x * x) / 3500)
      const out = (x / 50) * r(4, 10)
      const length = r(42, 92) * (1 - (x * x) / 6400)
      const sway = gust * 20 + r(-3, 3)
      const at = (t: number) => [x + out * Math.sin(t * Math.PI * 0.5) + sway * t * t, y + length * t] as const
      const stem = limb(x, y, x + out, y + length * 0.45, ...at(1), 0.9, 0.15, 10)
      const leaves = series(Math.round(length / 7), (j) => {
        const t = (j + 0.6) / (length / 7 + 0.4)
        const [px, py] = at(t)
        const side = j % 2 ? 1 : -1
        return blade(px, py, side * r(1.6, 3), r(4, 7), r(0.8, 1.3), side)
      }).join("")
      return { stem, leaves, dark: r() < 0.55 }
    }
    const all = series(40 * Number(strands), strand)
    paint("Strands", packed(all.filter((s) => s.dark).map((s) => s.stem + s.leaves)))
    paint("Strand light", packed(all.filter((s) => !s.dark).map((s) => s.leaves)), "paper", 0.45)
    paint("Strand stems", packed(all.filter((s) => !s.dark).map((s) => s.stem)))
  },
)

const bare = nature(
  "A bare winter tree with forking branches, snow along the limbs if asked",
  [110, 130],
  { forks: range(2, 5, 4), snow: { kind: "flag", default: false } },
  (b, { forks, snow }) => {
    const { random: r, paint } = b
    const boughs: Bough[] = []
    const grow = (x: number, y: number, a: number, length: number, w: number, depth: number) => {
      const ex = x + Math.cos(a) * length,
        ey = y + Math.sin(a) * length
      const bend = r(-0.3, 0.3)
      boughs.push([
        x,
        y,
        x + Math.cos(a + bend) * length * 0.5,
        y + Math.sin(a + bend) * length * 0.5,
        ex,
        ey,
        w,
        depth <= 0 ? 0.5 : w * 0.62,
      ])
      if (depth <= 0) return
      const split = r(0.32, 0.6)
      grow(ex, ey, a - split + r(-0.1, 0.1), length * r(0.62, 0.8), w * 0.62, depth - 1)
      grow(ex, ey, a + split + r(-0.1, 0.1), length * r(0.62, 0.8), w * 0.6, depth - 1)
      if (depth > 1 && r() < 0.5) grow(ex, ey, a + r(-0.15, 0.15), length * 0.5, w * 0.5, depth - 2)
    }
    grow(0, 65, -Math.PI / 2 + r(-0.06, 0.06), 42, 15, Math.round(Number(forks)))
    wood(b, boughs, 1.2, 12)
    if (snow)
      paint(
        "Snow",
        packed(
          boughs
            .filter(([x0, y0, , , x1, y1]) => Math.abs(y1 - y0) < Math.abs(x1 - x0) * 1.6)
            .map(([x0, y0, cx, cy, x1, y1, w0, w1]) =>
              limb(x0, y0 - w0 * 0.55, cx, cy - w0 * 0.7, x1, y1 - w1 * 0.5, w0 * 0.8, 0.4),
            ),
        ),
        "paper",
        0.8,
      )
  },
)

const bamboo = nature(
  "A clump of bamboo: tall jointed culms with leaf sprays",
  [90, 140],
  { stalks: range(3, 8, 5), wind },
  (b, { stalks }) => {
    const { random: r, paint, wind: gust } = b
    const n = Math.round(Number(stalks))
    const culms = series(n, (i) => {
      const x = (i / Math.max(1, n - 1) - 0.5) * 40 + r(-4, 4)
      const top = -70 + r(0, 18)
      const sway = gust * 16 + r(-6, 6)
      const w = r(4.5, 7)
      return { x, top, sway, w, front: i % 2 === 1 }
    })
    const at = (c: (typeof culms)[number], t: number) => [c.x + c.sway * t * t, 70 + (c.top - 70) * t] as const
    for (const pass of [false, true]) {
      const set = culms.filter((c) => c.front === pass)
      paint(
        "Culm outline",
        packed(
          set.map((c) =>
            limb(c.x, 70, c.x + c.sway * 0.1, (70 + c.top) / 2, c.x + c.sway, c.top, c.w + 2.6, c.w * 0.5 + 2.4),
          ),
        ),
      )
      paint(
        "Culms",
        packed(
          set.map((c) => limb(c.x, 70, c.x + c.sway * 0.1, (70 + c.top) / 2, c.x + c.sway, c.top, c.w, c.w * 0.5)),
        ),
        "paper",
      )
      paint(
        "Culm shade",
        packed(
          set.map((c) =>
            limb(
              c.x + c.w * 0.25,
              70,
              c.x + c.sway * 0.1 + c.w * 0.2,
              (70 + c.top) / 2,
              c.x + c.sway + c.w * 0.12,
              c.top,
              c.w * 0.4,
              c.w * 0.2,
            ),
          ),
        ),
        pass ? "tone" : "shade",
      )
      paint(
        "Nodes",
        packed(
          set.flatMap((c) =>
            series(7, (j) => {
              const [x, y] = at(c, (j + 0.6) / 7.4)
              const w = c.w * (1 - ((j + 0.6) / 7.4) * 0.5) * 0.5 + 0.8
              return (
                "M" +
                pt(x - w, y) +
                "Q" +
                pt(x, y + 1.6) +
                " " +
                pt(x + w, y) +
                "L" +
                pt(x + w, y + 1.1) +
                "Q" +
                pt(x, y + 2.8) +
                " " +
                pt(x - w, y + 1.1) +
                "Z"
              )
            }),
          ),
        ),
      )
    }
    const leaf = "M0 0Q5 -1.7 16 0.4Q5 1.7 0 0Z"
    const sprays = (dark: boolean) =>
      packed(
        culms.flatMap((c) =>
          series(4, (j) => {
            const [x, y] = at(c, 0.5 + j * 0.13)
            const side = j % 2 ? 1 : -1
            const tx = x + side * r(6, 12),
              ty = y + r(-4, 2)
            const twig = blade(x, y, tx - x, ty - y, 0.5, 0)
            const fan = series(5, (k) => {
              const a = Math.PI / 2 - side * (0.35 + k * 0.22) + r(-0.12, 0.12) + gust * 0.4
              return r() < 0.5 === dark ? stamp(tx, ty, a, r(0.9, 1.25), r(0.9, 1.1))(leaf) : ""
            }).join("")
            return (dark ? twig : "") + fan
          }),
        ),
      )
    paint("Leaves", sprays(true))
    paint("Leaf light", sprays(false), "paper", 0.7)
  },
)

export const trees = {
  "broadleaf-tree": broadleaf,
  "cherry-tree": cherry,
  "pine-tree": pine,
  "fir-tree": fir,
  "palm-tree": palm,
  "willow-tree": willow,
  "bare-tree": bare,
  "bamboo-clump": bamboo,
}
