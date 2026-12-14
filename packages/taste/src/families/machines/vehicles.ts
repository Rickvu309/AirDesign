import type { Paint } from "../shapes/index.js"
import {
  around,
  bend,
  choice,
  fine,
  flag,
  heavy,
  hatch,
  lines,
  machine,
  mid,
  oval,
  poly,
  pts,
  rect,
  rivets,
  rounded,
  segs,
  shape,
  shine,
  spoked,
  spread,
  tube,
  wheel,
  type Pen,
  type Point,
} from "./ink.js"

const time = choice("day", "night")

function glass(p: Pen, x: number, y: number, w: number, h: number, night: boolean, seated = 0) {
  p.face("Window", rounded(x, y, w, h, 2.4), night ? "paper" : "tone", mid)
  if (night) {
    for (let i = 0; i < seated; i++) {
      const cx = x + (w * (i + 0.5)) / seated
      p.fill(
        "Passenger",
        oval(cx, y + h * 0.5, w * 0.1, h * 0.14) +
          shape(
            `${cx - w * 0.2} ${y + h} ${cx - w * 0.16} ${y + h * 0.72} ${cx + w * 0.16} ${y + h * 0.72} ${cx + w * 0.2} ${y + h}`,
          ),
        "shade",
      )
    }
  } else {
    shine(
      p,
      [
        [x + w * 0.2, y + h * 0.9],
        [x + w * 0.4, y + h * 0.5],
        [x + w * 0.6, y + h * 0.1],
      ],
      Math.min(w, h) * 0.12,
    )
    p.line(
      "Glass glint",
      lines([
        [x + w * 0.62, y + h * 0.8],
        [x + w * 0.78, y + h * 0.4],
      ]),
      fine,
      "paper",
    )
  }
}

function arch(p: Pen, x: number, y: number, r: number) {
  p.fill("Wheel arch", poly([...around(x, y, r, r, 180, 360, 16), [x + r, y + 6], [x - r, y + 6]]), "ink")
}

const bus = machine(
  "City bus side view, front to the right; doors shut or open, day or night",
  [360, 160],
  { livery: choice("stripe", "plain", "dark"), doors: choice("shut", "open"), time },
  (p, v) => {
    const night = v.time === "night"
    const body: Paint = v.livery === "dark" ? "shade" : "paper"
    p.fill("Ground shadow", oval(180, 154, 172, 4), "tone")
    p.face("Roof unit", rounded(110, 4, 96, 12, 4), "shade", mid)
    p.line(
      "Roof fins",
      spread(9, (i) => segs(`${118 + i * 10} 6 ${118 + i * 10} 14`)),
      fine,
      "paper",
    )
    p.face("Body", shape("8 22 16 14 328 14 344 20 352 58 352 130 8 130"), body, heavy)
    p.fill("Lower shade", shape("8 106 352 106 352 130 8 130"), v.livery === "dark" ? "ink" : "tone")
    if (v.livery !== "plain")
      p.fill("Livery stripe", shape("8 86 352 86 352 96 8 96"), v.livery === "dark" ? "paper" : "ink")
    p.line("Panel seams", segs("60 80 60 130 160 80 160 130 230 80 230 130 8 106 352 106"), fine)
    p.face("Skirt", rect(8, 120, 344, 12), "shade", mid)
    arch(p, 70, 132, 28)
    arch(p, 284, 132, 28)
    wheel(p, 70, 132, 23)
    wheel(p, 284, 132, 23)
    const panes = [16, 54, 132, 170, 208, 246]
    for (const x of panes) glass(p, x, 28, 34, 46, night, 2)
    for (const x of [92, 316]) {
      if (v.doors === "open") {
        p.face("Doorway", rect(x, 26, 28, 94), "ink", mid)
        p.face("Folded leaf", rect(x - 2, 26, 6, 94), "tone", fine)
        p.face("Folded leaf", rect(x + 24, 26, 6, 94), "tone", fine)
        p.face("Step", rect(x + 2, 112, 24, 6), "shade", fine)
      } else {
        p.face("Door", rect(x, 26, 28, 94), body, mid)
        glass(p, x + 3, 30, 10, 80, night)
        glass(p, x + 15, 30, 10, 80, night)
        p.line("Door seam", segs(`${x + 14} 26 ${x + 14} 120`), mid)
      }
    }
    p.face("Windscreen", shape("336 24 346 24 352 60 340 76"), night ? "paper" : "tone", mid)
    p.face("Destination sign", rect(276, 16, 48, 9), "ink", fine)
    p.fill(
      "Sign dots",
      spread(7, (i) => rect(280 + i * 6, 18.5, 3.4, 4)),
      "paper",
    )
    p.face("Headlight", rounded(338, 98, 12, 8, 3), "paper", mid)
    p.fill("Indicator", rect(340, 110, 9, 4), "shade")
    tube(p, "Mirror arm", [346, 26], [356, 36], 2.4, "shade", fine)
    p.face("Mirror", rounded(352, 34, 6, 18, 2), "ink", fine)
    rivets(
      p,
      Array.from({ length: 16 }, (_, i): Point => [24 + i * 20, 101]),
      0.8,
    )
    shine(
      p,
      [
        [20, 18],
        [160, 17],
        [320, 18],
      ],
      2.6,
    )
  },
)

