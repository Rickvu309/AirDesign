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
  type Point,
} from "./ink.js"

const phone = prop(
  "Smartphone, front or back, screen off, lit or cracked; grip at the lower middle",
  [68, 134],
  [34, 96],
  { face: choice("front", "back"), screen: choice("off", "lit", "cracked"), case: flag() },
  (p, v) => {
    if (v.case) {
      p.face("Case", rounded(1, 1, 66, 132, 13), "shade", heavy)
      p.fill(
        "Bumpers",
        rounded(1, 1, 12, 12, 5) + rounded(55, 1, 12, 12, 5) + rounded(1, 121, 12, 12, 5) + rounded(55, 121, 12, 12, 5),
      )
    }
    p.face("Side buttons", rect(3, 30, 3, 10) + rect(3, 44, 3, 16) + rect(62, 38, 3, 20), "shade", fine)
    if (v.face === "back") {
      p.face("Back", rounded(5, 4, 58, 126, 10), "tone", heavy)
      p.taper("Back sheen", swell(pts("50 20 54 64 50 116"), 4), "paper")
      p.face("Camera bump", rounded(10, 10, 24, 34, 7), "ink", mid)
      for (const y of [19, 35]) {
        p.face("Lens ring", oval(22, y, 6.4), "shade", fine)
        p.fill("Lens", oval(22, y, 4))
        p.line("Lens glint", poly(around(22, y, 2.6, 2.6, 200, 260, 4), false), fine, "paper")
      }
      p.face("Flash", oval(30, 27, 1.8), "paper", fine)
      p.line("Mark", poly(around(34, 74, 6, 6, 0, 330, 12), false), fine)
      return
    }
    p.face("Frame", rounded(5, 4, 58, 126, 10), "ink", heavy)
    p.line("Frame shine", poly(bend([8, 20], [7, 8], [20, 6.6], 6), false), fine, "paper")
    const screen = rounded(9, 10, 50, 114, 6)
    if (v.screen === "lit") {
      p.face("Screen", screen, "paper", fine)
      p.fill("Header", rect(11, 18, 46, 10), "tone")
      p.fill("Them", rounded(13, 34, 30, 10, 4) + rounded(13, 66, 24, 10, 4), "tone")
      p.fill("Me", rounded(26, 50, 30, 11, 4) + rounded(32, 82, 24, 10, 4))
      p.line(
        "Words",
        lines(pts("16 39 38 39"), pts("29 55.5 51 55.5"), pts("16 71 33 71"), pts("35 87 52 87")),
        fine,
        "paper",
      )
      p.fill("Typing", rounded(13, 108, 44, 9, 4), "tone")
      p.fill("Status", oval(15, 14, 1) + rect(48, 13, 7, 2.4))
    } else {
      p.face("Screen", screen, "ink", fine)
      p.fill("Glare", poly(pts("12 70 42 12 52 12 12 90")) + poly(pts("12 102 56 26 56 34 12 110")), "shade")
      p.line("Glare edge", lines(pts("14 66 40 14")), fine, "paper")
      if (v.screen === "cracked") {
        const [cx, cy] = [40, 44]
        p.line(
          "Cracks",
          spread(9, (i) => {
            const a = (i / 9) * Math.PI * 2 + 0.3
            const reach = 18 + ((i * 7) % 5) * 9
            return lines([
              [cx, cy],
              [cx + Math.cos(a) * reach * 0.5 + 2, cy + Math.sin(a) * reach * 0.5],
              [
                Math.max(10, Math.min(58, cx + Math.cos(a) * reach)),
                Math.max(11, Math.min(123, cy + Math.sin(a) * reach * 1.4)),
              ],
            ])
          }) +
            poly(around(cx, cy, 6, 6, 0, 360, 9), false) +
            poly(around(cx, cy, 13, 12, 20, 300, 9), false),
          fine,
          "paper",
        )
      }
    }
    p.fill("Camera", rounded(28, 12, 12, 4, 2))
  },
)

