import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { agentOn, deck } from "./testing/heavy-slides.js"

const rows = (count: number) => Array.from({ length: count }, (_, at) => [`Region ${String(at + 1)}`, (at % 97) + 1])

async function oneSlide() {
  const agent = await agentOn(() => deck([]))
  const slide = JSON.stringify(doom.slidesOf(agent.fold)[0]!.id)
  const bar = (count: number) =>
    `insert({ kind: "block", block: "bar", parent: ${slide}, focus: "", rows: ${JSON.stringify(rows(count))} })`
  return { ...agent, bar }
}

describe("an agent's block is built on the server inside one budget", () => {
  it("draws an honest bar chart", { timeout: 120_000 }, async () => {
    const { run, bar } = await oneSlide()
    expect((await run(bar(8))).ok).toBe(true)
  })

  it(
    "refuses a block whose build passes the budget, naming its list and how many items fit",
    { timeout: 120_000 },
    async () => {
      const { run, bar } = await oneSlide()
      await expect(run(bar(500))).rejects.toThrow(
        "field rows. bar: rows has 500 items, more than one bar can draw here; 26 fit. Split rows across blocks of 26 or fewer.",
      )
      expect((await run(bar(26))).ok).toBe(true)
    },
  )

  it("refuses new props for a drawn block when their build passes the budget", { timeout: 120_000 }, async () => {
    const { run, bar } = await oneSlide()
    const { result } = await run(bar(8))
    const target = JSON.stringify(result)
    await expect(run(`update({ target: ${target}, props: { rows: ${JSON.stringify(rows(500))} } })`)).rejects.toThrow(
      "bar: rows has 500 items, more than one bar can draw here; 26 fit.",
    )
  })

  it(
    "answers a long link label in a component view inside the main thread's two seconds",
    { timeout: 120_000 },
    async () => {
      const { run, fold } = await agentOn(() => deck([]))
      const slide = JSON.stringify(doom.slidesOf(fold)[0]!.id)
      const says = Array.from({ length: 200 }, () => "Quarterly").join(" ")
      const links = [
        { from: "Web shop", to: "Order intake", says, over: "HTTPS" },
        { from: "Order intake", to: "Stock check", says: "Checks stock", over: "Method call" },
        { from: "Stock check", to: "Price rules", says: "Prices orders", over: "Method call" },
        { from: "Price rules", to: "Order store", says: "Saves orders", over: "Method call" },
        { from: "Order store", to: "Order database", says: "Saves orders", over: "SQL" },
      ]
      const before = process.threadCpuUsage()
      await expect(
        run(`insert({ kind: "block", block: "component-view", parent: ${slide}, links: ${JSON.stringify(links)} })`),
      ).rejects.toThrow(
        /field links\. component-view: shorten \\?"Quarterly Quarterly Quarterly Quarter\.\.\.\\?" on Web shop to Order intake to \d+ characters or fewer/,
      )
      const { user, system } = process.threadCpuUsage(before)
      expect((user + system) / 1000).toBeLessThan(2_000)
    },
  )

  it(
    "inserts a figure of 200 stacked discs, near its 1,500 layer cap, inside the thread's two seconds",
    { timeout: 120_000 },
    async () => {
      const { run, fold } = await agentOn(() => deck([]))
      const slide = JSON.stringify(doom.slidesOf(fold)[0]!.id)
      const parts = Array.from({ length: 200 }, (_, at) => ({
        name: `Disc ${String(at)}`,
        kind: "cylinder",
        tone: at === 0 ? "lit" : "structure",
        at: [0, 0, at * 2],
        radius: 40,
        height: 2,
      }))
      const before = process.threadCpuUsage()
      const { ok } = await run(
        `insert({ kind: "block", block: "figure", parent: ${slide}, parts: ${JSON.stringify(parts)} })`,
      )
      const { user, system } = process.threadCpuUsage(before)
      expect(ok).toBe(true)
      expect((user + system) / 1000).toBeLessThan(2_000)
    },
  )

  it("refuses props larger than a block holds before building them", { timeout: 120_000 }, async () => {
    const { run, bar } = await oneSlide()
    await expect(run(bar(4_000))).rejects.toThrow(/bar: these props are [\d,]+ bytes, and a block holds at most 65,535/)
  })
})
