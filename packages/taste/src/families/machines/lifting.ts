import {
  around,
  choice,
  fine,
  flag,
  heavy,
  lattice,
  lerp,
  lines,
  machine,
  mid,
  oval,
  poly,
  range,
  rect,
  rounded,
  segs,
  shape,
  shine,
  spread,
  tube,
  wheel,
  type Point,
} from "./ink.js"

const crane = machine(
  "Tower crane: lattice mast, jib, cab and a hook with a load",
  [240, 340],
  { load: choice("beam", "crate", "none"), drop: range(20, 120, 220), lights: flag() },
  (p, v) => {
    p.face("Footing", rect(86, 326, 44, 12), "shade", heavy)
    lattice(p, [108, 330], [108, 74], 16, 14)
    p.face("Counterweights", rect(10, 70, 34, 22), "ink", heavy)
    p.line("Weight blocks", segs("21 70 21 92 32 70 32 92"), fine, "paper")
    lattice(p, [10, 66], [100, 66], 10, 5)
    lattice(p, [116, 66], [236, 66], 10, 8)
    p.face("Turntable", rect(98, 70, 20, 8), "shade", mid)
    tube(p, "Apex", [108, 66], [108, 12], 8, "paper", heavy)
    p.line(
      "Ties",
      lines(
        [
          [108, 12],
          [236, 62],
        ],
        [
          [108, 12],
          [12, 62],
        ],
      ),
      mid,
    )
    p.face("Cab", shape("116 72 138 72 140 94 116 94"), "paper", heavy)
    p.face("Cab glass", shape("120 76 136 76 137 88 120 88"), "tone", fine)
    const x = 204,
      bottom = 72 + Number(v.drop)
    p.face("Trolley", rect(x - 8, 70, 16, 7), "ink", mid)
    p.line("Hoist ropes", segs(`${x - 2} 77 ${x - 2} ${bottom} ${x + 2} 77 ${x + 2} ${bottom}`), fine)
    p.face("Hook block", rounded(x - 6, bottom, 12, 12, 2), "shade", mid)
    p.line(
      "Hook",
      poly([[x, bottom + 12], [x, bottom + 18], ...around(x - 4, bottom + 18, 4, 4, 0, 160, 6)], false),
      heavy,
    )
    if (v.load !== "none")
      p.line(
        "Slings",
        lines(
          [
            [x, bottom + 20],
            [x - 28, bottom + 36],
          ],
          [
            [x, bottom + 20],
            [x + 28, bottom + 36],
          ],
        ),
        fine,
      )
    if (v.load === "beam") {
      p.face("I-beam", rect(x - 34, bottom + 36, 68, 10), "shade", heavy)
      p.line(
        "Beam flanges",
        segs(`${x - 34} ${bottom + 39} ${x + 34} ${bottom + 39} ${x - 34} ${bottom + 43} ${x + 34} ${bottom + 43}`),
        fine,
        "paper",
      )
    } else if (v.load === "crate") {
      p.face("Crate", rect(x - 28, bottom + 36, 56, 40), "paper", heavy)
      p.line(
        "Crate boards",
        segs(
          `${x - 28} ${bottom + 49} ${x + 28} ${bottom + 49} ${x - 28} ${bottom + 62} ${x + 28} ${bottom + 62} ${x - 28} ${bottom + 36} ${x + 28} ${bottom + 76}`,
        ),
        fine,
      )
      p.fill("Crate shade", rect(x + 20, bottom + 36, 8, 40), "tone")
    }
    if (v.lights) p.fill("Warning lights", oval(108, 10, 3) + oval(236, 60, 3) + oval(12, 60, 3), "shade")
  },
)

const forklift = machine(
  "Forklift side view, forks to the right; forks low or raised with a pallet",
  [230, 200],
  { forks: choice("low", "raised"), load: choice("pallet", "none"), beacon: flag(true) },
  (p, v) => {
    const lift = v.forks === "raised" ? 70 : 0
    p.fill("Ground shadow", oval(110, 194, 104, 3.4), "tone")
    tube(p, "Mast rail", [168, 30], [168, 184], 8, "shade", heavy)
    tube(p, "Mast rail", [176, 30], [176, 184], 6, "paper", mid)
    p.line("Lift chain", segs(`171 36 171 ${150 - lift}`), mid)
    p.face("Carriage", rect(178, 140 - lift, 10, 40), "ink", mid)
    p.face("Fork", shape(`182 ${176 - lift} 228 ${176 - lift} 228 ${180 - lift} 182 ${180 - lift}`), "shade", mid)
    if (v.load === "pallet") {
      const y = 176 - lift
      p.face("Pallet", rect(186, y - 2, 42, 8), "paper", mid)
      p.fill("Pallet gaps", rect(192, y + 1, 8, 3) + rect(212, y + 1, 8, 3))
      for (const [bx, by, bw, bh] of [
        [188, y - 30, 20, 28],
        [208, y - 26, 20, 24],
        [194, y - 52, 22, 22],
      ] as const) {
        p.face("Box", rect(bx, by, bw, bh), "paper", mid)
        p.line("Box tape", segs(`${bx} ${by + bh / 2} ${bx + bw} ${by + bh / 2}`), fine)
        p.fill("Box side", rect(bx + bw - 4, by, 4, bh), "tone")
      }
    }
    p.face("Counterweight", shape("6 112 40 104 44 176 10 178 4 150"), "ink", heavy)
    p.line("Weight ribs", segs("12 120 12 168 20 116 20 170"), fine, "paper")
    p.face("Body", shape("36 110 160 110 164 170 40 174"), "paper", heavy)
    p.fill("Body shade", shape("36 156 162 154 164 170 40 174"), "tone")
    p.face("Seat", shape("70 90 96 90 98 110 72 110"), "ink", mid)
    p.face("Seat back", shape("64 70 74 70 76 110 66 110"), "shade", mid)
    tube(p, "Steering post", [120, 110], [130, 82], 4, "shade", fine)
    p.face("Steering wheel", oval(132, 80, 9, 3), "ink", fine)
    p.line(
      "Guard",
      lines([
        [60, 110],
        [64, 30],
        [150, 26],
        [160, 110],
      ]),
      heavy,
    )
    p.face("Guard roof", shape("58 26 154 22 156 30 60 34"), "shade", mid)
    p.line(
      "Roof bars",
      spread(6, (i) => segs(`${70 + i * 14} 25 ${70 + i * 14} 32`)),
      fine,
      "paper",
    )
    if (v.beacon) {
      p.face("Beacon", rounded(80, 12, 12, 12, 4), "tone", mid)
      p.line("Beacon flash", segs("74 10 70 6 98 10 102 6 86 8 86 2"), fine)
    }
    wheel(p, 140, 176, 18)
    wheel(p, 40, 180, 14)
    p.fill("Plate", rect(90, 130, 26, 8), "shade")
    shine(
      p,
      [
        [44, 116],
        [100, 114],
        [154, 114],
      ],
      2.2,
    )
  },
)