const camera = prop(
  "Camera, reflex or compact, with lens and strap; grip at the right hand grip",
  [184, 124],
  [160, 78],
  { type: choice("reflex", "compact"), flash: flag(), strap: flag(true) },
  (p, v) => {
    const reflex = v.type === "reflex"
    if (v.strap) {
      p.taper(
        "Strap left",
        bend([14, 54], [2, 30], [14, 3], 8).map(([x, y]): [number, number, number] => [x, y, 6]),
        "shade",
      )
      p.taper(
        "Strap right",
        bend([170, 54], [182, 30], [170, 3], 8).map(([x, y]): [number, number, number] => [x, y, 6]),
        "shade",
      )
      p.face("Strap lugs", rounded(8, 46, 10, 10, 3) + rounded(166, 46, 10, 10, 3), "tone", fine)
    }
    if (v.flash) p.face("Flash", rounded(reflex ? 70 : 128, reflex ? 0 : 14, 40, 14, 3), "shade", mid)
    if (reflex) {
      p.face("Prism", poly(pts("58 36 70 10 114 10 126 36")), "ink", heavy)
      p.line("Prism facets", lines(pts("70 12 64 34"), pts("114 12 120 34")), fine, "paper")
      p.face("Top plate", rounded(10, 32, 164, 16, 5), "shade", heavy)
      p.face("Body", rounded(8, 42, 168, 76, 8), "ink", heavy)
      p.fill(
        "Leather",
        spread(30, (i) => oval(20 + (i % 6) * 7 + (Math.floor(i / 6) % 2) * 3.5, 60 + Math.floor(i / 6) * 9, 1)),
        "shade",
      )
      p.face("Hand grip", poly(pts("148 44 174 44 178 70 174 116 148 116")), "ink", heavy)
      p.line(
        "Grip grooves",
        spread(5, (i) =>
          lines([
            [156 + i * 4, 52],
            [156 + i * 4, 108],
          ]),
        ),
        fine,
        "paper",
      )
      p.face("Shutter", oval(158, 30, 7, 3.6), "tone", mid)
      p.face("Dial", rounded(22, 26, 28, 8, 3), "tone", mid)
      p.line(
        "Dial ticks",
        spread(7, (i) =>
          lines([
            [25 + i * 3.8, 27],
            [25 + i * 3.8, 33],
          ]),
        ),
        fine,
      )
    } else {
      p.face("Body", rounded(8, 30, 168, 86, 12), "paper", heavy)
      p.fill("Body shade", poly(pts("10 96 174 96 174 106 164 114 20 114 10 106")), "tone")
      p.face("Viewfinder", rounded(20, 40, 22, 14, 3), "ink", mid)
      p.line("Viewfinder glint", lines(pts("24 44 30 44")), fine, "paper")
      p.face("Hand grip", rounded(146, 40, 24, 70, 8), "shade", heavy)
      p.face("Shutter", rounded(140, 22, 18, 8, 3), "tone", mid)
    }
    const [cx, cy, r] = reflex ? [92, 80, 36] : [86, 74, 30]
    p.face("Lens barrel", oval(cx, cy, r), "shade", heavy)
    p.line(
      "Knurling",
      spread(28, (i) => {
        const a = (i / 28) * Math.PI * 2
        return lines([
          [cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86],
          [cx + Math.cos(a) * r * 0.98, cy + Math.sin(a) * r * 0.98],
        ])
      }),
      fine,
    )
    p.face("Lens ring", oval(cx, cy, r * 0.78), "ink", mid)
    p.face("Glass", oval(cx, cy, r * 0.6), "ink", mid)
    p.line(
      "Inner rings",
      poly(around(cx, cy, r * 0.42, r * 0.42, 0, 360, 20), false) +
        poly(around(cx, cy, r * 0.24, r * 0.24, 0, 360, 16), false),
      fine,
      "shade",
    )
    p.taper("Lens glare", swell(around(cx, cy, r * 0.48, r * 0.48, 200, 260, 8), 3), "paper")
    p.fill("Lens glint", oval(cx + r * 0.22, cy + r * 0.22, 2.6, 1.8), "paper")
  },
)

