import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { chunks, failedIn, failedTests, idleFiles, readNodeTest, reachedTests } from "./prove-reached.mjs"
import { heldPull } from "../../../../tooling/where/held.mjs"
import { exitCode, notStarted, readBundle, readJourney, readSame, readVitest, says } from "./prove-readers.mjs"
import {
  boxes,
  commandSets,
  limitOf,
  listSets,
  nextCommand,
  replayBatches,
  proveSetCommand,
  readSetArgs,
  rowsOf,
  runRow,
  UsageError,
  verdictOf,
} from "./prove-sets.mjs"

const stateOf = (pid) => {
  try {
    return readFileSync(`/proc/${String(pid)}/stat`, "utf8")
      .split(") ")[1]
      .split(" ")[0]
  } catch (error) {
    if (error.code === "ENOENT") return "gone"
    throw error
  }
}

const writer = () => {
  let text = ""
  return { write: (chunk) => (text += chunk), text: () => text }
}

describe("the verdict", () => {
  it("passes only when every box ran and passed", () => {
    expect(verdictOf([{ status: "PASS" }, { status: "PASS" }]).verdict).toBe("PASS")
  })

  it("is not proven when a box did not run, and names it", () => {
    const open = { box: "Live", status: "NOT RUN" }
    expect(verdictOf([{ status: "PASS" }, open])).toEqual({ verdict: "NOT PROVEN", boxes: [open] })
  })

  it("fails before it is not proven", () => {
    const failed = { box: "Look", status: "FAIL" }
    expect(verdictOf([{ status: "NOT RUN" }, failed])).toEqual({ verdict: "FAIL", boxes: [failed] })
  })
})

describe("the table", () => {
  it("gives every box of MOVE, STORE, EDITS and VISIBLE a check, and TOOL and POWER only reviews and trials", () => {
    expect(commandSets).toEqual(["MOVE", "STORE", "EDITS", "VISIBLE"])
    expect(rowsOf("EDITS").map(({ box }) => box)).toEqual(["Pairings", "Size", "Seeds", "Guards"])
    expect(rowsOf("MOVE").map(({ box }) => box)).toEqual([
      "Judge",
      "Shape",
      "Shape",
      "Shape",
      "Look",
      "Tests",
      "Perf",
      "Live",
    ])
    for (const set of ["TOOL", "POWER"]) expect(rowsOf(set).every((row) => row.waitsFor !== undefined)).toBe(true)
    for (const set of ["MOVE", "STORE", "EDITS", "VISIBLE"])
      expect(rowsOf(set).every((row) => row.waitsFor === undefined)).toBe(true)
  })

  it("runs regen --check once, before the box that reuses its verdict for generated files", async () => {
    const move = rowsOf("MOVE")
    expect(move.findIndex(({ check }) => check === "regen")).toBeLessThan(
      move.findIndex(({ check }) => check === "touches"),
    )
    let runs = 0
    const exec = async () => {
      runs += 1
      return { status: 0, output: "regen --check: 7 fresh" }
    }
    const ctx = { ran: {}, exec }
    const regen = move.find(({ check }) => check === "regen")
    expect((await regen.run(ctx)).status).toBe("PASS")
    expect((await regen.run({ ...ctx, exec: async () => ({ status: 1, output: "" }) })).status).toBe("PASS")
    expect(runs).toBe(1)
  })

  it("checks every drawing with skiair, and gives every command box a timeout", () => {
    expect(
      rowsOf("MOVE")
        .find(({ box }) => box === "Look")
        .shows({}),
    ).toBe("pnpm skiair:all")
    expect(listSets().join("\n")).toContain("[misses paint in packages/render and font metrics in packages/fonts]")
    expect(listSets().join("\n")).toContain("deck-view-size.mjs")
    for (const set of commandSets) for (const row of rowsOf(set)) expect(limitOf(row, {})).toBeGreaterThan(0)
    expect(limitOf(rowsOf("EDITS", "seeds")[0], { minutes: 10 })).toBe(1500)
  })
})