const truck = machine(
  "Delivery truck side view, cab to the right; box or flatbed with crates",
  [320, 180],
  { body: choice("box", "flatbed"), logo: flag(true), dirt: flag() },
  (p, v) => {
    p.fill("Ground shadow", oval(160, 174, 154, 4), "tone")
    p.face("Chassis", rect(8, 132, 290, 10), "ink", mid)
    p.face("Fuel tank", rounded(130, 136, 44, 18, 7), "shade", mid)
    p.line("Tank straps", segs("142 136 142 154 162 136 162 154"), fine, "paper")
    if (v.body === "box") {
      p.face("Cargo box", rect(6, 12, 222, 120), "paper", heavy)
      p.line(
        "Box ribs",
        spread(11, (i) => segs(`${24 + i * 19} 14 ${24 + i * 19} 130`)),
        fine,
      )
      p.fill("Box shade", shape("6 112 228 112 228 132 6 132"), "tone")
      p.face("Rear frame", rect(6, 12, 8, 120), "shade", mid)
      p.line("Roof rail", segs("6 18 228 18"), mid)
      if (v.logo) {
        p.face("Logo panel", rounded(66, 42, 104, 50, 6), "ink", mid)
        p.face("Logo parcel", shape("100 56 118 50 136 56 136 76 118 82 100 76"), "paper", fine)
        p.line("Parcel tape", segs("100 56 118 62 118 62 136 56 118 62 118 82"), fine)
        p.taper(
          "Logo swoosh",
          [
            [76, 84, 0.4],
            [118, 88, 3],
            [160, 82, 0.4],
          ],
          "paper",
        )
      }
    } else {
      p.face("Deck", rect(6, 120, 222, 12), "shade", heavy)
      p.face("Headboard", rect(214, 52, 12, 68), "tone", mid)
      for (const [x, y, w, h] of [
        [14, 72, 64, 48],
        [82, 80, 60, 40],
        [146, 64, 64, 56],
        [40, 34, 62, 38],
      ] as const) {
        p.face("Crate", rect(x, y, w, h), "paper", mid)
        p.line(
          "Crate boards",
          segs(
            `${x} ${y + h / 3} ${x + w} ${y + h / 3} ${x} ${y + (2 * h) / 3} ${x + w} ${y + (2 * h) / 3} ${x} ${y} ${x + w} ${y + h}`,
          ),
          fine,
        )
        p.fill("Crate side", rect(x + w - 6, y, 6, h), "tone")
      }
      p.line("Straps", segs("12 70 228 60 30 120 30 32 120 120 120 78 190 120 190 64"), mid)
    }
    p.face("Cab", shape("232 36 288 36 300 44 312 84 314 132 232 132"), "paper", heavy)
    p.fill("Cab shade", shape("232 108 314 108 314 132 232 132"), "tone")
    p.face("Windscreen", shape("286 42 296 46 308 84 292 84"), "tone", mid)
    p.face("Side window", shape("244 42 282 42 286 82 244 82"), "tone", mid)
    shine(
      p,
      [
        [250, 78],
        [262, 60],
        [274, 46],
      ],
      3.2,
    )
    p.line("Door seam", segs("240 40 240 126 290 88 290 126 240 126 290 126"), mid)
    p.face("Handle", rounded(270, 92, 12, 4, 2), "ink", fine)
    tube(p, "Mirror arm", [296, 46], [306, 30], 2.6, "shade", fine)
    p.face("Mirror", rounded(302, 22, 8, 18, 2), "ink", fine)
    p.face("Grille", rect(306, 92, 8, 28), "ink", fine)
    p.line(
      "Grille bars",
      spread(5, (i) => segs(`306 ${96 + i * 5} 314 ${96 + i * 5}`)),
      fine,
      "paper",
    )
    p.face("Headlight", rounded(304, 86, 10, 6, 2), "paper", fine)
    p.face("Bumper", rect(296, 128, 20, 8), "shade", mid)
    p.face("Step", rect(244, 126, 22, 6), "shade", fine)
    arch(p, 270, 148, 25)
    arch(p, 70, 148, 25)
    wheel(p, 270, 148, 21)
    wheel(p, 60, 148, 21)
    wheel(p, 84, 148, 21, 6, false)
    p.face("Mud flap", rect(108, 136, 6, 24), "ink", fine)
    if (v.dirt) {
      p.line("Grime", hatch(10, 104, 300, 26, 5, 0.5), fine)
      p.fill(
        "Mud",
        spread(18, (i) => oval(12 + ((i * 53) % 296), 120 + ((i * 7) % 14), 1.6 + (i % 3), 1.2)),
        "shade",
      )
    }
  },
)

