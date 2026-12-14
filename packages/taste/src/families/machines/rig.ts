import type { Paint, Values } from "../shapes/index.js"
import { band, fine, heavy, lerp, lines, mid, oval, poly, pts, spread, swell, type Pen, type Point } from "./ink.js"

export type Frame = { readonly at: (x: number, y: number) => Point; readonly k: number }
export type Palette = { readonly base: Paint; readonly side: Paint; readonly deep: Paint; readonly cut: Paint }

export const frame = (ox: number, oy: number, k = 1, degrees = 0, around: Point = [0, 0], grow = 1): Frame => {
  const t = (degrees * Math.PI) / 180,
    c = Math.cos(t),
    s = Math.sin(t)
  return {
    k,
    at: (x, y) => {
      const u = x - around[0],
        v = y - around[1]
      return [ox + (around[0] + (u * c - v * s) * grow) * k, oy + (around[1] + (u * s + v * c) * grow) * k]
    },
  }
}

export const palette = (v: Values): Palette =>
  v.plating === "dark"
    ? { base: "shade", side: "ink", deep: "ink", cut: "paper" }
    : { base: "paper", side: "tone", deep: "shade", cut: "ink" }

const map = (f: Frame, points: readonly Point[]) => points.map(([x, y]) => f.at(x, y))
const P = (f: Frame, text: string) => map(f, pts(text))
export const F = (f: Frame, text: string) => poly(P(f, text))
export const O = (f: Frame, x: number, y: number, rx: number, ry = rx) => {
  const [cx, cy] = f.at(x, y)
  return oval(cx, cy, rx * f.k, ry * f.k)
}
export const L = (f: Frame, text: string) => {
  const p = P(f, text)
  return spread(p.length / 2, (i) => lines([p[2 * i]!, p[2 * i + 1]!]))
}
const shineOf = (p: Pen, f: Frame, from: Point, to: Point, w: number) =>
  p.taper("Plate shine", swell(map(f, [from, lerp(from, to, 0.5), to]), w * f.k), "paper")

export function limb(p: Pen, f: Frame, a: Point, b: Point, wa: number, wb: number, c: Palette, name: string) {
  const [l1, l2, r2, r1] = band(a, b, wa, wb)
  p.face(name, poly(map(f, [l1, l2, r2, r1])), c.base, heavy)
  p.fill(name + " shadow", poly(map(f, [lerp(r1, l1, 0.3), lerp(r2, l2, 0.3), r2, r1])), c.side)
  p.line(name + " edge", poly(map(f, [lerp(r1, l1, 0.3), lerp(r2, l2, 0.3)]), false), fine)
  p.line(name + " seam", poly(map(f, [lerp(l1, l2, 0.42), lerp(r1, r2, 0.42)]), false), mid)
  p.line(
    name + " panel",
    poly(map(f, [lerp(lerp(l1, r1, 0.16), lerp(l2, r2, 0.16), 0.5), lerp(l2, r2, 0.16)]), false),
    fine,
  )
  shineOf(p, f, lerp(l1, r1, 0.12), lerp(lerp(l1, l2, 0.38), lerp(r1, r2, 0.38), 0.12), Math.min(wa, wb) * 0.12)
}

