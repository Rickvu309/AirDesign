import { testTheme } from "@airdesign/doom/testing"
import { block, keptDrawing } from "@airdesign/taste"
import { expect, it } from "vitest"

import { printsAway, studioPool } from "./studio-prints.js"

const deck = { theme: testTheme, size: { w: 1920, h: 1080, product: "deck" as const }, room: { w: 1200, h: 800 } }

const cup = (azimuth: number) => ({
  parts: [
    { name: "Cup", material: "Enamel", shape: { kind: "sphere", radius: 20, segments: 48 } },
    { name: "Saucer", material: "Brass", shape: { kind: "sphere", radius: 10, segments: 32 }, at: [40, 0, 0] },
  ],
  pins: [{ on: "Cup", label: "Glazed cup" }],
  camera: { azimuth, elevation: 25 },
  studio: {
    materials: [
      { name: "Enamel", finish: "enamel" },
      { name: "Brass", finish: "brass" },
    ],
    exposure: 1.05,
  },
})

const drawn = (azimuth: number) => block("figure", cup(azimuth), deck)

it(
  "draws a figure from a print painted in a worker exactly as the thread paints it",
  { timeout: 120_000 },
  async () => {
    const painted = drawn(11)
    await Promise.all(Array.from({ length: studioPool.size }, (_, at) => printsAway(() => drawn(12 + at), "one")))
    const away = await printsAway(() => drawn(11), "one")
    keptDrawing({ block: "figure", props: {} }, { kind: "print", key: "full", asset: "x".repeat(40_000_000) })
    const again = await printsAway(() => drawn(11), "one")
    expect(JSON.stringify(away)).toBe(JSON.stringify(painted))
    expect(JSON.stringify(again)).toBe(JSON.stringify(painted))
  },
)

it("keeps the thread free while a print is painted away", { timeout: 120_000 }, async () => {
  const before = process.threadCpuUsage()
  await printsAway(() => drawn(21), "one")
  const { user, system } = process.threadCpuUsage(before)
  const own = process.threadCpuUsage()
  drawn(22)
  const thread = process.threadCpuUsage(own)
  expect((user + system) / 1000).toBeLessThan((thread.user + thread.system) / 1000)
})

it("paints one account's print beside another's long queue instead of behind it", { timeout: 300_000 }, async () => {
  expect(studioPool.size).toBeGreaterThan(1)
  const done: string[] = []
  const many = Array.from({ length: studioPool.size * 2 }, (_, at) => 31 + at)
  const queued = printsAway(() => {
    for (const azimuth of many)
      try {
        drawn(azimuth)
      } catch {
        continue
      }
    return many.map(drawn)
  }, "busy").then(() => done.push("busy"))
  const lone = printsAway(() => drawn(61), "lone").then(() => done.push("lone"))
  await Promise.all([queued, lone])
  expect(done).toEqual(["lone", "busy"])
})