describe("reading the flags", () => {
  it("refuses a set without the flags its boxes need", () => {
    expect(() => readSetArgs(["--set", "MOVE"])).toThrow("--packs")
    expect(() => readSetArgs(["--set", "STORE", "--red-test", "a.test.ts"])).toThrow("--red-test <file>::<test name>")
  })

  it("refuses TOOL and POWER as reviews, not commands", () => {
    expect(() => readSetArgs(["--set", "tool"])).toThrow("reviews and trials, not commands yet")
  })

  it("reads the packs and the switches", () => {
    expect(readSetArgs(["--set", "move", "--packs", "a,b", "--live", "--json", "--fail-fast"])).toMatchObject({
      set: "MOVE",
      packs: ["a", "b"],
      live: true,
      json: true,
      failFast: true,
    })
  })

  it("reads --seeds as the EDITS set's seeds box, and the edits flags as numbers", () => {
    expect(readSetArgs(["--seeds", "--minutes", "2.5", "--from", "497805000"])).toMatchObject({
      set: "EDITS",
      only: "seeds",
      minutes: 2.5,
      from: 497805000,
    })
    expect(readSetArgs(["--set", "edits", "--only", "pairings", "--scenario", "type", "--head", "abc"])).toMatchObject({
      set: "EDITS",
      only: "pairings",
      scenario: "type",
      head: "abc",
    })
    expect(() => readSetArgs(["--set", "EDITS", "--only", "corpus"])).toThrow(
      "its boxes are pairings, size, seeds, guards",
    )
    expect(() => readSetArgs(["--seeds", "--count", "1.5"])).toThrow("--count takes a number")
    expect(rowsOf("EDITS", "size").map((row) => row.box)).toEqual(["Size"])
  })

  it("refuses an unknown flag as usage", () => {
    expect(() => readSetArgs(["--set", "MOVE", "--quick"])).toThrow(UsageError)
  })

  it("exits 2 on a usage error without a stack trace", async () => {
    const err = writer()
    expect(await proveSetCommand(["--set", "POWER"], { repo: ".", out: writer(), err })).toBe(2)
    expect(err.text()).toBe("prove: POWER's boxes are reviews and trials, not commands yet; prove --list shows them\n")
  })

  it("names a bad base in one line of its own and exits 2", async () => {
    const err = writer()
    const args = ["--set", "MOVE", "--packs", "scripts", "--base", "no-such-ref"]
    expect(await proveSetCommand(args, { repo: ".", out: writer(), err })).toBe(2)
    expect(err.text()).toBe("prove: no commit no-such-ref; pass --base <commit or branch>\n")
  })
})

describe("the next step", () => {
  const flags = { set: "MOVE", packs: ["doom"], live: true }
  const passed = { verdict: "PASS", boxes: [] }

  it("names skiair show for the first changed unit when Look fails", () => {
    const look = {
      box: "Look",
      evidence: "30 drawings: block/bar",
      command: "pnpm skiair:all",
      rerun: "pnpm skiair:show block/bar",
    }
    expect(nextCommand(flags, { verdict: "FAIL", boxes: [look] })).toBe("pnpm skiair:show block/bar")
  })

  it("names pnpm land on a pass only when the pull request may merge", () => {
    expect(nextCommand(flags, passed)).toBe("pnpm land")
    const draft = heldPull({ number: 7, state: "OPEN", isDraft: true, title: "Move", body: "" })
    expect(nextCommand(flags, passed, draft)).toBe(
      "pull request 7 is a draft, so it does not land. When it should merge: gh pr ready 7",
    )
    const kept = heldPull({
      number: 8,
      state: "OPEN",
      isDraft: false,
      title: "Move",
      body: "Proof run, not for merge.",
    })
    expect(nextCommand(flags, passed, kept)).toBe(
      "pull request 8 says it is not for merge, so it does not land. It waits for its owner",
    )
    expect(heldPull({ number: 9, state: "OPEN", isDraft: false, title: "Move", body: "Merge after 2902." })).toBe(
      undefined,
    )
  })

  it("says which set each kind of change needs", () => {
    const listed = listSets().join("\n")
    expect(listed).toContain("MOVE, for a change that only moves files with ts-packwerk move or split")
    expect(listed).toContain("STORE, for a change to what a deck saves")
  })
})

