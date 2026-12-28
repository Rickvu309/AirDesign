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
  const worker = new PictureWorker({
    limits: pictureLimits,
    file: new URL("./testing/slow-picture-child.ts", import.meta.url),
  })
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

it("starts a picture's time once the child has loaded, so a slow start refuses no picture and charges nobody", async () => {
  const charged: number[] = []
  const worker = new PictureWorker({
    limits: { ...pictureLimits, drawMs: 2_000 },
    file: new URL("./testing/late-picture-child.ts", import.meta.url),
    now: () => performance.now(),
    budget: {
      admit: async () => ({ ms: 0, pooled: false }),
      spend: (_lane, ms) => void charged.push(ms),
    },
  })
  expect(await worker.draw("one@example.com", ask)).toMatchObject({ width: 1, height: 1 })
  expect(charged).toHaveLength(1)
  expect(charged[0]).toBeLessThan(2_000)
}, 30_000)

it("gives up on a child that never loads, so the next picture gets its turn and nobody is charged", async () => {
  const charged: number[] = []
  const worker = new PictureWorker({
    limits: { ...pictureLimits, startMs: 500 },
    file: new URL("../picture/testing/silent-child.ts", import.meta.url),
    now: () => performance.now(),
    budget: { admit: async () => ({ ms: 0, pooled: false }), spend: (_lane, ms) => void charged.push(ms) },
  })
  expect(await Promise.all([worker.draw("one@example.com", ask), worker.draw("two@example.com", ask)])).toEqual([
    undefined,
    undefined,
  ])
  expect(charged).toEqual([0, 0])
}, 30_000)

it("draws an SVG's words in the faces AirDesign ships, whatever fonts the server has", async () => {
  const worker = new PictureWorker()
  const inkWidth = async (family: string) => {
    const words = new TextEncoder().encode(
      `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="100"><text x="0" y="70" font-family="${family}" font-size="60">Quarterly revenue</text></svg>`,
    )
    const drawn = await worker.draw("reader@example.com", {
      bytes: words,
      density: 72,
      width: 800,
      height: 100,
      fit: "fill",
    })
    if (drawn === undefined || typeof drawn === "string") throw new Error("not drawn")
    let widest = 0
    for (let at = 3; at < drawn.rgba.length; at += 4)
      if (drawn.rgba[at]! > 0) widest = Math.max(widest, ((at - 3) / 4) % drawn.width)
    return widest
  }
  const narrow = await inkWidth("Liberation Sans Narrow")
  const geist = await inkWidth("Geist")
  expect(narrow).toBeGreaterThan(100)
  expect(narrow / geist).toBeLessThan(0.9)
}, 30_000)
