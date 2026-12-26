import { BufferGeometry, Float32BufferAttribute } from "three"
import type { Body } from "./body.js"
import { cells } from "./distance.js"
import { thinned } from "./thinned.js"

type Field = (x: number, y: number) => number

function sampler(values: Float32Array): Field {
  return (x, y) => {
    const X = Math.min(cells - 1.001, Math.max(0, x))
    const Y = Math.min(cells - 1.001, Math.max(0, y))
    const column = Math.floor(X)
    const row = Math.floor(Y)
    const a = X - column
    const b = Y - row
    const at = row * cells + column
    const top = values[at]! * (1 - a) + values[at + 1]! * a
    const below = values[at + cells]! * (1 - a) + values[at + cells + 1]! * a
    return top * (1 - b) + below * b
  }
}

function toRim(edge: Field, x: number, y: number): readonly [number, number] {
  let [X, Y] = [x, y]
  for (let round = 0; round < 4; round++) {
    const off = edge(X, Y)
    const across = (edge(X + 1, Y) - edge(X - 1, Y)) / 2
    const down = (edge(X, Y + 1) - edge(X, Y - 1)) / 2
    const steep = Math.max(0.2, across * across + down * down)
    X -= (off * across) / steep
    Y -= (off * down) / steep
  }
  return [X, Y]
}

const finestStep = 2
const thinnest = 0.1
const cleanEdge = 1.5
const wallColour = 9
const frontSide = 2

type Shape = {
  readonly height: Float32Array
  readonly outline: Float32Array
  readonly rim?: Float32Array
  readonly back?: { readonly height: Float32Array; readonly rim: Float32Array }
  readonly rows?: Body["rows"]
}

type Way = readonly [number, number]

const inward = (edge: Field, x: number, y: number, reach = 1): Way => {
  const across = edge(x + reach, y) - edge(x - reach, y)
  const down = edge(x, y + reach) - edge(x, y - reach)
  const steep = Math.max(0.3 * reach, Math.hypot(across, down))
  return [across / steep, down / steep]
}

const outlook = (edge: Field, x: number, y: number): Way => {
  const ways = [8, 16, 28].map((reach) => inward(edge, x, y, reach))
  return [ways.reduce((sum, [across]) => sum + across, 0), ways.reduce((sum, [, down]) => sum + down, 0)]
}

function pulled(edge: Field, x: number, y: number, least: number): Way {
  const pull = Math.max(0, least - Math.max(0, edge(x, y)))
  if (pull === 0) return [x, y]
  const [across, down] = inward(edge, x, y)
  return [x + across * pull, y + down * pull]
}

function plainAt(edge: Field, rows: Shape["rows"], x: number, y: number): readonly [number, number, number, number] {
  const row = rows?.[Math.min(cells - 1, Math.max(0, Math.round(y)))] ?? null
  if (row === null) {
    const [column, down] = pulled(edge, x, y, wallColour)
    return [column / cells, column / cells, 1 - down / cells, 0]
  }
  const off = Math.min(1, Math.max(-1, (x - row.middle) / row.half))
  const [left, right] = [-0.72, 0.72].map((share) => (row.middle + share * row.half) / cells)
  return [left!, right!, 1 - y / cells, 0.5 + off / 2]
}

