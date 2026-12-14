import type { Paint } from "../shapes/index.js"
import {
  around,
  bend,
  choice,
  fine,
  flag,
  heavy,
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
  spread,
  tube,
  type Pen,
  type Point,
} from "./ink.js"

function blur(p: Pen, cx: number, cy: number, rx: number, ry: number) {
  p.fill("Rotor blur", oval(cx, cy, rx, ry), "tone")
  p.line("Rotor rim", oval(cx, cy, rx, ry), fine)
  p.line(
    "Blur arcs",
    spread(3, (i) =>
      poly(around(cx, cy, rx * (0.5 + i * 0.18), ry * (0.5 + i * 0.18), 190 + i * 120, 250 + i * 120, 8), false),
    ),
    mid,
    "ink",
  )
}

const jet = machine(
  "Jet fighter plane side view, nose right; gear, missiles, afterburner",
  [340, 150],
  { finish: choice("grey", "dark"), gear: flag(), missiles: flag(true), afterburner: flag() },
  (p, v) => {
    const skin: Paint = v.finish === "dark" ? "shade" : "paper"
    const under: Paint = v.finish === "dark" ? "ink" : "tone"
    if (v.afterburner) {
      p.face("Afterburner", shape("40 78 4 70 0 84 4 98 40 90"), "paper", mid)
      p.fill("Flame core", shape("40 80 14 80 8 84 14 88 40 88"), "tone")
      p.fill("Shock rings", oval(26, 84, 2, 5) + oval(16, 84, 1.6, 4), "paper")
    }
    p.face("Far wing", shape("150 86 110 106 148 106 190 90"), under, mid)
    p.face("Tail fin", shape("56 72 30 12 50 12 98 70"), skin, heavy)
    p.fill("Fin shade", shape("44 28 50 12 70 38 62 40"), under)
    p.line("Rudder seam", segs("38 26 62 72"), fine)
    p.fill("Fin chevron", shape("46 40 60 52 56 56 42 44"), v.finish === "dark" ? "paper" : "ink")
    p.face("Fuselage", shape("40 74 100 66 210 62 262 60 300 70 336 82 300 88 210 96 100 96 40 92"), skin, heavy)
    p.fill("Belly", shape("40 86 100 90 210 92 300 88 280 92 210 96 100 96 40 92"), under)
    p.face("Nozzle", shape("36 72 46 72 46 94 36 94"), "ink", mid)
    p.line(
      "Nozzle petals",
      spread(4, (i) => segs(`36 ${76 + i * 5} 46 ${76 + i * 5}`)),
      fine,
      "paper",
    )
    p.face("Intake", shape("200 76 232 74 236 92 204 94"), "ink", mid)
    p.line("Intake lip", segs("232 74 236 92"), mid, "paper")
    p.face("Canopy", poly([[232, 62], ...bend([232, 62], [262, 40], [298, 66], 12).slice(1)]), "tone", heavy)
    p.line("Canopy frame", segs("262 50 266 64"), mid)
    shine(
      p,
      [
        [244, 56],
        [258, 48],
        [276, 48],
      ],
      3,
    )
    p.fill("Pilot helmet", oval(252, 56, 6, 5), "shade")
    p.face("Stabiliser", shape("52 84 22 100 44 102 92 88"), skin, mid)
    p.face("Wing", shape("120 84 78 122 116 124 196 90"), skin, heavy)
    p.fill("Wing shade", shape("78 122 116 124 140 112 96 112"), under)
    p.line("Flap seam", segs("92 110 132 110"), fine)
    p.line("Panel lines", segs("120 64 120 96 170 62 170 96 220 62 220 74 80 70 300 74"), fine)
    rivets(
      p,
      Array.from({ length: 16 }, (_, i): Point => [104 + i * 12, 80]),
      0.7,
    )
    tube(p, "Pitot", [334, 82], [340, 82], 1.2, "ink", fine)
    p.fill("Roundel", oval(150, 78, 7) + oval(150, 78, 3), v.finish === "dark" ? "paper" : "shade")
    if (v.missiles) {
      for (const [x, y] of [
        [112, 120],
        [144, 110],
      ] as const) {
        p.face(
          "Missile",
          shape(`${x} ${y} ${x + 40} ${y} ${x + 48} ${y + 3} ${x + 40} ${y + 6} ${x} ${y + 6}`),
          "paper",
          mid,
        )
        p.fill(
          "Missile fins",
          shape(`${x} ${y - 3} ${x + 8} ${y} ${x} ${y}`) + shape(`${x} ${y + 9} ${x + 8} ${y + 6} ${x} ${y + 6}`),
        )
        p.fill("Missile band", rect(x + 30, y, 3, 6), "ink")
      }
    }
    if (v.gear) {
      for (const [x, h, r] of [
        [120, 132, 8],
        [290, 130, 6],
      ] as const) {
        tube(p, "Gear strut", [x, 92], [x, h - r], 3, "shade", fine)
        p.face("Gear wheel", oval(x, h, r), "ink", mid)
        p.fill("Gear hub", oval(x, h, r * 0.4), "paper")
      }
      p.fill("Ground shadow", oval(190, 145, 150, 3), "tone")
    }
  },
)

