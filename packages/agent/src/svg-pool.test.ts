import { fork } from "node:child_process"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import * as doom from "@airdesign/doom"
import { expect, it, vi } from "vitest"

import { untilAnswered } from "./hand-back.js"
import type { SvgJob } from "./svg-convert.js"
import { convertedAway, SvgPool } from "./svg-pool.js"
import { started } from "./testing/memory-decks.js"

const { theme, size } = doom.deckOf(started())
const box = { x: 0, y: 0, w: 900, h: 900 }
const jobOf = (svg: string): SvgJob => ({
  svg,
  viewBox: [0, 0, 1000, 1000],
  box,
  slide: true,
  redraw: false,
  size,
  theme,
  fades: false,
})
const stuckFile = new URL("./testing/stuck-svg-child.ts", import.meta.url)
const stuckPool = (limits = {}) => new SvgPool({ ms: 1_000, startMs: 60_000, waitMs: 60_000, ...limits }, stuckFile)

async function counted<T>(work: Promise<T>): Promise<{ readonly done: T; readonly turns: number }> {
  let turns = 0
  let over = false
  const settled = work.finally(() => {
    over = true
  })
  while (!over) {
    await new Promise((resolve) => setImmediate(resolve))
    turns += 1
  }
  return { done: await settled, turns }
}

const refusalOf = (pool: SvgPool, svg: string) =>
  new Promise<string>((resolve, reject) => {
    const refuse = (_: string, note: string): never => {
      resolve(note)
      throw new Error("refused")
    }
    convertedAway({ refuse }, "ana", jobOf(svg), pool).then(
      () => reject(new Error("drawn")),
      () => {},
    )
  })

it("stops a drawing that never ends, keeps the thread free meanwhile, and draws the next one", async () => {
  const pool = stuckPool()
  await pool.convert("ana", jobOf("warm"))
  const { done, turns } = await counted(pool.convert("ana", jobOf("spin")))
  expect(done).toEqual({ halted: "time", slowest: '<path id="Coast"> (900 ms of drawing)' })
  expect(turns).toBeGreaterThan(100)
  expect(await pool.convert("ana", jobOf("next"))).toMatchObject({ made: { left: ["next"] } })
})

it.runIf(process.platform === "linux")("stops a drawing that eats memory outside the heap", async () => {
  const pool = stuckPool({ ms: 60_000, memoryMb: 300 })
  expect(await pool.convert("ana", jobOf("grow"))).toEqual({ halted: "memory" })
  expect(await pool.convert("ana", jobOf("next"))).toMatchObject({ made: { left: ["next"] } })
})

it("survives a converter that dies, and says what to do", async () => {
  const pool = stuckPool()
  expect(await refusalOf(pool, "die")).toMatch(/could not work this drawing out\. Send the same call again/)
  expect(await refusalOf(pool, "spin")).toMatch(/more than 8 seconds.*Its slowest part so far was <path id="Coast">/)
  expect(await pool.convert("ana", jobOf("next"))).toMatchObject({ made: { left: ["next"] } })
})

it("draws one drawing at a time for an account, two in all, and turns the rest away", async () => {
  const pool = stuckPool({ ms: 60_000, waiting: 2 })
  let answered = false
  const held = untilAnswered(
    () => answered,
    () => pool.convert("flood", jobOf("wait")),
  )
  const waits = [pool.convert("flood", jobOf("flood 2")), pool.convert("flood", jobOf("flood 3"))]
  expect(await pool.convert("late", jobOf("late"))).toEqual({ halted: "busy" })
  answered = true
  expect(await held).toEqual({ halted: "over" })
  expect(await Promise.all(waits)).toMatchObject([{ made: { left: ["flood 2"] } }, { made: { left: ["flood 3"] } }])
})

it("lets another account draw while one holds a converter, and tells a call that waited too long", async () => {
  const pool = stuckPool({ ms: 60_000 })
  let answered = false
  const held = untilAnswered(
    () => answered,
    () => pool.convert("flood", jobOf("wait")),
  )
  expect(await pool.convert("honest", jobOf("honest"))).toMatchObject({ made: { left: ["honest"] } })
  answered = true
  await held
  const brief = stuckPool({ waitMs: 50 })
  const stuck = brief.convert("ana", jobOf("spin"))
  expect(await refusalOf(brief, "next")).toMatch(/working on other drawings.*again in a few seconds/)
  expect(await stuck).toMatchObject({ halted: "time" })
})

it("stops a real drawing that stays under every count but takes too long", async () => {
  const bars = Array.from(
    { length: 400 },
    (_, i) => `<rect x="${String((i % 20) * 40)}" y="${String(Math.floor(i / 20) * 40)}" width="30" height="30"/>`,
  ).join("")
  const cut = Array.from(
    { length: 4_000 },
    (_, i) => `<rect clip-path="url(#c)" x="${String(i % 900)}" width="99" height="999" opacity=".${String(i + 1)}"/>`,
  ).join("")
  const pool = new SvgPool({ ms: 1_000, startMs: 60_000 })
  expect(await pool.convert("ana", jobOf(`<rect width="9" height="9"/>`))).toHaveProperty("made")
  const { done, turns } = await counted(pool.convert("ana", jobOf(`<clipPath id="c">${bars}</clipPath>${cut}`)))
  expect(done).toMatchObject({ halted: "time" })
  expect(turns).toBeGreaterThan(100)
})

const owner = new URL("./testing/svg-pool-owner.ts", import.meta.url)
const hooks = new URL("../../../apps/api/src/source-hooks.ts", import.meta.url).href

function gone(pid: number): boolean {
  try {
    return /^State:\s+Z/m.test(readFileSync(`/proc/${String(pid)}/status`, "utf8"))
  } catch {
    return true
  }
}

it.runIf(process.platform === "linux").each(["SIGKILL", "exit"] as const)(
  "ends a converter at full work when its server goes away by %s",
  async (way) => {
    const server = fork(fileURLToPath(owner), [], { execArgv: ["--import", hooks] })
    const converter = await new Promise<number>((resolve, reject) => {
      server.once("message", (pid) => resolve(Number(pid)))
      server.once("exit", () => reject(new Error("The server ended early.")))
    })
    expect(gone(converter)).toBe(false)
    if (way === "exit") server.send("exit")
    else server.kill(way)
    await vi.waitFor(() => expect(gone(converter)).toBe(true), { timeout: 20_000 })
  },
)
