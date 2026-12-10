import { looseRope, meshed, shortPinion, told } from "./hanging.js"
import { type Scene, machines } from "./machines.js"

type Raw = Readonly<Record<string, unknown>>
type At = readonly [number, number, number]
export type Faulty = {
  readonly name: string
  readonly finds: readonly string[]
  readonly scene: Scene
  readonly title?: string
}
export type Refused = { readonly name: string; readonly says: string; readonly scene: Scene }

const nameOf = (part: Raw) => String(part.name)

function moved(scene: Scene, names: readonly string[], [dx, dy, dz]: At): Scene {
  const chosen = new Set(names)
  return {
    ...scene,
    parts: scene.parts.map((part) => {
      const rides = chosen.has(nameOf(part)) || (typeof part.on === "string" && chosen.has(part.on))
      if (!rides || !Array.isArray(part.at)) return part
      const [x, y, z] = part.at as readonly number[]
      return { ...part, at: [x! + dx, y! + dy, z! + dz] }
    }),
  }
}

const changed = (scene: Scene, name: string, patch: Raw): Scene => ({
  ...scene,
  parts: scene.parts.map((part) => (nameOf(part) === name ? { ...part, ...patch } : part)),
})

const posed = (scene: Scene, apart: number): Scene => ({ ...scene, pose: { apart } })

const box = (name: string, at: At, size: At, tone = "structure"): Raw => ({ name, kind: "box", tone, at, size })
const frame = (name: string, at: At, size: At, tone = "structure"): Raw => ({
  ...box(name, at, size, tone),
  group: "g",
})
const { stage, pillowBlock, bracket, motorPump, leverPump, cabinet, gearTrain, lock, thermostat, robotArm, rack } =
  machines

export const interlockedFrames: Scene = {
  groups: [{ name: "g", apart: [0, 0, 10] }],
  parts: [
    frame("A top", [-30, -2, 30], [60, 4, 4], "lit"),
    frame("A bottom", [-30, -2, -4], [60, 4, 4]),
    frame("A left", [-34, -2, -4], [4, 4, 38]),
    frame("A right", [30, -2, -4], [4, 4, 38]),
    frame("B top", [10, -20, 10], [4, 40, 4]),
    frame("B bottom", [10, -20, -20], [4, 40, 4]),
    frame("B front", [10, -20, -16], [4, 4, 26]),
    frame("B back", [10, 16, -16], [4, 4, 26]),
  ],
}

export const stand: Scene = {
  parts: [
    { name: "Plate", kind: "box", tone: "base", at: [-80, -50, 0], size: [160, 100, 10] },
    {
      name: "Column",
      kind: "turned",
      tone: "structure",
      axis: "z",
      at: [-40, 0, 10],
      profile: [
        [0, 15],
        [60, 15],
      ],
    },
    { name: "Cap", kind: "box", tone: "structure", at: [-60, -20, 70], size: [40, 40, 6] },
    { name: "Ball", kind: "ball", tone: "base", at: [60, 30, 20], radius: 10 },
    { name: "Fitting", kind: "cylinder", tone: "structure", at: [40, -20, 10], radius: 8, height: 12 },
    {
      name: "Line",
      kind: "pipe",
      tone: "lit",
      radius: 3,
      points: [
        [40, -20, 22],
        [40, -20, 60],
        [0, -20, 60],
      ],
    },
    { name: "Bracket", kind: "box", tone: "structure", at: [0, 20, 10], size: [10, 20, 40] },
    { name: "Shaft", kind: "rod", tone: "structure", axis: "x", at: [10, 30, 40], length: 20, radius: 3 },
    {
      name: "Pulley",
      kind: "turned",
      tone: "subject",
      axis: "x",
      at: [30, 30, 40],
      profile: [
        [0, 12],
        [2, 12],
        [2, 9],
        [6, 9],
        [6, 12],
        [8, 12],
      ],
    },
  ],
}

export const restingFrames: Scene = moved(
  interlockedFrames,
  interlockedFrames.parts.map(nameOf).filter((name) => name.startsWith("A ")),
  [0, 0, -12],
)