const train = machine(
  "Commuter train carriage side view, two bogies; day or night windows",
  [400, 150],
  { livery: choice("stripe", "plain"), pantograph: flag(), time },
  (p, v) => {
    const night = v.time === "night"
    p.face("Rail", rect(0, 144, 400, 5), "shade", fine)
    p.line(
      "Sleepers",
      spread(20, (i) => segs(`${4 + i * 20} 149 ${12 + i * 20} 149`)),
      mid,
    )
    if (v.pantograph) {
      p.line("Pantograph", lines(pts("160 20 190 2 220 20"), pts("170 20 190 6 210 20"), pts("176 2 204 2")), mid)
      p.face("Pantograph base", rect(164, 16, 52, 6), "shade", fine)
    } else {
      p.face("Roof unit", rounded(150, 10, 100, 10, 3), "shade", mid)
      p.line(
        "Unit grille",
        spread(10, (i) => segs(`${156 + i * 9} 12 ${156 + i * 9} 18`)),
        fine,
        "paper",
      )
    }
    p.face("Body", rounded(6, 20, 388, 104, 8), "paper", heavy)
    p.line(
      "Body ribs",
      spread(30, (i) => segs(`${12 + i * 13} 98 ${12 + i * 13} 120`)),
      fine,
      "tone",
    )
    if (v.livery === "stripe") {
      p.fill("Line stripe", rect(6, 86, 388, 9), "ink")
      p.fill("Line stripe", rect(6, 28, 388, 4), "shade")
    }
    p.line("Roof edge", segs("10 34 390 34"), fine)
    for (const x of [26, 160, 294]) {
      const doorW = 44
      p.face("Doors", rect(x + 34, 38, doorW, 82), "paper", mid)
      p.line("Door split", segs(`${x + 34 + doorW / 2} 38 ${x + 34 + doorW / 2} 120`), mid)
      glass(p, x + 38, 44, 15, 34, night, 1)
      glass(p, x + 59, 44, 15, 34, night, 1)
    }
    for (const x of [8, 108, 242, 376])
      glass(p, x, 42, x === 376 || x === 8 ? 12 : 42, 36, night, x === 376 || x === 8 ? 0 : 3)
    for (const x of [126]) glass(p, x, 42, 26, 36, night, 2)
    glass(p, 260, 42, 26, 36, night, 2)
    p.face("Under frame", rect(14, 122, 372, 8), "ink", mid)
    p.face("Equipment", rect(140, 124, 120, 12), "shade", fine)
    p.line(
      "Equipment grille",
      spread(8, (i) => segs(`${148 + i * 14} 126 ${148 + i * 14} 134`)),
      fine,
      "paper",
    )
    for (const x of [80, 320]) {
      p.face("Bogie", rect(x - 40, 124, 80, 14), "shade", mid)
      p.face("Spring", rect(x - 6, 124, 12, 10), "ink", fine)
      for (const dx of [-24, 24]) wheel(p, x + dx, 136, 9, 4, false)
    }
    p.face("Coupler", rect(0, 112, 8, 8) + rect(392, 112, 8, 8), "ink", fine)
    shine(
      p,
      [
        [20, 26],
        [200, 24],
        [380, 26],
      ],
      2.4,
    )
  },
)

