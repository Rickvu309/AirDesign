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
  range,
  spread,
  swell,
  type Pen,
  type Point,
  type Width,
} from "./ink.js"

function steam(p: Pen, x: number, y: number, rise: number) {
  for (const [dx, phase, tall] of [
    [-9, 0, 1],
    [2, 2, 1.2],
    [12, 4, 0.85],
  ] as const) {
    const points = Array.from({ length: 13 }, (_, i): Width => [
      x + dx + 4 * Math.sin(phase + i * 0.75),
      y - (i * rise * tall) / 12,
      1.5 * Math.sin((Math.PI * (i + 0.6)) / 13.2),
    ])
    p.taper("Steam", points)
  }
}

function vessel(cx: number, top: number, rx: number, ry: number, bottom: number, foot: number, belly = 0): Point[] {
  return [
    ...bend([cx - rx, top], [cx - rx - belly, (top + bottom) / 2 + 10], [cx - foot, bottom], 10),
    ...around(cx, bottom, foot, ry * 0.7, 180, 0, 12).slice(1, -1),
    ...bend([cx + foot, bottom], [cx + rx + belly, (top + bottom) / 2 + 10], [cx + rx, top], 10),
    ...around(cx, top, rx, ry, 0, 180, 16).slice(1),
  ]
}

const shading = (cx: number, top: number, rx: number, bottom: number, foot: number, belly = 0): Point[] => [
  ...bend([cx - rx, top], [cx - rx - belly, (top + bottom) / 2 + 10], [cx - foot, bottom], 10),
  ...bend([cx - foot * 0.45, bottom + 2], [cx - rx * 0.62, (top + bottom) / 2 + 6], [cx - rx * 0.66, top + 7], 10),
]

const cup = prop(
  "Japanese teacup without a handle, glazed, with steam; grip at the cup middle",
  [90, 112],
  [45, 72],
  { glaze: choice("plain", "drip", "stripes"), tea: choice("full", "empty"), steam: flag(true) },
  (p, v) => {
    const body = vessel(45, 34, 33, 8, 100, 26, 1)
    p.face("Foot", poly(around(45, 101, 22, 5, 0, 180, 12).concat(pts("23 98 67 98"))), "shade", mid)
    p.face("Cup", poly(body), "paper", heavy)
    p.fill("Body shade", poly(shading(45, 34, 33, 100, 26, 1)), "tone")
    if (v.glaze === "drip") {
      const edge = Array.from({ length: 31 }, (_, i): Point => {
        const x = 12 + i * 2.2
        const drip = [24, 47, 66].reduce((sum, c, k) => sum + (14 - k * 3) * Math.exp(-(((x - c) / 2.6) ** 2)), 0)
        return [x, 52 + 2.4 * Math.sin(x / 3.4) + drip]
      })
      p.face(
        "Glaze",
        poly([...around(45, 34, 33, 8, 180, 0, 16), [78, 34], ...edge.reverse(), [12, 34]]),
        "shade",
        fine,
      )
      p.fill("Glaze shine", oval(30, 44, 2.4, 6), "paper")
    }
    if (v.glaze === "stripes")
      for (let i = 0; i < 5; i++) {
        const x = 20 + i * 12.6
        p.taper("Brush stripe", swell(bend([x, 44], [x + 1.4, 70], [x - 0.6 + (i - 2) * 0.8, 94], 8), 3.2))
      }
    p.face("Rim", oval(45, 34, 33, 8), "paper", heavy)
    p.line("Rim lip", poly(around(45, 34, 30, 6.4, 200, 340, 12), false), fine)
    if (v.tea === "full") {
      p.face("Tea", oval(45, 36.4, 29, 5.6), "shade", fine)
      p.line("Tea shine", poly(around(45, 36.4, 20, 3.2, 200, 250, 6), false), mid, "paper")
    } else {
      p.fill(
        "Inner wall",
        poly([...around(45, 34, 30, 6.4, 180, 360, 16), ...around(45, 40, 24, 4, 0, 180, 12)]),
        "tone",
      )
      p.line("Inner floor", poly(around(45, 40, 24, 4, 0, 180, 12), false), fine)
    }
    p.line("Throwing rings", lines(pts("14 58 20 61"), pts("16 80 23 84"), pts("71 64 76 60")), fine)
    p.line("Rim light", poly(around(45, 34, 33, 8, 20, 70, 8), false), mid, "paper")
    if (v.steam) steam(p, 45, 26, 24)
  },
)

