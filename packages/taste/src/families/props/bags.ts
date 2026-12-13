import type { Paint } from "../shapes/index.js"
import {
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
  rounded,
  spread,
  swell,
  tube,
  type Pen,
  type Point,
} from "./ink.js"

const dashed = (points: readonly Point[], every = 2) =>
  points
    .slice(0, -1)
    .filter((_, i) => i % every === 0)
    .map((a, i) => {
      const b = points[i * every + 1]!
      return lines([a, [a[0] + (b[0] - a[0]) * 0.6, a[1] + (b[1] - a[1]) * 0.6]])
    })
    .join("")

const along = (a: Point, b: Point, steps: number) =>
  Array.from({ length: steps + 1 }, (_, i): Point => [
    a[0] + ((b[0] - a[0]) * i) / steps,
    a[1] + ((b[1] - a[1]) * i) / steps,
  ])

function charm(p: Pen, x: number, y: number) {
  p.line(
    "Charm chain",
    lines([
      [x, y],
      [x - 1, y + 8],
      [x + 1, y + 14],
    ]),
    fine,
  )
  p.face("Charm ring", oval(x, y + 1, 3.2), "paper", fine)
  p.face(
    "Charm ears",
    poly([
      [x - 7, y + 20],
      [x - 5, y + 13],
      [x - 2, y + 18],
    ]) +
      poly([
        [x + 7, y + 20],
        [x + 5, y + 13],
        [x + 2, y + 18],
      ]),
    "paper",
    fine,
  )
  p.face("Charm head", oval(x, y + 23, 8, 7), "paper", mid)
  p.fill("Charm eyes", oval(x - 3, y + 23, 1.2, 1.6) + oval(x + 3, y + 23, 1.2, 1.6))
  p.line(
    "Charm mouth",
    lines([
      [x - 1.4, y + 26.4],
      [x, y + 27.4],
      [x + 1.4, y + 26.4],
    ]),
    fine,
  )
  p.fill("Charm blush", oval(x - 5, y + 26, 1.6, 0.9) + oval(x + 5, y + 26, 1.6, 0.9), "tone")
}

const schoolBag = prop(
  "Leather school bag with flap, clasp and top handle; grip at the handle",
  [200, 160],
  [100, 12],
  { color: choice("dark", "light"), charm: flag(true), worn: flag() },
  (p, v) => {
    const dark = v.color === "dark"
    const body: Paint = dark ? "ink" : "tone"
    const seam: Paint = dark ? "paper" : "ink"
    tube(p, "Handle", bend([72, 40], [100, -8], [128, 40], 14), 8, dark ? "ink" : "shade", heavy)
    p.line("Handle stitch", dashed(bend([74, 38], [100, -3], [126, 38], 24)), fine, dark ? "paper" : "ink")
    p.face("Handle fittings", rounded(66, 32, 12, 12, 3) + rounded(122, 32, 12, 12, 3), "shade", mid)
    p.face("Gusset", poly(pts("14 46 24 36 194 36 186 46")), dark ? "shade" : "tone", heavy)
    p.face("Side", poly(pts("186 46 194 36 194 146 186 156")), "shade", heavy)
    p.face("Bag", rounded(12, 46, 176, 110, 8), body, heavy)
    p.face(
      "Flap",
      poly([
        [14, 46],
        [186, 46],
        [186, 106],
        ...bend([186, 106], [186, 118], [174, 118], 4).slice(1),
        [26, 118],
        ...bend([26, 118], [14, 118], [14, 106], 4).slice(1),
      ]),
      body,
      heavy,
    )
    p.line(
      "Flap stitch",
      dashed([
        ...along([20, 52], [180, 52], 40),
        ...along([180, 52], [180, 110], 14),
        ...along([180, 110], [20, 110], 40),
        ...along([20, 110], [20, 52], 14),
      ]),
      fine,
      seam,
    )
    p.line(
      "Body stitch",
      dashed([
        ...along([18, 124], [18, 150], 6),
        ...along([18, 150], [182, 150], 40),
        ...along([182, 150], [182, 124], 6),
      ]),
      fine,
      seam,
    )
    p.taper("Edge light", swell(pts("24 48.6 90 48.4 170 48.6"), 2.2), dark ? "paper" : "ink")
    p.fill("Flap shadow", poly(pts("16 119 186 119 186 126 16 126")), "shade")
    p.face("Clasp", rounded(88, 102, 24, 22, 4), "shade", heavy)
    p.face("Clasp plate", rounded(93, 107, 14, 12, 3), "paper", mid)
    p.fill("Keyhole", oval(100, 111, 1.8) + poly(pts("99 112 101 112 101.6 116 98.4 116")))
    p.line("Clasp shine", lines(pts("91 106 91 118")), mid, "paper")
    if (v.charm) charm(p, 72, 42)
    if (v.worn)
      p.line(
        "Scuffs",
        lines(
          pts("30 140 40 136"),
          pts("150 132 158 138"),
          pts("60 88 66 84"),
          pts("188 60 188 70"),
          pts("14 150 20 154"),
        ),
        mid,
        dark ? "paper" : "ink",
      )
  },
)

