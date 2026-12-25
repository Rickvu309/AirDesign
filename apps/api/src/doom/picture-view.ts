import { type PhotoSize, photoSizes } from "@airdesign/catalog"
import { limits, mediaSize, mediaTypeOf } from "@airdesign/doom"

import type { OriginalStore } from "../platform/original-store.js"
import { busy, shrinkRaster, spent, viewSvg } from "../platform/svg-draw.js"

export const viewSides = { full: 4096, card: 512 } as const

const fallbackSide = 2048

export const drawingRoom = (stores: number): number => Math.min(1_000_000, Math.floor(stores / 100))

export type ViewSize = keyof typeof viewSides

export const viewKeys = (key: string): readonly string[] => Object.keys(viewSides).map((size) => `${key}.${size}`)

export const photoKeys = (key: string): readonly string[] => Object.keys(photoSizes).map((size) => `${key}.${size}`)

type Keeping = {
  readonly key: string
  readonly store: OriginalStore
  readonly lane: string
  readonly charge?: (bytes: number) => Promise<boolean>
}

type Viewing = Keeping & { readonly size: ViewSize; readonly fresh?: boolean }

type Shrinking = Keeping & { readonly size: PhotoSize }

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
const waitingBytes = { drawing: 0, photo: 0 }

const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

async function inTurn<Made>(kind: keyof typeof waitingBytes, bytes: number, ask: () => Promise<Made>) {
  for (let tried = 1; ; tried += 1) {
    const made = await ask()
    const waits = made === busy || made === spent
    if (!waits || tried >= viewWait.tries || waitingBytes[kind] + bytes > viewWait.bytes) return made
    waitingBytes[kind] += bytes
    await pause(viewWait.step)
    waitingBytes[kind] -= bytes
  }
}

const drawnView = (lane: string, stored: Uint8Array, side: number, fresh: boolean) =>
  inTurn("drawing", stored.byteLength, () => viewSvg(lane, stored, side, fresh))

async function drawn(lane: string, stored: Uint8Array, size: ViewSize, fresh: boolean) {
  const side = viewSides[size]
  const first = await drawnView(lane, stored, side, fresh)
  const made = first === undefined && side > fallbackSide ? await drawnView(lane, stored, fallbackSide, fresh) : first
  if (made === busy || made === spent) return made
  return made === undefined || "refusal" in made ? undefined : made.bytes
}

async function saved(name: string, bytes: Uint8Array, { store, charge = async () => true }: Keeping) {
  if (!(await charge(bytes.byteLength))) return false
  if (!(await store.write(name, bytes))) await charge(-bytes.byteLength)
  else if (!(await charge(0))) await store.delete(name)
  return true
}

async function made(
  name: string,
  original: Uint8Array,
  viewing: Viewing,
): Promise<Uint8Array | undefined | typeof busy> {
  const durable = await viewing.store.read(name)
  if (durable !== undefined) return keep(name, durable)
  const bytes = await drawn(viewing.lane, original, viewing.size, viewing.fresh === true)
  if (bytes === busy || bytes === spent) return busy
  if (bytes === undefined) return keep(name, null)
  return (await saved(name, bytes, viewing)) ? keep(name, bytes) : undefined
}

const making = new Map<string, Promise<Uint8Array | undefined | typeof busy>>()

function once<Made extends Uint8Array | undefined | typeof busy>(name: string, make: () => Promise<Made>) {
  const started = making.get(name) ?? make().finally(() => making.delete(name))
  making.set(name, started)
  return started as Promise<Made>
}

function recent(name: string): Uint8Array | null | undefined {
  const known = kept.get(name)
  if (known === undefined) return undefined
  kept.delete(name)
  kept.set(name, known)
  return known
}

const unshrunkBytes = 50_000

type Whole = () => Promise<Uint8Array | undefined | typeof busy>

async function photo(name: string, whole: Whole, { size, ...keeping }: Shrinking) {
  const durable = await keeping.store.read(name)
  if (durable !== undefined) return keep(name, durable)
  const bytes = await whole()
  if (bytes === undefined || bytes === busy || bytes.byteLength <= unshrunkBytes) return bytes
  const type = mediaTypeOf(bytes)
  if (type === "image/svg+xml" || type === "image/gif") return bytes
  const done = await inTurn("photo", bytes.byteLength, () => shrinkRaster(keeping.lane, bytes, photoSizes[size]))
  if (done === busy) return bytes
  if (done === undefined || "whole" in done || done.small.byteLength >= bytes.byteLength) {
    keep(name, null)
    return bytes
  }
  await saved(name, done.small, keeping)
  return keep(name, done.small)
}

export async function photoOf(whole: Whole, shrinking: Shrinking): ReturnType<Whole> {
  const name = `${shrinking.key}.${shrinking.size}`
  const known = recent(name)
  if (known === null) return whole()
  return known ?? once(name, () => photo(name, whole, shrinking))
}

export async function viewOf(stored: Uint8Array, viewing: Viewing): Promise<Uint8Array | undefined | typeof busy> {
  const type = mediaTypeOf(stored)
  if (type === null) return undefined
  if (type !== "image/svg+xml") {
    const size = mediaSize(stored)
    return size === null || size.width * size.height > limits.pixels ? undefined : stored
  }
  if (stored.byteLength > limits.svgBytes) return undefined
  const name = `${viewing.key}.${viewing.size}`
  const known = recent(name)
  return known === undefined ? once(name, () => made(name, stored, viewing)) : (known ?? undefined)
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
