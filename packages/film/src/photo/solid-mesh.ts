import { BufferGeometry, Float32BufferAttribute } from "three"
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

const rimWidth = 6
const finestStep = 2
const thinnest = 0.1

function colourAt(edge: Field, x: number, y: number): readonly [number, number] {
  const inside = Math.max(0, edge(x, y))
  if (inside >= rimWidth) return [x / cells, 1 - y / cells]
  const pull = (rimWidth - inside) * 0.95
  const across = edge(x + 1, y) - edge(x - 1, y)
  const down = edge(x, y + 1) - edge(x, y - 1)
  const steep = Math.max(0.6, Math.hypot(across, down))
  return [(x + (across / steep) * pull) / cells, 1 - (y + (down / steep) * pull) / cells]
}

export function solidMesh(height: Float32Array, outline: Float32Array, step: number): BufferGeometry {
  const edge = sampler(outline)
  const along = cells / step
  const wide = along + 1
  const places: number[] = []
  const colours: number[] = []
  const faces: number[] = []
  for (const side of [1, -1]) {
    const kept = new Int32Array(wide * wide).fill(-1)
    for (let row = 0; row < wide; row++)
      for (let column = 0; column < wide; column++) {
        const [gridX, gridY] = [column * step, row * step]
        const inside = edge(gridX, gridY)
        if (inside <= -step * 1.5) continue
        const whole = inside > (step === finestStep ? thinnest : step * 0.3)
        const [x, y] = whole ? [gridX, gridY] : toRim(edge, gridX, gridY)
        const high = whole ? height[Math.min(cells - 1, gridY) * cells + Math.min(cells - 1, gridX)]! : 0
        kept[row * wide + column] = places.length / 3
        places.push((x / cells) * 2 - 1, 1 - (y / cells) * 2, side * high)
        colours.push(...colourAt(edge, x, y))
      }
    for (let row = 0; row < along; row++)
      for (let column = 0; column < along; column++) {
        const at = row * wide + column
        const [a, b, c, d] = [kept[at]!, kept[at + 1]!, kept[at + wide]!, kept[at + wide + 1]!]
        if (Math.min(a, b, c, d) < 0) continue
        if ([a, b, c, d].every((corner) => places[corner * 3 + 2] === 0)) continue
        if (side > 0) faces.push(a, c, b, b, c, d)
        else faces.push(a, b, c, c, b, d)
      }
  }
  const mesh = new BufferGeometry()
  mesh.setAttribute("position", new Float32BufferAttribute(places, 3))
  mesh.setAttribute("uv", new Float32BufferAttribute(colours, 2))
  mesh.setIndex(faces)
  mesh.computeVertexNormals()
  const normals = mesh.getAttribute("normal")
  for (let at = 0; at < normals.count; at++) {
    if (places[at * 3 + 2] !== 0) continue
    const x = ((places[at * 3]! + 1) / 2) * cells
    const y = ((1 - places[at * 3 + 1]!) / 2) * cells
    const across = edge(x + 3, y) - edge(x - 3, y)
    const down = edge(x, y + 3) - edge(x, y - 3)
    const long = Math.hypot(across, down) || 1
    normals.setXYZ(at, -across / long, down / long, 0)
  }
  return mesh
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
  { step: 32, finest: 16, most: 1500 },
  { step: 64, finest: 32, most: 1000 },
]
const kept = 0.96
const leastKept = 0.8

export function solidMeshes(height: Float32Array, outline: Float32Array): BufferGeometry[] {
  const made = new Map<number, BufferGeometry>()
  const meshAt = (step: number): BufferGeometry => {
    const mesh = made.get(step) ?? solidMesh(height, outline, step)
    made.set(step, mesh)
    return mesh
  }
  const best = facing(meshAt(finestStep))
  const levels = meshSteps.map(({ step, finest, most }) => {
    let finer = step
    while (finer > finestStep && facing(meshAt(finer)) < best * (finer > finest ? kept : leastKept)) finer /= 2
    return thinned(meshAt(finer), most)
  })
  for (const mesh of made.values()) if (!levels.includes(mesh)) mesh.dispose()
  return levels
}
