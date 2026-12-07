import type { Doom } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { liveRuns, runsOf } from "./live-runs.js"

const deckWith = (runs: Record<string, { agent: string; phase: string; started: number }>): Doom =>
  ({ runs: new Map(Object.entries(runs)) }) as unknown as Doom

describe("the runs a person and an agent see", () => {
  it("lists every owned run newest first, and only the running ones as live", () => {
    const deck = deckWith({
      c1: { agent: "claude", phase: "done", started: 1 },
      a1: { agent: "aira", phase: "running", started: 2 },
      c2: { agent: "claude", phase: "running", started: 3 },
    })
    expect(runsOf(deck).map((run) => run.id)).toEqual(["c2", "a1", "c1"])
    expect(liveRuns(deck).map((run) => run.id)).toEqual(["c2", "a1"])
  })

  it("leaves out an older run that names no agent, which no one can write into or stop", () => {
    expect(runsOf(deckWith({ old: { agent: "", phase: "running", started: 1 } }))).toEqual([])
  })
})
