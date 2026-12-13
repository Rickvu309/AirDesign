import { type Brush, pt, series } from "./ink.js"

export type Lobe = { readonly x: number; readonly y: number; readonly rx: number; readonly ry: number }
type Leafing = "broad" | "needle" | "blossom" | "fine"
type Crown = { readonly leaf?: Leafing; readonly rim?: number; readonly light?: string; readonly dark?: number }

export function packed(paths: readonly string[], limit = 3800): readonly string[] {
  const out: string[] = []
  let cost = limit
  for (const path of paths) {
    const own = (path.match(/[LM]/g)?.length ?? 0) * 16 + (path.match(/[QC]/g)?.length ?? 0) * 48 + 1
    if (cost + own > limit) {
      out.push("")
      cost = 0
    }
    out[out.length - 1] += path
    cost += own
  }
  return out
}

function profile(b: Brush, count: number, leaf: Leafing) {
  const wave = b.random(0, 6)
  const lumps = leaf === "blossom" ? 4 : 5
  return series(count, (i) => {
    const a = (i / count) * Math.PI * 2
    return b.random(0.9, 1) + Math.sin(lumps * a + wave) * 0.07
  })
}

export function wedge(x: number, y: number, u: number, v: number, width: number, bend = 0) {
  const length = Math.hypot(u, v) || 1
  const [nx, ny] = [(-v / length) * width, (u / length) * width]
  const [mx, my] = [x + u * 0.5 + (-v / length) * bend, y + v * 0.5 + (u / length) * bend]
  return (
    "M" +
    pt(x - nx, y - ny) +
    "L" +
    pt(mx - nx * 0.7, my - ny * 0.7) +
    "L" +
    pt(x + u, y + v) +
    "L" +
    pt(mx + nx * 0.7, my + ny * 0.7) +
    "L" +
    pt(x + nx, y + ny) +
    "Z"
  )
}

function rimOf(lobe: Lobe, radii: readonly number[], leaf: Leafing, scale = 1, grow = 0, dx = 0, dy = 0) {
  const n = radii.length
  const at = (i: number, k = 1) => {
    const a = (i / n) * Math.PI * 2
    const j = Math.floor(i)
    const f = i - j
    const r = (radii[j % n]! * (1 - f) + radii[(j + 1) % n]! * f) * scale * k
    return [lobe.x + dx + (lobe.rx * r + grow) * Math.cos(a), lobe.y + dy + (lobe.ry * r + grow) * Math.sin(a)] as const
  }
  const bulge = leaf === "blossom" ? 1.16 : leaf === "needle" ? 1.07 : leaf === "fine" ? 1.06 : 1.11
  let d = "M" + pt(...at(0))
  for (let i = 0; i < n; i++) {
    const tip = at(i + 0.5, bulge)
    if (leaf === "needle" || leaf === "fine") d += "L" + pt(...tip) + "L" + pt(...at(i + 1))
    else d += "Q" + pt(...tip) + " " + pt(...at(i + 1))
  }
  return d + "Z"
}

