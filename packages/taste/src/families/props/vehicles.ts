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
  rounded,
  spread,
  swell,
  tube,
  type Pen,
  type Point,
} from "./ink.js"

function wheel(p: Pen, cx: number, cy: number, r: number, spokes: number) {
  p.face("Tyre", oval(cx, cy, r), "ink", heavy)
  p.line(
    "Tread",
    spread(spokes, (i) => {
      const a = (i / spokes) * Math.PI * 2
      return lines([
        [cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92],
        [cx + Math.cos(a) * r, cy + Math.sin(a) * r],
      ])
    }),
    fine,
    "paper",
  )
  p.face("Rim", oval(cx, cy, r * 0.84), "paper", mid)
  p.line("Rim bed", poly(around(cx, cy, r * 0.78, r * 0.78, 0, 360, 28), false), fine)
  if (spokes >= 20)
    p.line(
      "Spokes",
      spread(spokes, (i) => {
        const a = (i / spokes) * Math.PI * 2,
          b = a + (i % 2 ? 0.5 : -0.5)
        return lines([
          [cx + Math.cos(b) * 4, cy + Math.sin(b) * 4],
          [cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78],
        ])
      }),
      fine * 0.6,
    )
  else {
    p.face("Wheel disc", oval(cx, cy, r * 0.62), "tone", mid)
    p.line(
      "Disc spokes",
      spread(spokes, (i) => {
        const a = (i / spokes) * Math.PI * 2
        return lines([
          [cx + Math.cos(a) * r * 0.2, cy + Math.sin(a) * r * 0.2],
          [cx + Math.cos(a) * r * 0.58, cy + Math.sin(a) * r * 0.58],
        ])
      }),
      mid,
      "paper",
    )
  }
  p.face("Hub", oval(cx, cy, Math.max(4, r * 0.16)), "shade", mid)
  p.taper("Tyre shine", swell(around(cx, cy, r * 0.93, r * 0.93, 200, 250, 8), r * 0.06), "paper")
}

