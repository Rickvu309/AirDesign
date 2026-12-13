import type { Paint } from "../shapes/index.js"
import {
  around,
  bend,
  choice,
  fine,
  flag,
  heavy,
  lines,
  mid,
  oval,
  poly,
  prop,
  pts,
  rect,
  seed,
  spread,
  tube,
  type Point,
} from "./ink.js"

type Face = readonly Point[]

function on(face: Face, u: number, v: number): Point {
  const [a, b, c, d] = [face[0]!, face[1]!, face[2]!, face[3]!]
  return [
    a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v + (a[0] - b[0] + c[0] - d[0]) * u * v,
    a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v + (a[1] - b[1] + c[1] - d[1]) * u * v,
  ]
}

const patch = (face: Face, u0: number, v0: number, u1: number, v1: number) =>
  poly([on(face, u0, v0), on(face, u1, v0), on(face, u1, v1), on(face, u0, v1)])

const letter = prop(
  "Envelope sealed or opened with the letter showing; grip at the lower left",
  [170, 120],
  [12, 112],
  { state: choice("sealed", "open"), seal: choice("heart", "wax", "none"), worn: flag() },
  (p, v) => {
    const [l, t, r, b] = [6, 50, 164, 116]
    const middle: Point = [85, 88]
    if (v.state === "open") {
      p.face(
        "Open flap",
        poly([
          [l, t],
          [85, 10],
          [r, t],
        ]),
        "paper",
        heavy,
      )
      p.fill(
        "Flap inside",
        poly([
          [l + 8, t],
          [85, 16],
          [r - 8, t],
        ]),
        "tone",
      )
      p.face("Back", rect(l, t, r - l, b - t), "paper", heavy)
      p.fill("Inside shadow", rect(l + 2, t + 2, r - l - 4, 8), "shade")
      p.face("Letter", poly(pts("22 26 148 22 150 92 24 96")), "paper", mid)
      p.line(
        "Writing",
        spread(5, (i) => {
          const y = 34 + i * 7
          return poly(
            Array.from({ length: 12 }, (_, k): Point => [
              30 + k * 9.6 + (i === 4 && k > 6 ? -40 : 0),
              y - k * 0.3 + Math.sin(k * 1.9 + i) * 1.1,
            ]).slice(0, i === 4 ? 6 : 12),
            false,
          )
        }),
        fine,
      )
      p.line("Letter fold", lines(pts("23 60 149 56")), fine)
      p.face("Pocket", poly([[l, t], middle, [r, t], [r, b], [l, b]]), "paper", heavy)
    } else {
      p.face("Back", rect(l, t, r - l, b - t), "paper", heavy)
      p.fill(
        "Flap shadow",
        poly([
          [l, t],
          [85, t + 42],
          [r, t],
          [85, t + 46],
        ]),
        "tone",
      )
      p.face(
        "Flap",
        poly([
          [l, t],
          [r, t],
          [85, t + 40],
        ]),
        "paper",
        mid,
      )
    }
    p.line(
      "Side folds",
      lines(
        [
          [l, b],
          [70, 84],
        ],
        [
          [r, b],
          [100, 84],
        ],
      ),
      mid,
    )
    p.fill(
      "Lower shade",
      poly([
        [l, b],
        [70, 84],
        [100, 84],
        [r, b],
      ]),
      "tone",
    )
    const sealAt: Point = v.state === "open" ? [85, 100] : [85, 88]
    if (v.seal === "heart") {
      const [x, y] = sealAt
      p.face(
        "Heart seal",
        poly([
          ...bend([x, y + 8], [x - 12, y - 1], [x - 6, y - 6], 6),
          ...bend([x - 6, y - 6], [x - 1, y - 9], [x, y - 3], 4).slice(1),
          ...bend([x, y - 3], [x + 1, y - 9], [x + 6, y - 6], 4).slice(1),
          ...bend([x + 6, y - 6], [x + 12, y - 1], [x, y + 8], 6).slice(1),
        ]),
        "ink",
        mid,
      )
      p.line("Heart shine", poly(bend([x - 7, y - 3], [x - 6, y - 6], [x - 3, y - 6], 4), false), fine, "paper")
    }
    if (v.seal === "wax") {
      const [x, y] = sealAt
      p.face(
        "Wax",
        poly(
          Array.from({ length: 19 }, (_, i): Point => {
            const a = (i / 18) * Math.PI * 2
            return [x + Math.cos(a) * (10 + (i % 3) * 1.2), y + Math.sin(a) * (9 + (i % 2) * 1.4)]
          }),
        ),
        "shade",
        mid,
      )
      p.face("Stamp", oval(x, y, 6.4), "shade", fine)
      p.line(
        "Stamp mark",
        lines(
          [
            [x - 3, y + 2],
            [x, y - 3],
            [x + 3, y + 2],
          ],
          [
            [x - 2, y],
            [x + 2, y],
          ],
        ),
        fine,
      )
      p.line("Wax shine", poly(around(x, y, 8, 7, 200, 250, 4), false), fine, "paper")
    }
    if (v.worn) {
      p.line(
        "Creases",
        lines(pts("20 60 40 110"), pts("130 54 150 74"), [
          [l, 82],
          [30, 88],
        ]),
        fine,
      )
      p.fill("Stain", oval(140, 104, 9, 5), "tone")
    }
  },
)