const motorbike = machine(
  "Motorbike or motorcycle side view, front right; sport or naked, speed",
  [250, 150],
  { style: choice("sport", "naked"), speed: flag(), lit: flag() },
  (p, v) => {
    const sport = v.style === "sport"
    p.fill("Ground shadow", oval(124, 146, 112, 3.4), "tone")
    if (v.speed)
      p.line(
        "Speed lines",
        spread(8, (i) => segs(`${2 + (i % 3) * 8} ${30 + i * 12} ${40 + (i % 2) * 20} ${30 + i * 12}`)),
        fine,
      )
    if (v.lit) {
      p.fill("Beam", shape("226 62 250 46 250 96 226 74"), "tone")
    }
    for (const x of [54, 196]) {
      if (v.speed) {
        p.face("Tyre", oval(x, 112, 31), "ink", heavy)
        p.face("Blur disc", oval(x, 112, 24), "tone", fine)
        p.line(
          "Blur",
          spread(3, (i) => poly(around(x, 112, 10 + i * 5, 10 + i * 5, 200 + i * 30, 300 + i * 30, 8), false)),
          fine,
          "paper",
        )
      } else wheel(p, x, 112, 31, 5, true, 0.8)
      p.face("Brake disc", oval(x, 112, 10), "paper", fine)
    }
    tube(p, "Swingarm", [104, 100], [54, 112], 8, "shade", mid)
    p.line("Chain", lines(pts("104 94 54 104"), pts("104 106 54 120")), fine)
    tube(p, "Fork", [182, 46], [196, 112], 6, "paper", mid)
    p.face(
      "Front fender",
      poly([...around(196, 112, 36, 36, 200, 300, 10), ...around(196, 112, 33, 33, 300, 200, 10)]),
      "shade",
      fine,
    )
    p.face("Exhaust", shape("80 112 140 104 150 108 144 118 84 120"), "shade", mid)
    p.line("Exhaust ring", segs("128 105 130 117"), mid, "paper")
    p.face("Engine", shape("90 70 140 66 150 96 124 110 96 104"), "tone", heavy)
    p.line(
      "Cooling fins",
      spread(5, (i) => segs(`${94 + i * 2} ${74 + i * 6} ${144 - i * 1} ${70 + i * 6}`)),
      mid,
    )
    p.face("Crankcase", oval(120, 98, 12, 10), "shade", mid)
    if (sport) {
      p.face("Fairing", shape("120 70 168 46 200 40 216 56 206 84 172 100 146 96"), "paper", heavy)
      p.fill("Fairing shade", shape("146 96 172 100 206 84 210 74 176 88 150 88"), "tone")
      p.face("Screen", shape("186 42 206 28 214 32 204 48"), "tone", mid)
      p.taper(
        "Fairing stripe",
        [
          [150, 74, 0.5],
          [180, 62, 4],
          [208, 52, 0.5],
        ],
        "ink",
      )
      p.face("Tail", shape("40 58 70 50 110 56 96 66 52 66"), "paper", heavy)
    } else {
      p.line("Frame trellis", lines(pts("100 64 160 50 120 80 160 50 140 96 100 64")), mid)
      p.face("Headlight", oval(206, 56, 9, 11), "paper", heavy)
      p.fill("Lens", oval(208, 56, 5, 7), "tone")
      p.face("Tail", shape("50 60 70 54 104 58 98 64 56 66"), "shade", mid)
    }
    p.face("Tank", shape("104 52 120 40 156 38 170 52 150 64 112 64"), sport ? "ink" : "paper", heavy)
    shine(
      p,
      [
        [118, 46],
        [138, 42],
        [158, 44],
      ],
      3,
    )
    p.face("Seat", shape("62 54 104 50 112 60 70 62"), "ink", mid)
    tube(p, "Clip-on", [176, 40], [160, 34], 3, "ink", fine)
    tube(p, "Mirror stalk", [178, 40], [184, 28], 1.6, "ink", fine)
    p.face("Mirror", oval(186, 26, 6, 3.6), "ink", fine)
    p.face("Footpeg", rect(92, 104, 14, 4), "ink", fine)
    p.fill("Tail light", shape("40 58 46 56 46 62 40 62"), "shade")
  },
)