const bicycle = prop(
  "Bicycle (bike) side view, city with basket or sport; grip at the handlebar",
  [300, 184],
  [192, 40],
  { style: choice("city", "sport"), basket: flag(true), bell: flag(true) },
  (p, v) => {
    const city = v.style === "city"
    const R: Point = [64, 124],
      F: Point = [236, 124]
    const B: Point = [142, 132],
      S: Point = [120, 64],
      H: Point = [212, 52],
      Hb: Point = [218, 80]
    p.fill("Ground shadow", oval(150, 180, 130, 4), "tone")
    if (city)
      p.face(
        "Rear fender",
        poly([...around(64, 124, 60, 60, 190, 330, 14), ...around(64, 124, 56, 56, 330, 190, 14)]),
        "shade",
        mid,
      )
    wheel(p, R[0], R[1], 54, 32)
    wheel(p, F[0], F[1], 54, 32)
    if (city)
      p.face(
        "Front fender",
        poly([...around(236, 124, 60, 60, 200, 340, 14), ...around(236, 124, 56, 56, 340, 200, 14)]),
        "shade",
        mid,
      )
    p.line("Chain", lines(pts("142 118 64 117"), pts("142 146 64 131")), mid)
    p.line(
      "Chain links",
      spread(14, (i) =>
        lines([
          [66 + i * 5.4, 117.1 - i * 0.07],
          [68 + i * 5.4, 117.1 - i * 0.07],
        ]),
      ),
      fine,
      "paper",
    )
    if (city) tube(p, "Down tube", bend(Hb, [176, 134], B, 12), 7, "paper", heavy)
    else {
      tube(p, "Top tube", [S, H], 6, "paper", heavy)
      tube(p, "Down tube", [Hb, B], 7, "paper", heavy)
    }
    tube(p, "Seat stays", [[S[0] + 2, S[1] + 6], R], 4.4, "paper", mid)
    tube(p, "Chain stays", [B, R], 5, "paper", mid)
    tube(p, "Seat tube", [S, B], 6.4, "paper", heavy)
    tube(p, "Fork", bend(Hb, [232, 100], F, 8), 5, "paper", mid)
    tube(p, "Head tube", [H, Hb], 8, "shade", heavy)
    p.face("Chainring", oval(142, 132, 15), "paper", mid)
    p.line(
      "Chainring teeth",
      spread(20, (i) => {
        const a = (i / 20) * Math.PI * 2
        return lines([
          [142 + Math.cos(a) * 13, 132 + Math.sin(a) * 13],
          [142 + Math.cos(a) * 15, 132 + Math.sin(a) * 15],
        ])
      }),
      fine,
    )
    p.face(
      "Spider",
      poly(
        Array.from({ length: 10 }, (_, i): Point => {
          const a = (i / 10) * Math.PI * 2
          return [142 + Math.cos(a) * (i % 2 ? 5 : 10), 132 + Math.sin(a) * (i % 2 ? 5 : 10)]
        }),
      ),
      "shade",
      fine,
    )
    if (city) {
      p.face("Chain guard", poly(pts("60 112 148 112 160 124 150 140 60 130")), "shade", mid)
      p.taper("Guard shine", swell(pts("70 116 110 115 146 116"), 2), "paper")
    }
    p.face("Cog", oval(64, 124, 7), "shade", fine)
    tube(p, "Crank", [B, [154, 158]], 5, "ink", fine)
    p.face("Pedal", rounded(144, 156, 22, 6, 2), "shade", mid)
    p.face("Seat post", rect(S[0] - 2.4, 48, 4.8, 18), "shade", fine)
    p.face(
      "Saddle",
      poly([
        ...bend([96, 50], [96, 40], [118, 41], 6),
        ...bend([118, 41], [134, 40], [138, 46], 6).slice(1),
        [128, 52],
        [100, 54],
      ]),
      "ink",
      heavy,
    )
    p.line("Saddle shine", lines(pts("102 44 124 43")), fine, "paper")
    p.face("Stem", rect(209.6, 34, 5, 20), "shade", mid)
    if (city) tube(p, "Handlebar", bend([212, 36], [198, 26], [184, 40], 10), 4.4, "paper", mid)
    else tube(p, "Handlebar", pts("214 36 184 40"), 4.4, "paper", mid)
    p.face("Grip", rounded(180, 35, 18, 10, 4), "ink", mid)
    p.line(
      "Grip ribs",
      spread(4, (i) =>
        lines([
          [184 + i * 3.6, 36],
          [184 + i * 3.6, 44],
        ]),
      ),
      fine,
      "paper",
    )
    p.line("Brake cable", poly(bend([200, 36], [168, 30], [122, 80], 10), false), fine)
    if (v.bell) {
      p.face("Bell", oval(206, 28, 6, 4.6), "tone", mid)
      p.line("Bell shine", lines(pts("202 26 205 24")), fine, "paper")
    }
    if (city) {
      p.face("Lamp", poly(pts("222 58 236 54 238 66 224 66")), "tone", mid)
      p.fill("Lamp lens", oval(237, 60, 2.6, 5), "paper")
      tube(p, "Kickstand", pts("70 128 90 176"), 3.6, "shade", fine)
    }
    if (v.basket) {
      p.face("Basket", poly(pts("226 26 292 22 284 70 232 72")), "paper", heavy)
      p.line(
        "Wire mesh",
        spread(8, (_, t) =>
          lines([
            [226 + t * 66, 26 - t * 4],
            [232 + t * 52, 72 - t * 2],
          ]),
        ) +
          spread(5, (_, t) =>
            lines([
              [227 + t * 5, 26 + t * 46],
              [292 - t * 8, 22 + t * 48],
            ]),
          ),
        fine,
      )
      p.line("Basket rim", lines(pts("226 26 292 22")), heavy)
    }
  },
)

