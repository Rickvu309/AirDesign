import { type BufferGeometry, Matrix4, Vector3, Vector4 } from "three"
import type { Solid } from "../photo/solid.js"
import { mix } from "../pose/numbers.js"

const bins = 160
const levelEnough = 0.2
const footed = 0.45
const softly = 12
const mostShift = 0.09
const mostDrop = 0.08
const longSole = 0.45
const upright = 1.2
const soleHigh = 0.012
export const plates = 10
export const touches = 28

type Outline = { readonly left: number; readonly width: number; readonly low: Float32Array; readonly top: number }
export type Footing = {
  readonly plates: readonly Vector4[]
  readonly touches: readonly Vector3[]
  readonly along: Vector3
  readonly deep: number
}
export type Standing = Footing & { readonly place: Matrix4; readonly half: number }

function outlineOf(mesh: BufferGeometry): Outline {
  const places = mesh.getAttribute("position")
  let [left, right, top] = [Infinity, -Infinity, -Infinity]
  for (let at = 0; at < places.count; at++) {
    left = Math.min(left, places.getX(at))
    right = Math.max(right, places.getX(at))
    top = Math.max(top, places.getY(at))
  }
  const low = new Float32Array(bins + 1).fill(Infinity)
  for (let at = 0; at < places.count; at++) {
    const bin = Math.round(((places.getX(at) - left) / (right - left)) * bins)
    low[bin] = Math.min(low[bin]!, places.getY(at))
  }
  return { left, width: right - left, low, top }
}

type Point = readonly [bin: number, high: number]

function hullUnder(low: Float32Array): readonly Point[] {
  const hull: Point[] = []
  low.forEach((high, bin) => {
    if (!Number.isFinite(high)) return
    while (hull.length > 1) {
      const [a, b] = [hull.at(-2)!, hull.at(-1)!]
      if ((b[0] - a[0]) * (high - a[1]) - (b[1] - a[1]) * (bin - a[0]) > 0) break
      hull.pop()
    }
    hull.push([bin, high])
  })
  return hull
}

function levelEnds(hull: readonly Point[], width: number, most: number) {
  const level = hull.flatMap((point, at) => {
    const next = hull[at + 1]
    if (next === undefined) return []
    const slope = Math.abs((next[1] - point[1]) / (((next[0] - point[0]) * width) / bins))
    return slope < most ? [at] : []
  })
  return { first: hull[level[0] ?? 0]!, last: hull[(level.at(-1) ?? hull.length - 2) + 1]! }
}

function soleOf({ low, width }: Outline): Float32Array {
  const hull = hullUnder(low)
  const ends = levelEnds(hull, width, footed)
  const [first, last] = [ends.first[0], ends.last[0]]
  const line = Float32Array.from({ length: bins + 1 }, (_, bin) => {
    const at = Math.min(last, Math.max(first, bin))
    const next = Math.max(
      1,
      hull.findIndex(([end]) => end >= at),
    )
    const [a, b] = [hull[next - 1]!, hull[next]!]
    return mix(a[1], b[1], (at - a[0]) / (b[0] - a[0]))
  })
  return line.map((_, bin) => {
    let [sum, all] = [0, 0]
    for (let off = -softly; off <= softly; off++) {
      const weight = Math.exp((-off * off) / 32)
      sum += weight * line[Math.min(bins, Math.max(0, bin + off))]!
      all += weight
    }
    return sum / all
  })
}

function levelled(mesh: BufferGeometry, eyeHigh: number, tall: number): number {
  const { low, width, top } = outlineOf(mesh)
  const hull = hullUnder(low)
  const foot = Math.min(...hull.map(([, high]) => high))
  const { first, last } = levelEnds(hull, width, levelEnough)
  const across = ((last[0] - first[0]) * width) / bins
  if (across < width * longSole || top - foot > width * upright) return 0
  const rise = last[1] - first[1]
  const explained = (mostShift * eyeHigh * (top - foot)) / tall
  return -Math.atan2(Math.sign(rise) * Math.max(0, Math.abs(rise) - explained), across)
}

function rested(mesh: BufferGeometry, { left, width, top }: Outline, sole: Float32Array, eye: Vector3, place: Matrix4) {
  const places = mesh.getAttribute("position")
  const world = eye.clone().applyMatrix4(place)
  const lowest = sole.reduce((least, high) => Math.min(least, high), Infinity)
  const ground = new Vector3(0, lowest, 0).applyMatrix4(place).y
  const tall = new Vector3(0, top, 0).applyMatrix4(place).y - ground
  const seenLow = Math.min(1, Math.max(0, 2 - (2 * (world.y - ground)) / tall))
  const back = place.clone().invert()
  const point = new Vector3()
  const soles = Array.from(sole, (high, bin) => {
    point.set(left + (bin / bins) * width, high, 0).applyMatrix4(place)
    const past = (world.y - ground) / Math.max(1e-3, world.y - point.y) - 1
    const by = 1 + mostShift * Math.tanh(past / mostShift)
    const over = world.y + (point.y - world.y) * by - ground
    return { by, drop: Math.min(tall * mostDrop, Math.max(0, over)) * seenLow }
  })
  for (let at = 0; at < places.count; at++) {
    const [x, y, deep] = [places.getX(at), places.getY(at), places.getZ(at)]
    const bin = Math.min(bins - 0.001, Math.max(0, ((x - left) / width) * bins))
    const from = Math.floor(bin)
    const [one, next, part] = [soles[from]!, soles[from + 1]!, bin - from]
    const low = mix(sole[from]!, sole[from + 1]!, part)
    const share = Math.min(1, Math.max(0, (top - y) / (top - low)))
    point
      .set(x, y, 0)
      .sub(eye)
      .multiplyScalar(mix(one.by, next.by, part))
      .add(eye)
      .applyMatrix4(place)
    point.y -= mix(one.drop, next.drop, part) * share
    point.applyMatrix4(back)
    places.setXYZ(at, point.x, point.y, point.z + deep)
  }
  places.needsUpdate = true
}

