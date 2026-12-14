import type { Values } from "../shapes/index.js"
import { choice, flag, fine, heavy, machine, mid, oval, plating, seed, type Pen, type Point } from "./ink.js"
import {
  blade,
  greave,
  cracks,
  F,
  fist,
  foot,
  frame,
  head,
  holes,
  joint,
  knee,
  L,
  limb,
  O,
  palette,
  pauldron,
  pelvis,
  piston,
  rifle,
  shield,
  smoke,
  sparks,
  torso,
  wires,
  type Frame,
} from "./rig.js"

type Arm = readonly [Point, Point, Point?]
type Leg = readonly [Point, Point, Point, boolean?]
type Pose = {
  readonly arms: readonly [Arm, Arm]
  readonly legs: readonly [Leg, Leg]
  readonly thighFront?: boolean
  readonly tilt?: number
  readonly weaponTo?: number
  readonly head?: Frame
  readonly slim?: number
}

const heads = choice("fin", "visor", "mono", "slit")
const ground = (p: Pen, y: number, w: number) => p.fill("Ground shadow", oval(110, y, w, 4), "tone")

function legOf(p: Pen, f: Frame, [hip, kneeAt, ankle, lifted]: Leg, v: Values, slim: number) {
  const c = palette(v)
  const shin = Math.hypot(ankle[0] - kneeAt[0], ankle[1] - kneeAt[1])
  if (shin > 20) {
    foot(p, f, ankle, 28 * slim, c, lifted)
    greave(p, f, kneeAt, ankle, 28 * slim, 42 * slim, 32 * slim, c, "Shin")
    if (v.pistons !== false)
      piston(p, f, [kneeAt[0] + 14 * slim, kneeAt[1] + 10], [ankle[0] + 17 * slim, ankle[1] - 12], 2)
  } else {
    p.face(
      "Toe behind",
      F(
        f,
        `${ankle[0] - 12} ${ankle[1]} ${ankle[0] + 12} ${ankle[1]} ${ankle[0] + 8} ${ankle[1] + 6} ${ankle[0] - 8} ${ankle[1] + 6}`,
      ),
      c.deep,
      mid,
    )
    greave(p, f, kneeAt, ankle, 30 * slim, 36 * slim, 34 * slim, c, "Shin")
  }
  limb(p, f, hip, kneeAt, 36 * slim, 28 * slim, c, "Thigh")
  joint(p, f, hip, 8 * slim, c)
  knee(p, f, kneeAt, 15 * slim, c)
}

function armOf(p: Pen, f: Frame, [shoulder, elbow, wrist]: Arm, v: Values, side: number, slim: number) {
  const c = palette(v)
  limb(p, f, shoulder, elbow, 20 * slim, 18 * slim, c, "Upper arm")
  joint(p, f, elbow, 8 * slim, c)
  if (wrist) {
    greave(p, f, elbow, wrist, 22 * slim, 32 * slim, 24 * slim, c, "Forearm")
    fist(p, f, [wrist[0], wrist[1] - 2], 10 * slim, c, side)
  }
}

function weaponOf(p: Pen, f: Frame, v: Values, [, , wrist]: Arm, reach: number, forearm: Arm) {
  if (!wrist) return
  if (v.weapon === "rifle") rifle(p, f, [wrist[0], wrist[1] + 4], reach)
  if (v.weapon === "blade") blade(p, f, [wrist[0], wrist[1] + 4], reach)
  if (v.weapon === "shield" && forearm[2]) {
    const [, e, w] = forearm
    shield(p, f, [(e[0] + w[0]) / 2 + 6, (e[1] + w[1]) / 2], palette(v))
  }
}