const giftBox = prop(
  "Wrapped gift box with ribbon and bow, lid on or off; grip at the bottom middle",
  [150, 158],
  [80, 154],
  { wrap: choice("plain", "stripes", "dots"), lid: choice("on", "off"), dark: flag() },
  (p, v) => {
    const front: Face = pts("14 76 80 98 80 154 14 132")
    const side: Face = pts("80 98 138 78 138 134 80 154")
    const top: Face = pts("14 76 72 58 138 78 80 98")
    const paper: Paint = v.dark ? "ink" : "paper"
    const pattern: Paint = v.dark ? "paper" : "tone"
    p.fill("Ground shadow", poly(pts("10 134 80 158 146 136 80 150")), "shade")
    p.face("Front", poly(front), paper, heavy)
    p.face("Side", poly(side), v.dark ? "ink" : "tone", heavy)
    for (const face of [front, side]) {
      if (v.wrap === "stripes")
        p.fill(
          "Stripes",
          spread(5, (i) => patch(face, 0.06 + i * 0.2, 0.08, 0.14 + i * 0.2, 1)),
          pattern,
        )
      if (v.wrap === "dots")
        p.fill(
          "Dots",
          spread(12, (i) => {
            const [x, y] = on(face, 0.12 + (i % 4) * 0.25, 0.2 + Math.floor(i / 4) * 0.3)
            return oval(x, y, 2.6, 3)
          }),
          pattern,
        )
    }
    if (v.lid === "on") {
      const lidFront: Face = pts("11 71 80 94 80 108 11 85")
      const lidSide: Face = pts("80 94 141 73 141 87 80 108")
      p.face("Lid front", poly(lidFront), paper, heavy)
      p.face("Lid side", poly(lidSide), v.dark ? "ink" : "tone", heavy)
      p.face("Lid top", poly(pts("11 71 72 52 141 73 80 94")), paper, heavy)
      p.fill("Lid shadow", poly(pts("14 86 80 109 138 88 138 92 80 113 14 90")), "shade")
    } else {
      p.face("Opening", poly(top), "ink", heavy)
      p.fill("Inner wall", poly(pts("14 76 72 58 138 78 124 80 72 64 26 78")), "shade")
      p.face("Tissue", poly(pts("24 82 34 66 44 78 58 56 70 74 86 52 96 76 112 60 118 82 80 96")), "paper", mid)
      p.line(
        "Tissue folds",
        lines(pts("34 70 40 86"), pts("58 60 64 88"), pts("86 56 84 90"), pts("112 64 104 86")),
        fine,
      )
    }
    const ribbon: Paint = v.dark ? "paper" : "shade"
    p.face("Ribbon front", patch(front, 0.44, 0, 0.58, 1), ribbon, mid)
    p.face("Ribbon side", patch(side, 0.42, 0, 0.56, 1), ribbon, mid)
    if (v.lid === "on") {
      const lidTop: Face = pts("11 71 72 52 141 73 80 94")
      p.face("Ribbon top", patch(lidTop, 0.44, 0, 0.58, 1) + patch(lidTop, 0, 0.42, 1, 0.56), ribbon, mid)
      const [x, y] = on(lidTop, 0.51, 0.49)
      p.face(
        "Bow loops",
        poly([[x, y], ...bend([x, y], [x - 34, y - 30], [x - 20, y - 4], 10).slice(1)]) +
          poly([[x, y], ...bend([x, y], [x + 34, y - 30], [x + 22, y - 2], 10).slice(1)]),
        ribbon,
        heavy,
      )
      p.fill("Bow shade", poly([[x, y], ...bend([x, y], [x - 24, y - 20], [x - 18, y - 6], 6).slice(1)]), "ink")
      p.face(
        "Bow tails",
        poly([
          [x - 2, y + 2],
          [x - 14, y + 26],
          [x - 9, y + 22],
          [x - 6, y + 28],
          [x + 2, y + 4],
        ]) +
          poly([
            [x + 2, y + 2],
            [x + 18, y + 22],
            [x + 12, y + 20],
            [x + 11, y + 27],
            [x - 1, y + 4],
          ]),
        ribbon,
        mid,
      )
      p.face("Knot", oval(x, y, 6, 4.6), ribbon, heavy)
    }
  },
)