export function greave(
  p: Pen,
  f: Frame,
  a: Point,
  b: Point,
  wa: number,
  wm: number,
  wb: number,
  c: Palette,
  name: string,
) {
  const m = lerp(a, b, 0.4)
  const [a1, m1, m2, a2] = band(a, m, wa, wm)
  const [, b1, b2] = band(m, b, wm, wb)
  const outline = [a1, m1, b1, b2, m2, a2]
  p.face(name, poly(map(f, outline)), c.base, heavy)
  p.fill(name + " shadow", poly(map(f, [lerp(a2, a1, 0.35), lerp(m2, m1, 0.3), lerp(b2, b1, 0.3), b2, m2, a2])), c.side)
  p.line(name + " ridge", poly(map(f, [lerp(a1, a2, 0.5), lerp(m1, m2, 0.5), lerp(b1, b2, 0.5)]), false), mid)
  p.line(name + " bevel", poly(map(f, [lerp(a1, a2, 0.15), lerp(m1, m2, 0.12), lerp(b1, b2, 0.15)]), false), fine)
  const v1 = lerp(m1, b1, 0.45),
    v2 = lerp(m2, b2, 0.45)
  p.line(
    name + " vents",
    spread(3, (_, t) =>
      poly(
        map(f, [
          lerp(lerp(v1, v2, 0.58), lerp(m1, m2, 0.58), -0.1 - t * 0.25),
          lerp(lerp(v1, v2, 0.86), lerp(m1, m2, 0.86), -0.1 - t * 0.25),
        ]),
        false,
      ),
    ),
    mid,
  )
  shineOf(p, f, lerp(a1, a2, 0.08), lerp(m1, m2, 0.1), Math.min(wa, wb) * 0.1)
}

export function joint(p: Pen, f: Frame, [x, y]: Point, r: number, c: Palette) {
  p.face("Joint", O(f, x, y, r), c.deep, mid)
  p.line("Joint ring", O(f, x, y, r * 0.62), fine, "paper")
  p.fill("Joint bolt", O(f, x, y, r * 0.24))
}

export function piston(p: Pen, f: Frame, a: Point, b: Point, w: number) {
  const m = lerp(a, b, 0.55)
  p.face("Piston sleeve", poly(map(f, band(a, m, w * 1.5))), "shade", fine)
  p.face("Piston rod", poly(map(f, band(m, b, w))), "paper", fine)
  p.fill("Piston ends", O(f, a[0], a[1], w * 0.9) + O(f, b[0], b[1], w * 0.9))
}

export function knee(p: Pen, f: Frame, [x, y]: Point, w: number, c: Palette) {
  p.face(
    "Knee guard",
    F(
      f,
      `${x - w} ${y - 4} ${x} ${y - w * 0.9} ${x + w} ${y - 4} ${x + w * 0.7} ${y + w * 0.6} ${x - w * 0.7} ${y + w * 0.6}`,
    ),
    c.base,
    heavy,
  )
  p.fill(
    "Knee shade",
    F(f, `${x} ${y - w * 0.9} ${x + w} ${y - 4} ${x + w * 0.7} ${y + w * 0.6} ${x} ${y + w * 0.6}`),
    c.side,
  )
  p.line("Knee ridge", L(f, `${x} ${y - w * 0.9} ${x} ${y + w * 0.6}`), mid)
  shineOf(p, f, [x - w * 0.7, y - 4], [x - 2, y - w * 0.7], 2)
}

export function foot(p: Pen, f: Frame, [x, y]: Point, w: number, c: Palette, lifted = false) {
  const h = lifted ? w * 0.5 : w * 0.8
  p.face(
    "Ankle",
    F(f, `${x - w * 0.4} ${y - 4} ${x + w * 0.4} ${y - 4} ${x + w * 0.5} ${y + h * 0.4} ${x - w * 0.5} ${y + h * 0.4}`),
    c.deep,
    mid,
  )
  p.face(
    "Foot",
    F(
      f,
      `${x - w * 0.5} ${y + h * 0.3} ${x + w * 0.5} ${y + h * 0.3} ${x + w * 0.85} ${y + h} ${x - w * 0.85} ${y + h}`,
    ),
    c.base,
    heavy,
  )
  p.fill(
    "Foot shade",
    F(
      f,
      `${x + w * 0.15} ${y + h * 0.3} ${x + w * 0.5} ${y + h * 0.3} ${x + w * 0.85} ${y + h} ${x + w * 0.3} ${y + h}`,
    ),
    c.side,
  )
  p.face(
    "Toe cap",
    F(
      f,
      `${x - w * 0.3} ${y + h * 0.5} ${x + w * 0.3} ${y + h * 0.5} ${x + w * 0.45} ${y + h} ${x - w * 0.45} ${y + h}`,
    ),
    c.base,
    mid,
  )
  p.fill(
    "Sole",
    F(
      f,
      `${x - w * 0.9} ${y + h - 0.5} ${x + w * 0.9} ${y + h - 0.5} ${x + w * 0.85} ${y + h + 3} ${x - w * 0.85} ${y + h + 3}`,
    ),
  )
}