describe("the model replays", () => {
  const ran = (results) => {
    const batches = []
    const exec = async ([, args]) => {
      batches.push(args.slice(2))
      return results.shift()
    }
    return { batches, exec }
  }
  const replays = Array.from({ length: 8 }, (_, at) => `tests/r${String(at)}-replay.test.ts`)
  const green = { status: 0, output: " Tests  3 passed (3)\n" }

  it("runs six replay files at a time", async () => {
    const ctx = ran([green, green])
    expect(await replayBatches(ctx, replays)).toEqual({
      status: "PASS",
      evidence: "8 files in 2 batches of 6: tests 3 passed; tests 3 passed",
    })
    expect(ctx.batches.map((batch) => batch.length)).toEqual([6, 2])
  })

  it("fails when any batch fails", async () => {
    const red = { status: 1, output: " FAIL   unit  tests/r7-replay.test.ts > x\n" }
    expect(await replayBatches(ran([green, red]), replays)).toEqual({
      status: "FAIL",
      evidence: "8 files in 2 batches of 6: batch 2 failed tests/r7-replay.test.ts",
    })
  })
})

describe("reading a box's result", () => {
  it("reads vitest's summary and names failed files", () => {
    expect(readVitest({ status: 0, output: " Tests  12 passed (12)\n" })).toEqual({
      status: "PASS",
      evidence: "tests 12 passed",
    })
    expect(readVitest({ status: 1, output: " FAIL   unit  packages/a/b.test.ts > x\n" })).toEqual({
      status: "FAIL",
      evidence: "failed packages/a/b.test.ts",
    })
  })

  it("names the units whose drawing changed", () => {
    const output = [
      "changed  block/bar     consulting.wide  grouped",
      "changed  block/bar     consulting.standard  grouped",
      "new      block/pie     consulting.wide",
      "30 drawings in 2 units: 27 same, 2 changed, 1 new",
    ].join("\n")
    expect(readSame({ status: 1, output })).toEqual({
      status: "FAIL",
      evidence: "30 drawings in 2 units: 27 same, 2 changed, 1 new: block/bar, block/pie",
      rerun: "pnpm skiair:show block/bar",
    })
    expect(readSame({ status: 0, output: "11850 drawings in 358 units: all same as gold\n" })).toEqual({
      status: "PASS",
      evidence: "11850 drawings in 358 units: all same as gold",
    })
    expect(readSame({ status: 1, output: "packages/taste is not built\n" }).status).toBe("FAIL")
    const findings = [
      "changed  part/label  consulting.wide  findings only, data same as gold",
      "11850 drawings in 358 units: 11849 same, 1 changed",
    ].join("\n")
    expect(readSame({ status: 1, output: findings })).toEqual({
      status: "FAIL",
      evidence: "11850 drawings in 358 units: 11849 same, 1 changed: part/label",
      rerun: "pnpm skiair:show part/label",
    })
  })

  it("fails a bundle that grows past half a percent and shows both sizes", () => {
    const size = (head) =>
      JSON.stringify({
        base: { bytes: 100_000, gzip: 30_000 },
        head: { bytes: head, gzip: 30_000 },
        growth: head / 100_000 - 1,
      })
    expect(readBundle({ status: 0, output: size(100_400) }).status).toBe("PASS")
    expect(readBundle({ status: 0, output: size(102_000) })).toEqual({
      status: "FAIL",
      evidence: "97.7 KB -> 99.6 KB (+2.00%, limit +0.50%; gzip 29.3 KB -> 29.3 KB)",
    })
  })

  it("reads the journey's answer", () => {
    const output = '{"journey":"block-round-trip","passed":true,"evidence":"/x"}\n'
    expect(readJourney({ status: 0, output })).toEqual({
      status: "PASS",
      evidence: "block-round-trip passed, evidence /x",
    })
    expect(readJourney({ status: 1, output: output.replace("true", "false") }).status).toBe("FAIL")
  })

  it("keeps the boundary check's own message", () => {
    const output =
      "node-fs-in-document: TS2591\napps/web/src/a.ts:1:1  privacy  b is private to packages/doom\n ELIFECYCLE  Command failed"
    expect(exitCode({ status: 1, output })).toEqual({
      status: "FAIL",
      evidence: "apps/web/src/a.ts:1:1  privacy  b is private to packages/doom",
    })
  })
})