function mech(p: Pen, f: Frame, v: Values, pose: Pose) {
  const c = palette(v)
  const slim = pose.slim ?? 1
  const [left, right] = pose.arms
  if (!pose.thighFront) for (const leg of pose.legs) legOf(p, f, leg, v, slim)
  pelvis(p, f, c)
  if (pose.thighFront) for (const leg of pose.legs) legOf(p, f, leg, v, slim)
  torso(p, f, c, v.hatch === true || v.damage === "wrecked")
  head(p, pose.head ?? frame(0, 0, f.k, pose.tilt ?? 0, [110, 60]), c, String(v.head ?? "fin"), v.damage === "wrecked")
  armOf(p, f, left, v, -1, slim)
  armOf(p, f, right, v, 1, slim)
  weaponOf(p, f, v, left, pose.weaponTo ?? 120, right)
  if (left[2]) fist(p, f, [left[2][0], left[2][1] - 2], 10 * slim, c, -1)
  pauldron(p, f, [56, 72], -slim, c)
  pauldron(p, f, [164, 72], slim, c, v.damage !== undefined && !right[2])
}

const mechStanding = machine(
  "A giant robot mech standing, front view; weapon in its right hand",
  [220, 340],
  { plating, head: heads, weapon: choice("rifle", "blade", "shield", "none") },
  (p, v) => {
    ground(p, 332, 90)
    mech(p, frame(0, 0), v, {
      arms: [
        [
          [62, 76],
          [46, 136],
          [42, 186],
        ],
        [
          [158, 76],
          [174, 136],
          [178, 186],
        ],
      ],
      legs: [
        [
          [90, 196],
          [84, 260],
          [80, 306],
        ],
        [
          [130, 196],
          [136, 260],
          [140, 306],
        ],
      ],
      weaponTo: 130,
    })
  },
)

const mechKneeling = machine(
  "A giant robot mech kneeling, hand on the raised knee, weapon planted",
  [220, 268],
  { plating, head: heads, weapon: choice("rifle", "blade", "none"), hatch: flag() },
  (p, v) => {
    ground(p, 262, 96)
    mech(p, frame(0, 0), v, {
      arms: [
        [
          [62, 76],
          [48, 134],
          [44, 180],
        ],
        [
          [158, 76],
          [172, 126],
          [146, 184],
        ],
      ],
      legs: [
        [
          [90, 196],
          [86, 246],
          [84, 254],
        ],
        [
          [130, 196],
          [140, 214],
          [142, 238],
        ],
      ],
      thighFront: true,
      weaponTo: 74,
    })
  },
)

const mechDamaged = machine(
  "A battle-damaged mech: lost forearm, sparks, holes, a buckled knee",
  [220, 350],
  { plating, head: heads, damage: choice("battle", "wrecked"), smoke: flag(true), seed },
  (p, v) => {
    const f = frame(0, 10)
    const wrecked = v.damage === "wrecked"
    ground(p, 342, 90)
    mech(p, f, v, {
      arms: [
        [
          [62, 80],
          [52, 140],
          [50, 190],
        ],
        [
          [158, 78],
          [172, 130],
        ],
      ],
      legs: [
        [
          [90, 196],
          [84, 260],
          [80, 306],
        ],
        [
          [130, 196],
          [144, 256],
          [136, 306],
        ],
      ],
      tilt: -16,
      head: frame(0, 10, 1, -16, [110, 60]),
    })
    wires(p, f, [172, 136], wrecked ? 30 : 20)
    sparks(p, f, [174, 150], 14)
    const spots: Point[] = [
      [78, 100],
      [140, 124],
      [96, 232],
    ]
    const more: Point[] = wrecked
      ? [
          [126, 280],
          [70, 150],
          [150, 92],
          [106, 166],
        ]
      : []
    holes(p, f, [...spots, ...more].slice(0, wrecked ? 6 : 2), 3.4)
    const r = p.random
    cracks(p, f, [[120, 70], [90, 270], ...more.map(([x, y]): Point => [x + r() * 8, y + 10])], wrecked ? 12 : 9)
    if (wrecked) {
      p.line("Scorch", L(f, "64 104 76 92 66 112 82 96 70 118 86 102 136 270 146 262 132 278 148 270"), fine)
      sparks(p, f, [70, 154], 10)
    }
    if (v.smoke) smoke(p, f, [170, 84], 12, r)
  },
)