const scooter = prop(
  "Step-through motor scooter side view; grip at the handlebar grip",
  [292, 196],
  [190, 40],
  { color: choice("light", "dark"), case: flag(), lit: flag() },
  (p, v) => {
    const paint: Paint = v.color === "dark" ? "ink" : "paper"
    const trim: Paint = v.color === "dark" ? "paper" : "ink"
    p.fill("Ground shadow", oval(146, 192, 128, 4), "tone")
    p.face("Exhaust", rounded(84, 160, 70, 12, 6), "shade", mid)
    p.line(
      "Heat guard",
      spread(5, (i) =>
        lines([
          [96 + i * 10, 161],
          [92 + i * 10, 171],
        ]),
      ),
      fine,
    )
    wheel(p, 66, 162, 32, 6)
    wheel(p, 228, 162, 32, 6)
    tube(p, "Fork", pts("210 62 228 162"), 8, "shade", heavy)
    p.face(
      "Front fender",
      poly([...around(228, 162, 40, 40, 196, 344, 14), ...around(228, 162, 35, 35, 340, 200, 14)]),
      paint,
      heavy,
    )
    p.face("Floor", poly(pts("120 146 196 146 204 156 116 158")), "shade", heavy)
    p.line(
      "Floor ribs",
      spread(6, (i) =>
        lines([
          [128 + i * 11, 149],
          [126 + i * 11, 155],
        ]),
      ),
      fine,
      "paper",
    )
    p.face(
      "Leg shield",
      poly([
        [190, 148],
        ...bend([190, 148], [192, 90], [204, 58], 10).slice(1),
        [214, 56],
        ...bend([214, 56], [222, 100], [214, 150], 10).slice(1),
      ]),
      paint,
      heavy,
    )
    p.face(
      "Rear cowl",
      poly([
        ...bend([26, 152], [18, 100], [70, 96], 12),
        ...bend([70, 96], [140, 90], [150, 120], 10).slice(1),
        ...bend([150, 120], [156, 150], [128, 156], 8).slice(1),
        [40, 156],
      ]),
      paint,
      heavy,
    )
    if (v.color === "light")
      p.fill(
        "Cowl shade",
        poly([
          ...bend([30, 150], [28, 130], [60, 128], 8),
          ...bend([60, 128], [120, 128], [146, 140], 8).slice(1),
          [126, 154],
          [42, 154],
        ]),
        "tone",
      )
    p.taper("Cowl shine", swell(bend([40, 108], [80, 100], [132, 102], 12), 3.6), "paper")
    p.line("Panel seam", poly(bend([60, 112], [56, 140], [70, 152], 8), false), fine, trim)
    p.face("Vent", rounded(96, 120, 34, 12, 5), "shade", fine)
    p.line(
      "Vent slats",
      spread(5, (i) =>
        lines([
          [100 + i * 6.4, 122],
          [100 + i * 6.4, 130],
        ]),
      ),
      fine,
    )
    p.face(
      "Seat",
      poly([
        ...bend([46, 96], [46, 80], [70, 80], 6),
        [140, 78],
        ...bend([140, 78], [152, 80], [150, 92], 6).slice(1),
        [48, 98],
      ]),
      "ink",
      heavy,
    )
    p.line("Seat seam", lines(pts("56 88 144 86")), fine, "paper")
    p.face("Tail light", poly(pts("22 112 30 106 32 120 24 124")), "shade", mid)
    if (v.case) {
      p.face("Rack", rect(20, 76, 40, 4), "shade", fine)
      p.face(
        "Top case",
        poly([...bend([18, 76], [16, 46], [40, 44], 8), ...bend([40, 44], [64, 46], [62, 76], 8).slice(1)]),
        paint,
        heavy,
      )
      p.line("Case seam", lines(pts("18 62 63 62")), mid, trim)
      p.face("Case lock", rect(36, 58, 8, 8), "shade", fine)
    }
    tube(p, "Mirror stalk", bend([206, 34], [212, 20], [214, 10], 6), 2.4, "shade", fine)
    p.face("Mirror", oval(216, 8, 9, 5.4), "ink", mid)
    p.face("Headset", poly(pts("184 34 222 32 232 50 190 54")), paint, heavy)
    p.face("Headlight", oval(228, 44, 6, 8), "paper", mid)
    p.fill("Headlight glass", oval(229, 44, 3.6, 5.6), "tone")
    p.face("Grip", rounded(172, 35, 24, 10, 4), "ink", mid)
    p.line(
      "Grip ribs",
      spread(5, (i) =>
        lines([
          [176 + i * 3.6, 36],
          [176 + i * 3.6, 44],
        ]),
      ),
      fine,
      "paper",
    )
    p.face("Lever", poly(pts("184 34 170 30 170 32 184 37")), "shade", fine)
    p.face("Kickstand", poly(pts("126 158 132 158 122 186 116 186")), "shade", fine)
    if (v.lit) {
      p.fill("Beam", poly(pts("234 38 292 20 292 70 234 50")), "tone")
      p.line("Beam rays", lines(pts("240 38 290 24"), pts("240 50 290 66")), fine)
    }
  },
)