export function fist(p: Pen, f: Frame, [x, y]: Point, s: number, c: Palette, side: number) {
  p.face(
    "Hand",
    F(f, `${x - s} ${y} ${x + s} ${y} ${x + s * 1.1} ${y + s * 1.4} ${x - s * 1.1} ${y + s * 1.4}`),
    c.base,
    heavy,
  )
  p.line(
    "Knuckles",
    spread(3, (_, t) => L(f, `${x - s + t * 2 * s} ${y + s * 0.6} ${x - s * 1.05 + t * 2.1 * s} ${y + s * 1.4}`)),
    fine,
  )
  p.face(
    "Thumb",
    F(
      f,
      `${x - side * s} ${y + s * 0.2} ${x - side * s * 1.5} ${y + s * 0.5} ${x - side * s * 1.3} ${y + s * 1.1} ${x - side * s} ${y + s}`,
    ),
    c.side,
    mid,
  )
  p.fill(
    "Knuckle plates",
    spread(4, (_, t) => O(f, x - s * 0.75 + t * 1.5 * s, y + s * 0.35, s * 0.18)),
    c.deep,
  )
}

export function pauldron(p: Pen, f: Frame, [x, y]: Point, s: number, c: Palette, torn = false) {
  const o = (u: number, v: number) => `${x + s * u} ${y + v}`
  const outline = torn
    ? `${o(-14, -16)} ${o(4, -22)} ${o(14, -10)} ${o(20, -12)} ${o(18, 0)} ${o(28, 6)} ${o(22, 14)} ${o(26, 24)} ${o(10, 20)} ${o(4, 26)} ${o(-10, 22)}`
    : `${o(-14, -16)} ${o(14, -22)} ${o(28, -10)} ${o(32, 8)} ${o(28, 28)} ${o(-10, 24)}`
  p.face("Pauldron", F(f, outline), c.base, heavy)
  p.fill("Pauldron shade", F(f, `${o(-10, 14)} ${o(30, 18)} ${o(28, 28)} ${o(-10, 24)}`), c.side)
  p.fill("Pauldron stripe", F(f, `${o(-11, 10)} ${o(31, 12)} ${o(30, 16)} ${o(-11, 14)}`), torn ? c.side : c.cut)
  p.line("Pauldron rim", L(f, `${o(-12, -8)} ${o(14, -14)} ${o(14, -14)} ${o(26, -4)}`), fine)
  p.fill(
    "Pauldron rivets",
    spread(4, (_, t) => O(f, x + s * (-8 + t * 32), y + 4 + t * 2, 1.2)),
  )
  shineOf(p, f, [x - s * 10, y - 12], [x + s * 18, y - 16], 3)
}

