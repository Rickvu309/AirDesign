import { BufferGeometry, Float32BufferAttribute } from "three"

const terms = 10
const outlineHeld = 1
const evenly = 1e-7
const folded = 0.25
const smoothly = 2e-3

function queue() {
  const costs: number[] = []
  const slots: number[] = []
  const folds: number[] = []
  return {
    folds,
    add(cost: number, from: number, to: number, stamp: number) {
      const slot = folds.push(from, to, stamp) - 3
      let at = costs.push(cost) - 1
      slots.push(slot)
      while (at > 0) {
        const above = (at - 1) >> 1
        const other = costs[above]!
        if (other <= cost) break
        costs[at] = other
        slots[at] = slots[above]!
        at = above
      }
      costs[at] = cost
      slots[at] = slot
    },
    next(): number | undefined {
      const first = slots[0]
      const [cost, slot] = [costs.pop(), slots.pop()]
      const size = costs.length
      if (first === undefined || cost === undefined || slot === undefined || size === 0) return first
      let at = 0
      for (let left = 1; left < size; left = at * 2 + 1) {
        const least = left + 1 < size && costs[left + 1]! < costs[left]! ? left + 1 : left
        const other = costs[least]!
        if (other >= cost) break
        costs[at] = other
        slots[at] = slots[least]!
        at = least
      }
      costs[at] = cost
      slots[at] = slot
      return first
    },
  }
}

function weld(places: ArrayLike<number>, count: number) {
  const known = new Map<string, number>()
  const spot = new Int32Array(count)
  const at: number[] = []
  for (let corner = 0; corner < count; corner++) {
    const [x, y, z] = [places[corner * 3]! + 0, places[corner * 3 + 1]! + 0, places[corner * 3 + 2]! + 0]
    const key = `${x},${y},${z}`
    let found = known.get(key)
    if (found === undefined) {
      found = known.size
      known.set(key, found)
      at.push(x, y, z)
    }
    spot[corner] = found
  }
  return { spot, at: Float64Array.from(at), spots: known.size }
}

function without(mesh: BufferGeometry, corners: Int32Array, alive: Uint8Array): BufferGeometry {
  const renamed = new Map<number, number>()
  const index: number[] = []
  for (let face = 0; face < alive.length; face++) {
    if (alive[face] === 0) continue
    for (let side = 0; side < 3; side++) {
      const corner = corners[face * 3 + side]!
      const name = renamed.get(corner) ?? renamed.size
      renamed.set(corner, name)
      index.push(name)
    }
  }
  const lighter = new BufferGeometry()
  for (const [name, { itemSize, array }] of Object.entries(mesh.attributes)) {
    const values = new Float32Array(renamed.size * itemSize)
    for (const [from, to] of renamed)
      for (let axis = 0; axis < itemSize; axis++) values[to * itemSize + axis] = array[from * itemSize + axis]!
    lighter.setAttribute(name, new Float32BufferAttribute(values, itemSize))
  }
  lighter.setIndex(index)
  return lighter
}

