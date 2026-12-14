import { counts, quote } from "../../tree/index.js"
import { studioFrame } from "./studio-frame.js"
import { figureCaps } from "./facts.js"
import { type Studio, stride } from "./studio-scene.js"

type Raw = { readonly name?: unknown; readonly shape?: unknown; readonly rotate?: unknown; readonly repeat?: unknown }
type Shape = Readonly<Record<string, unknown>>
type Sized = { readonly name: string; readonly shape: Shape; readonly turned: boolean; readonly sides: number[] }

const rule = counts({ largest: 3, fewest: 3, most: 30, chunky: 0.25, same: 0.1, alike: 2, id: 18, digits: 2 })
const plain = new Set(["box", "cylinder", "sphere"])
const shaped = ["bore", "sweep"]
const slot = counts({ second: 6, third: 12, axes: 3 })
const corners = [0, slot.second, slot.third] as const
const bulb = counts({ shoulder: 0.8, neck: 0.6, belly: 0.3, taper: 0.8, lip: 0.7, mouth: 0.5 })
const slab = counts({ rise: 0.2, ridge: 0.6, back: 0.4, heel: 0.4 })
const span = figureCaps.parts + 1

const round = (value: number) => Number(value.toPrecision(rule.digits))
const listed = (names: readonly string[]) =>
  names.length < 2 ? quote(names[0]!) : `${names.slice(0, -1).map(quote).join(", ")} and ${quote(names.at(-1)!)}`

function sidesOf(scene: Studio) {
  const { world } = studioFrame(scene.camera)
  const boxes = new Map<string, number[]>()
  const { faces } = scene
  for (let t = 0; t < faces.length; t += stride) {
    const name = scene.names[faces[t + rule.id]! % span]!
    let box = boxes.get(name)
    if (!box) boxes.set(name, (box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]))
    for (const c of corners) {
      const point = world([faces[t + c]!, faces[t + c + 1]!, faces[t + c + 2]!])
      for (let axis = 0; axis < slot.axes; axis++) {
        box[axis] = Math.min(box[axis]!, point[axis]!)
        box[axis + slot.axes] = Math.max(box[axis + slot.axes]!, point[axis]!)
      }
    }
  }
  return new Map([...boxes].map(([name, box]) => [name, [0, 1, 2].map((axis) => box[axis + slot.axes]! - box[axis]!)]))
}

const isPlain = ({ shape }: Sized) => plain.has(String(shape.kind)) && !shaped.some((key) => shape[key] !== undefined)
const isChunky = ({ sides }: Sized) => Math.min(...sides) >= Math.max(...sides) * rule.chunky
const stacked = (a: Sized, b: Sized) =>
  a.sides.filter((side, axis) => Math.abs(side - b.sides[axis]!) <= rule.same * Math.max(side, b.sides[axis]!))
    .length >= rule.alike

const fixed = (points: readonly (readonly number[])[]) => JSON.stringify(points.map((point) => point.map(round)))

function replacement({ shape, turned }: Sized): string {
  const number = (key: string) => (typeof shape[key] === "number" ? shape[key] : 1)
  if (shape.kind !== "box") {
    const wide = number("radius"),
      half = shape.kind === "sphere" ? wide : number("height") / 2
    const profile = [
      [-half, 0],
      [-half, wide * bulb.shoulder],
      [-half * bulb.neck, wide],
      [half * bulb.belly, wide],
      [half * bulb.taper, wide * bulb.lip],
      [half, wide * bulb.mouth],
      [half, 0],
    ]
    return `{kind:"lathe",profile:${fixed(profile)},segments:48}`
  }
  const size = Array.isArray(shape.size) ? (shape.size as number[]) : [1, 1, 1]
  const thin = turned ? 2 : size.indexOf(Math.min(...size))
  const [u, v] = [0, 1, 2].filter((axis) => axis !== thin) as [number, number]
  const [a, b] = [size[u]! / 2, size[v]! / 2]
  const outline = [
    [-a, -b],
    [a, -b],
    [a, b * slab.rise],
    [a * slab.ridge, b],
    [-a * slab.back, b],
    [-a, b * slab.heel],
  ]
  const turn = thin === 2 ? "" : thin === 1 ? ` with rotate:[90,0,0]` : ` with rotate:[90,0,90]`
  return `{kind:"extrude",outline:${fixed(outline)},height:${String(round(size[thin]!))}}${turn}`
}

export function primitiveProblems(scene: Studio, raw: readonly Raw[]) {
  if (raw.length >= rule.most || !scene.faces.length) return []
  const sides = sidesOf(scene)
  const parts = new Map(
    raw.flatMap((part): [string, Sized][] => {
      const name = typeof part.name === "string" ? part.name : ""
      const shape = typeof part.shape === "object" && part.shape !== null ? (part.shape as Shape) : {}
      const sized = sides.get(name)
      return sized && shape.kind !== "arrow" && part.repeat === undefined
        ? [[name, { name, shape, turned: part.rotate !== undefined, sides: sized }]]
        : []
    }),
  )
  const volume = ({ sides: [x, y, z] }: Sized) => x! * y! * z!
  const pinned = [...new Set(scene.pins.map(({ on }) => on))]
    .flatMap((on) => parts.get(on) ?? [])
    .toSorted((a, b) => volume(b) - volume(a))
  const top = pinned.slice(0, rule.largest)
  if (pinned.length < rule.fewest || !top.every(isPlain)) return []
  if (top.some((a, at) => top.slice(at + 1).some((b) => stacked(a, b)))) return []
  const swap = top[0]!
  if (!isChunky(swap)) return []
  return [
    {
      code: "figure-primitive" as const,
      says: `The largest labelled parts, ${listed(top.map(({ name }) => name))}, are plain boxes, cylinders or spheres, so the figure reads as blocks, not the real thing. Trace the side outline of ${quote(swap.name)} in 6 to 10 points instead: set its shape to ${replacement(swap)}, then move the points to the real outline.`,
    },
  ]
}