describe("a box that cannot run", () => {
  it("is never a pass", async () => {
    expect(notStarted({ status: 1, output: "Error: Cannot find module '/x/scripts/gone.mjs'" })).toBe(true)
    expect(notStarted({ status: 127, output: "" })).toBe(true)
    expect(notStarted({ status: 1, output: '\u001b[31m×\u001b[39m Command "storm" not found' })).toBe(true)
    expect(notStarted({ status: 1, output: "No test files found, exiting with code 1" })).toBe(true)
    const thrown = { limit: 5, run: async () => Promise.reject(new Error("spawn pnpm ENOENT")) }
    expect(await runRow(thrown, {})).toEqual({ status: "NOT RUN", evidence: "could not start: spawn pnpm ENOENT" })
    expect(await runRow({ live: true, limit: 5, run: async () => ({ status: "PASS" }) }, { live: false })).toEqual({
      status: "NOT RUN",
      evidence: "needs --live",
    })
    expect((await runRow({ waitsFor: "a review" }, {})).status).toBe("NOT RUN")
    expect(says(/0 broke a rule/)({ status: 0, output: "" }).status).toBe("NOT RUN")
    expect(readVitest({ status: 0, output: " Tests  5 skipped (5)\n" }).status).toBe("NOT RUN")
  })
})

