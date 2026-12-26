import { limits, mediaSize, mediaTypeOf, type PixelSize } from "@airdesign/doom"

import type { OriginalStore } from "../platform/original-store.js"
import { busy, plainDrawing, spent, viewSvg } from "../platform/svg-draw.js"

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

export type Shown = Uint8Array | undefined | typeof busy

const kept = new Map<string, Uint8Array | null>()
const keptMost = { bytes: 64_000_000, entries: 10_000 }
let keptBytes = 0

export function keep(name: string, view: Uint8Array | null): Uint8Array | undefined {
  keptBytes += (view?.byteLength ?? 0) - (kept.get(name)?.byteLength ?? 0)
  kept.delete(name)
  kept.set(name, view)
  for (const [each, held] of kept) {
    if (keptBytes <= keptMost.bytes && kept.size <= keptMost.entries) break
    kept.delete(each)
    keptBytes -= held?.byteLength ?? 0
  }
  return view ?? undefined
}

export function recent(name: string): Uint8Array | null | undefined {
  const known = kept.get(name)
  if (known === undefined) return undefined
  kept.delete(name)
  kept.set(name, known)
  return known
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

async function made(name: string, stored: Uint8Array, viewing: Viewing): Promise<Shown> {
  const durable = await viewing.store.read(name)
  if (durable !== undefined) return keep(name, durable)
  const bytes = await drawn(viewing.lane, stored, viewing.size, viewing.fresh === true)
  if (bytes === busy || bytes === spent) return busy
  if (bytes === undefined) return keep(name, null)
  const charge = viewing.charge ?? (async () => true)
  if (!(await charge(bytes.byteLength))) return undefined
  if (!(await viewing.store.write(name, bytes))) await charge(-bytes.byteLength)
  else if (!(await charge(0))) await viewing.store.delete(name)
  return keep(name, bytes)
}

const making = new Map<string, Promise<unknown>>()

export function once<Made extends Shown>(name: string, make: () => Promise<Made>): Promise<Made> {
  const started = (making.get(name) as Promise<Made> | undefined) ?? make().finally(() => making.delete(name))
  making.set(name, started)
  return started
}

export async function viewOf(stored: Uint8Array, viewing: Viewing): Promise<Shown> {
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

const plainMost = 200_000

export async function plainOf(
  stored: Uint8Array,
  { key, lane }: Pick<Viewing, "key" | "lane">,
  room: PixelSize | undefined,
): Promise<Uint8Array | undefined> {
  if (room === undefined || stored.byteLength > plainMost || mediaTypeOf(stored) !== "image/svg+xml") return undefined
  const name = `${key}.plain.${String(room.width)}x${String(room.height)}`
  const known = recent(name)
  if (known !== undefined) return known ?? undefined
  return once(name, async () => {
    const made = await plainDrawing(lane, stored, room)
    if (made === undefined || made === busy) return undefined
    return keep(name, "refusal" in made ? null : made.bytes)
  })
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
