import { type PhotoSize, photoSizes } from "@airdesign/catalog"
import { mediaTypeOf } from "@airdesign/doom"

import type { OriginalStore } from "../platform/original-store.js"
import { busy, shrinkRaster } from "../platform/svg-draw.js"
import { quietly } from "../signals/truth-tally.js"
import { type Shown, keep, once, recent } from "./picture-view.js"

type Shrinking = {
  readonly key: string
  readonly store: OriginalStore
  readonly lane: string
  readonly size: PhotoSize
  readonly held: () => Promise<boolean>
}

type Whole = () => Promise<Shown>

const storedAs = { small: "card", large: "full" } as const

const unshrunkBytes = 50_000
const copyWait = 1_000
const laterMost = 1_000

const shrinks = (whole: Shown): whole is Uint8Array =>
  whole instanceof Uint8Array &&
  whole.byteLength > unshrunkBytes &&
  mediaTypeOf(whole) !== "image/svg+xml" &&
  mediaTypeOf(whole) !== "image/gif"

async function copied(name: string, whole: Uint8Array, lane: string, { store, size, held }: Shrinking) {
  const done = await shrinkRaster(lane, whole, photoSizes[size])
  if (done === busy) return busy
  if (done === undefined || "whole" in done || done.small.byteLength >= whole.byteLength) return keep(name, null)
  if ((await store.write(name, done.small)) && !(await held())) await store.delete(name)
  return keep(name, done.small)
}

const later = new Map<string, () => Promise<unknown>>()
let working = false

async function workLater(): Promise<void> {
  if (working) return
  working = true
  for (const [name, make] of later) {
    if (recent(name) === undefined) await make().catch(() => undefined)
    later.delete(name)
  }
  working = false
}

function copyLater(name: string, whole: Whole, shrinking: Shrinking): void {
  if (later.size >= laterMost) return
  later.set(name, async () => {
    const bytes = await whole()
    if (shrinks(bytes)) await once(name, () => copied(name, bytes, "later", shrinking))
  })
  quietly(workLater)
}

const pause = (ms: number) => new Promise<undefined>((done) => setTimeout(() => done(undefined), ms))

export async function photoOf(whole: Whole, shrinking: Shrinking, wait = copyWait): Promise<Shown> {
  const name = `${shrinking.key}.${storedAs[shrinking.size]}`
  const known = recent(name)
  if (known === null) return whole()
  const durable = known ?? (await shrinking.store.read(name))
  if (durable !== undefined) return known ?? keep(name, durable)
  const bytes = await whole()
  if (!shrinks(bytes)) return bytes
  const copy = once(name, () => copied(name, bytes, shrinking.lane, shrinking)).catch(() => undefined)
  const first = await Promise.race([copy, pause(wait)])
  if (first === busy) copyLater(name, whole, shrinking)
  return first instanceof Uint8Array ? first : bytes
}
