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

export const viewWait = { ms: 30_000, step: 250, bytes: 64_000_000 }
let waitingBytes = 0

const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

async function drawnView(lane: string, stored: Uint8Array, side: number) {
  const until = Date.now() + viewWait.ms
  for (;;) {
    const made = await viewSvg(lane, stored, side)
    if (made !== busy || Date.now() >= until || waitingBytes + stored.byteLength > viewWait.bytes) return made
    waitingBytes += stored.byteLength
    await pause(viewWait.step)
    waitingBytes -= stored.byteLength
  }
}

async function made(name: string, stored: Uint8Array, viewing: Viewing): Promise<Uint8Array | undefined | typeof busy> {
  const durable = await viewing.store.read(name)
  if (durable !== undefined) return keep(name, durable)
  const side = viewSides[viewing.size]
  const first = await drawnView(viewing.lane, stored, side)
  const drawn = first === undefined && side > fallbackSide ? await drawnView(viewing.lane, stored, fallbackSide) : first
  if (drawn === busy) return busy
  if (drawn === undefined || "refusal" in drawn) return keep(name, null)
  await viewing.store.write(name, drawn.bytes)
  await viewing.charge?.(drawn.bytes.byteLength)
  return keep(name, drawn.bytes)
}

const making = new Map<string, Promise<Uint8Array | undefined | typeof busy>>()

export async function viewOf(stored: Uint8Array, viewing: Viewing): Promise<Uint8Array | undefined | typeof busy> {
  const type = mediaTypeOf(stored)
  if (type === null) return undefined
  if (type !== "image/svg+xml") {
    const size = mediaSize(stored)
    return size === null || size.width * size.height > limits.pixels ? undefined : stored
  }
  if (stored.byteLength > limits.svgBytes) return undefined
  const name = `${viewing.key}.${viewing.size}`
  const known = kept.get(name)
  if (known !== undefined) {
    kept.delete(name)
    kept.set(name, known)
    return known ?? undefined
  }
  const pending = making.get(name)
  if (pending !== undefined) return pending
  const started = made(name, stored, viewing).finally(() => making.delete(name))
  making.set(name, started)
  return started
}
