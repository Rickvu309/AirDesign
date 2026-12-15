import { counts } from "../../tree/index.js"
import { partAt, surfaceAt } from "./studio-anchors.js"
import { type Cut, type clipper, gone } from "./studio-section.js"
import { type Faces, stride } from "./studio-scene.js"

const slot = counts({ id: 18, vertex: 6, corners: 3, kept: 1, gone: 2, both: 3 })

type Target = { near: Float32Array; owner: Uint32Array; facing: Float32Array }
type Plane = ReturnType<typeof clipper>
type Section = { readonly cut: Cut; readonly plane: Plane; readonly caps: Uint8Array; readonly solid: Target }

type Fill = {
  readonly faces: Faces
  readonly cut: Cut
  readonly plane: Plane
  readonly width: number
  readonly solid: Target
  readonly caps: Uint8Array
  readonly clear: Float32Array | undefined
  readonly behind: Uint8Array
  readonly draw: (a: number, target: Target, section: Section, focus: Uint8Array) => void
  readonly pixels?: readonly number[]
}

const grouped = new WeakMap<Faces, WeakMap<Cut, ReadonlyMap<number, readonly number[]>>>()

function straddling({ faces, cut, clear }: Fill) {
  const known = grouped.get(faces)?.get(cut)
  if (known && !clear) return known
  const parts = new Map<number, number[]>()
  const sides = new Map<number, number>()
  for (let a = 0; a < faces.length; a += stride) {
    const id = faces[a + slot.id]!
    const part = partAt(id + 1)
    if (cut.whole[part] || (clear && clear[surfaceAt(id + 1)]! > 0)) continue
    let side = sides.get(id) ?? 0
    for (let v = 0; v < slot.corners; v++) side |= gone(faces, a + v * slot.vertex, cut) ? slot.gone : slot.kept
    sides.set(id, side)
    const list = parts.get(id)
    if (list) list.push(a)
    else parts.set(id, [a])
  }
  const found: ReadonlyMap<number, readonly number[]> = new Map(
    [...parts].filter(([id]) => sides.get(id) === slot.both),
  )
  if (!clear) {
    const byCut = grouped.get(faces) ?? new WeakMap<Cut, ReadonlyMap<number, readonly number[]>>()
    byCut.set(cut, found)
    grouped.set(faces, byCut)
  }
  return found
}

function candidates({ solid, caps, pixels, behind }: Fill) {
  const out: number[] = []
  const take = (i: number) => {
    if (solid.owner[i] && !caps[i] && behind[i]) out.push(i)
  }
  if (pixels) for (const i of pixels) take(i)
  else for (let i = 0; i < solid.owner.length; i++) take(i)
  return out
}

export function fillCut(fill: Fill) {
  const parts = straddling(fill)
  if (parts.size < 2) return
  const spots = candidates(fill)
  if (!spots.length) return
  const { width, solid, caps, cut, draw } = fill
  const count = solid.near.length
  const focus = new Uint8Array(count)
  for (const i of spots) focus[i] = 1
  const scratch: Target = {
    near: new Float32Array(count),
    owner: new Uint32Array(count),
    facing: new Float32Array(solid.facing.length),
  }
  const back = new Uint8Array(count)
  const section: Section = { cut, plane: fill.plane, caps: back, solid: scratch }
  const inside = new Float32Array(spots.length).fill(-Infinity)
  const owner = new Uint32Array(spots.length)
  for (const triangles of parts.values()) {
    for (const i of spots) {
      scratch.near[i] = -Infinity
      back[i] = 0
    }
    for (const a of triangles) draw(a, scratch, section, focus)
    for (let k = 0; k < spots.length; k++) {
      const i = spots[k]!
      if (back[i] && scratch.near[i]! > inside[k]!) {
        inside[k] = scratch.near[i]!
        owner[k] = scratch.owner[i]!
      }
    }
  }
  for (let k = 0; k < spots.length; k++) {
    if (!owner[k]) continue
    const i = spots[k]!
    const col = i % width
    const plane = fill.plane.depthAt(col, (i - col) / width)
    if (plane !== undefined && solid.near[i]! > plane) continue
    solid.owner[i] = owner[k]!
    caps[i] = 1
  }
}