const cyclo = machine(
  "Xich lo cyclo side view: passenger seat in front, rider pedals behind",
  [260, 190],
  { hood: choice("down", "up"), cushion: choice("plain", "floral"), lamp: flag(true) },
  (p, v) => {
    p.fill("Ground shadow", oval(130, 184, 122, 4), "tone")
    spoked(p, 214, 150, 32)
    tube(p, "Frame", [118, 132], [184, 150], 5, "paper", mid)
    tube(p, "Rear stay", [214, 150], [186, 86], 4, "paper", mid)
    tube(p, "Seat tube", [186, 86], [178, 150], 5, "paper", mid)
    tube(p, "Top tube", [120, 70], [186, 86], 5, "paper", mid)
    p.face("Chainring", oval(178, 150, 10), "paper", mid)
    p.line("Chain", lines(pts("178 140 214 142"), pts("178 160 214 158")), fine)
    tube(p, "Crank", [178, 150], [168, 164], 3.4, "ink", fine)
    p.face("Pedal", rect(160, 162, 16, 5), "shade", fine)
    p.face("Saddle", shape("176 78 200 74 206 80 184 86"), "ink", heavy)
    tube(p, "Handlebar post", [122, 50], [126, 74], 4, "shade", fine)
    p.line("Handlebar", poly(bend([110, 48], [124, 42], [140, 50], 8), false), heavy)
    p.face("Seat frame", shape("14 132 116 132 120 120 22 116"), "shade", mid)
    p.face("Seat bucket", shape("20 130 24 88 44 78 104 76 116 86 118 130"), "paper", heavy)
    p.fill("Bucket shade", shape("96 76 104 76 116 86 118 130 104 130 108 88"), "tone")
    p.face("Cushion", shape("30 104 104 104 108 120 28 120"), v.cushion === "floral" ? "tone" : "shade", mid)
    p.face("Backrest", shape("96 70 110 70 114 106 98 106"), v.cushion === "floral" ? "tone" : "shade", mid)
    if (v.cushion === "floral")
      p.fill(
        "Flowers",
        spread(7, (i) => oval(36 + i * 10, 111 + (i % 2) * 3, 2.4)) + oval(104, 82, 2.4) + oval(106, 94, 2.4),
        "paper",
      )
    p.line("Bucket rim", poly(bend([24, 90], [60, 70], [114, 86], 10), false), mid)
    p.face("Footboard", rect(6, 128, 30, 6), "ink", mid)
    p.face(
      "Mudguard",
      poly([...around(62, 152, 36, 36, 190, 350, 12), ...around(62, 152, 32, 32, 350, 190, 12)]),
      "shade",
      mid,
    )
    spoked(p, 62, 152, 30)
    if (v.hood === "up") {
      p.face(
        "Hood",
        poly([
          [110, 84],
          ...bend([110, 84], [100, 10], [20, 46], 14).slice(1),
          [24, 58],
          ...bend([24, 58], [92, 30], [102, 86], 10).slice(1),
        ]),
        "ink",
        heavy,
      )
      p.line("Hood ribs", lines(pts("36 34 30 50"), pts("58 22 50 40"), pts("80 16 74 36")), mid, "paper")
    } else {
      p.face("Folded hood", shape("100 66 118 56 126 64 112 76"), "ink", mid)
      p.line("Hood pleats", segs("104 64 118 58 106 68 120 62"), fine, "paper")
    }
    if (v.lamp) {
      p.line("Lamp hook", segs("16 80 16 92"), fine)
      p.face("Lamp", rounded(10, 92, 12, 16, 3), "paper", mid)
      p.fill("Lamp glow", oval(16, 100, 3, 5), "tone")
    }
    shine(
      p,
      [
        [40, 72],
        [70, 66],
        [100, 70],
      ],
      2.4,
    )
  },
)

export const vehicles = {
  "train-carriage": train,
  "city-bus": bus,
  "delivery-truck": truck,
  motorbike,
  cyclo,
}