const car = prop(
  "Compact car side view, sedan or hatch, facing right; grip at the front handle",
  [372, 152],
  [234, 84],
  { body: choice("sedan", "hatch"), paint: choice("light", "dark"), lights: flag(), worn: flag() },
  (p, v) => {
    const hatch = v.body === "hatch"
    const dark = v.paint === "dark"
    const shell: Point[] = [
      [10, 112],
      [44, 112],
      ...around(82, 118, 38, 38, 180, 360, 16),
      [120, 112],
      [252, 112],
      ...around(290, 118, 38, 38, 180, 360, 16),
      [328, 112],
      [362, 110],
      [366, 96],
      [358, 80],
      ...bend([358, 80], [320, 70], [262, 66], 8).slice(1),
      ...bend([262, 66], [238, 34], [214, 30], 8).slice(1),
      [hatch ? 70 : 128, 28],
      ...(hatch ? bend([70, 28], [40, 30], [22, 64], 8).slice(1) : bend([128, 28], [96, 32], [80, 60], 8).slice(1)),
      ...(hatch ? [[14, 68] as Point] : [[24, 64] as Point, [10, 70] as Point]),
      [6, 92],
    ]
    p.fill("Ground shadow", poly(pts("4 146 368 146 352 138 20 138")), "shade")
    p.face("Body", poly(shell), dark ? "ink" : "paper", heavy)
    if (!dark) p.fill("Lower panel", poly(pts("8 96 364 98 362 110 328 112 252 112 120 112 44 112 10 112")), "tone")
    p.line("Shoulder line", poly(bend([12, 78], [180, 72], [356, 80], 16), false), mid, dark ? "paper" : "ink")
    p.taper("Shoulder light", swell(bend([30, 74], [180, 68], [340, 76], 16), 2.6), dark ? "paper" : "tone")
    const front: Point[] = pts("200 36 226 38 252 68 200 70")
    const back: Point[] = hatch ? pts("78 34 192 36 192 70 44 68") : pts("130 34 192 36 192 70 96 70")
    for (const glass of [front, back]) {
      p.face("Window", poly(glass), dark ? "shade" : "ink", mid)
      const [a, b] = [glass[0]!, glass[2]!]
      p.fill(
        "Reflection",
        poly([
          [a[0] + 10, a[1] + 1],
          [a[0] + 22, a[1] + 1],
          [a[0] + 6 + (b[0] - a[0]) * 0.3, b[1] - 1],
          [a[0] - 6 + (b[0] - a[0]) * 0.3, b[1] - 1],
        ]),
        "paper",
      )
    }
    p.face("Pillar", rect(192, 32, 8, 40), dark ? "ink" : "shade", mid)
    p.line(
      "Door seams",
      lines(pts("196 72 194 110"), pts("262 70 258 108"), [
        [hatch ? 96 : 120, 70],
        [hatch ? 96 : 118, 110],
      ]),
      mid,
      dark ? "paper" : "ink",
    )
    p.face("Handles", rounded(152, 82, 18, 5, 2) + rounded(226, 81, 18, 5, 2), "shade", fine)
    p.face("Mirror", poly(pts("254 66 270 60 272 70 258 72")), dark ? "ink" : "shade", mid)
    p.face("Headlight", poly(pts("346 82 362 84 364 94 342 92")), "paper", mid)
    p.fill("Lamp glass", poly(pts("349 85 359 86 360 91 347 90")), "tone")
    p.face("Tail light", poly(pts("8 72 20 70 18 86 6 86")), "shade", mid)
    p.face("Bumpers", rounded(4, 94, 18, 14, 4) + rounded(346, 96, 22, 12, 4), "shade", mid)
    p.face("Sill", poly(pts("120 110 252 110 250 116 122 116")), "shade", fine)
    p.fill(
      "Arch shadow",
      poly([...around(82, 118, 38, 38, 180, 360, 16), ...around(82, 122, 32, 32, 360, 180, 16)]) +
        poly([...around(290, 118, 38, 38, 180, 360, 16), ...around(290, 122, 32, 32, 360, 180, 16)]),
    )
    wheel(p, 82, 118, 30, 5)
    wheel(p, 290, 118, 30, 5)
    if (v.lights) {
      p.fill("Beam", poly(pts("364 86 372 72 372 108 364 92")), "tone")
      p.line("Lamp glow", lines(pts("366 80 371 74"), pts("367 89 372 89"), pts("366 98 371 104")), fine)
    }
    if (v.worn) {
      p.fill(
        "Mud",
        spread(14, (i) => oval(40 + (i % 7) * 12 + (i > 6 ? 210 : 0), 104 - (i % 3) * 3, 1.6 + (i % 2), 1.2)),
        "shade",
      )
      p.line(
        "Dent",
        poly(bend([140, 92], [150, 98], [164, 92], 6), false) + lines(pts("146 94 150 90")),
        fine,
        dark ? "paper" : "ink",
      )
    }
  },
)

export const vehicles = {
  bicycle,
  scooter,
  car,
}
