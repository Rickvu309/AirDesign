import { limits, mediaSize, mediaTypeOf } from "@airdesign/doom"

import type { OriginalStore } from "../platform/original-store.js"
import { busy, spent, viewSvg } from "../platform/svg-draw.js"

export const viewSides = { full: 4096, card: 512 } as const

const fallbackSide = 2048

export const drawingRoom = (stores: number): number => Math.min(1_000_000, Math.floor(stores / 100))

export type ViewSize = keyof typeof viewSides

export const viewKeys = (key: string): readonly string[] => Object.keys(viewSides).map((size) => `${key}.${size}`)

type Viewing = {
  readonly key: string
  readonly store: OriginalStore
  readonly lane: string
  readonly size: ViewSize
  readonly fresh?: boolean
  readonly charge?: (bytes: number) => Promise<boolean>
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

const viewWait = { tries: 120, step: 250, bytes: 64_000_000 }
let waitingBytes = 0

const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

async function drawnView(lane: string, stored: Uint8Array, side: number, fresh: boolean) {
  for (let tried = 1; ; tried += 1) {
    const made = await viewSvg(lane, stored, side, fresh)
    const waits = made === busy || made === spent
    if (!waits || tried >= viewWait.tries || waitingBytes + stored.byteLength > viewWait.bytes) return made
    waitingBytes += stored.byteLength
    await pause(viewWait.step)
    waitingBytes -= stored.byteLength
  }
}

async function drawn(lane: string, stored: Uint8Array, size: ViewSize, fresh: boolean) {
  const side = viewSides[size]
  const first = await drawnView(lane, stored, side, fresh)
  const made = first === undefined && side > fallbackSide ? await drawnView(lane, stored, fallbackSide, fresh) : first
  if (made === busy || made === spent) return made
  return made === undefined || "refusal" in made ? undefined : made.bytes
}

async function made(name: string, stored: Uint8Array, viewing: Viewing): Promise<Uint8Array | undefined | typeof busy> {
  const durable = await viewing.store.read(name)
  if (durable !== undefined) return keep(name, durable)
  const bytes = await drawn(viewing.lane, stored, viewing.size, viewing.fresh === true)
  if (bytes === busy || bytes === spent) return busy
  if (bytes === undefined) return keep(name, null)
  const charge = viewing.charge ?? (async () => true)
  if (!(await charge(bytes.byteLength))) return keep(name, null)
  if (!(await viewing.store.write(name, bytes))) await charge(-bytes.byteLength)
  else if (!(await charge(0))) await viewing.store.delete(name)
  return keep(name, bytes)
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

type Drawings = ReadonlyMap<ViewSize, Uint8Array>

export async function drawingsOf(
  lane: string,
  stored: Uint8Array,
): Promise<Drawings | "type" | typeof busy | typeof spent> {
  if (mediaTypeOf(stored) !== "image/svg+xml") return new Map()
  const views = new Map<ViewSize, Uint8Array>()
  for (const size of Object.keys(viewSides) as ViewSize[]) {
    const bytes = await drawn(lane, stored, size, true)
    if (bytes === busy || bytes === spent) return bytes
    if (bytes === undefined) return "type"
    views.set(size, bytes)
  }
  return views
}

export const drawingBytes = (views: Drawings): number =>
  [...views.values()].reduce((sum, bytes) => sum + bytes.byteLength, 0)

export async function keepDrawings(store: OriginalStore, key: string, views: Drawings): Promise<void> {
  await Promise.all([...views].map(([size, bytes]) => store.write(`${key}.${size}`, bytes)))
}
