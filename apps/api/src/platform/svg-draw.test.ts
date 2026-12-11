import { expect, it } from "vitest"

import { FairQueue } from "./fair-queue.js"
import { PictureWorker, busy, pictureLimits } from "./svg-draw.js"

const ask = { bytes: new Uint8Array(1), density: 72, width: 1, height: 1, fit: "fill" } as const

it("serves the lanes in turn, holds each to its share and gives a new lane a place when the queue is full", () => {
  const queue = new FairQueue<string>({ perLane: 2, anonymous: 1, total: 4, ceiling: 6 })
  expect(["a1", "a2", "a3"].map((job) => queue.add("a", job))).toEqual([true, true, false])
  expect(queue.add("", "n1")).toBe(true)
  expect(queue.add("", "n2")).toBe(false)
  expect(queue.add("b", "b1")).toBe(true)
  expect(queue.add("c", "c1")).toBe(true)
  expect(queue.add("c", "c2")).toBe(false)
  expect(Array.from({ length: 6 }, () => queue.next())).toEqual(["a1", "n1", "b1", "c1", "a2", undefined])
})

it("stops admitting new lanes at its ceiling, however many accounts each ask for one job", () => {
  const queue = new FairQueue<string>({ perLane: 2, anonymous: 1, total: 4, ceiling: 6 })
  const admitted = Array.from({ length: 50 }, (_, at) => queue.add(`account${String(at)}`, `job${String(at)}`))
  expect(admitted.filter(Boolean)).toHaveLength(6)
  expect(queue.waiting).toBe(6)
})

it("draws one account's pictures in turn with another's, and answers past its share that it is busy", async () => {
  const worker = new PictureWorker(pictureLimits, new URL("./testing/slow-picture-child.ts", import.meta.url))
  const done: string[] = []
  const asked = (lane: string, name: string) =>
    worker.draw(lane, ask).then((answer) => {
      done.push(answer === busy ? `${name} busy` : name)
    })
  const flood = Array.from({ length: 8 }, (_, at) => asked("flood@example.com", `flood ${String(at + 1)}`))
  const honest = asked("honest@example.com", "honest")
  await Promise.all([...flood, honest])
  expect(done.slice(0, 3)).toEqual(["flood 6 busy", "flood 7 busy", "flood 8 busy"])
  expect(done.indexOf("honest")).toBeLessThan(done.indexOf("flood 3"))
}, 30_000)