export function solidMesh({ height, outline, rim, back, rows }: Shape, step: number): BufferGeometry {
  const edge = sampler(outline)
  const along = cells / step
  const wide = along + 1
  const places: number[] = []
  const colours: number[] = []
  const plain: number[] = []
  const turned = new Map<number, Way>()
  const faces: number[] = []
  const count = () => places.length / 3
  for (const side of [1, -1]) {
    const face = side < 0 && back !== undefined ? back : { height, rim }
    const rimAt = face.rim === undefined ? () => 0 : sampler(face.rim)
    const kept = new Int32Array(wide * wide).fill(-1)
    for (let row = 0; row < wide; row++)
      for (let column = 0; column < wide; column++) {
        const [gridX, gridY] = [column * step, row * step]
        const inside = edge(gridX, gridY)
        if (inside <= -step * 1.5) continue
        const whole = inside > (step === finestStep ? thinnest : step * 0.3)
        const [x, y] = whole ? [gridX, gridY] : toRim(edge, gridX, gridY)
        const high = whole
          ? face.height[Math.min(cells - 1, gridY) * cells + Math.min(cells - 1, gridX)]!
          : rimAt(...pulled(edge, x, y, 3))
        const at = count()
        kept[row * wide + column] = at
        if (!whole) turned.set(at, outlook(edge, x, y))
        places.push((x / cells) * 2 - 1, 1 - (y / cells) * 2, side * high)
        const [from, down] = pulled(edge, x, y, cleanEdge)
        colours.push(from / cells, 1 - down / cells)
        const [left, right, up, share] = plainAt(edge, rows, x, y)
        plain.push(left, right, up, side > 0 ? share + frontSide : share)
      }
    for (let row = 0; row < along; row++)
      for (let column = 0; column < along; column++) {
        const at = row * wide + column
        const [a, b, c, d] = [kept[at]!, kept[at + 1]!, kept[at + wide]!, kept[at + wide + 1]!]
        if (Math.min(a, b, c, d) < 0) continue
        if ([a, b, c, d].every((corner) => turned.has(corner))) continue
        if (side > 0) faces.push(a, c, b, b, c, d)
        else faces.push(a, b, c, c, b, d)
      }
  }
  const both = count()
  if (rim !== undefined) wall(both / 2)
  const mesh = new BufferGeometry()
  mesh.setAttribute("position", new Float32BufferAttribute(places, 3))
  mesh.setAttribute("uv", new Float32BufferAttribute(colours, 2))
  mesh.setAttribute("plain", new Float32BufferAttribute(plain, 4))
  mesh.setIndex(faces)
  mesh.computeVertexNormals()
  const normal = mesh.getAttribute("normal")
  for (const [at, [across, down]] of turned) {
    const long = Math.hypot(across, down) || 1
    normal.setXYZ(at, -across / long, down / long, 0)
  }
  return mesh

  function wall(back: number) {
    const fronts = faces.length / 2
    const open = new Map<number, Way>()
    for (let at = 0; at < fronts; at += 3)
      for (let side = 0; side < 3; side++) {
        const [a, b] = [faces[at + side]!, faces[at + ((side + 1) % 3)]!]
        if (!open.delete(b * back + a)) open.set(a * back + b, [a, b])
      }
    const copied = new Map<number, number>()
    const copy = (from: number) => {
      const found = copied.get(from)
      if (found !== undefined) return found
      const at = count()
      copied.set(from, at)
      places.push(...places.slice(from * 3, from * 3 + 3))
      colours.push(...colours.slice(from * 2, from * 2 + 2))
      const share = plain[from * 4 + 3]!
      plain.push(...plain.slice(from * 4, from * 4 + 3), share >= frontSide ? share - frontSide : share)
      const way = turned.get(from)
      if (way !== undefined) turned.set(at, way)
      return at
    }
    for (const [a, b] of open.values()) {
      const [near, next, far, last] = [copy(a), copy(b), copy(a + back), copy(b + back)]
      faces.push(next, near, last, last, near, far)
    }
  }
}

function facing(mesh: BufferGeometry): number {
  const places = mesh.getAttribute("position")
  const index = mesh.getIndex()!
  let area = 0
  for (let at = 0; at < index.count; at += 3) {
    const [a, b, c] = [index.getX(at), index.getX(at + 1), index.getX(at + 2)]
    const [x, y] = [places.getX(a), places.getY(a)]
    area += Math.max(0, (places.getX(b) - x) * (places.getY(c) - y) - (places.getX(c) - x) * (places.getY(b) - y))
  }
  return area
}

const meshSteps = [
  { step: finestStep, finest: finestStep, most: Infinity },
  { step: 4, finest: 4, most: Infinity },
  { step: 16, finest: 4, most: 40000 },
  { step: 16, finest: 8, most: 4500 },
  { step: 32, finest: 16, most: 1500, plain: true },
  { step: 64, finest: 32, most: 1000, plain: true },
]
const kept = 0.96
const leastKept = 0.8

export function solidMeshes(shape: Shape): BufferGeometry[] {
  const { rim: _rim, back: _back, ...bare } = shape
  const made = new Map<string, BufferGeometry>()
  const meshAt = (step: number, plain = false): BufferGeometry => {
    const key = `${step}|${plain}`
    const mesh = made.get(key) ?? solidMesh(plain ? bare : shape, step)
    made.set(key, mesh)
    return mesh
  }
  const best = facing(meshAt(finestStep))
  const levels = meshSteps.map(({ step, finest, most, plain = false }) => {
    let finer = step
    while (finer > finestStep && facing(meshAt(finer, plain)) < best * (finer > finest ? kept : leastKept)) finer /= 2
    return thinned(meshAt(finer, plain), most)
  })
  for (const mesh of made.values()) if (!levels.includes(mesh)) mesh.dispose()
  return levels
}