const robotArm = machine(
  "Industrial robot arm on a turntable; gripper, welder or drill",
  [250, 230],
  { tool: choice("gripper", "welder", "drill"), reach: choice("raised", "lowered"), cables: flag(true) },
  (p, v) => {
    const raised = v.reach === "raised"
    const shoulder: Point = [70, 150],
      elbow: Point = raised ? [120, 52] : [150, 110],
      wrist: Point = raised ? [186, 80] : [180, 180]
    p.face("Base", shape("30 210 110 210 116 226 24 226"), "ink", heavy)
    p.face("Turntable", rounded(36, 172, 68, 40, 6), "paper", heavy)
    p.fill("Turntable shade", rect(80, 174, 22, 36), "tone")
    p.line(
      "Bolts ring",
      spread(6, (i) => oval(44 + i * 11, 206, 1.2)),
      fine,
    )
    tube(p, "Upper arm", shoulder, elbow, 30, "paper", heavy)
    tube(p, "Upper arm shade", [shoulder[0] + 8, shoulder[1]], [elbow[0] + 8, elbow[1]], 10, "tone", fine)
    tube(p, "Forearm", elbow, wrist, 20, "paper", heavy)
    if (v.cables)
      p.line(
        "Cable",
        poly(
          [
            [shoulder[0] - 14, shoulder[1] + 10],
            lerp(shoulder, elbow, 0.5),
            [elbow[0] - 18, elbow[1]],
            lerp(elbow, wrist, 0.6),
          ],
          false,
        ),
        heavy,
      )
    for (const [c, r] of [
      [shoulder, 22],
      [elbow, 16],
      [wrist, 10],
    ] as const) {
      p.face("Joint", oval(c[0], c[1], r), "shade", heavy)
      p.line("Joint cap", oval(c[0], c[1], r * 0.6), fine, "paper")
      p.fill("Joint bolt", oval(c[0], c[1], r * 0.2))
    }
    p.fill(
      "Warning stripes",
      spread(4, (i) => shape(`${46 + i * 14} 176 ${54 + i * 14} 176 ${48 + i * 14} 184 ${40 + i * 14} 184`)),
      "ink",
    )
    const [wx, wy] = wrist
    const down = raised ? [1, 0.2] : [0.2, 1]
    const tip: Point = [wx + down[0]! * 26, wy + down[1]! * 26]
    tube(p, "Flange", wrist, lerp(wrist, tip, 0.5), 14, "shade", mid)
    if (v.tool === "gripper") {
      p.face(
        "Jaw",
        poly([
          lerp(wrist, tip, 0.5),
          [tip[0] - down[1]! * 12 + down[0]! * 4, tip[1] + down[0]! * 12 + down[1]! * 4],
          [tip[0] - down[1]! * 8, tip[1] + down[0]! * 8],
        ]),
        "ink",
        mid,
      )
      p.face(
        "Jaw",
        poly([
          lerp(wrist, tip, 0.5),
          [tip[0] + down[1]! * 12 + down[0]! * 4, tip[1] - down[0]! * 12 + down[1]! * 4],
          [tip[0] + down[1]! * 8, tip[1] - down[0]! * 8],
        ]),
        "ink",
        mid,
      )
    } else if (v.tool === "welder") {
      tube(p, "Torch", lerp(wrist, tip, 0.5), tip, 6, "ink", mid)
      p.line(
        "Sparks",
        spread(8, (i) => lines([tip, [tip[0] + Math.cos(i * 0.785) * 14, tip[1] + Math.sin(i * 0.785) * 14]])),
        fine,
      )
      p.fill("Arc", oval(tip[0], tip[1], 3.4), "paper")
    } else {
      tube(p, "Chuck", lerp(wrist, tip, 0.5), lerp(wrist, tip, 0.8), 10, "ink", mid)
      tube(p, "Bit", lerp(wrist, tip, 0.8), [tip[0] + down[0]! * 12, tip[1] + down[1]! * 12], 3, "shade", fine)
    }
    shine(
      p,
      [lerp(shoulder, elbow, 0.2), lerp(shoulder, elbow, 0.5), lerp(shoulder, elbow, 0.8)].map(([x, y]): Point => [
        x - 6,
        y - 4,
      ]),
      3,
    )
  },
)

export const lifting = {
  crane,
  forklift,
  "robot-arm": robotArm,
}