const banhChung = prop(
  "Square bánh chưng in leaves, tied with bamboo strips; grip at the carry loop",
  [156, 158],
  [78, 21],
  { ties: choice("two", "three"), cut: flag(), seed },
  (p, v) => {
    const top: Face = pts("12 62 78 36 144 62 78 88")
    const left: Face = pts("12 62 78 88 78 146 12 120")
    const right: Face = pts("78 88 144 62 144 120 78 146")
    p.fill("Ground shadow", poly(pts("8 122 78 152 150 122 78 140")), "shade")
    p.face("Left leaves", poly(left), "shade", heavy)
    p.face("Right leaves", poly(right), "tone", heavy)
    p.face("Top leaves", poly(top), "tone", heavy)
    const vein = (face: Face, n: number, across: boolean) =>
      spread(n, (_, t) => {
        const at = t * 0.86 + 0.07 + (p.random() - 0.5) * 0.08
        const tilt = (p.random() - 0.5) * 0.22
        const [from, to] = [0.03 + p.random() * 0.3, 0.7 + p.random() * 0.27]
        return across
          ? poly([on(face, from, at), on(face, (from + to) / 2, at + tilt * 0.6), on(face, to, at + tilt)], false)
          : poly([on(face, at, from), on(face, at + tilt * 0.6, (from + to) / 2), on(face, at + tilt, to)], false)
      })
    p.line("Leaf veins", vein(left, 7, false) + vein(right, 7, false), fine, "paper")
    p.line("Top veins", vein(top, 6, false) + vein(top, 5, true), fine)
    const seamAt = 0.3 + p.random() * 0.12
    p.line(
      "Leaf overlaps",
      lines([on(left, seamAt, 0), on(left, seamAt - 0.05, 1)], [on(right, 1 - seamAt, 0), on(right, 1.04 - seamAt, 1)]),
      mid,
    )
    p.fill(
      "Leaf edge shade",
      patch(left, seamAt - 0.05, 0, seamAt, 1) + patch(right, 1 - seamAt, 0, 1.04 - seamAt, 1),
      "ink",
    )
    p.line(
      "Folded corners",
      lines(
        [on(top, 0.12, 0.12), on(top, 0.3, 0.06), on(top, 0.5, 0.2)],
        [on(top, 0.88, 0.88), on(top, 0.7, 0.94), on(top, 0.5, 0.8)],
        [on(top, 0.12, 0.88), on(top, 0.2, 0.7)],
        [on(top, 0.88, 0.12), on(top, 0.8, 0.3)],
      ),
      mid,
    )
    if (v.cut) {
      const slice = (u0: number, v0: number, u1: number, v1: number) => patch(right, u0, v0, u1, v1)
      p.face("Cut rim", slice(0.12, 0.06, 0.88, 0.94), "shade", mid)
      p.face("Sticky rice", slice(0.18, 0.12, 0.82, 0.88), "paper", fine)
      p.fill(
        "Rice grains",
        spread(18, (i) => {
          const [x, y] = on(right, 0.22 + ((i * 0.37) % 0.56), 0.16 + ((i * 0.61) % 0.66))
          return oval(x, y, 0.8, 1.2)
        }),
        "tone",
      )
      p.face("Mung beans", slice(0.3, 0.3, 0.7, 0.7), "tone", fine)
      p.face("Pork", slice(0.4, 0.4, 0.6, 0.6), "shade", fine)
      p.line("Fat seam", lines([on(right, 0.42, 0.5), on(right, 0.58, 0.47)]), fine, "paper")
    }
    const count = v.ties === "two" ? 2 : 3
    const strip = (face: Face, u: number, vertical: boolean) =>
      vertical ? patch(face, u - 0.025, 0, u + 0.025, 1) : patch(face, 0, u - 0.025, 1, u + 0.025)
    for (let i = 0; i < count; i++) {
      const u = (i + 1) / (count + 1)
      p.face(
        "Bamboo strips",
        strip(top, u, true) + strip(top, u, false) + strip(left, u, true) + (v.cut ? "" : strip(right, 1 - u, true)),
        "paper",
        fine,
      )
    }
    const [kx, ky] = on(top, 0.5, 0.5)
    tube(p, "Carry loop", bend([kx - 10, ky], [kx, ky - 84], [kx + 10, ky], 18), 3.4, "paper", fine)
    p.face(
      "Knot",
      poly([
        [kx - 6, ky - 2],
        [kx, ky - 7],
        [kx + 6, ky - 2],
        [kx, ky + 3],
      ]),
      "paper",
      mid,
    )
    p.line(
      "Knot twist",
      lines([
        [kx - 3, ky - 3],
        [kx + 3, ky - 1],
      ]),
      fine,
    )
  },
)

export const gifts = {
  letter,
  "gift-box": giftBox,
  "banh-chung": banhChung,
}