describe("a box that runs too long", () => {
  it("is not run, says its timeout, and leaves no process it started", async () => {
    const folder = mkdtempSync(path.join(os.tmpdir(), "prove-timeout-"))
    const pidFile = path.join(folder, "pid")
    try {
      const row = {
        limit: 1,
        run: (ctx) =>
          ctx.exec(["sh", ["-c", `sleep 60 & echo $! > ${pidFile}; wait`]]).then(() => ({ status: "PASS" })),
      }
      const started = Date.now()
      expect(await runRow(row, { repo: "." })).toEqual({ status: "NOT RUN", evidence: "timed out after 1 s" })
      expect(Date.now() - started).toBeLessThan(10_000)
      const sleeper = Number(readFileSync(pidFile, "utf8"))
      await vi.waitFor(() => expect(["gone", "Z"]).toContain(stateOf(sleeper)), { timeout: 5000 })
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  })
})

describe("the reached tests", () => {
  const passing = { status: 0, output: " Tests  3 passed (3)\n" }
  const none = async () => ({})
  const found =
    (unit, extra = {}) =>
    async () => ({ unit, tool: [], other: [], readers: [], ...extra })

  it("runs six files at a time and passes only when every batch passed", async () => {
    const ran = []
    const ctx = {
      base: "abc",
      scratch: os.tmpdir(),
      exec: async ([, args]) => (ran.push(args.filter((arg) => arg.endsWith(".test.ts"))), passing),
    }
    const files = Array.from({ length: 8 }, (_, at) => `a${String(at)}.test.ts`)
    expect(await reachedTests(ctx, { find: found(files), seconds: none })).toMatchObject({ status: "PASS" })
    expect(ran.map((batch) => batch.length)).toEqual([6, 2])
  })

  it("is not run when the cap cuts it short, with the count left", async () => {
    let now = 0
    const ctx = { base: "abc", scratch: os.tmpdir(), exec: async () => ((now += 200_000), passing) }
    const files = Array.from({ length: 20 }, (_, at) => `a${String(at)}.test.ts`)
    const result = await reachedTests(ctx, { find: found(files), cap: 240, clock: () => now, seconds: none })
    expect(result).toEqual({
      status: "NOT RUN",
      evidence: "ran 12 of 20 reached files here, in batches of 6 before the 240 s cap; 8 left",
    })
  })

  it("is not run when a reached file has no local runner", async () => {
    const ctx = { base: "abc", scratch: os.tmpdir(), exec: async () => passing }
    const result = await reachedTests(ctx, {
      find: found(["a.test.ts"], { other: ["tests/browser/x.spec.ts"] }),
      seconds: none,
      ci: async () => ({ status: "NOT RUN", evidence: "CI run 1 on abc has not finished" }),
    })
    expect(result.status).toBe("NOT RUN")
    expect(result.evidence).toContain("run the browser specs with pnpm test:browser tests/browser/x.spec.ts")
    expect(result.rerun).toBe("pnpm test:browser tests/browser/x.spec.ts")
  })

  it("fails a reached file with no local runner when the exact head's CI failed", async () => {
    const ctx = { base: "abc", scratch: os.tmpdir(), exec: async () => passing }
    const result = await reachedTests(ctx, {
      find: found(["a.test.ts"], { other: ["tooling/oxlint-plugin-airdesign/harness.test.js"] }),
      seconds: none,
      ci: async () => ({ status: "FAIL", evidence: "CI run 1 on abc: required ci failed" }),
    })
    expect(result).toEqual({ status: "FAIL", evidence: "CI run 1 on abc: required ci failed" })
  })

  it("hands a reached file with no local runner to CI, and passes on the exact head's green CI", async () => {
    const ctx = { base: "abc", scratch: os.tmpdir(), exec: async () => passing }
    const asked = []
    const result = await reachedTests(ctx, {
      find: found(["a.test.ts"], { other: ["tooling/oxlint-plugin-airdesign/harness.test.js"] }),
      seconds: none,
      ci: async (_, { reach }) => (asked.push(reach), { status: "PASS", evidence: `CI passed for ${reach}` }),
    })
    expect(result.status).toBe("PASS")
    expect(asked).toEqual([
      "1 reached files no local runner here takes, such as tooling/oxlint-plugin-airdesign/harness.test.js; ran 1 reached files here, in batches of 6, all passed",
    ])
  })

  it("names a file that failed to load or ran no test beside other files", () => {
    const repo = path.resolve(import.meta.dirname, "../../../..")
    const report = {
      testResults: [
        {
          name: path.join(repo, "package.json"),
          status: "failed",
          assertionResults: [{ status: "failed", fullName: "red" }],
        },
        { name: path.join(repo, "pnpm-lock.yaml"), status: "failed", assertionResults: [] },
        { name: path.join(repo, "AGENTS.md"), status: "passed", assertionResults: [] },
      ],
    }
    expect(failedTests(report, repo)).toEqual(["package.json > red", "pnpm-lock.yaml"])
    const skipped = { name: path.join(repo, "AGENTS.md"), assertionResults: [{ status: "skipped" }] }
    const passed = { name: path.join(repo, "package.json"), assertionResults: [{ status: "passed" }] }
    expect(idleFiles({ testResults: [skipped, passed] }, repo)).toEqual(["AGENTS.md"])
  })

  it("reads node --test and names the failed files", () => {
    expect(readNodeTest({ status: 0, output: "ℹ tests 2\nℹ pass 2\nℹ fail 0\n" }).status).toBe("PASS")
    expect(readNodeTest({ status: 0, output: "ℹ tests 0\nℹ pass 0\n" }).status).toBe("NOT RUN")
    expect(failedIn("✖ scripts/b.test.mjs (20ms)\n", ["scripts/a.test.mjs", "scripts/b.test.mjs"])).toEqual([
      "scripts/b.test.mjs",
    ])
    expect(chunks([1, 2, 3, 4, 5, 6, 7])).toEqual([[1, 2, 3, 4, 5, 6], [7]])
  })
})