const helicopter = machine(
  "Helicopter aircraft side view, nose right; rotor still or spinning",
  [340, 180],
  { rotor: choice("spinning", "still"), door: flag(), searchlight: flag() },
  (p, v) => {
    const spin = v.rotor === "spinning"
    if (v.searchlight) p.fill("Beam", shape("270 132 300 180 236 180 254 134"), "tone")
    p.face("Tail boom", shape("20 76 200 84 200 104 40 92"), "paper", heavy)
    p.fill("Boom shade", shape("40 88 200 96 200 104 40 92"), "tone")
    p.face("Tail fin", shape("12 46 30 46 40 92 20 92"), "paper", heavy)
    p.face("Stabiliser", shape("50 84 70 84 74 92 46 92"), "shade", mid)
    if (spin) blur(p, 22, 70, 18, 18)
    else {
      p.taper(
        "Tail blade",
        [
          [22, 52, 0.6],
          [22, 70, 3.6],
          [22, 88, 0.6],
        ],
        "ink",
      )
      p.fill("Tail hub", oval(22, 70, 3), "shade")
    }
    p.face("Engine housing", shape("170 46 250 44 262 58 170 62"), "shade", heavy)
    p.face("Exhaust", rounded(158, 50, 16, 10, 4), "ink", mid)
    p.line(
      "Engine grille",
      spread(6, (i) => segs(`${186 + i * 10} 48 ${186 + i * 10} 58`)),
      fine,
      "paper",
    )
    p.face("Cabin", shape("180 62 262 58 300 68 326 94 324 124 296 134 196 134 180 110"), "paper", heavy)
    p.fill("Cabin shade", shape("180 116 324 112 324 124 296 134 196 134 180 122"), "tone")
    p.face("Windscreen", shape("270 64 300 70 322 94 284 96"), "tone", mid)
    shine(
      p,
      [
        [282, 90],
        [292, 80],
        [304, 74],
      ],
      3,
    )
    if (v.door) {
      p.face("Doorway", rect(206, 70, 50, 52), "ink", mid)
      p.face("Seat", shape("214 92 232 92 232 118 214 118"), "shade", fine)
      p.face("Slid door", rect(178, 68, 30, 56), "paper", mid)
      p.face("Door window", rounded(184, 74, 18, 22, 3), "tone", fine)
    } else {
      p.face("Door window", rounded(214, 72, 34, 26, 4), "tone", mid)
      p.line("Door seam", segs("206 68 206 124 258 68 258 124 206 68 258 68"), fine)
      p.face("Handle", rect(244, 104, 8, 3), "ink", fine)
    }
    rivets(
      p,
      Array.from({ length: 10 }, (_, i): Point => [70 + i * 13, 86 + i * 0.7]),
      0.7,
    )
    tube(p, "Skid strut", [210, 132], [200, 160], 3.6, "shade", fine)
    tube(p, "Skid strut", [290, 130], [300, 160], 3.6, "shade", fine)
    p.face(
      "Skid",
      poly([
        ...bend([160, 162], [150, 156], [156, 158], 2),
        [320, 162],
        ...bend([320, 162], [334, 160], [330, 152], 4).slice(1),
        [326, 154],
        [318, 158],
        [162, 158],
      ]),
      "ink",
      mid,
    )
    if (v.searchlight) p.face("Searchlight", oval(262, 136, 7, 5), "paper", mid)
    tube(p, "Mast", [214, 44], [214, 26], 6, "shade", mid)
    p.face("Rotor hub", rounded(204, 20, 20, 10, 3), "ink", mid)
    if (spin) {
      p.face("Rotor disc", oval(214, 22, 124, 7), "tone", fine)
      p.line("Disc arcs", lines(pts("100 20 180 17"), pts("250 18 326 21"), pts("130 26 200 28")), fine, "paper")
    } else {
      p.taper(
        "Main blade",
        [
          [86, 24, 0.6],
          [150, 23, 4],
          [212, 22, 3],
        ],
        "ink",
      )
      p.taper(
        "Main blade",
        [
          [216, 22, 3],
          [280, 20, 4],
          [338, 18, 0.6],
        ],
        "ink",
      )
    }
    p.fill("Ground shadow", oval(240, 176, 96, 3), "tone")
  },
)

