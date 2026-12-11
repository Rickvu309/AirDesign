import { limits, mediaSize, mediaTypeOf } from "@airdesign/doom"

import type { OriginalStore } from "../platform/original-store.js"
import { busy, viewSvg } from "../platform/svg-draw.js"

export const viewSides = { full: 4096, card: 512 } as const

const fallbackSide = 2048

export type ViewSize = keyof typeof viewSides

export const viewKeys = (key: string): readonly string[] => Object.keys(viewSides).map((size) => `${key}.${size}`)

type Viewing = {
  readonly key: string
  readonly store: OriginalStore
  readonly lane: string
  readonly size: ViewSize
  readonly charge?: (bytes: number) => Promise<void>
}

const kept = new Map<string, Uint8Array | null>()
const keptMost = { bytes: 64_000_000, entries: 10_000 }
let keptBytes = 0

function keep(name: string, view: Uint8Array | null): Uint8Array | undefined {
  kept.set(name, view)
  keptBytes += view?.byteLength ?? 0
  for (const [each, held] of kept) {
    if (keptBytes <= keptMost.bytes && kept.size <= keptMost.entries) break
    kept.delete(each)
    keptBytes -= held?.byteLength ?? 0
  }
  return view ?? undefined
}

export async function viewOf(stored: Uint8Array, viewing: Viewing): Promise<Uint8Array | undefined | typeof busy> {
  const type = mediaTypeOf(stored)
  if (type === null) return undefined
  if (type !== "image/svg+xml") {
    const size = mediaSize(stored)
    return size === null || size.width * size.height > limits.pixels ? undefined : stored
  }
  const name = `${viewing.key}.${viewing.size}`
  const known = kept.get(name)
  if (known !== undefined) {
    kept.delete(name)
    kept.set(name, known)
    return known ?? undefined
  }
  const durable = await viewing.store.read(name)
  if (durable !== undefined) return keep(name, durable)
  const side = viewSides[viewing.size]
  const first = await viewSvg(viewing.lane, stored, side)
  const made = first === undefined && side > fallbackSide ? await viewSvg(viewing.lane, stored, fallbackSide) : first
  if (made === busy) return busy
  if (made === undefined || "refusal" in made) return keep(name, null)
  await viewing.store.write(name, made.bytes)
  await viewing.charge?.(made.bytes.byteLength)
  return keep(name, made.bytes)
}
