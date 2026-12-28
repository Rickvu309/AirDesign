import { type PhotoSize, photoSizes, readPhotoSize } from "@airdesign/catalog"
import { mediaTypeOf } from "@airdesign/doom"

import type { OriginalStore } from "../platform/original-store.js"
import { busy, shrinkRaster } from "../platform/svg-draw.js"
import { quietly } from "../signals/truth-tally.js"
import { type Shown, keep, once, recent } from "./picture-view.js"

type Shrinking = {
  readonly key: string
  readonly bytes: number
  readonly store: OriginalStore
  readonly lane: string
  readonly size: PhotoSize
  readonly held: () => Promise<boolean>
}

export type Original = {
  readonly read: () => Promise<Uint8Array | undefined>
  readonly show: (stored: Uint8Array) => Promise<Shown>
}

const storedAs = { small: "card", large: "full" } as const

const unshrunkBytes = 50_000
const copyWait = 1_000
const laterMost = 1_000
const laterPause = 1_000

const copyType = "image/webp"

const shrinks = (stored: Uint8Array): boolean => {
  const type = mediaTypeOf(stored)
  return type !== "image/svg+xml" && type !== "image/gif"
}

async function wholeOf({ read, show }: Original): Promise<Shown> {
  const stored = await read()
  return stored === undefined ? undefined : show(stored)
}

const storedName = ({ key, size }: Shrinking) => `${key}.${storedAs[size]}`

const failedOnce = new Set<string>()

function failed(name: string): typeof busy | undefined {
  if (failedOnce.delete(name) || failedOnce.size >= laterMost) return void keep(name, null)
  failedOnce.add(name)
  return busy
}

async function copied(name: string, whole: Uint8Array, lane: string, shrinking: Shrinking) {
  const { store, size, held } = shrinking
  const done = await shrinkRaster(lane, whole, photoSizes[size])
  if (done === busy) return busy
  if (done === undefined) return failed(name)
  failedOnce.delete(name)
  if ("whole" in done || done.small.byteLength >= whole.byteLength) return keep(name, null)
  const stored = storedName(shrinking)
  if ((await store.write(stored, done.small)) && !(await held())) await store.delete(stored)
  return keep(name, done.small)
}

const pause = (ms: number) => new Promise<undefined>((done) => setTimeout(() => done(undefined), ms).unref())

const later = new Map<string, () => Promise<unknown>>()
let working = false

async function workLater(): Promise<void> {
  if (working) return
  working = true
  for (const [name, make] of later) {
    if (failedOnce.has(name)) await pause(laterPause)
    const done = recent(name) === undefined ? await make().catch(() => undefined) : undefined
    later.delete(name)
    if (done !== busy) continue
    later.set(name, make)
    await pause(laterPause)
  }
  working = false
}

function copyLater(name: string, original: Original, shrinking: Shrinking): void {
  if (later.size >= laterMost) return
  later.set(name, async () => {
    const bytes = await original.read()
    if (bytes !== undefined) return once(name, () => copied(name, bytes, "later", shrinking))
    failedOnce.delete(name)
    return undefined
  })
  quietly(workLater)
}

export async function photoOf(original: Original, shrinking: Shrinking, wait = copyWait): Promise<Shown> {
  const name = `${shrinking.key}.${shrinking.size}`
  const known = shrinking.bytes > unshrunkBytes ? recent(name) : null
  if (known === null) return wholeOf(original)
  if (known !== undefined) return known
  const durable = await shrinking.store.read(storedName(shrinking)).catch(() => undefined)
  if (durable !== undefined && mediaTypeOf(durable) === copyType) return keep(name, durable)
  const stored = await original.read()
  if (stored === undefined) return undefined
  if (!shrinks(stored)) {
    keep(name, null)
    return original.show(stored)
  }
  if ((await original.show(stored)) !== stored) return undefined
  if (failedOnce.has(name) && later.has(name)) return stored
  const copy = once(name, () => copied(name, stored, shrinking.lane, shrinking)).catch(() => undefined)
  quietly(async () => (await copy) === busy && copyLater(name, original, shrinking))
  const first = await Promise.race([copy, pause(wait)])
  return first instanceof Uint8Array ? first : stored
}

export function shownOf(
  original: Original,
  asked: string | undefined,
  shrinking: Omit<Shrinking, "size">,
): Promise<Shown> {
  const size = readPhotoSize(asked)
  return size === undefined ? wholeOf(original) : photoOf(original, { ...shrinking, size })
}
