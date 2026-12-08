import assert from "node:assert/strict"
import { test } from "node:test"
import {
  RegenError,
  checkGenerators,
  exitCode,
  fixGenerators,
  orderGenerators,
  reportText,
  selectGenerators,
  summary,
} from "./engine.mjs"

const stub = (name, extra = {}) => ({
  name,
  writes: [`out/${name}.txt`],
  inputs: [`in/${name}/**`],
  command: ["make", name],
  safe: true,
  stale: () => [],
  fix: () => {},
  ...extra,
})

const names = (list) => list.map((generator) => generator.name)

test("generators come out after the generators they need", () => {
  const table = [stub("c", { needs: ["b"] }), stub("b", { needs: ["a"] }), stub("a")]
  assert.deepEqual(names(orderGenerators(table)), ["a", "b", "c"])
})

test("a circle of needs, an unknown need and a repeated name are refused with the fix", () => {
  assert.throws(
    () => orderGenerators([stub("a", { needs: ["b"] }), stub("b", { needs: ["a"] })]),
    /circle: a -> b -> a/,
  )
  assert.throws(() => orderGenerators([stub("a", { needs: ["z"] })]), /needs z, which is not declared/)
  assert.throws(() => orderGenerators([stub("a"), stub("a")]), /unique name/)
  assert.throws(() => orderGenerators([stub("a", { safe: false })]), /say why it needs a decision/)
  assert.throws(() => orderGenerators([stub("a", { fix: undefined })]), /fix function/)
  assert.throws(() => orderGenerators([stub("a", { whole: ["out/b.txt"] })]), /list in whole only files it writes/)
})

test("a plain run picks the generators whose inputs or outputs changed, and every one that needs a decision", () => {
  const table = [stub("a"), stub("b"), stub("c", { safe: false, reason: "why" })]
  const { selected, skipped } = selectGenerators(table, { changed: ["in/a/deep/file.ts"] })
  assert.deepEqual(names(selected), ["a", "c"])
  assert.deepEqual(names(skipped), ["b"])
  assert.deepEqual(names(selectGenerators(table, { changed: ["out/b.txt"] }).selected), ["b", "c"])
})

test("--all picks everything and --only picks one or names the choices", () => {
  const table = [stub("a"), stub("b")]
  assert.deepEqual(names(selectGenerators(table, { all: true }).selected), ["a", "b"])
  assert.deepEqual(names(selectGenerators(table, { only: "b" }).selected), ["b"])
  assert.throws(() => selectGenerators(table, { only: "z" }), /no generator named z. Names: a, b/)
})

const world = () => {
  const state = { a: "old", b: "old", log: [] }
  const make = (name, extra) =>
    stub(name, {
      stale: () => (state[name] === "new" ? [] : [{ file: `out/${name}.txt`, why: "behind its inputs" }]),
      fix: () => {
        state.log.push(name)
        state[name] = "new"
      },
      ...extra,
    })
  return { state, table: [make("a"), make("b", { needs: ["a"] })] }
}

test("--check lists every stale file with its command and runs no fix", async () => {
  const { state, table } = world()
  const entries = await checkGenerators(orderGenerators(table), {})
  assert.deepEqual(
    entries.map(({ generator, status, file, command }) => [generator, status, file, command]),
    [
      ["a", "stale", "out/a.txt", "make a"],
      ["b", "stale", "out/b.txt", "make b"],
    ],
  )
  assert.deepEqual(state.log, [])
})

test("a run fixes in dependency order, and a second run changes nothing", async () => {
  const { state, table } = world()
  const ordered = orderGenerators(table)
  const first = await fixGenerators(ordered, {})
  assert.deepEqual(
    first.map(({ generator, status }) => [generator, status]),
    [
      ["a", "fixed"],
      ["b", "fixed"],
    ],
  )
  assert.deepEqual(state.log, ["a", "b"])
  assert.deepEqual(await fixGenerators(ordered, {}), [])
  assert.deepEqual(state.log, ["a", "b"])
})

