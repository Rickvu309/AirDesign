import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { skippedBlock } from "./blocks.js"
import { deckNode } from "./deck.js"
import { faultName, fixedTraces, sameFinding, trackedFaults, type FixedTrace, type TrackedFault } from "./faults.js"
import { mixes, operations, plainActs } from "./operations.js"
import {
  callDropsFill,
  duplicateTakesChild,
  redrawDropsRecolour,
  redrawRebindsWidth,
  undoKeepsOneLayer,
} from "./plants.js"
import { replayTraces } from "../../tooling/storm/storm.mjs"
import { actors, storm, type Plant } from "./storm.js"

it("runs one seed the same way twice", async () => {
  const once = await storm({ source: { seed: 7 } })
  const again = await storm({ source: { seed: 7 } })
  expect(again.trace).toEqual(once.trace)
  expect(again.draws).toEqual(once.draws)
  expect(once.finding).toBeUndefined()
})

it("replays a saved list of draws exactly as the seed that drew it", async () => {
  const seeded = await storm({ source: { seed: 11 }, steps: 60 })
  const replayed = await storm({ source: { draws: seeded.draws }, steps: 60 })
  expect(replayed.trace).toEqual(seeded.trace)
})

it("sends every kept edit on seed 6829, which left ten unsent behind a held long poll before the follow loop's pause ended in a short poll", async () => {
  const outcome = await storm({ source: { seed: 6829 } })
  expect(outcome.finding).toBeUndefined()
})

it.each([1801663182, 347012575])(
  "gives a layer a person's undo brings back after a style switch the deck's style, on seed %i",
  async (seed) => {
    const outcome = await storm({ source: { seed } })
    expect(outcome.finding).toBeUndefined()
  },
)

it("drains the undo stack on seed 3034225331, where a reopened tab lost the deleted frame its undo put a card back into", async () => {
  const outcome = await storm({ source: { seed: 3034225331 } })
  expect(outcome.finding).toBeUndefined()
})

const blockOperations = [
  /^  [ab]\d+ place (Bar chart|KPI|Stat strip) .* -> ok/,
  /^  [ab]\d+ data change .* -> ok/,
  /^  [ab]\d+ style switch .* -> ok/,
  /^  [ab]\d+ recolour .* -> ok/,
  /^  [ab]\d+ retype .* -> ok/,
  /^  [ab]\d+ hide .* -> ok/,
  /^  [ab]\d+ duplicate .* -> ok/,
  /^  [ab]\d+ paste .* -> ok/,
  /^  [ab]\d+ detach by delete .* -> ok/,
  /^  [ab]\d+ detach by move .* -> ok/,
  /^  agent place /,
  /^  agent call data change, then /,
  /^  agent call look, then data change /,
]

it("lands every block operation within the first 40 seeds", async () => {
  const missing = new Set(blockOperations)
  for (let seed = 1; seed <= 40 && missing.size > 0; seed += 1) {
    const { trace } = await storm({ source: { seed } })
    for (const operation of missing) if (trace.some((line) => operation.test(line))) missing.delete(operation)
  }
  expect([...missing].map(String)).toEqual([])
}, 30_000)

it.each(mixes)("counts the operations in the %s mix", { timeout: 30_000 }, async (mix) => {
  const seen = new Set<string>()
  const seeds = mix === "values" ? 20 : 40
  for (let seed = 1; seed <= seeds; seed += 1) {
    const { counts } = await storm({ source: { seed }, mix })
    for (const name of Object.keys(counts)) if (name.startsWith("op-")) seen.add(name.slice(3))
  }
  const values = new Set(["agent sets values", "agent clears values"])
  const expected = mix === "plain" ? plainActs : operations.filter((name) => values.has(name) === (mix === "values"))
  expect(expected.filter((operation) => !seen.has(operation))).toEqual([])
  expect([...seen].filter((operation) => !(operations as readonly string[]).includes(operation))).toEqual([])
})

const replayed = (trace: FixedTrace["trace"], plant?: Plant) =>
  storm({
    source: { draws: trace.draws },
    steps: trace.steps,
    actors: trace.actors as never,
    mix: trace.mix,
    ...(plant === undefined ? {} : { plant }),
  })

it.each(trackedFaults.map((entry) => [entry.id, entry] as const))(
  "replays tracked fault %s to exactly its rule, kind, field and step",
  async (_id, entry) => {
    const { finding } = await replayed(entry.trace)
    expect(finding === undefined ? undefined : sameFinding(entry, finding)).toBe(true)
  },
)

it.each(fixedTraces.map((entry) => [entry.id, entry] as const))(
  "keeps the trace of fixed fault %s passing",
  async (_id, entry) => {
    expect((await replayed(entry.trace)).finding).toBeUndefined()
  },
)

