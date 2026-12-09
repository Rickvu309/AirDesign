import * as doom from "@airdesign/doom"

type Run = NonNullable<ReturnType<doom.Doom["runs"]["get"]>>
import { expect, it } from "vitest"
import { runsDiff } from "./runs-diff.js"

const run = (guarded: readonly string[]): Run => ({
  phase: "running",
  guarded: new Set(guarded as doom.NodeId[]),
  agent: "aira",
  name: "",
  undone: false,
  started: doom.rev(2),
  wrote: doom.rev(2),
})

const withRuns = (runs: Record<string, Run>): doom.Doom => ({
  ...doom.emptyDoom,
  runs: new Map(Object.entries(runs)),
})

it("names the guarded layers a page lacks or adds, a field that differs, and a run only one copy holds", () => {
  expect(runsDiff(withRuns({ r: run(["a:1", "a:2"]) }), withRuns({ r: run(["a:2", "a:1"]) }))).toBeUndefined()
  expect(runsDiff(withRuns({ r: run(["a:1", "a:2"]) }), withRuns({ r: run(["a:1", "a:3"]) }))).toBe(
    "runs.r.guarded: the page lacks [a:2] and adds [a:3]",
  )
  expect(runsDiff(withRuns({ r: run([]) }), withRuns({}))).toBe("runs.r: only on the server")
  expect(runsDiff(withRuns({ r: run([]) }), withRuns({ r: { ...run([]), phase: "stopped" } }))).toBe(
    'runs.r.phase: server "running", page "stopped"',
  )
})