const drone = machine(
  "Quadcopter drone, front view with four rotors; camera or a parcel",
  [220, 130],
  { rotors: choice("spinning", "still"), load: choice("camera", "parcel", "none"), lights: flag(true) },
  (p, v) => {
    const spin = v.rotors === "spinning"
    const tips: readonly (readonly [number, number, number])[] = [
      [46, 26, 0.7],
      [174, 26, 0.7],
      [24, 52, 1],
      [196, 52, 1],
    ]
    for (const [x, y, s] of tips) {
      tube(p, "Arm", [110, 58], [x, y + 8], 7 * s, s < 1 ? "shade" : "paper", mid)
      p.face("Motor", rounded(x - 6 * s, y, 12 * s, 12 * s, 3), "ink", mid)
      if (spin) {
        p.face("Prop blur", oval(x, y, 24 * s, 5 * s), "tone", fine)
        p.line("Prop arc", poly(around(x, y, 18 * s, 3.6 * s, 200, 320, 8), false), fine, "paper")
      } else {
        p.taper(
          "Prop",
          [
            [x - 22 * s, y + 2, 0.4],
            [x, y, 3 * s],
            [x + 22 * s, y - 2, 0.4],
          ],
          "ink",
        )
      }
      p.fill("Prop hub", oval(x, y, 2.4 * s), "shade")
    }
    p.face("Body", shape("82 50 138 50 150 64 140 80 80 80 70 64"), "paper", heavy)
    p.fill("Body shade", shape("70 64 150 64 140 80 80 80"), "tone")
    p.face("Top shell", shape("90 44 130 44 138 54 82 54"), "shade", mid)
    shine(
      p,
      [
        [90, 48],
        [110, 46],
        [128, 48],
      ],
      2,
    )
    p.line("Body seam", segs("72 64 148 64"), fine)
    if (v.lights) p.fill("Status lights", oval(80, 72, 2) + oval(140, 72, 2), "paper")
    for (const s of [-1, 1]) tube(p, "Leg", [110 + s * 20, 80], [110 + s * 34, 112], 3.6, "shade", fine)
    p.face("Skids", rect(64, 110, 32, 5) + rect(124, 110, 32, 5), "ink", fine)
    if (v.load === "camera") {
      p.face("Gimbal", rect(104, 80, 12, 8), "shade", fine)
      p.face("Camera", rounded(96, 88, 28, 20, 5), "ink", mid)
      p.face("Lens", oval(110, 98, 7), "shade", fine)
      p.fill("Lens glint", oval(108, 96, 2.4), "paper")
    } else if (v.load === "parcel") {
      p.line("Tether", segs("104 80 100 100 116 80 120 100"), fine)
      p.face("Parcel", shape("92 100 128 100 128 128 92 128"), "paper", heavy)
      p.fill("Parcel side", shape("120 100 128 100 128 128 120 128"), "tone")
      p.line("Tape", segs("110 100 110 128 92 112 128 112"), mid)
    }
  },
)

export const aircraft = { "jet-fighter": jet, helicopter, drone }
