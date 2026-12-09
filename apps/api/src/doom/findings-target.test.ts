import * as doom from "@airdesign/doom"
import fc from "fast-check"
import { describe, expect, it, vi } from "vitest"

import { agentOn, box, checked, crossing, deck, many, named } from "./testing/heavy-slides.js"

type Answer = {
  readonly findings: readonly { readonly code: string }[]
  readonly more?: object
  readonly note?: string
}
type Read = { readonly problems: readonly { readonly code: string }[] }

const labelledOrg = checked["an org chart of 250 names with labelled connectors"]!
const notes = (count: number, step: number, width: number) =>
  many(count, (at) => named(`s${String(at)}`, box(100 + at * step, 100 + at * step, width, 80), `Note ${String(at)}`))
const stacked = () => deck(notes(400, 1, 300))

async function uncapped(make: () => doom.Doom) {
  vi.resetModules()
  vi.doMock("@airdesign/agent/budget", async (original) => {
    const real = await original<{ readonly layoutChecked: object }>()
    return { ...real, layoutChecked: { ...real.layoutChecked, kept: Number.POSITIVE_INFINITY } }
  })
  const { agentOn: keepingAll } = await import("./testing/heavy-slides.js")
  vi.doUnmock("@airdesign/agent/budget")
  vi.resetModules()
  return keepingAll(make)
}

async function both(make: () => doom.Doom) {
  const head = await agentOn(make)
  const main = await uncapped(make)
  const ask = async (script: string) => [(await head.run(script)).result, (await main.run(script)).result] as const
  return { fold: head.fold, ask }
}

const codes = (answer: unknown) => ((answer as Answer).findings ?? (answer as Read).problems).map(({ code }) => code)
const target = (id: doom.NodeId) => `{ target: ${JSON.stringify(id)} }`
const truthful = (answer: Answer) =>
  !(answer.note ?? "").includes("Layout clear") || (answer.findings.length === 0 && answer.more === undefined)

describe("a call aimed at layers gets every finding of those layers, as if no finding were left out", () => {
  it("answers the org chart's crowded connectors and names as main did", { timeout: 300_000 }, async () => {
    const { ask } = await both(labelledOrg)
    const [last, lastMain] = await ask(`findings(${target(doom.readNodeId("n:478")!)})`)
    expect(last).toEqual(lastMain)
    expect(codes(last)).toEqual([...many(6, () => "overlap"), ...many(3, () => "line-crosses-text"), "line-bends"])
    const [name, nameMain] = await ask(`findings(${target(doom.readNodeId("n:241")!)})`)
    expect(name).toEqual(nameMain)
    expect(codes(name)).toEqual(["off-slide", "overlap", "overlap", "overlap", "broken-word", "line-crosses-text"])
    const [read, readMain] = await ask(`get(${target(doom.readNodeId("n:478")!)})`)
    expect(read).toEqual(readMain)
    expect(codes(read)).toEqual(["overlap", "line-bends"])
    const [named241] = await ask(`get(${target(doom.readNodeId("n:241")!)})`)
    expect(codes(named241)).toEqual(["broken-word", "overlap", "overlap", "line-crosses-text", "off-slide"])
  })

  it("answers one of 400 overlapping notes as main did", { timeout: 300_000 }, async () => {
    const { ask } = await both(stacked)
    const [found, foundMain] = await ask(`findings(${target(doom.readNodeId("n:204")!)})`)
    expect(found).toEqual(foundMain)
    expect(codes(found)).toEqual(many(10, () => "overlap"))
    expect((found as Answer).more).toEqual({ overlap: 48 })
    expect(truthful(found as Answer)).toBe(true)
    const [read, readMain] = await ask(`get(${target(doom.readNodeId("n:204")!)})`)
    expect(read).toEqual(readMain)
    expect(codes(read)).toEqual(many(10, () => "overlap"))
  })

  it("answers any layer or selection on any crowded slide as main did, and never calls it clear while it has findings", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          count: fc.integer({ min: 120, max: 320 }),
          step: fc.integer({ min: 0, max: 3 }),
          width: fc.integer({ min: 120, max: 420 }),
          lines: fc.integer({ min: 0, max: 30 }),
          picks: fc.array(fc.nat(), { minLength: 1, maxLength: 4 }),
        }),
        async ({ count, step, width, lines, picks }) => {
          const make = () =>
            deck([...notes(count, step, width), ...many(lines, (at) => crossing(lines, at, "label", "straight"))])
          const { fold, ask } = await both(make)
          const layers = doom.childrenOf(fold, doom.slidesOf(fold)[0]!.id).map(({ id }) => id)
          const chosen = picks.map((pick) => layers[pick % layers.length]!)
          for (const script of [
            `findings(${target(chosen[0]!)})`,
            `findings({ targets: ${JSON.stringify(chosen)} })`,
            `get(${target(chosen.at(-1)!)})`,
          ]) {
            const [answer, main] = await ask(script)
            expect(answer, script).toEqual(main)
            if (script.startsWith("findings")) expect(truthful(answer as Answer), script).toBe(true)
          }
        },
      ),
      { numRuns: 6 },
    )
  }, 900_000)
})