const mug = prop(
  "Ceramic mug with a loop handle, print and steam; grip at the handle",
  [126, 124],
  [111, 60],
  { print: choice("plain", "stripes", "dots"), steam: flag(true), worn: flag() },
  (p, v) => {
    const outer = [...bend([90, 36], [130, 30], [120, 62], 10), ...bend([120, 62], [112, 92], [90, 88], 10).slice(1)]
    const inner = [...bend([90, 76], [104, 78], [108, 62], 8), ...bend([108, 62], [114, 44], [90, 48], 8).slice(1)]
    p.face("Handle", poly([...outer, ...inner]), "paper", heavy)
    p.fill(
      "Handle shade",
      poly([...bend([112, 72], [108, 90], [92, 88], 8), ...bend([92, 82], [104, 82], [110, 66], 8)]),
      "tone",
    )
    p.line("Handle shine", poly(bend([96, 38], [120, 36], [117, 54], 8), false), mid, "paper")
    const body = vessel(51, 22, 41, 8.4, 102, 39, -1)
    p.face("Mug", poly(body), "paper", heavy)
    p.fill("Body shade", poly(shading(51, 22, 41, 102, 39, -1)), "tone")
    if (v.print === "stripes")
      for (const y of [48, 64])
        p.face(
          "Stripe",
          poly([...around(51, y, 41, 8, 0, 180, 16), ...around(51, y + 8, 41, 8, 180, 0, 16)]),
          "shade",
          fine,
        )
    if (v.print === "dots")
      p.fill(
        "Dots",
        pts("24 46 44 42 66 46 84 52 34 62 56 62 76 72 22 80 46 82 64 90")
          .map(([x, y]) => oval(x!, y!, 4.2 * (1 - Math.abs(x! - 51) / 70), 4))
          .join(""),
      )
    p.face("Rim", oval(51, 22, 41, 8.4), "paper", heavy)
    p.face("Coffee", oval(51, 25, 37, 6.2), "ink", fine)
    p.line("Coffee shine", poly(around(51, 25, 26, 3.6, 200, 250, 6), false), mid, "paper")
    p.line("Rim light", poly(around(51, 22, 41, 8.4, 20, 70, 8), false), mid, "paper")
    p.line("Base line", poly(around(51, 96, 39, 7, 10, 170, 14), false), fine)
    if (v.worn) {
      p.face("Chip", poly(pts("66 13.8 70 18 75 15.4 74 21")), "paper", fine)
      p.taper("Drip stain", swell(pts("20 30 19.6 44 20.4 58 20 64"), 2.6, 0.4), "shade")
      p.line("Crazing", lines(pts("80 40 84 46 82 54"), pts("84 46 89 48")), fine)
    }
    if (v.steam) steam(p, 51, 14, 22)
  },
)

