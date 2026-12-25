import { BufferGeometry, Float32BufferAttribute } from "three"
import { windowFar } from "../pose/eye.js"
import { groundRow, type Land, torn } from "./land.js"

const deepest = 9
const past = 0.22
const pushed = 1.004
const rounder = 6
const heaven = -0.02

export type Reach = { readonly width: number; readonly height: number }

const farther = (near: number) => 1 / (1 / deepest + (1 - 1 / deepest) * near)
const clamp = (value: number) => Math.min(1, Math.max(0, value))
const smooth = (value: number) => clamp(value) ** 2 * (3 - 2 * clamp(value))
const turnedIn = (at: number, count: number) => {
  const mirrored = at < 0 ? -at : at > count - 1 ? 2 * (count - 1) - at : at
  return Math.min(count - 1, Math.max(0, mirrored))
}

function standing({ ground }: Land, near: number, across: number, down: number) {
  const row = Math.max(down, groundRow(ground, near))
  const edge = smooth(across / 0.11) ** 0.8 * smooth((1 - across) / 0.11) ** 0.8 * smooth(down / 0.05)
  if (near < 0.012) return [down, heaven, 1] as const
  const tall = (row - down) * smooth((row - down - 0.008) / 0.03) * edge
  const away = clamp(1 - Math.log(Math.max(near, 0.012) / 0.012) / Math.log(0.3 / 0.012))
  return [down + tall, tall, away * clamp((row - down) * 9)] as const
}

export function risenAt(land: Land, at: number): number {
  const { wide, high, near } = land
  const [, tall] = standing(land, near[at]!, (at % wide) / (wide - 1), Math.floor(at / wide) / (high - 1))
  return smooth((tall - 0.04) / 0.04)
}

export function highest(land: Land): number {
  const { near, wide, high } = land
  return near.reduce(
    (top, own, at) =>
      Math.max(top, standing(land, own, (at % wide) / (wide - 1), Math.floor(at / wide) / (high - 1))[1]),
    0,
  )
}

export function landMesh(land: Land, { width, height }: Reach, step: number): BufferGeometry {
  const { wide, high, near, behind, bank, rim } = land
  const over = Math.ceil((wide * past) / step) * step
  const under = Math.ceil((high * past) / step) * step
  const columns = Math.floor((wide - 1 + 2 * over) / step) + 1
  const rows = Math.floor((high - 1 + 2 * under) / step) + 1
  const places: number[] = []
  const colours: number[] = []
  const lands: number[] = []
  const layers: number[] = []
  const faces: number[] = []
  function backdrop() {
    const far = farther(near.reduce((least, own) => Math.min(least, own), 1)) * pushed ** 2
    const [across, down] = [over / (wide - 1), under / (high - 1)]
    const first = layers.length
    for (const x of [-across, 0, 1, 1 + across])
      for (const y of [-down, 0, 1, 1 + down]) {
        places.push((x - 0.5) * width * far, (0.5 - y) * height * far, windowFar * (1 - far))
        colours.push(x, 1 - y)
        lands.push(clamp(y), heaven, 0)
        layers.push(1)
      }
    for (const at of [0, 1, 2, 4, 5, 6, 8, 9, 10])
      faces.push(...[at, at + 1, at + 4, at + 4, at + 1, at + 5].map((each) => first + each))
  }
  const rims = new Map<number, Set<number>>()
  for (const layer of [0, 1]) {
    const kept = new Int32Array(rows * columns).fill(-1)
    const depths = new Float32Array(rows * columns)
    for (let row = 0; row < rows; row++)
      for (let column = 0; column < columns; column++) {
        const [x, y] = [column * step - over, row * step - under]
        const at = Math.min(high - 1, y < 0 ? turnedIn(y, high) : y) * wide + turnedIn(x, wide)
        const own = near[at]!
        const hidden = behind[at]!
        if (layer === 1 && hidden < 0 && bank[at] === 0) continue
        const depth = layer === 1 && hidden >= 0 ? hidden : own
        const [across, down] = [x / (wide - 1), y / (high - 1)]
        const far = farther(depth) * (layer === 1 ? pushed : 1)
        kept[row * columns + column] = layers.length
        depths[row * columns + column] = depth
        places.push((across - 0.5) * width * far, (0.5 - down) * height * far, windowFar * (1 - far))
        colours.push(across, 1 - down)
        lands.push(...standing(land, depth, clamp(across), clamp(down)))
        layers.push(layer === 1 || rim[at]! >= 0 ? 1 : 0)
      }
    for (let row = 0; row < rows - 1; row++)
      for (let column = 0; column < columns - 1; column++) {
        const at = row * columns + column
        const [a, b, c, d] = [at, at + 1, at + columns, at + columns + 1]
        if (Math.min(kept[a]!, kept[b]!, kept[c]!, kept[d]!) < 0) continue
        if (torn(depths[a]!, depths[b]!, depths[c]!, depths[d]!)) continue
        faces.push(kept[a]!, kept[c]!, kept[b]!, kept[b]!, kept[c]!, kept[d]!)
      }
  }
  for (const [one, other] of rimsIn(faces)) {
    rims.set(one, (rims.get(one) ?? new Set()).add(other))
    rims.set(other, (rims.get(other) ?? new Set()).add(one))
  }
  for (const [values, size] of [
    [places, 3],
    [colours, 2],
    [lands, 3],
  ] as const)
    soften(values, size, rims)
  backdrop()
  const mesh = new BufferGeometry()
  mesh.setAttribute("position", new Float32BufferAttribute(places, 3))
  mesh.setAttribute("uv", new Float32BufferAttribute(colours, 2))
  mesh.setAttribute("land", new Float32BufferAttribute(lands, 3))
  mesh.setAttribute("layer", new Float32BufferAttribute(layers, 1))
  mesh.setIndex(faces)
  mesh.setAttribute("normal", risenNormals(lands, colours, faces, { width, height }))
  return mesh
}