export function torso(p: Pen, f: Frame, c: Palette, open = false) {
  p.face("Abdomen", F(f, "84 142 136 142 132 176 88 176"), c.deep, heavy)
  p.line("Abdomen bands", L(f, "86 152 134 152 87 163 133 163"), mid, "paper")
  p.face("Chest", F(f, "62 62 158 62 170 84 162 128 134 148 86 148 58 128 50 84"), c.base, heavy)
  p.fill("Chest shade", F(f, "130 66 158 62 170 84 162 128 134 148 120 148 146 122 152 86"), c.side)
  p.line("Chest keel", L(f, "110 70 110 146 62 84 98 96 158 84 122 96"), mid)
  for (const s of [-1, 1]) {
    const x = 110 + s * 34
    p.face("Vent", F(f, `${x - 12} 100 ${x + 12} 100 ${x + 10} 124 ${x - 10} 124`), "ink", mid)
    p.line(
      "Vent slats",
      spread(5, (_, t) => L(f, `${x - 11} ${103 + t * 18} ${x + 11} ${103 + t * 18}`)),
      mid,
      "paper",
    )
  }
  p.face("Collar", F(f, "88 56 132 56 138 70 82 70"), c.deep, mid)
  if (open) {
    p.face("Hatch open", F(f, "96 76 124 76 128 96 120 114 100 114 92 96"), "ink", heavy)
    p.face("Pilot seat", F(f, "102 84 118 84 118 110 102 110"), "shade", fine)
    p.face("Hatch lid", F(f, "94 76 126 76 130 64 90 64"), c.base, mid)
  } else {
    p.face("Hatch", F(f, "96 76 124 76 128 96 120 114 100 114 92 96"), c.base, mid)
    p.line("Hatch seams", L(f, "100 82 120 82 98 108 122 108"), fine)
    p.fill("Hatch lamp", O(f, 110, 95, 3.2), c.cut)
  }
  shineOf(p, f, [62, 72], [96, 72], 3.2)
  shineOf(p, f, [56, 92], [62, 120], 2.2)
}

export function pelvis(p: Pen, f: Frame, c: Palette) {
  p.face("Pelvis", F(f, "84 172 136 172 142 190 110 204 78 190"), c.deep, heavy)
  for (const s of [-1, 1]) {
    const x = 110 + s * 34
    p.face("Side skirt", F(f, `${x - 12 * s} 170 ${x + 12 * s} 170 ${x + 17 * s} 206 ${x - 8 * s} 211`), c.base, heavy)
    p.fill("Skirt shade", F(f, `${x - 10 * s} 196 ${x + 15 * s} 194 ${x + 17 * s} 206 ${x - 8 * s} 211`), c.side)
    p.line("Skirt seam", L(f, `${x - 11 * s} 182 ${x + 14 * s} 182`), fine)
  }
  p.face("Front skirt", F(f, "98 172 122 172 120 200 110 212 100 200"), c.base, heavy)
  p.fill("Skirt mark", F(f, "104 180 116 180 110 192"), c.cut)
}

export function head(p: Pen, f: Frame, c: Palette, style: string, broken = false) {
  p.face("Neck", F(f, "102 50 118 50 120 64 100 64"), "shade", mid)
  p.line("Neck cables", L(f, "104 52 104 62 108 52 108 62 112 52 112 62 116 52 116 62"), fine)
  if (style === "fin") {
    p.taper("Fin", swell(P(f, broken ? "106 24 98 16 92 12" : "106 24 92 13 74 4"), 5 * f.k, 0.3))
    p.taper("Fin", swell(P(f, "114 24 128 13 146 4"), 5 * f.k, 0.3))
    p.face("Crest", F(f, "106 26 110 14 114 26"), "paper", mid)
  }
  if (style === "mono") p.face("Sensor horn", F(f, "107 20 110 2 113 20"), c.deep, mid)
  p.face("Helmet", F(f, "92 54 90 30 98 18 122 18 130 30 128 54 118 60 102 60"), c.base, heavy)
  p.fill("Helmet shade", F(f, "116 18 122 18 130 30 128 54 118 60 114 60 122 50 124 32"), c.side)
  p.face("Cheek guards", F(f, "90 40 98 42 98 56 92 54") + F(f, "130 40 122 42 122 56 128 54"), c.deep, mid)
  p.face("Face mask", F(f, "100 44 120 44 118 56 110 62 102 56"), c.side, mid)
  p.line(
    "Grill",
    spread(4, (_, t) => L(f, `${103 + t * 14 * 0.67} 47 ${104 + t * 12 * 0.67} 56`)),
    fine,
    c.cut,
  )
  if (style === "mono") {
    p.face("Eye rail", F(f, "94 32 126 32 126 40 94 40"), "ink", mid)
    p.fill("Mono eye", O(f, broken ? 100 : 114, 36, 4.2), "paper")
    p.fill("Mono pupil", O(f, broken ? 100 : 114, 36, 1.6))
  } else if (style === "visor") {
    p.face("Visor", F(f, "94 30 126 30 124 42 96 42"), "ink", mid)
    p.taper("Visor glint", swell(P(f, "97 33 110 31 122 33"), 2.2 * f.k), "paper")
  } else if (style === "slit") {
    p.face("Visor", F(f, "94 32 126 32 124 39 112 39 112 54 108 54 108 39 96 39"), "ink", mid)
    p.fill("Slit glow", F(f, "97 34 123 34 122 36 98 36"), "paper")
  } else {
    p.face("Eye shroud", F(f, "94 32 126 32 124 42 96 42"), "ink", mid)
    p.fill("Eyes", F(f, "98 35 107 36 106 39 99 38") + F(f, "122 35 113 36 114 39 121 38"), broken ? "shade" : "paper")
  }
  p.taper("Helmet shine", swell(P(f, "95 28 100 21 110 20"), 2.4 * f.k), "paper")
  if (broken) p.line("Helmet crack", L(f, "122 22 118 30 118 30 124 34 124 34 119 44"), mid)
}