test("a generator that throws, or leaves its file stale, is reported failed with the reason", async () => {
  const broken = stub("broken", {
    stale: () => [{ file: "out/broken.txt", why: "behind" }],
    fix: () => {
      throw new Error("network down")
    },
  })
  const lazy = stub("lazy", { stale: () => [{ file: "out/lazy.txt", why: "behind" }] })
  const entries = await fixGenerators([broken, lazy], {})
  assert.deepEqual(
    entries.map(({ generator, status, why }) => [generator, status, why]),
    [
      ["broken", "failed", "network down"],
      ["lazy", "failed", "still stale after its command: behind"],
    ],
  )
})

test("a decision is listed with its reason and its command, and its fix never runs", async () => {
  let ran = false
  const unsafe = stub("unsafe", {
    safe: false,
    reason: "needs a judge",
    fix: () => {
      ran = true
    },
    stale: () => [{ file: "out/unsafe.txt", why: "changed" }],
  })
  const raising = stub("raising", {
    stale: () => [{ file: "out/raising.txt", why: "raised", decision: "ask the owner", command: ["git", "checkout"] }],
    fix: () => {
      ran = true
    },
  })
  const entries = await fixGenerators([unsafe, raising], {})
  assert.deepEqual(
    entries.map(({ generator, status, decision, command }) => [generator, status, decision, command]),
    [
      ["unsafe", "decision", "needs a judge", "make unsafe"],
      ["raising", "decision", "ask the owner", "git checkout"],
    ],
  )
  assert.equal(ran, false)
})

test("exit is 0 only when nothing is left stale, failed or waiting on a decision", () => {
  const counts = (extra) => ({ fixed: 0, stale: 0, decision: 0, failed: 0, ...extra })
  assert.equal(exitCode(counts({ fixed: 3 })), 0)
  assert.equal(exitCode(counts({ stale: 1 })), 1)
  assert.equal(exitCode(counts({ decision: 1 })), 1)
  assert.equal(exitCode(counts({ failed: 1 })), 1)
})

test("the text names each file, its fix command and the totals", async () => {
  const { table } = world()
  const selected = orderGenerators(table)
  const entries = await checkGenerators(selected, {})
  const counts = summary({ entries, selected, skipped: [] })
  assert.deepEqual(counts, { fixed: 0, stale: 2, decision: 0, failed: 0, fresh: 0, skipped: 0 })
  assert.equal(
    reportText({ entries, counts, mode: "--check" }),
    [
      "stale    out/a.txt  behind its inputs",
      "         fix: make a",
      "stale    out/b.txt  behind its inputs",
      "         fix: make b",
      "regen --check: 2 stale, 0 fresh",
    ].join("\n"),
  )
})

test("a generator that throws at once leaves no unhandled rejection from the others", async () => {
  const seen = []
  const listener = (error) => seen.push(error)
  process.on("unhandledRejection", listener)
  try {
    const table = [
      stub("sync", {
        stale: () => {
          throw new RegenError("first")
        },
      }),
      stub("later", { stale: async () => Promise.reject(new RegenError("second")) }),
    ]
    await assert.rejects(checkGenerators(table, {}), /first/)
    await new Promise((resolve) => setImmediate(resolve))
    assert.deepEqual(seen, [])
  } finally {
    process.off("unhandledRejection", listener)
  }
})

test("a decision with no command prints no command line, and each skipped generator is named with its reason", () => {
  const entries = [
    {
      generator: "ceiling",
      status: "decision",
      file: "packwerk.yml",
      why: "raised",
      command: null,
      decision: "ask the owner",
    },
  ]
  const skipped = [{ generator: "lockfile", why: "inputs unchanged since origin/main" }]
  const counts = summary({ entries, selected: [stub("ceiling")], skipped })
  assert.equal(
    reportText({ entries, counts, mode: "run", skipped }),
    [
      "decision packwerk.yml  raised",
      "         needs a decision: ask the owner",
      "skipped  lockfile  inputs unchanged since origin/main",
      "regen run: 1 need a decision, 0 fresh, 1 skipped",
    ].join("\n"),
  )
})