const mechTorso = machine(
  "Mech chest, shoulders and head, close; hatch open or shut",
  [240, 250],
  { plating, head: heads, hatch: flag(), damage: flag() },
  (p, v) => {
    const f = frame(-23, 6, 1.3)
    const c = palette(v)
    for (const [s, e, side] of [
      [[62, 76], [42, 150], -1],
      [[158, 76], [178, 150], 1],
    ] as const) {
      limb(p, f, s, e, 22, 22, c, "Upper arm")
      joint(p, f, e, 9, c)
      p.line("Arm cables", L(f, `${s[0] + side * 4} 96 ${e[0] - side * 2} 140`), fine)
    }
    torso(p, f, c, v.hatch === true)
    head(p, f, c, String(v.head), v.damage === true)
    pauldron(p, f, [56, 72], -1, c, v.damage === true)
    pauldron(p, f, [164, 72], 1, c)
    if (v.damage) {
      holes(
        p,
        f,
        [
          [80, 104],
          [146, 120],
        ],
        3,
      )
      cracks(
        p,
        f,
        [
          [130, 70],
          [70, 128],
        ],
        9,
      )
      sparks(p, f, [84, 136], 10)
    }
    if (v.hatch) p.fill("Cockpit glow", O(f, 110, 92, 5, 4), "tone")
  },
)

const mechLeg = machine(
  "One mech leg, hip joint to armoured foot, planted or stepping",
  [140, 240],
  { plating, pose: choice("planted", "step"), pistons: flag(true), damage: flag() },
  (p, v) => {
    const f = frame(0, 0, 1.6)
    const step = v.pose === "step"
    if (!step) p.fill("Ground shadow", oval(64, 232, 40, 3.4), "tone")
    p.face("Hip block", F(f, "28 2 64 2 66 16 26 16"), palette(v).deep, heavy)
    p.line("Hip cables", L(f, "32 4 30 16 38 4 36 16 58 4 60 16"), fine, "paper")
    legOf(
      p,
      f,
      step
        ? [[46, 18], [34, 72], [46, 116], true]
        : [
            [46, 18],
            [42, 76],
            [40, 122],
          ],
      v,
      1,
    )
    if (v.damage) {
      holes(p, f, [[50, 44]], 3)
      cracks(p, f, [[40, 100]], 8)
    }
  },
)

const powerArmour = machine(
  "A person in power armour, full body front view, helmet sealed",
  [180, 320],
  { plating, head: choice("slit", "visor", "fin"), weapon: choice("none", "rifle"), damage: flag() },
  (p, v) => {
    const f = frame(-22, 16, 0.92)
    const c = palette(v)
    p.fill("Ground shadow", oval(90, 312, 60, 3.4), "tone")
    p.face("Power pack", F(f, "70 70 150 70 156 140 64 140"), c.deep, heavy)
    p.face("Exhausts", O(f, 64, 76, 7) + O(f, 156, 76, 7), "ink", mid)
    p.line("Pack fins", L(f, "74 132 82 132 138 132 146 132"), mid)
    mech(p, f, v, {
      arms: [
        [
          [66, 80],
          [56, 136],
          [52, 184],
        ],
        [
          [154, 80],
          [164, 136],
          [168, 184],
        ],
      ],
      legs: [
        [
          [94, 196],
          [90, 254],
          [88, 296],
        ],
        [
          [126, 196],
          [130, 254],
          [132, 296],
        ],
      ],
      slim: 0.82,
      weaponTo: 90,
      head: frame(-22, 16, 0.92, 0, [110, 62], 1.32),
    })
    p.face("Belt", F(f, "82 170 138 170 138 178 82 178"), "ink", mid)
    p.face("Pouches", F(f, "86 172 96 172 96 184 86 184") + F(f, "124 172 134 172 134 184 124 184"), c.side, fine)
    if (v.damage) {
      cracks(
        p,
        f,
        [
          [126, 96],
          [88, 230],
        ],
        8,
      )
      holes(p, f, [[96, 120]], 2.6)
    }
  },
)