const bowl = prop(
  "Rice bowl heaped with rice and chopsticks across; grip under the foot ring",
  [140, 126],
  [70, 108],
  {
    rice: choice("heap", "flat", "empty"),
    chopsticks: flag(true),
    pattern: choice("plain", "band", "waves"),
    steam: flag(),
  },
  (p, v) => {
    p.face("Foot ring", poly([...around(70, 108, 22, 5, 0, 180, 12), [48, 100], [92, 100]]), "shade", mid)
    const body = vessel(70, 56, 62, 12, 104, 26, 2)
    p.face("Bowl", poly(body), "paper", heavy)
    p.fill("Bowl shade", poly(shading(70, 56, 62, 104, 26, 2)), "tone")
    if (v.pattern === "band")
      p.face(
        "Rim band",
        poly([
          ...around(70, 56, 62, 12, 0, 180, 16),
          ...bend([8, 56], [9, 66], [10.6, 68], 2),
          ...around(70, 68, 59, 11, 180, 0, 16),
        ]),
        "shade",
        fine,
      )
    if (v.pattern === "waves")
      p.line(
        "Wave crests",
        spread(9, (i) => {
          const x = 22 + i * 12,
            y = 82 - Math.abs(i - 4) * 2.2
          return poly(around(x, y, 6, 5, 180, 360, 8), false) + poly(around(x, y, 3.4, 2.8, 180, 360, 6), false)
        }),
        fine,
      )
    p.face("Rim", oval(70, 56, 62, 12), "paper", heavy)
    p.fill("Inside", poly([...around(70, 56, 58, 10, 180, 360, 16), ...around(70, 62, 50, 6, 0, 180, 12)]), "tone")
    p.line("Rim light", poly(around(70, 56, 62, 12, 25, 75, 8), false), mid, "paper")
    if (v.rice !== "empty") {
      const tall = v.rice === "heap" ? 44 : 10
      const dome = (x: number) => 57 - tall * Math.sin(Math.PI * ((x - 14) / 112)) ** 0.8
      const mound = Array.from({ length: 14 }, (_, i) => {
        const x = 14 + i * 8
        return around(x + 4, Math.min(dome(x), dome(x + 8)) + 1.2, 4, 2.4 + (i % 3) * 0.6, 180, 360, 5).slice(i ? 1 : 0)
      }).flat()
      p.face("Rice", poly([...mound, ...around(70, 57, 56, 9, 0, 180, 16).slice(1)]), "paper", heavy)
      p.fill("Rice shade", poly([...mound.slice(0, 18), [44, 62], [16, 60]]), "tone")
      p.line(
        "Grains",
        spread(26, (i) => {
          const t = (i * 0.618) % 1,
            x = 22 + t * 96,
            top = dome(x)
          const y = top + 5 + ((i * 7) % 11) * ((57 - top) / 12)
          return poly(around(x, y, 2.6, 1.3, 200, 340, 4), false)
        }),
        fine,
      )
    }
    if (v.chopsticks)
      for (const [y0, y1, dx] of [
        [60, 18, 0],
        [66, 26, 6],
      ] as const) {
        const stick: Width[] = Array.from({ length: 9 }, (_, i) => [
          4 + dx + i * 16.6,
          y0 + ((y1 - y0) * i) / 8,
          5.4 - i * 0.42,
        ])
        p.face(
          "Chopstick",
          poly([
            ...stick.map(([x, y, w]): Point => [x, y - w / 2]),
            ...stick.reverse().map(([x, y, w]): Point => [x, y + w / 2]),
          ]),
          "shade",
          mid,
        )
        p.line(
          "Chopstick shine",
          lines([
            [8 + dx, y0 - 1.4],
            [72 + dx, y0 - 1.4 + (y1 - y0) * 0.42],
          ]),
          fine,
          "paper",
        )
      }
    if (v.steam) steam(p, 70, 18, 16)
  },
)

const chopsticks = prop(
  "Pair of chopsticks, lacquered, plain wood or split; grip at the upper third",
  [30, 160],
  [12, 112],
  { style: choice("lacquer", "wood", "split"), spread: range(0, 0.5, 1) },
  (p, v) => {
    const open = Number(v.spread) * 7
    const split = v.style === "split"
    for (const side of [-1, 1]) {
      const back = 15 + side * (split ? 3 : 4.6)
      const stick: Width[] = Array.from({ length: 11 }, (_, i) => {
        const t = i / 10
        return [back + side * open * t + side * (split ? 0 : 1.4) * t, 157 - t * 150, (split ? 6 : 5.8) - t * 3.6]
      })
      const outline = poly([
        ...stick.map(([x, y, w]): Point => [x - w / 2, y]),
        ...stick.reverse().map(([x, y, w]): Point => [x + w / 2, y]),
      ])
      if (v.style === "lacquer") {
        p.face("Stick", outline, "ink", mid)
        p.line(
          "Lacquer shine",
          lines([
            [back - 1, 150],
            [back - 1 + side * open * 0.6, 60],
          ]),
          fine,
          "paper",
        )
        p.line(
          "Gold bands",
          lines(
            [
              [back - 2.6, 132],
              [back + 2.6, 132],
            ],
            [
              [back - 2.6, 136],
              [back + 2.6, 136],
            ],
          ),
          mid,
          "paper",
        )
      } else {
        p.face("Stick", outline, "paper", mid)
        p.line(
          "Grain",
          lines([
            [back - 0.8, 152],
            [back - 0.8 + side * open * 0.7, 40],
          ]),
          fine,
        )
        p.fill(
          "Shade edge",
          poly([
            [back + 1.2, 156],
            [back + 2.6, 156],
            [back + 1.2 + side * open * 0.9, 20],
          ]),
          "tone",
        )
      }
    }
    if (v.style === "split") p.face("Joint", poly(pts("9 156 21 156 21 146 15 141 9 146")), "paper", mid)
  },
)

