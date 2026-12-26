import { BufferGeometry, Float32BufferAttribute } from "three"
import { cells } from "./distance.js"
import { smooth } from "../pose/numbers.js"
import { type Edges, edgesAt, type Outline } from "./outline.js"

type Four<Each> = readonly [front: Each, right: Each, back: Each, left: Each]
export type Seen = { readonly at: number; readonly outline: Outline; readonly flipped: boolean }

const nearQuarter = 20
const leastApart = 10

const between180 = (one: number, other: number) => Math.abs(((((one - other) % 360) + 540) % 360) - 180)

export const apart = <Side extends { readonly turn: number }>(sides: readonly Side[]): readonly Side[] =>
  sides.reduce<readonly Side[]>(
    (kept, side) =>
      [0, ...kept.map(({ turn }) => turn)].every((other) => between180(side.turn, other) >= leastApart)
        ? [...kept, side]
        : kept,
    [],
  )

const mostUnlike = 1.3

const unlike = (one: Seen | null, other: Seen | null) => {
  if (one === null || other === null) return false
  const share = (one.outline.wide * other.outline.tall) / (other.outline.wide * one.outline.tall)
  return Math.max(share, 1 / share) > mostUnlike
}

export function fourSides(views: readonly { readonly outline: Outline | null; readonly turn: number }[]) {
  const [front, right, back, left] = [0, 90, 180, 270].map((quarter): Seen | null => {
    const offs = views.map(({ turn }) => between180(turn, quarter))
    const least = Math.min(...offs)
    const at = offs.indexOf(least)
    const outline = least > nearQuarter ? null : (views[at]?.outline ?? null)
    return outline === null ? null : { at, outline, flipped: false }
  }) as [Seen | null, Seen | null, Seen | null, Seen | null]
  const beside = right ?? left
  if (views.some(({ outline }) => outline === null)) return null
  if (front === null || beside === null || unlike(front, back) || unlike(right, left)) return null
  const across = { ...beside, flipped: true }
  return [front, right ?? across, back, left ?? across] as const
}

export type Quarters = NonNullable<ReturnType<typeof fourSides>>

type Ring = { readonly x: Edges; readonly z: Edges }

const between = (one: Edges, other: Edges): Edges => [(one[0] - other[1]) / 2, (one[1] - other[0]) / 2]
const edgesOf = ({ outline, flipped }: Seen, share: number): Edges => {
  const [from, to] = edgesAt(outline, share)
  return flipped ? [-to, -from] : [from, to]
}

function ringAt([front, right, back, left]: Quarters, share: number): Ring {
  const ahead = edgesOf(front, share)
  return {
    x: back === null ? ahead : between(ahead, edgesOf(back, share)),
    z: between(edgesOf(left, share), edgesOf(right, share)),
  }
}

export const lid = 1 / 64

type Way = readonly [across: number, ahead: number]

export function around(square: number, turn: number): { readonly place: Way; readonly out: Way } {
  const [sine, cosine] = [Math.sin(turn * 2 * Math.PI), Math.cos(turn * 2 * Math.PI)]
  const far = (Math.abs(sine) ** square + Math.abs(cosine) ** square) ** (-1 / square)
  const place = [sine * far, cosine * far] as const
  const [across, ahead] = place.map((part) => Math.sign(part) * Math.abs(part) ** (square - 1)) as [number, number]
  const long = Math.hypot(across, ahead)
  return { place, out: [across / long, ahead / long] }
}

const firmness = 14

export function weightsOf([across, ahead]: Way): Four<number> {
  const all = [ahead, across, -ahead, -across].map((facing) => Math.exp(firmness * (facing - 1)))
  const sum = all.reduce((total, one) => total + one, 0)
  return all.map((one) => one / sum) as unknown as Four<number>
}

