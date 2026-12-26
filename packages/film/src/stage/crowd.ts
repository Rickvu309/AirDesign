import {
  BufferGeometry,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  type Material as Surface,
  type Matrix4,
  Color,
} from "three"
import type { Moment } from "../light/show.js"

const white = new Color(1, 1, 1)
export const startsAgain = 2

type Ends = { readonly places: Float32Array; readonly cuts: Float32Array; count: number }

export type Crowd = {
  readonly mesh: InstancedMesh
  readonly room: number
  readonly shows: (index: number) => boolean
  readonly begin: () => void
  readonly put: (place: Matrix4, from: number, to: number, colour?: Color) => void
  readonly end: (moment: Moment) => void
  readonly between: (share: number) => void
  readonly free: () => void
}

function sharing(geometry: BufferGeometry): BufferGeometry {
  const shared = new BufferGeometry()
  shared.setIndex(geometry.getIndex())
  for (const [name, attribute] of Object.entries(geometry.attributes)) shared.setAttribute(name, attribute)
  return shared
}

export function crowdOf(
  geometry: BufferGeometry,
  surface: Surface,
  shade: Surface,
  room: number,
  furthest = Infinity,
): Crowd {
  const body = sharing(geometry)
  const cuts = new InstancedBufferAttribute(new Float32Array(room * 2), 2).setUsage(DynamicDrawUsage)
  body.setAttribute("cut", cuts)
  const mesh = new InstancedMesh(body, surface, room)
  mesh.customDepthMaterial = shade
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.setColorAt(0, white)
  const places = mesh.instanceMatrix.array as Float32Array
  const colours = mesh.instanceColor!
  const slabs = cuts.array as Float32Array
  const ends = (): Ends => ({ places: new Float32Array(room * 16), cuts: new Float32Array(room * 2), count: 0 })
  let held: { readonly open: Ends; readonly close: Ends } | null = null
  let count = 0
  const show = (shown: number) => {
    mesh.count = shown
    mesh.visible = shown > 0
    mesh.boundingSphere = null
    for (const each of [mesh.instanceMatrix, cuts]) {
      each.clearUpdateRanges()
      each.addUpdateRange(0, shown * each.itemSize)
      each.needsUpdate = true
    }
  }
  return {
    mesh,
    room,
    shows: (index) => slabs[index * 2]! < slabs[index * 2 + 1]!,
    begin() {
      count = 0
    },
    put(place, from, to, colour = white) {
      if (count >= room) return
      place.toArray(places, count * 16)
      slabs[count * 2] = from
      slabs[count * 2 + 1] = to
      mesh.setColorAt(count++, colour)
    },
    end({ when }) {
      if ((when === "open" || when === "close") && (held !== null || count > 0)) {
        held ??= { open: ends(), close: ends() }
        const into = held[when]
        into.places.set(places.subarray(0, count * 16))
        into.cuts.set(slabs.subarray(0, count * 2))
        into.count = count
      }
      colours.needsUpdate = true
      show(count)
    },
    between(share) {
      if (held === null) return show(0)
      const { open, close } = held
      const shown = share < 0.5 ? open.count : close.count
      const both = Math.min(open.count, close.count)
      const later = open.count > close.count ? open : close
      const nearer = share < 0.5 ? open : close
      for (const [into, a, b, more, each] of [
        [places, open.places, close.places, later.places, 16],
        [slabs, open.cuts, close.cuts, later.cuts, 2],
      ] as const) {
        const split = both * each
        for (let at = 0; at < split; at++) into[at] = a[at]! + (b[at]! - a[at]!) * share
        into.set(more.subarray(split, shown * each), split)
      }
      for (let at = 0; at < both * 16; at += 16) {
        const apart = (part: number) => open.places[at + part]! - close.places[at + part]!
        if (Math.hypot(apart(12), apart(13), apart(14)) > furthest) places.set(nearer.places.subarray(at, at + 16), at)
      }
      show(shown)
    },
    free() {
      mesh.dispose()
      body.dispose()
    },
  }
}