const teapot = prop(
  "Ceramic teapot, side handle or cane top handle, with lid; grip at the handle",
  [182, 136],
  (v) => (v.style === "kyusu" ? [18, 66] : [86, 10]),
  { style: choice("kyusu", "cane"), glaze: choice("plain", "dark", "crackle"), steam: flag() },
  (p, v) => {
    const dark = v.glaze === "dark"
    if (v.style === "cane") {
      const arch = bend([48, 60], [86, -36], [124, 60], 18)
      p.taper(
        "Cane back",
        arch.map(([x, y]): Width => [x + 2, y + 2, 4.6]),
        "shade",
      )
      p.face(
        "Cane",
        poly([...arch.map(([x, y]): Point => [x, y - 2.6]), ...arch.reverse().map(([x, y]): Point => [x, y + 2.6])]),
        "tone",
        mid,
      )
      p.line(
        "Cane nodes",
        spread(4, (i) => {
          const [x, y] = bend([48, 60], [86, -36], [124, 60], 18)[3 + i * 4]!
          return lines([
            [x - 2.4, y - 2.6],
            [x + 2.4, y + 2.6],
          ])
        }),
        mid,
      )
      p.face("Lugs", oval(50, 60, 5, 6) + oval(122, 60, 5, 6), "shade", mid)
    }
    const spout: Point[] = [
      ...bend([118, 96], [146, 92], [164, 54], 10),
      [170, 56],
      ...bend([168, 60], [154, 104], [122, 112], 10),
    ]
    p.face("Spout", poly(spout), dark ? "ink" : "paper", heavy)
    p.face("Spout mouth", oval(167, 56, 4.6, 2.4), "ink", fine)
    const body: Point[] = [
      ...around(86, 82, 58, 40, 180, 360, 28),
      ...bend([144, 82], [142, 120], [112, 124], 8),
      [60, 124],
      ...bend([60, 124], [30, 120], [28, 82], 8),
    ]
    p.face("Body", poly(body), dark ? "ink" : "paper", heavy)
    if (dark) {
      p.taper("Body shine", swell(around(86, 82, 46, 30, 200, 260, 10), 3.6), "paper")
      p.taper("Rim shine", swell(around(86, 82, 52, 34, 290, 330, 6), 2), "paper")
    } else {
      p.fill(
        "Body shade",
        poly([...around(86, 82, 58, 40, 120, 200, 12), ...around(80, 86, 40, 30, 200, 120, 12)]),
        "tone",
      )
      p.fill(
        "Contact shadow",
        poly([...bend([34, 112], [80, 130], [138, 110], 10), ...bend([132, 120], [80, 128], [40, 118], 8)]),
        "shade",
      )
    }
    if (v.glaze === "crackle")
      p.line(
        "Crackle",
        lines(
          pts("50 70 58 78 56 90 64 98"),
          pts("58 78 70 76"),
          pts("100 64 108 74 118 72"),
          pts("108 74 104 88 112 98"),
          pts("74 104 84 98 96 106"),
        ),
        fine,
      )
    p.face("Lid seat", oval(86, 48, 32, 8), dark ? "shade" : "tone", mid)
    p.face(
      "Lid",
      poly([
        ...around(86, 48, 28, 6.4, 0, 180, 14),
        ...bend([58, 48], [64, 34], [86, 33], 8),
        ...bend([86, 33], [108, 34], [114, 48], 8),
      ]),
      dark ? "ink" : "paper",
      heavy,
    )
    p.face("Knob", oval(86, 30, 7, 4.6), dark ? "shade" : "tone", mid)
    p.line("Lid light", poly(bend([66, 42], [70, 36], [80, 35], 6), false), mid, dark ? "paper" : "ink")
    if (v.style === "kyusu") {
      const rod: Width[] = Array.from({ length: 9 }, (_, i) => [34 - i * 3.6, 84 - i * 2.4, 13 - i * 0.6])
      p.face(
        "Side handle",
        poly([
          ...rod.map(([x, y, w]): Point => [x, y - w / 2]),
          ...rod.reverse().map(([x, y, w]): Point => [x, y + w / 2]),
        ]),
        dark ? "ink" : "paper",
        heavy,
      )
      p.face("Handle end", oval(5.4, 65, 3.4, 5.6), "shade", mid)
      p.line("Handle grooves", lines(pts("22 70 24 82"), pts("16 66 18 78")), fine, dark ? "paper" : "ink")
    }
    if (v.steam) steam(p, 166, 46, 20)
  },
)

export const table = { cup, mug, "rice-bowl": bowl, chopsticks, teapot }