export function crown(
  b: Brush,
  lobes: readonly Lobe[],
  { leaf = "broad", rim = 1.6, light = "dappled", dark = 1 }: Crown,
) {
  const { random: r, paint, density } = b
  const count = leaf === "blossom" ? 11 : leaf === "fine" ? 30 : leaf === "needle" ? 56 : 13
  const shapes = lobes.map((lobe) => ({ lobe, radii: profile(b, count, leaf) }))
  const lift = light === "sunlit" ? 0.12 : light === "shadow" ? -0.18 : 0
  const ys = lobes.map((l) => l.y)
  const low = Math.min(...ys),
    high = Math.max(...ys)
  paint("Crown outline", packed(shapes.map(({ lobe, radii }) => rimOf(lobe, radii, leaf, 1, rim))))
  paint("Crown", packed(shapes.map(({ lobe, radii }) => rimOf(lobe, radii, leaf))), "paper")
  const crescent = (lobe: Lobe, radii: readonly number[], depth: number) => {
    const n = radii.length
    const reach = (a: number) => {
      const i = ((((a / (Math.PI * 2)) % 1) + 1) % 1) * n
      const j = Math.floor(i)
      return radii[j % n]! * (1 - (i - j)) + radii[(j + 1) % n]! * (i - j)
    }
    const spot = (a: number, k: number, lift: number) =>
      [lobe.x + lobe.rx * reach(a) * k * Math.cos(a), lobe.y + lobe.ry * reach(a) * k * Math.sin(a) - lift] as const
    const edge = 0.32
    const outer = series(13, (i) => pt(...spot(-edge + ((Math.PI + 2 * edge) * i) / 12, 0.985, 0)))
    const bumps = Math.max(3, Math.round(lobe.rx / 9))
    const rise = (a: number) => Math.max(0, Math.sin(a) + 0.3) * depth * 2 * lobe.ry * (1 + 0.45 * Math.cos(a))
    let inner = ""
    for (let i = bumps; i > 0; i--) {
      const a = -edge + ((Math.PI + 2 * edge) * (i - 0.5)) / bumps
      const b2 = -edge + ((Math.PI + 2 * edge) * (i - 1)) / bumps
      const [cx, cy] = spot(a, 0.9, rise(a))
      const [ex, ey] = spot(b2, i === 1 ? 0.985 : 0.9, i === 1 ? 0 : rise(b2))
      inner += "Q" + pt(cx + r(-1, 1), cy + depth * lobe.ry * r(0.5, 0.95)) + " " + pt(ex, ey)
    }
    return "M" + outer.join("L") + inner + "Z"
  }
  const tones = shapes.map(({ lobe, radii }) => crescent(lobe, radii, (0.5 + lift * -1.2) * Math.min(1.2, dark + 0.3)))
  paint("Half light", packed(tones), "tone")
  const under = shapes.map(({ lobe, radii }) => {
    const depth = (lobe.y - low) / Math.max(1, high - low)
    return crescent(lobe, radii, (0.2 + 0.12 * depth - lift * 0.6) * dark)
  })
  paint("Underside", packed(under), dark > 0.9 ? "ink" : "shade")
  const tuft = (x: number, y: number, size: number, turn: number) =>
    series(leaf === "needle" ? 4 : 3, (i) => {
      const a = turn + (i - 1) * (leaf === "needle" ? 0.32 : 0.62) + r(-0.2, 0.2)
      const s = size * r(0.65, 1.1)
      return wedge(x, y, s * Math.cos(a), s * Math.sin(a), size * (leaf === "needle" ? 0.07 : 0.16), r(-0.5, 0.5))
    }).join("")
  const marks: string[] = []
  const cuts: string[] = []
  const arcs: string[] = []
  for (const { lobe } of shapes) {
    const size = Math.min(lobe.rx, lobe.ry) * 0.2
    const n = Math.round(6 * density * Math.min(2.2, Math.max(0.6, lobe.rx / 22)))
    for (let i = 0; i < n; i++) {
      const a = r(-2.9, 0.4)
      const k = r(0.3, 0.86)
      const x = lobe.x + lobe.rx * k * Math.cos(a),
        y = lobe.y + lobe.ry * k * Math.sin(a)
      marks.push(tuft(x, y, size, a + Math.PI / 2 + r(-0.5, 0.5)))
    }
    for (let i = 0; i < Math.round(n * 0.4); i++) {
      const a = r(0.5, 2.3)
      const k = r(0.6, 0.92)
      cuts.push(
        tuft(lobe.x + lobe.rx * k * Math.cos(a), lobe.y + lobe.ry * k * Math.sin(a), size * 0.8, a - Math.PI / 2),
      )
    }
    const from = Math.PI * r(1.02, 1.12),
      to = Math.PI * r(1.4, 1.55)
    const arc = (k: number, w: number) =>
      series(9, (i) => {
        const a = from + ((to - from) * i) / 8
        const t = Math.sin((Math.PI * i) / 8)
        return pt(lobe.x + (lobe.rx * k - w * t) * Math.cos(a), lobe.y + (lobe.ry * k - w * t) * Math.sin(a))
      })
    const outer = arc(0.93, 0)
    const inner = arc(0.93, rim * 0.9).toReversed()
    arcs.push("M" + outer.join("L") + "L" + inner.join("L") + "Z")
  }
  paint("Clumps", packed(arcs))
  paint("Leaf marks", packed(marks))
  paint("Leaf light", packed(cuts), "paper")
}