export function rifle(p: Pen, f: Frame, [x, y]: Point, length: number) {
  const g = (u: number, v: number) => `${x + u} ${y + v}`
  p.face("Stock", F(f, `${g(-4, -34)} ${g(6, -34)} ${g(8, -8)} ${g(-6, -8)}`), "shade", mid)
  p.face("Receiver", F(f, `${g(-8, -10)} ${g(8, -10)} ${g(8, 40)} ${g(-8, 40)}`), "paper", heavy)
  p.fill("Receiver shade", F(f, `${g(3, -10)} ${g(8, -10)} ${g(8, 40)} ${g(3, 40)}`), "tone")
  p.face("Magazine", F(f, `${g(-8, 16)} ${g(-22, 22)} ${g(-20, 34)} ${g(-8, 30)}`), "ink", mid)
  p.face("Scope", F(f, `${g(8, 0)} ${g(14, 0)} ${g(14, 24)} ${g(8, 24)}`), "shade", mid)
  p.face("Barrel", F(f, `${g(-3, 40)} ${g(3, 40)} ${g(3, length - 8)} ${g(-3, length - 8)}`), "ink", mid)
  p.face("Muzzle", F(f, `${g(-5, length - 10)} ${g(5, length - 10)} ${g(5, length)} ${g(-5, length)}`), "shade", mid)
  p.line(
    "Muzzle ports",
    L(f, `${g(-5, length - 6)} ${g(5, length - 6)} ${g(-5, length - 3)} ${g(5, length - 3)}`),
    fine,
    "paper",
  )
  p.line("Receiver seams", L(f, `${g(-6, 4)} ${g(2, 4)} ${g(-6, 30)} ${g(2, 30)}`), fine)
}

export function blade(p: Pen, f: Frame, [x, y]: Point, length: number) {
  const g = (u: number, v: number) => `${x + u} ${y + v}`
  p.face("Pommel", F(f, `${g(-4, -16)} ${g(4, -16)} ${g(4, -8)} ${g(-4, -8)}`), "shade", mid)
  p.face("Guard", F(f, `${g(-14, 14)} ${g(14, 14)} ${g(10, 22)} ${g(-10, 22)}`), "ink", mid)
  p.face(
    "Blade",
    F(f, `${g(-7, 22)} ${g(7, 22)} ${g(5, length - 18)} ${g(0, length)} ${g(-5, length - 18)}`),
    "paper",
    heavy,
  )
  p.fill("Blade bevel", F(f, `${g(1, 22)} ${g(7, 22)} ${g(5, length - 18)} ${g(0, length)}`), "tone")
  p.line("Fuller", L(f, `${g(-2, 30)} ${g(-1, length - 26)}`), fine)
  p.taper(
    "Edge glint",
    swell(P(f, `${g(-4, 34)} ${g(-4, 34 + length * 0.3)} ${g(-3, 34 + length * 0.6)}`), 2 * f.k),
    "paper",
  )
}