const backpack = prop(
  "Backpack with front pocket, zips and straps; grip at the top loop",
  [164, 210],
  [82, 10],
  { color: choice("light", "dark"), load: choice("full", "flat"), charm: flag(), worn: flag() },
  (p, v) => {
    const dark = v.color === "dark"
    const fabric: Paint = dark ? "ink" : "paper"
    const seam: Paint = dark ? "paper" : "ink"
    const bulge = v.load === "full" ? 7 : 0
    for (const s of [-1, 1]) {
      const x = 82 + s * (58 + bulge)
      tube(p, "Strap", bend([x - s * 10, 40], [x + s * 8, 110], [x - s * 2, 176], 12), 12, "shade", mid)
      p.line("Strap edge stitch", dashed(bend([x - s * 12, 44], [x + s * 4, 110], [x - s * 5, 170], 22)), fine, "paper")
    }
    tube(p, "Top loop", bend([70, 26], [82, -6], [94, 26], 12), 6, "shade", mid)
    const body = poly([
      ...bend([20 - bulge, 60], [20 - bulge, 18], [82, 18], 10),
      ...bend([82, 18], [144 + bulge, 18], [144 + bulge, 60], 10).slice(1),
      ...bend([144 + bulge, 60], [150 + bulge, 130], [146, 190], 10).slice(1),
      ...bend([146, 190], [146, 204], [130, 204], 4).slice(1),
      [34, 204],
      ...bend([34, 204], [18, 204], [18, 190], 4).slice(1),
      ...bend([18, 190], [14 - bulge, 130], [20 - bulge, 60], 10).slice(1),
    ])
    p.face("Pack", body, fabric, heavy)
    if (!dark)
      p.fill(
        "Pack shade",
        poly([
          ...bend([20 - bulge, 62], [14 - bulge, 130], [18, 190], 10),
          [30, 196],
          ...bend([30, 190], [28, 120], [34, 60], 10),
        ]),
        "tone",
      )
    else p.taper("Pack sheen", swell(bend([128, 40], [140 + bulge, 70], [138, 110], 10), 3), "paper")
    const zip = bend([26 - bulge * 0.6, 80], [30, 30], [82, 28], 12).concat(
      bend([82, 28], [134, 30], [138 + bulge * 0.6, 80], 12).slice(1),
    )
    p.line("Zip", poly(zip, false), mid, seam)
    p.line(
      "Zip teeth",
      spread(24, (i) => {
        const [x, y] = zip[i]!
        return lines([
          [x, y - 1.6],
          [x, y + 1.6],
        ])
      }),
      fine,
      seam,
    )
    p.face("Zip pulls", rounded(118, 34, 6, 12, 2) + rounded(124, 38, 6, 12, 2), "shade", fine)
    for (const s of [-1, 1]) {
      const x = 82 + s * (60 + bulge)
      p.face(
        "Compression strap",
        poly([
          [x, 92],
          [x - s * 26, 94],
          [x - s * 26, 101],
          [x, 99],
        ]),
        "shade",
        fine,
      )
      p.face("Buckle", rounded(s < 0 ? x + 18 : x - 26, 90, 8, 13, 2), "ink", fine)
      p.line(
        "Buckle slot",
        lines([
          [s < 0 ? x + 20 : x - 24, 96.5],
          [s < 0 ? x + 24 : x - 20, 96.5],
        ]),
        fine,
        "paper",
      )
    }
    p.face("Name tag", rounded(70, 58, 24, 14, 2), dark ? "shade" : "tone", fine)
    p.line(
      "Tag stitch",
      dashed([...along([72, 60], [92, 60], 8), ...along([92, 60], [92, 70], 4), ...along([92, 70], [72, 70], 8)]),
      fine,
      seam,
    )
    p.face(
      "Pocket",
      poly([
        ...bend([40, 128], [40, 112], [82, 110], 8),
        ...bend([82, 110], [124, 112], [124, 128], 8).slice(1),
        [126, 178],
        ...bend([126, 178], [126, 192], [112, 192], 4).slice(1),
        [52, 192],
        ...bend([52, 192], [38, 192], [38, 178], 4).slice(1),
      ]),
      dark ? "shade" : "paper",
      heavy,
    )
    p.line("Pocket zip", poly(bend([44, 126], [82, 112], [120, 126], 14), false), mid, seam)
    p.line(
      "Pocket stitch",
      dashed(bend([46, 134], [82, 120], [118, 134], 24)) +
        dashed([...along([44, 140], [44, 184], 10)]) +
        dashed([...along([120, 140], [120, 184], 10)]),
      fine,
      seam,
    )
    p.face("Pocket pull", rounded(108, 120, 6, 14, 2), "ink", fine)
    p.fill("Pocket shadow", poly(pts("42 192 124 192 120 198 46 198")), "shade")
    if (v.charm) charm(p, 120, 46)
    if (v.worn)
      p.line(
        "Wear",
        lines(pts("30 170 36 176"), pts("138 150 134 158"), pts("60 90 66 96"), pts("24 196 30 200")),
        mid,
        seam,
      )
  },
)

export const bags = {
  "school-bag": schoolBag,
  backpack,
}