const guitar = prop(
  "Acoustic or electric guitar with strings and frets; grip at the neck middle",
  [116, 340],
  [58, 92],
  { type: choice("acoustic", "electric"), finish: choice("natural", "sunburst", "dark"), strap: flag() },
  (p, v) => {
    const acoustic = v.type === "acoustic"
    const ys = Array.from({ length: 41 }, (_, i) => 172 + i * 4.1)
    const half = (y: number) =>
      acoustic
        ? Math.max(
            42 * Math.sqrt(Math.max(0, 1 - ((y - 198) / 27) ** 2)),
            54 * Math.sqrt(Math.max(0, 1 - ((y - 284) / 52) ** 2)),
            y > 196 && y < 300 ? 37 : 0,
          )
        : Math.max(
            36 * Math.sqrt(Math.max(0, 1 - ((y - 212) / 30) ** 2)),
            47 * Math.sqrt(Math.max(0, 1 - ((y - 284) / 50) ** 2)),
            y > 210 && y < 300 ? 34 : 0,
          )
    const edge = (s: number) =>
      ys.map((y): Point => [58 + s * half(y) * (!acoustic && s > 0 && y < 240 ? 0.62 + ((y - 172) / 68) * 0.38 : 1), y])
    const body = poly([...edge(-1), ...edge(1).reverse()])
    if (v.strap) {
      p.taper(
        "Strap",
        bend([20, 330], [-30, 230], [50, 178], 18).map(([x, y]): [number, number, number] => [Math.max(4, x), y, 7]),
        "shade",
      )
    }
    const dark = v.finish === "dark"
    p.face("Body", body, dark ? "ink" : "paper", heavy)
    if (v.finish === "sunburst") {
      p.fill("Burst", body, "shade")
      p.fill(
        "Burst centre",
        poly(
          ys
            .slice(4, -4)
            .map((y): Point => [58 - half(y) * 0.72, y])
            .concat(
              ys
                .slice(4, -4)
                .map((y): Point => [58 + half(y) * 0.72, y])
                .reverse(),
            ),
        ),
        "paper",
      )
      p.fill(
        "Burst blend",
        poly(
          ys
            .slice(4, -4)
            .map((y): Point => [58 - half(y) * 0.72, y])
            .concat(
              ys
                .slice(4, -4)
                .map((y): Point => [58 + half(y) * 0.72, y])
                .reverse(),
            ),
        ),
        "tone",
      )
    }
    if (v.finish === "natural")
      p.fill(
        "Edge shade",
        poly([
          ...edge(1).slice(2, -2),
          ...edge(1)
            .slice(2, -2)
            .reverse()
            .map(([x, y]): Point => [x - 8, y]),
        ]),
        "tone",
      )
    p.taper(
      "Body shine",
      swell(
        ys.slice(22, 36).map((y): Point => [58 - half(y) * 0.7, y]),
        3.4,
      ),
      dark ? "paper" : "tone",
    )
    if (acoustic) {
      p.face(
        "Pickguard",
        poly([...around(58, 228, 26, 22, 120, 300, 12), [86, 248], [78, 252]]),
        dark ? "shade" : "tone",
        fine,
      )
      p.face("Soundhole", oval(58, 228, 15), "ink", mid)
      p.line(
        "Rosette",
        poly(around(58, 228, 19, 19, 0, 360, 24), false) + poly(around(58, 228, 21.5, 21.5, 0, 360, 24), false),
        fine,
        dark ? "paper" : "ink",
      )
      p.face("Bridge", rounded(40, 292, 36, 9, 3), "ink", mid)
      p.line("Saddle", lines(pts("46 294.6 70 294.6")), mid, "paper")
    } else {
      p.face("Guard", poly(pts("46 230 72 226 80 250 76 300 52 306 40 262")), dark ? "shade" : "tone", fine)
      p.face("Pickups", rounded(44, 238, 28, 9, 2) + rounded(44, 268, 28, 9, 2), "ink", mid)
      p.fill(
        "Pole pieces",
        spread(6, (i) => oval(47.5 + i * 4.2, 242.5, 0.9) + oval(47.5 + i * 4.2, 272.5, 0.9)),
        "paper",
      )
      p.face("Knobs", oval(84, 284, 4.6) + oval(80, 298, 4.6) + oval(68, 308, 4.6), "shade", fine)
      p.face("Bridge", rounded(44, 296, 28, 8, 2), "tone", mid)
    }
    p.face("Neck", poly(pts("52 28 64 28 65 186 51 186")), "ink", heavy)
    const frets = Array.from({ length: 16 }, (_, i) => 30 + 150 * (1 - 0.94 ** (i + 1)) * 1.15)
    p.line(
      "Frets",
      frets
        .map((y) =>
          lines([
            [52, y],
            [64, y],
          ]),
        )
        .join(""),
      mid,
      "paper",
    )
    p.fill("Inlays", [2, 4, 6, 8].map((i) => oval(58, (frets[i]! + frets[i + 1]!) / 2, 1.6)).join(""), "paper")
    p.face("Headstock", poly(pts("50 30 46 6 52 1 64 1 70 6 66 30")), dark ? "ink" : "shade", heavy)
    p.face(
      "Pegs",
      spread(3, (i) => oval(42, 9 + i * 8, 3.8, 2.6) + oval(74, 9 + i * 8, 3.8, 2.6)),
      "tone",
      fine,
    )
    p.fill(
      "Post holes",
      spread(3, (i) => oval(52, 9 + i * 8, 1.2) + oval(64, 9 + i * 8, 1.2)),
      "paper",
    )
    p.face("Nut", rect(51, 28, 14, 3), "paper", fine)
    p.line(
      "Strings on neck",
      spread(6, (i) =>
        lines([
          [53 + i * 2, 30],
          [52.6 + i * 2.2, 186],
        ]),
      ),
      0.3,
      "paper",
    )
    p.line(
      "Strings on body",
      spread(6, (i) =>
        lines([
          [52.6 + i * 2.2, 186],
          [52 + i * 2.4, acoustic ? 294 : 298],
        ]),
      ),
      0.3,
      dark ? "paper" : "ink",
    )
  },
)

export const devices = {
  phone,
  camera,
  guitar,
}
