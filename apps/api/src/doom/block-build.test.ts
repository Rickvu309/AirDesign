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

  it("refuses a block whose build passes the budget, naming the block", { timeout: 120_000 }, async () => {
    const { run, bar } = await oneSlide()
    await expect(run(bar(500))).rejects.toThrow(
      "bar: drawing this took more than 6,000,000 steps, the most one block may take.",
    )
  })

  it("refuses new props for a drawn block when their build passes the budget", { timeout: 120_000 }, async () => {
    const { run, bar } = await oneSlide()
    const { result } = await run(bar(8))
    const target = JSON.stringify(result)
    await expect(run(`update({ target: ${target}, props: { rows: ${JSON.stringify(rows(500))} } })`)).rejects.toThrow(
      "bar: drawing this took more than 6,000,000 steps",
    )
  })

  it("refuses props larger than a block holds before building them", { timeout: 120_000 }, async () => {
    const { run, bar } = await oneSlide()
    await expect(run(bar(4_000))).rejects.toThrow(/bar: these props are [\d,]+ bytes, and a block holds at most 65,535/)
  })
})