export function fewer(
  mesh: BufferGeometry,
  targets: readonly number[],
  good: (mesh: BufferGeometry) => boolean = () => true,
): BufferGeometry[] {
  const corners = Int32Array.from(mesh.getIndex()!.array)
  const faces = corners.length / 3
  const { spot, at, spots } = weld(mesh.getAttribute("position").array, mesh.getAttribute("position").count)
  const alive = new Uint8Array(faces).fill(1)
  const stamps = new Int32Array(spots)
  const gone = new Uint8Array(spots)
  const around: number[][] = Array.from({ length: spots }, () => [])
  const errors = new Float64Array(spots * terms)
  const loads = new Float64Array(spots)
  const looks: number[][] = Array.from({ length: spots }, () => [])
  const normals = mesh.getAttribute("normal").array
  const { folds, add, next } = queue()
  let left = faces
  const way = new Float64Array(3)

  const spotOf = (face: number, side: number) => spot[corners[face * 3 + side]!]!

  const sideOf = (face: number, there: number) =>
    spotOf(face, 0) === there ? 0 : spotOf(face, 1) === there ? 1 : spotOf(face, 2) === there ? 2 : -1

  function facing(a: number, b: number, c: number): number {
    const [ax, ay, az] = [at[a * 3]!, at[a * 3 + 1]!, at[a * 3 + 2]!]
    const [bx, by, bz] = [at[b * 3]! - ax, at[b * 3 + 1]! - ay, at[b * 3 + 2]! - az]
    const [cx, cy, cz] = [at[c * 3]! - ax, at[c * 3 + 1]! - ay, at[c * 3 + 2]! - az]
    way[0] = by * cz - bz * cy
    way[1] = bz * cx - bx * cz
    way[2] = bx * cy - by * cx
    const long = Math.hypot(way[0], way[1], way[2])
    if (long > 0) for (let axis = 0; axis < 3; axis++) way[axis]! /= long
    return long / 2
  }

  function press(into: number, x: number, y: number, z: number, through: number, weight: number) {
    const far = -(x * at[through * 3]! + y * at[through * 3 + 1]! + z * at[through * 3 + 2]!)
    const plane = [x, y, z, far]
    let term = into * terms
    for (let row = 0; row < 4; row++)
      for (let column = row; column < 4; column++) errors[term++]! += plane[row]! * plane[column]! * weight
  }

  function costAt(a: number, b: number, there: number): number {
    const [x, y, z] = [at[there * 3]!, at[there * 3 + 1]!, at[there * 3 + 2]!]
    const e = (term: number) => errors[a * terms + term]! + errors[b * terms + term]!
    return (
      x * (e(0) * x + 2 * (e(1) * y + e(2) * z + e(3))) +
      y * (e(4) * y + 2 * (e(5) * z + e(6))) +
      z * (e(7) * z + 2 * e(8)) +
      e(9)
    )
  }

  function turned(from: number, to: number): number {
    let most = 0
    for (const mine of looks[from]!) {
      let least = 2
      for (const other of looks[to]!) {
        const same =
          normals[mine * 3]! * normals[other * 3]! +
          normals[mine * 3 + 1]! * normals[other * 3 + 1]! +
          normals[mine * 3 + 2]! * normals[other * 3 + 2]!
        least = Math.min(least, 1 - same)
      }
      most = Math.max(most, least)
    }
    return most * loads[from]! * smoothly
  }

  function offer(a: number, b: number) {
    const apart =
      (at[a * 3]! - at[b * 3]!) ** 2 + (at[a * 3 + 1]! - at[b * 3 + 1]!) ** 2 + (at[a * 3 + 2]! - at[b * 3 + 2]!) ** 2
    const stamp = stamps[a]! + stamps[b]!
    add(Math.max(0, costAt(a, b, b)) + turned(a, b) + apart * evenly, a, b, stamp)
    add(Math.max(0, costAt(a, b, a)) + turned(b, a) + apart * evenly, b, a, stamp)
  }

  function fold(from: number, to: number): boolean {
    const renamed = new Map<number, number>()
    const shared: number[] = []
    const moved: number[] = []
    for (const face of around[from]!) {
      if (alive[face] === 0) continue
      const mine = sideOf(face, from)
      const other = sideOf(face, to)
      if (other < 0) moved.push(face)
      else {
        shared.push(face)
        renamed.set(corners[face * 3 + mine]!, corners[face * 3 + other]!)
      }
    }
    for (const face of moved) {
      const mine = sideOf(face, from)
      if (!renamed.has(corners[face * 3 + mine]!)) return false
      const [a, b, c] = [spotOf(face, 0), spotOf(face, 1), spotOf(face, 2)]
      facing(a, b, c)
      const [x, y, z] = way as unknown as [number, number, number]
      const area = facing(a === from ? to : a, b === from ? to : b, c === from ? to : c)
      if (area <= 1e-12 || way[0]! * x + way[1]! * y + way[2]! * z < folded) return false
    }
    for (const face of shared) alive[face] = 0
    left -= shared.length
    for (const face of moved) {
      for (let side = 0; side < 3; side++)
        if (spotOf(face, side) === from) corners[face * 3 + side] = renamed.get(corners[face * 3 + side]!)!
      around[to]!.push(face)
    }
    around[to] = around[to]!.filter((face) => alive[face] === 1)
    around[from] = []
    gone[from] = 1
    stamps[to]!++
    loads[to]! += loads[from]!
    for (let term = 0; term < terms; term++) errors[to * terms + term]! += errors[from * terms + term]!
    const beside = new Set<number>()
    for (const face of around[to]) for (let side = 0; side < 3; side++) beside.add(spotOf(face, side))
    beside.delete(to)
    for (const near of beside) offer(to, near)
    return true
  }

  const edges = new Map<number, { readonly face: number; readonly from: number; readonly to: number; held: boolean }>()
  const holds = (face: number, a: number, b: number) => {
    facing(spotOf(face, 0), spotOf(face, 1), spotOf(face, 2))
    const [x, y, z] = [way[0]!, way[1]!, way[2]!]
    const [ex, ey, ez] = [0, 1, 2].map((axis) => at[b * 3 + axis]! - at[a * 3 + axis]!) as [number, number, number]
    const long = Math.hypot(ex, ey, ez) || 1
    const out = [(y * ez - z * ey) / long, (z * ex - x * ez) / long, (x * ey - y * ex) / long] as const
    for (const each of [a, b]) press(each, ...out, a, long * long * outlineHeld)
  }
  for (let corner = 0; corner < spot.length; corner++) looks[spot[corner]!]!.push(corner)
  for (let face = 0; face < faces; face++) {
    const [a, b, c] = [spotOf(face, 0), spotOf(face, 1), spotOf(face, 2)]
    const area = facing(a, b, c)
    if (area === 0) {
      alive[face] = 0
      left--
      continue
    }
    for (const each of [a, b, c]) {
      around[each]!.push(face)
      loads[each]! += area / 3
      press(each, way[0]!, way[1]!, way[2]!, a, area)
    }
    for (let side = 0; side < 3; side++) {
      const [from, to] = [corners[face * 3 + side]!, corners[face * 3 + ((side + 1) % 3)]!]
      const [one, two] = [spot[from]!, spot[to]!]
      const beside = edges.get(two * spots + one)
      if (beside === undefined) edges.set(one * spots + two, { face, from, to, held: true })
      else {
        beside.held = beside.from !== to || beside.to !== from
        if (beside.held) holds(face, one, two)
      }
    }
  }
  for (const [edge, { face, held }] of edges) {
    const [a, b] = [Math.floor(edge / spots), edge % spots]
    if (held) holds(face, a, b)
    offer(a, b)
  }

  const made: BufferGeometry[] = []
  for (const most of targets) {
    while (left > most) {
      const slot = next()
      if (slot === undefined) break
      const [from, to, stamp] = [folds[slot]!, folds[slot + 1]!, folds[slot + 2]!]
      if (gone[from] === 1 || gone[to] === 1 || stamp !== stamps[from]! + stamps[to]!) continue
      fold(from, to)
    }
    const lighter = without(mesh, corners, alive)
    if (!good(lighter)) {
      lighter.dispose()
      break
    }
    made.push(lighter)
  }
  return made
}