function footingOf(mesh: BufferGeometry, place: Matrix4, eye: Vector3, spot: Vector3, tall: number): Footing {
  const places = mesh.getAttribute("position")
  const count = places.count
  const along = new Vector3(1, 0, 0).transformDirection(place).setY(0).normalize()
  const point = new Vector3()
  const across = new Float32Array(count)
  const high = new Float32Array(count)
  let [left, right] = [Infinity, -Infinity]
  for (let at = 0; at < count; at++) {
    point.fromBufferAttribute(places, at).applyMatrix4(place).sub(spot)
    across[at] = point.dot(along)
    high[at] = point.y
    left = Math.min(left, across[at]!)
    right = Math.max(right, across[at]!)
  }
  const wide = right - left
  const cells = Array.from({ length: plates }, () => new Uint8Array(200))
  const low = new Float32Array(touches).fill(Infinity)
  const feet = Array.from({ length: touches }, () => ({ at: new Vector3(), all: 0 }))
  const cellOf = (at: number) => Math.min(touches - 1, Math.floor(((across[at]! - left) / wide) * touches))
  const index = mesh.getIndex()!
  for (let face = 0; face < index.count; face += 3) {
    const corners = [0, 1, 2].map((corner) => index.getX(face + corner))
    const row = Math.floor((corners.reduce((sum, at) => sum + high[at]!, 0) / 3 / tall) * plates)
    const spread = corners.map((at) => ((across[at]! - left) / wide) * 199.9)
    cells[Math.min(plates - 1, Math.max(0, row))]!.fill(
      1,
      Math.floor(Math.min(...spread)),
      Math.floor(Math.max(...spread)) + 1,
    )
  }
  for (let at = 0; at < count; at++) {
    const cell = cellOf(at)
    low[cell] = Math.min(low[cell]!, high[at]!)
  }
  for (let at = 0; at < count; at++) {
    const cell = cellOf(at)
    if (high[at]! > low[cell]! + tall * soleHigh) continue
    feet[cell]!.at.add(point.fromBufferAttribute(places, at).applyMatrix4(place))
    feet[cell]!.all++
  }
  const deep = wide > tall * 1.3 ? 0.4 : 0.85
  const above = Math.max(tall * 0.05, eye.y - spot.y)
  return {
    along,
    deep,
    plates: cells.map((cell, row) => {
      const [first, last] = [cell.indexOf(1), cell.lastIndexOf(1)]
      if (first < 0) return new Vector4(0, 0, 0, -1)
      const long = last - first + 1
      const half = ((long / 200) * wide) / 2
      const full = cell.reduce((sum, one) => sum + one, 0) / long
      return new Vector4(left + ((first + long / 2) / 200) * wide, half * 0.96, full, (row / plates) * tall)
    }),
    touches: Array.from(low, (y, cell) => {
      if (y > tall * 0.2) return new Vector3(0, 0, -1)
      point.copy(feet[cell]!.at).divideScalar(Math.max(1, feet[cell]!.all))
      const reach = above / Math.max(above * 0.2, above - y)
      const [x, z] = [eye.x + (point.x - eye.x) * reach, eye.z + (point.z - eye.z) * reach]
      return new Vector3(x, z, (wide / touches) * 0.9)
    }),
  }
}

export function standAt(solid: Pick<Solid, "meshes">, spot: Vector3, eye: Vector3, tall: number): Standing {
  const meshes = [...new Set(solid.meshes)]
  const roll = levelled(meshes[0]!, eye.y - spot.y, tall)
  if (roll !== 0) for (const mesh of meshes) mesh.rotateZ(roll)
  const outline = outlineOf(meshes[0]!)
  const sole = soleOf(outline)
  const foot = sole.reduce((least, high) => Math.min(least, high), Infinity)
  const scale = tall / (outline.top - foot)
  const back = eye.clone().sub(spot)
  const turn = Math.atan2(back.x, back.z)
  const lean = Math.atan2(back.y, Math.hypot(back.x, back.z))
  const middle = outline.left + outline.width / 2
  const place = new Matrix4()
    .makeTranslation(spot)
    .multiply(new Matrix4().makeRotationY(turn))
    .multiply(new Matrix4().makeRotationX(-lean))
    .multiply(new Matrix4().makeScale(scale, scale, scale))
    .multiply(new Matrix4().makeTranslation(-middle, -foot, 0))
  const own = eye.clone().applyMatrix4(place.clone().invert())
  for (const mesh of meshes) rested(mesh, outline, sole, own, place)
  return { ...footingOf(meshes[0]!, place, eye, spot, tall), place, half: (outline.width * scale) / 2 }
}
