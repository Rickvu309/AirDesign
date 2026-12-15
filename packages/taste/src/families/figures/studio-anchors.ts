import { figureCaps } from "./facts.js"
import { counts } from "../../tree/index.js"

const span = figureCaps.parts + 1
const pick = counts({ settle: 0.35, inner: 0.8, least: 2, lattice: 96, spots: 96 })

export const copyLimit = counts({ copies: 512 }).copies
const surfaceStride = copyLimit * span
export const faceId = (part: number, copy: number, surface = 0) => surface * surfaceStride + copy * span + part
export const copyId = (face: number) => face % surfaceStride
export const surfaceAt = (pixel: number) => (pixel < surfaceStride ? partAt(pixel) : Math.floor(pixel / surfaceStride))
export const partAt = (pixel: number) => (pixel % span) - 1

type Mask = { ids: Uint32Array; width: number; height: number }

type Seen = {
  pixel: number
  count: number
  x: number
  y: number
  left: number
  right: number
  top: number
  bottom: number
  deepest: number
}

function clearance({ ids, width, height }: Mask, wanted: ReadonlySet<number>) {
  const depth = new Uint16Array(ids.length)
  const seen = new Map<number, Seen>()
  let last = 0,
    entry: Seen | undefined
  const step = (n: number, id: number) => (n < 0 || ids[n] !== id ? 0 : depth[n]!)
  for (let y = 0, i = 0; y < height; y++)
    for (let x = 0; x < width; x++, i++) {
      const id = ids[i]!
      if (!id || !wanted.has(partAt(id))) continue
      const edge = x === 0 || y === 0 || x === width - 1
      depth[i] = edge
        ? 1
        : 1 + Math.min(step(i - 1, id), step(i - width, id), step(i - width - 1, id), step(i - width + 1, id))
      if (id !== last) {
        last = id
        entry = seen.get(id)
        if (!entry) {
          entry = { pixel: id, count: 0, x: 0, y: 0, left: x, right: x, top: y, bottom: y, deepest: 0 }
          seen.set(id, entry)
        }
      }
      entry!.count++
      entry!.x += x
      entry!.y += y
      entry!.left = Math.min(entry!.left, x)
      entry!.right = Math.max(entry!.right, x)
      entry!.bottom = y
    }
  const after = (n: number, id: number) => (n >= ids.length || ids[n] !== id ? 0 : depth[n]!)
  last = 0
  for (let y = height - 1, i = ids.length - 1; y >= 0; y--)
    for (let x = width - 1; x >= 0; x--, i--) {
      if (!depth[i]) continue
      const id = ids[i]!
      if (y === height - 1 || x === 0 || x === width - 1) depth[i] = 1
      else
        depth[i] = Math.min(
          depth[i]!,
          1 + Math.min(after(i + 1, id), after(i + width, id), after(i + width + 1, id), after(i + width - 1, id)),
        )
      if (id !== last) {
        last = id
        entry = seen.get(id)
      }
      entry!.deepest = Math.max(entry!.deepest, depth[i]!)
    }
  return { depth, seen: [...seen.values()] }
}

function centre(
  { ids, width }: Mask,
  depth: Uint16Array,
  { pixel, count, x, y, left, right, top, bottom, deepest }: Seen,
) {
  const cx = x / count,
    cy = y / count,
    floor = Math.max(1, Math.ceil(deepest * pick.inner))
  let best = Infinity,
    chosen = -1
  for (let row = top; row <= bottom; row++)
    for (let col = left, i = row * width + left; col <= right; col++, i++) {
      if (ids[i] !== pixel || depth[i]! < floor) continue
      const far = (col - cx) ** 2 + (row - cy) ** 2
      if (far < best) {
        best = far
        chosen = i
      }
    }
  return chosen
}

function picked(mask: Mask, parts: readonly number[]) {
  const wanted = new Set(parts)
  const { depth, seen } = clearance(mask, wanted)
  const found = new Map(
    [...wanted].flatMap((part) => {
      const copies = seen.filter((s) => partAt(s.pixel) === part).sort((a, b) => a.pixel - b.pixel)
      const deepest = Math.max(0, ...copies.map((s) => s.deepest))
      if (deepest < pick.least) return []
      const settled = copies.find((s) => s.deepest >= Math.max(pick.least, deepest * pick.settle))!
      return [[part, centre(mask, depth, settled)] as const]
    }),
  )
  return { found, depth, seen }
}

export function anchors(mask: Mask, parts: readonly number[]) {
  return parts.length ? picked(mask, parts).found : new Map<number, number>()
}

export function spotted(mask: Mask, parts: readonly number[]) {
  if (!parts.length) return { found: new Map<number, number>(), spots: new Map<number, readonly number[]>() }
  const { found, depth, seen } = picked(mask, parts)
  const { ids, width, height } = mask
  const step = Math.max(1, Math.round(Math.max(width, height) / pick.lattice))
  const floor = new Map(seen.map((s) => [s.pixel, Math.max(pick.least, Math.ceil(s.deepest * pick.settle))]))
  const near = new Map<number, number[]>([...found.keys()].map((part) => [part, []]))
  for (let y = 0; y < height; y += step)
    for (let x = 0, i = y * width; x < width; x += step, i += step) {
      const id = ids[i]!
      if (!id || depth[i]! < (floor.get(id) ?? Infinity)) continue
      near.get(partAt(id))?.push(i)
    }
  const spots = new Map(
    [...near].map(([part, all]) => {
      const home = found.get(part)!
      const [hx, hy] = [home % width, Math.floor(home / width)]
      const far = (i: number) => ((i % width) - hx) ** 2 + (Math.floor(i / width) - hy) ** 2
      return [part, all.toSorted((a, b) => far(a) - far(b)).slice(0, pick.spots)] as const
    }),
  )
  return { found, spots }
}