type Toward = readonly [right: number, up: number, front: number]
type Detail = { readonly round: number; readonly tall: number }
const details: readonly Detail[] = [
  { round: 160, tall: 160 },
  { round: 112, tall: 112 },
  { round: 80, tall: 64 },
  { round: 48, tall: 40 },
  { round: 32, tall: 22 },
  { round: 24, tall: 18 },
]

function loftOf(quarters: Quarters, square: number, { round, tall }: Detail): BufferGeometry {
  const [{ outline }] = quarters
  const size = (2 * outline.tall) / cells
  const middle = (2 * outline.middle) / cells - 1
  const ceiling = 1 - (2 * outline.top) / cells
  const places: number[] = []
  const uv: number[] = []
  const faced: number[] = []
  const faces: number[] = []
  const put = (
    { x, z }: Ring,
    [across, ahead]: Way,
    share: number,
    turn: number,
    toward: Toward,
    height = lid + share * (1 - 2 * lid),
  ) => {
    const on = ([from, to]: Edges, part: number) => ((from + to) / 2 + (part * (to - from)) / 2) * size
    places.push(middle + on(x, across), ceiling - share * size, on(z, ahead))
    uv.push(turn, 1 - height)
    faced.push(...toward)
    return places.length / 3 - 1
  }
  const ways = Array.from({ length: round + 1 }, (_, at) => {
    const { place, out } = around(square, at / round)
    const [front, right, back, left] = weightsOf(out)
    const long = Math.hypot(right - left, front - back)
    return { place, turn: at / round, toward: [(right - left) / long, 0, (front - back) / long] as const }
  })
  for (let row = 0; row <= tall; row++) {
    const ring = ringAt(quarters, row / tall)
    for (const { place, turn, toward } of ways) {
      const at = put(ring, place, row / tall, turn, toward)
      if (row < tall && turn < 1) faces.push(at, at + round + 1, at + 1, at + 1, at + round + 1, at + round + 2)
    }
  }
  const wall = places.length / 3
  for (const row of [0, tall]) {
    const ring = ringAt(quarters, row / tall)
    const [flat, out] = row === 0 ? [lid / 4, 1] : [1 - lid / 4, -1]
    const toward = [0, out, 0] as const
    for (let at = 0; at < round; at++) {
      const [one, two] = [ways[at]!, ways[at + 1]!]
      const [a, b] = [one, two].map(({ place, turn }) => put(ring, place, row / tall, turn, toward, flat)) as [
        number,
        number,
      ]
      const centre = put(ring, [0, 0], row / tall, (one.turn + two.turn) / 2, toward, flat)
      if (row === 0) faces.push(centre, a, b)
      else faces.push(centre, b, a)
    }
  }
  const mesh = new BufferGeometry()
  mesh.setAttribute("position", new Float32BufferAttribute(places, 3))
  mesh.setAttribute("uv", new Float32BufferAttribute(uv, 2))
  mesh.setAttribute("faced", new Float32BufferAttribute(faced, 3))
  mesh.setIndex(faces)
  mesh.computeVertexNormals()
  const normal = mesh.getAttribute("normal")
  for (let first = 0; first < wall; first += round + 1) {
    const last = first + round
    const [x, y, z] = [0, 1, 2].map((axis) => normal.getComponent(first, axis) + normal.getComponent(last, axis)) as [
      number,
      number,
      number,
    ]
    const long = Math.hypot(x, y, z) || 1
    for (const at of [first, last]) normal.setXYZ(at, x / long, y / long, z / long)
  }
  const toward = mesh.getAttribute("faced")
  for (let at = 0; at < wall; at++) {
    const rise = normal.getY(at)
    const up = smooth((Math.abs(rise) - 0.75) / 0.2)
    toward.setXYZ(at, toward.getX(at) * (1 - up), Math.sign(rise) * up, toward.getZ(at) * (1 - up))
  }
  return mesh
}

export const loftsOf = (quarters: Quarters, square: number): BufferGeometry[] =>
  details.map((detail) => loftOf(quarters, square, detail))