export function limb(
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  w0: number,
  w1: number,
  steps = 8,
) {
  const at = (t: number) =>
    [
      (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1,
      (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1,
    ] as const
  const left: string[] = [],
    right: string[] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const [x, y] = at(t)
    const [u, v] = at(Math.min(1, t + 0.01)),
      [p, q] = at(Math.max(0, t - 0.01))
    const length = Math.hypot(u - p, v - q) || 1
    const nx = -(v - q) / length,
      ny = (u - p) / length
    const w = (w0 + (w1 - w0) * t) / 2
    left.push(pt(x + nx * w, y + ny * w))
    right.push(pt(x - nx * w, y - ny * w))
  }
  return "M" + left.join("L") + "L" + right.toReversed().join("L") + "Z"
}

export type Bough = readonly [number, number, number, number, number, number, number, number]

export function wood(b: Brush, boughs: readonly Bough[], rim = 1.6, bark = 10) {
  const shaped = (grow: number, shift = 0, narrow = 1) =>
    packed(
      boughs.map(([x0, y0, cx, cy, x1, y1, w0, w1]) => {
        const s0 = shift * w0,
          s1 = shift * w1
        return limb(x0 + s0, y0, cx + (s0 + s1) / 2, cy, x1 + s1, y1, w0 * narrow + grow, w1 * narrow + grow)
      }),
    )
  b.paint("Limb outline", shaped(rim * 2))
  b.paint("Limbs", shaped(0), "paper")
  b.paint("Limb shade", shaped(0, 0.26, 0.48), "tone")
  b.paint(
    "Bark",
    packed(
      boughs.flatMap(([x0, y0, , , x1, y1, w0, w1]) =>
        w0 > 3 ? barkOn(b, x0, y0, x1, y1, w0, w1, Math.round(bark * Math.min(2, w0 / 8))) : [],
      ),
    ),
  )
}

export function barkOn(
  b: Brush,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  w0: number,
  w1: number,
  count: number,
) {
  const { random: r } = b
  return series(count * b.density, () => {
    const t = r(0.05, 0.95)
    const side = r() < 0.7 ? r(0.15, 0.48) : r(-0.45, 0.1)
    const w = w0 + (w1 - w0) * t
    const x = x0 + (x1 - x0) * t + side * w,
      y = y0 + (y1 - y0) * t
    const length = r(0.08, 0.2) * Math.hypot(x1 - x0, y1 - y0)
    const dx = ((x1 - x0) / Math.hypot(x1 - x0, y1 - y0)) * length,
      dy = ((y1 - y0) / Math.hypot(x1 - x0, y1 - y0)) * length
    return wedge(x, y, dx, dy, Math.min(0.9, w * r(0.02, 0.05)), r(-1, 1))
  })
}

export function along(points: readonly (readonly [number, number])[], width: number): string {
  if (points.length > 90)
    return series(Math.ceil((points.length - 1) / 80), (i) => along(points.slice(i * 80, i * 80 + 81), width)).join("")
  const n = points.length
  const side = (s: number) =>
    points.map(([x, y], i) => {
      const [p, q] = points[Math.max(0, i - 1)]!,
        [u, v] = points[Math.min(n - 1, i + 1)]!
      const length = Math.hypot(u - p, v - q) || 1
      const taper = Math.min(1, (Math.min(i, n - 1 - i) + 0.4) / 3)
      const w = (width / 2) * taper * s
      return pt(x - ((v - q) / length) * w, y + ((u - p) / length) * w)
    })
  return "M" + side(1).join("L") + "L" + side(-1).toReversed().join("L") + "Z"
}