const thrusters = machine(
  "Mech thruster pack from behind, bell nozzles idle or firing",
  [200, 260],
  { plating, count: choice("two", "three", "four"), firing: flag(true), seed },
  (p, v) => {
    const c = palette(v)
    const n = v.count === "four" ? 4 : v.count === "three" ? 3 : 2
    const xs = Array.from({ length: n }, (_, i) => 100 + (i - (n - 1) / 2) * (n === 4 ? 40 : 52))
    p.face("Pack", F(frame(0, 0), "34 6 166 6 178 28 172 90 28 90 22 28"), c.base, heavy)
    p.fill("Pack shade", F(frame(0, 0), "140 6 166 6 178 28 172 90 146 90 152 30"), c.side)
    p.line("Pack seams", L(frame(0, 0), "40 28 160 28 100 8 100 28 30 64 170 64"), fine)
    p.face(
      "Intakes",
      F(frame(0, 0), "44 36 76 36 74 56 46 56") + F(frame(0, 0), "124 36 156 36 154 56 126 56"),
      "ink",
      mid,
    )
    p.line("Intake slats", L(frame(0, 0), "46 42 74 42 46 48 74 48 126 42 154 42 126 48 154 48"), fine, "paper")
    for (const x of xs) {
      const w = n === 4 ? 16 : 20
      p.face(
        "Gimbal",
        F(frame(0, 0), `${x - w * 0.6} 86 ${x + w * 0.6} 86 ${x + w * 0.5} 100 ${x - w * 0.5} 100`),
        "shade",
        mid,
      )
      if (v.firing) {
        const length = 98 + p.random() * 28
        p.face(
          "Plume",
          F(
            frame(0, 0),
            `${x - w} 130 ${x - w * 1.3} ${130 + length * 0.4} ${x - w * 0.5} ${130 + length * 0.8} ${x} ${130 + length} ${x + w * 0.5} ${130 + length * 0.8} ${x + w * 1.3} ${130 + length * 0.4} ${x + w} 130`,
          ),
          "paper",
          mid,
        )
        p.fill(
          "Plume core",
          F(
            frame(0, 0),
            `${x - w * 0.5} 130 ${x - w * 0.6} ${130 + length * 0.3} ${x} ${130 + length * 0.6} ${x + w * 0.6} ${130 + length * 0.3} ${x + w * 0.5} 130`,
          ),
          "tone",
        )
        p.fill(
          "Shock diamonds",
          [0.18, 0.36]
            .map((t) =>
              F(
                frame(0, 0),
                `${x} ${130 + length * t - 6} ${x + 4} ${130 + length * t} ${x} ${130 + length * t + 6} ${x - 4} ${130 + length * t}`,
              ),
            )
            .join(""),
          "paper",
        )
        p.line(
          "Heat lines",
          L(
            frame(0, 0),
            `${x - w * 1.5} 150 ${x - w * 1.6} ${150 + length * 0.5} ${x + w * 1.5} 150 ${x + w * 1.6} ${150 + length * 0.5}`,
          ),
          fine,
        )
      }
      p.face("Nozzle", F(frame(0, 0), `${x - w * 0.5} 98 ${x + w * 0.5} 98 ${x + w} 132 ${x - w} 132`), c.deep, heavy)
      p.line(
        "Nozzle rings",
        L(frame(0, 0), `${x - w * 0.62} 108 ${x + w * 0.62} 108 ${x - w * 0.8} 120 ${x + w * 0.8} 120`),
        fine,
        "paper",
      )
      p.face("Nozzle lip", oval(x, 132, w, 3.6), v.firing ? "paper" : "ink", mid)
    }
  },
)

export const mechs = {
  "mech-standing": mechStanding,
  "mech-kneeling": mechKneeling,
  "mech-damaged": mechDamaged,
  "mech-torso": mechTorso,
  "mech-leg": mechLeg,
  "power-armour": powerArmour,
  thrusters,
}