export function shield(p: Pen, f: Frame, [x, y]: Point, c: Palette) {
  const g = (u: number, v: number) => `${x + u} ${y + v}`
  p.face("Shield", F(f, `${g(-18, -40)} ${g(18, -40)} ${g(22, 20)} ${g(0, 46)} ${g(-22, 20)}`), c.base, heavy)
  p.fill("Shield shade", F(f, `${g(4, -40)} ${g(18, -40)} ${g(22, 20)} ${g(0, 46)} ${g(4, 30)}`), c.side)
  p.face("Shield rim", F(f, `${g(-12, -32)} ${g(12, -32)} ${g(15, 16)} ${g(0, 36)} ${g(-15, 16)}`), "paper", fine)
  p.fill(
    "Shield emblem",
    F(
      f,
      `${g(0, -16)} ${g(5, -2)} ${g(16, -2)} ${g(7, 6)} ${g(10, 18)} ${g(0, 11)} ${g(-10, 18)} ${g(-7, 6)} ${g(-16, -2)} ${g(-5, -2)}`,
    ),
    c.cut,
  )
}

export function cracks(p: Pen, f: Frame, spots: readonly Point[], size: number) {
  p.line(
    "Cracks",
    spots
      .map(([x, y], i) => {
        const a = i * 1.7
        const run: Point[] = [[x, y]]
        for (let k = 1; k < 5; k++)
          run.push([x + Math.cos(a + k * 0.9) * size * k * 0.3, y + Math.sin(a + (k % 2) * 1.1) * size * k * 0.3])
        return lines(map(f, run))
      })
      .join(""),
    mid,
  )
}

export function holes(p: Pen, f: Frame, spots: readonly Point[], size: number) {
  for (const [x, y] of spots) {
    p.fill("Hole rim", O(f, x, y, size * 1.5, size * 1.2), "tone")
    p.face("Hole", O(f, x, y, size, size * 0.8), "ink", fine)
    p.line(
      "Hole chips",
      L(
        f,
        `${x - size * 1.4} ${y} ${x - size * 2.2} ${y - size} ${x + size * 1.2} ${y + size * 0.4} ${x + size * 2} ${y + size}`,
      ),
      fine,
    )
  }
}

export function sparks(p: Pen, f: Frame, [x, y]: Point, size: number) {
  p.line(
    "Sparks",
    spread(8, (i) => {
      const a = (i / 8) * Math.PI * 2 + 0.3
      const n = i % 2 ? 0.5 : 1
      return L(
        f,
        `${x + Math.cos(a) * size * 0.25} ${y + Math.sin(a) * size * 0.25} ${x + Math.cos(a) * size * n} ${y + Math.sin(a) * size * n}`,
      )
    }),
    mid,
  )
  p.fill("Spark core", O(f, x, y, size * 0.18), "paper")
}

export function smoke(p: Pen, f: Frame, [x, y]: Point, size: number, random: () => number) {
  const puffs: string[] = []
  for (let i = 0; i < 5; i++) {
    const r = size * (0.35 + i * 0.12)
    puffs.push(O(f, x + Math.sin(i * 1.3) * size * 0.4 + (random() - 0.5) * 4, y - i * size * 0.55, r, r * 0.8))
  }
  p.face("Smoke", puffs.reverse().join(""), "tone", fine)
}

export function wires(p: Pen, f: Frame, [x, y]: Point, length: number) {
  p.line(
    "Torn wires",
    spread(4, (i) =>
      poly(
        map(f, [
          [x - 6 + i * 4, y],
          [x - 8 + i * 5, y + length * 0.5],
          [x - 4 + i * 3 + (i % 2 ? 4 : -4), y + length * (0.7 + i * 0.1)],
        ]),
        false,
      ),
    ),
    mid,
  )
}
