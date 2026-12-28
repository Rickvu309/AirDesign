import type { NodeId } from "@airdesign/doom"
import { newestFirst } from "./newest-first"

const viewsAtOnce = 4
const stalledAfter = 120_000
const failuresMost = 3

type Asked = {
  readonly stop: AbortController
  done: Promise<void>
  begun: boolean
  needed: number
}

export type DrawingLead = {
  readonly slides: readonly NodeId[]
  readonly on: (slide: NodeId) => readonly string[]
  readonly soon: number
  readonly bytesMost: number
}

export function drawingViews(
  read: (asset: string, stop: AbortSignal) => Promise<Uint8Array | undefined>,
  landed: (asset: string, bytes: Uint8Array) => void,
  lost: (asset: string) => void,
  near: (asset: string) => void,
) {
  const found = new Set<string>()
  const failed = new Set<string>()
  const held = new Set<string>()
  const asked = new Map<string, Asked>()
  const inTurn = newestFirst(viewsAtOnce)
  let heldBytes = 0
  let lead: DrawingLead | undefined
  let quiet = false
  const load = async (asset: string, asking: Asked) => {
    const { signal } = asking.stop
    const bytes = await inTurn(async () => {
      if (signal.aborted) return undefined
      asking.begun = true
      return read(asset, signal)
    })
    if (signal.aborted) return
    asked.delete(asset)
    if (bytes === undefined) {
      failed.add(asset)
      lost(asset)
      return
    }
    failed.delete(asset)
    held.add(asset)
    heldBytes += bytes.length
    landed(asset, bytes)
  }
  const ask = (asset: string): Asked | undefined => {
    if (held.has(asset)) return undefined
    const known = asked.get(asset)
    if (known !== undefined) return known
    const asking: Asked = { stop: new AbortController(), done: Promise.resolve(), begun: false, needed: 0 }
    asked.set(asset, asking)
    asking.done = load(asset, asking)
    return asking
  }
  const idle = async () => {
    while (asked.size > 0) await Promise.all([...asked.values()].map((each) => each.done))
  }
  const drop = (asset: string, asking: Asked) => {
    asked.delete(asset)
    asking.stop.abort()
  }
  const follow = async (now: DrawingLead) => {
    const missed = new Set<string>()
    for (const [at, slide] of now.slides.entries()) {
      if (at >= now.soon && held.size === found.size) return
      for (const asset of now.on(slide)) {
        if (!held.has(asset) && found.has(asset) && !missed.has(asset)) {
          await idle()
          if (lead !== now || (at >= now.soon && !quiet) || (at > 1 && heldBytes >= now.bytesMost)) return
          await ask(asset)?.done
          if (failed.has(asset) && missed.add(asset).size === failuresMost) return
        }
        if (lead !== now) return
        if (at < now.soon) near(asset)
      }
    }
  }
  return {
    any: () => found.size > 0,
    has: (asset: string) => found.has(asset),
    found(asset: string) {
      found.add(asset)
      failed.delete(asset)
    },
    want(asset: string, needed = false) {
      if (!found.has(asset) || failed.has(asset)) return
      const asking = ask(asset)
      if (needed && asking !== undefined) asking.needed = Infinity
    },
    idle,
    lead(now: DrawingLead) {
      lead = now
      const here = new Set(now.slides.slice(0, 1).flatMap(now.on))
      if ([...here].some((asset) => found.has(asset) && !held.has(asset)))
        for (const [asset, asking] of asked) if (asking.needed === 0 && !here.has(asset)) drop(asset, asking)
      void follow(now)
    },
    rest() {
      quiet = true
      if (lead !== undefined) void follow(lead)
    },
    close() {
      lead = undefined
      for (const [asset, asking] of asked) drop(asset, asking)
    },
    all: (assets: readonly string[], stop?: AbortSignal) =>
      new Promise<boolean>((done) => {
        let late = setTimeout(done, stalledAfter, false)
        const asking = new Map(assets.map((asset) => [asset, ask(asset)] as const))
        let left = asking.size
        const settled = () => {
          clearTimeout(late)
          left -= 1
          if (left === 0) done(assets.every((asset) => held.has(asset)))
          else late = setTimeout(done, stalledAfter, false)
        }
        for (const each of asking.values()) {
          if (each !== undefined) each.needed += 1
          void (each?.done ?? Promise.resolve()).then(settled)
        }
        stop?.addEventListener("abort", () => {
          clearTimeout(late)
          done(false)
          for (const [asset, each] of asking) {
            if (each === undefined) continue
            each.needed -= 1
            if (each.needed === 0 && !each.begun && asked.get(asset) === each) drop(asset, each)
          }
        })
      }),
  }
}