export const faulty: readonly Faulty[] = [
  {
    name: "a car hung from a rope that stops 1 short of its sheave",
    finds: ["figure-hanging"],
    scene: looseRope,
    title: "The counterweight balances the car, so the motor lifts less",
  },
  {
    name: "a pinion 2 short of the wheel it turns",
    finds: ["figure-near-miss"],
    scene: shortPinion,
    title: "The pinion turns the wheel three times slower",
  },
  {
    name: "a title naming a motor no part is named for",
    finds: ["figure-title-part"],
    scene: meshed,
    title: "The motor turns the pinion, and the pinion turns the wheel",
  },
  {
    name: "a title naming a motor only a pin label mentions",
    finds: ["figure-title-part"],
    scene: told,
    title: "The motor turns the pinion, and the pinion turns the wheel",
  },
  {
    name: "stand cap lifted 0.4 off its turned column",
    finds: ["figure-hairline-gap"],
    scene: moved(stand, ["Cap"], [0, 0, 0.4]),
  },
  {
    name: "stand ball lifted 20 off its plate",
    finds: ["figure-unsupported"],
    scene: moved(stand, ["Ball"], [0, 0, 20]),
  },
  { name: "stage table lifted 0.5", finds: ["figure-hairline-gap"], scene: moved(stage, ["Table"], [0, 0, 0.5]) },
  { name: "pump bucket lifted 0.6", finds: ["figure-hairline-gap"], scene: moved(leverPump, ["Bucket"], [0, 0, 0.6]) },
  { name: "cabinet top lifted 0.8", finds: ["figure-hairline-gap"], scene: moved(cabinet, ["Top"], [0, 0, 0.8]) },
  {
    name: "thermostat button lifted 0.3",
    finds: ["figure-hairline-gap"],
    scene: moved(thermostat, ["Button 2"], [0, 0, 0.3]),
  },
  {
    name: "gear top plate lifted 20",
    finds: ["figure-unsupported"],
    scene: moved(gearTrain, ["Top plate"], [0, 0, 20]),
  },
  {
    name: "robot forearm lifted 30",
    finds: ["figure-unsupported"],
    scene: moved(robotArm, ["Forearm", "Wrist", "Gripper", "Finger 1", "Finger 2"], [0, 0, 30]),
  },
  { name: "rack top lifted 15", finds: ["figure-unsupported"], scene: moved(rack, ["Top"], [0, 0, 15]) },
  { name: "reviewer's interlocked frames", finds: ["figure-unsupported"], scene: interlockedFrames },
  {
    name: "coupling sunk 1 into the motor shaft, shown apart",
    finds: ["figure-sunk"],
    scene: posed(moved(motorPump, ["Coupling"], [-1, 0, 0]), 1),
  },
  {
    name: "key sunk 2 into the plug, shown apart",
    finds: ["figure-sunk"],
    scene: posed(moved(lock, ["Key", "Bow"], [2, 0, 0]), 1),
  },
  {
    name: "washer sunk 0.4 into the flange, shown apart",
    finds: ["figure-sunk"],
    scene: posed(moved(bracket, ["Bolt washer 1", "Bolt 1"], [0, 0, -0.4]), 1),
  },
  {
    name: "bearing cap sunk 0.3 into the housing, shown apart",
    finds: ["figure-sunk"],
    scene: posed(
      moved(
        pillowBlock,
        ["Bearing cap", "Cap washer 1", "Cap bolt 1", "Cap washer 2", "Cap bolt 2", "Grease nipple"],
        [0, 0, -0.3],
      ),
      1,
    ),
  },
  {
    name: "scale past the base edge",
    finds: ["figure-detail-off"],
    scene: changed(stage, "Travel scale", { length: 230 }),
  },
  {
    name: "long ticks past the side of the base",
    finds: ["figure-detail-off"],
    scene: changed(stage, "Travel scale", { mark: 9 }),
  },
  {
    name: "needle 2 above the face",
    finds: ["figure-detail-off"],
    scene: changed(thermostat, "Needle", { at: [0, 0, 27] }),
  },
  { name: "dots past the bar", finds: ["figure-detail-off"], scene: changed(lock, "Bar dots", { columns: 30 }) },
  {
    name: "rim wider than the bucket",
    finds: ["figure-detail-off"],
    scene: changed(leverPump, "Bucket rim", { radius: 15 }),
  },
  {
    name: "scale on a rod",
    finds: ["figure-detail-off"],
    scene: changed(machines.dialGauge, "Base scale", { on: "Arm", at: [-20, 0, 90] }),
  },
  {
    name: "a crate on four feet",
    finds: ["figure-slabs"],
    scene: {
      parts: [
        box("Crate", [-40, -30, 4], [80, 60, 50], "lit"),
        ...[-34, 30].flatMap((x) => [-24, 20].map((y) => box(`Foot ${String(x)} ${String(y)}`, [x, y, 0], [4, 4, 4]))),
      ],
    },
  },
  {
    name: "three stacked boxes",
    finds: ["figure-slabs"],
    scene: {
      parts: [
        box("Bottom", [0, 0, 0], [60, 60, 20]),
        box("Middle", [10, 10, 20], [40, 40, 20], "lit"),
        box("Top", [20, 20, 40], [20, 20, 20]),
      ],
    },
  },
  {
    name: "one slab with screws",
    finds: ["figure-slabs"],
    scene: {
      parts: [
        box("Slab", [-100, -100, 0], [200, 200, 40], "lit"),
        ...[-80, -40, 40, 80].flatMap((x) =>
          [-80, 80].map((y) => ({
            name: `Screw ${String(x)} ${String(y)}`,
            kind: "cylinder",
            tone: "base",
            at: [x, y, 40],
            radius: 3,
            height: 2,
          })),
        ),
      ],
    },
  },
]

export const refused: readonly Refused[] = [
  {
    name: "washer sunk 0.4 into the flange",
    says: `"Bolt washer 1" sinks 0.4 into "Flange". Move "Bolt washer 1" and "Bolt 1" together up by 0.4`,
    scene: moved(bracket, ["Bolt washer 1", "Bolt 1"], [0, 0, -0.4]),
  },
  {
    name: "bucket sunk 0.5 into the base",
    says: `"Bucket" sinks 0.5 into "Base". Move "Bucket" up by 0.5 (add 0.5 to the z of its at in the figure's parts), with the detail "Bucket rim" on it`,
    scene: moved(leverPump, ["Bucket"], [0, 0, -0.5]),
  },
  {
    name: "drawer sunk 0.4 into the shelf",
    says: `"Drawer 3" sinks 0.4 into "Shelf 2". Move "Drawer 3" up by 0.4 (add 0.4 to the z of its at in the figure's parts), so they only touch`,
    scene: moved(cabinet, ["Drawer 3", "Drawer 3 post 1", "Drawer 3 post 2", "Drawer 3 pull"], [0, 0, -0.4]),
  },
]