const seedTwentyEight = async (): Promise<FixedTrace> => {
  const run = await storm({ source: { seed: 28 } })
  const trace = { mix: "blocks" as const, steps: run.steps, actors: [...actors], draws: run.draws }
  return { id: "seed-28", says: "A default run.", rule: "undo-restores", trace }
}

it("excuses a tracked trace only when it fails with that entry's rule, kind and field at that entry's step", async () => {
  const fixed = await seedTwentyEight()
  const planted = (await replayed(fixed.trace, undoKeepsOneLayer)).finding!
  const entry: TrackedFault = {
    id: fixed.id,
    says: fixed.says,
    trace: fixed.trace,
    rule: planted.rule,
    ...(planted.kind === undefined ? {} : { kind: planted.kind }),
    ...(planted.field === undefined ? {} : { field: planted.field }),
    step: planted.step,
  }
  const sim = (plant?: Plant, tracked: readonly TrackedFault[] = [entry]) => ({
    storm: (options: Parameters<typeof storm>[0]) => storm({ ...options, ...(plant === undefined ? {} : { plant }) }),
    trackedFaults: tracked,
    fixedTraces: [],
    sameFinding,
    faultName,
  })
  expect((await replayTraces(sim(undoKeepsOneLayer))).broken).toEqual([])
  for (const other of [{ step: planted.step + 1 }, { field: "box.w" }, { kind: "rebound" }, { rule: "undo-redo" }]) {
    const { broken } = await replayTraces(sim(undoKeepsOneLayer, [{ ...entry, ...other }]))
    expect(broken.map((each: { readonly as: string }) => each.as)).toEqual(["other"])
  }
  expect((await replayTraces(sim())).broken).toEqual([{ id: entry.id, as: "fixed" }])
}, 30_000)

const caught = async (plant: Plant, seed: number) => (await storm({ source: { seed }, plant })).finding

it("fails a default run when a data change drops a recolour a person made inside the block", async () => {
  const finding = await caught(redrawDropsRecolour, 62)
  expect([finding?.rule, finding?.kind, finding?.field]).toEqual(["write-kept", "later-redraw", "fills"])
})

it("fails a default run when an agent call that sets a fill and then changes the data drops the fill", async () => {
  const finding = await caught(callDropsFill, 142)
  expect([finding?.rule, finding?.kind, finding?.field]).toEqual(["write-kept", "look-then-data", "fills"])
})

it("fails a default run when a data change binds a width a person set back to the style", async () => {
  const finding = await caught(redrawRebindsWidth, 98)
  expect([finding?.rule, finding?.kind, finding?.field]).toEqual(["write-kept", "later-edit", "box.w"])
})

it("fails a default run when a duplicate takes a layer out of the block it copies", async () => {
  const finding = await caught(duplicateTakesChild, 7)
  expect([finding?.rule, finding?.field]).toEqual(["copy-keeps-source", "origin"])
})

it("fails a default run on an undo that misses a field", async () => {
  const finding = (await replayed((await seedTwentyEight()).trace, undoKeepsOneLayer)).finding
  expect([finding?.rule, finding?.kind, finding?.field]).toEqual(["undo-restores", undefined, "name"])
})

it("finds a style switch that leaves a block it should redraw as drawn", async () => {
  const switches: { readonly fold: doom.Doom; readonly edit: doom.Edit }[] = []
  await storm({
    source: { seed: 9 },
    plant: (edit, fold, ledger) => {
      if (ledger.restyles.has(edit.once)) switches.push({ fold, edit })
      return edit
    },
  })
  const redrawing = switches.flatMap(({ fold, edit }) => {
    const theme = edit.writes.find((write) => write.node === deckNode && write.prop === "theme")?.value as doom.Theme
    const switched = { op: "variables", theme } as const
    const skipped = skippedBlock(
      fold,
      switched,
      edit.writes.filter((write) => write.node === deckNode),
    )
    return skipped === undefined ? [] : [{ skipped, whole: skippedBlock(fold, switched, edit.writes) }]
  })
  expect(redrawing.length).toBeGreaterThan(0)
  for (const { whole } of redrawing) expect(whole).toBeUndefined()
})

it("saves, places, moves and removes a deck's own block within the first 200 seeds, with every rule kept", async () => {
  const seen = new Set<string>()
  for (let seed = 1; seed <= 200 && seen.size < 3; seed += 1) {
    const outcome = await storm({ source: { seed } })
    expect(outcome.finding, `seed ${String(seed)}`).toBeUndefined()
    for (const [name, key] of [
      ["save", "op-agent save block"],
      ["place", "op-agent place saved block"],
      ["remove", "saved-remove"],
    ] as const)
      if ((outcome.counts[key] ?? 0) > 0) seen.add(name)
  }
  expect([...seen].toSorted()).toEqual(["place", "remove", "save"])
}, 120_000)