function rimsIn(faces: readonly number[]): (readonly [number, number])[] {
  const once = new Map<number, readonly [number, number]>()
  const most = 2 ** 26
  for (let at = 0; at < faces.length; at += 3)
    for (let side = 0; side < 3; side++) {
      const [one, other] = [faces[at + side]!, faces[at + ((side + 1) % 3)]!]
      if (!once.delete(other * most + one)) once.set(one * most + other, [one, other])
    }
  return [...once.values()]
}

function soften(values: number[], size: number, rims: ReadonlyMap<number, ReadonlySet<number>>) {
  for (let round = 0; round < rounder; round++) {
    const next: [number, number][] = []
    for (const [own, beside] of rims)
      for (let at = own * size; at < own * size + size; at++) {
        let sum = 0
        for (const other of beside) sum += values[other * size + at - own * size]!
        next.push([at, (values[at]! + sum / beside.size) / 2])
      }
    for (const [at, value] of next) values[at] = value
  }
}

function risenNormals(lands: readonly number[], colours: readonly number[], faces: number[], { width, height }: Reach) {
  const risen = new BufferGeometry()
  const places = new Float32Array(lands.length)
  for (let at = 0; at < lands.length / 3; at++) {
    const [base, tall, away] = [lands[at * 3]!, lands[at * 3 + 1]!, lands[at * 3 + 2]!]
    places.set([colours[at * 2]! * width, tall * height, base * height - tall * height * 0.2 - away * 0.4], at * 3)
  }
  risen.setAttribute("position", new Float32BufferAttribute(places, 3))
  risen.setIndex(faces)
  risen.computeVertexNormals()
  const normals = risen.getAttribute("normal")
  for (let at = 0; at < normals.count; at++) {
    const [x, y, z] = [normals.getX(at) * 0.5, normals.getY(at) * 0.5 + 0.5, normals.getZ(at) * 0.5]
    const long = Math.hypot(x, y, z) || 1
    normals.setXYZ(at, x / long, y / long, z / long)
  }
  return normals
}
