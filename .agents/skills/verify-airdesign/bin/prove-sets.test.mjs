import { describe, expect, it } from "vitest"
import { exitCode, notStarted, readBundle, readJourney, readStale, readVitest, says } from "./prove-readers.mjs"
import {
  boxes,
  commandSets,
  listSets,
  proveSetCommand,
  readSetArgs,
  rowsOf,
  runRow,
  UsageError,
  verdictOf,
} from "./prove-sets.mjs"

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
  it("gives every box of MOVE and STORE a check, and TOOL and POWER only reviews and trials", () => {
    expect(commandSets).toEqual(["MOVE", "STORE"])
    expect(rowsOf("MOVE").map(({ box }) => box)).toEqual(["Shape", "Shape", "Shape", "Look", "Tests", "Perf", "Live"])
    for (const set of ["TOOL", "POWER"]) expect(rowsOf(set).every((row) => row.waitsFor !== undefined)).toBe(true)
    for (const set of ["MOVE", "STORE"]) expect(rowsOf(set).every((row) => row.waitsFor === undefined)).toBe(true)
  })

  it("marks the three stand-ins with the tool each waits for", () => {
    const standIns = [...new Set(boxes.map(({ check }) => check))]
      .map((check) =>
        rowsOf("MOVE")
          .concat(rowsOf("STORE"))
          .find((row) => row.check === check),
      )
      .filter((row) => row?.standIn)
      .map(({ standIn }) => standIn)
    expect(standIns.sort()).toEqual(["skiair check", "ts-packwerk tests --run"])
    expect(listSets().join("\n")).toContain("deck-view-size.mjs")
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

  it("refuses an unknown flag as usage", () => {
    expect(() => readSetArgs(["--set", "MOVE", "--quick"])).toThrow(UsageError)
  })

  it("exits 2 on a usage error without a stack trace", async () => {
    const err = writer()
    expect(await proveSetCommand(["--set", "POWER"], { repo: ".", out: writer(), err })).toBe(2)
    expect(err.text()).toBe("prove: POWER's boxes are reviews and trials, not commands yet; prove --list shows them\n")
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

  it("names the sheets whose drawing changed", () => {
    const output = "verdict pairs: 3 failing (ceiling 0), 0 provisional\nstale sheets: wide/bar, wide/pie\n"
    expect(readStale({ status: 1, output })).toEqual({ status: "FAIL", evidence: "changed: wide/bar, wide/pie" })
    expect(readStale({ status: 0, output: "verdict pairs: 0 failing (ceiling 0), 2 provisional\n" }).status).toBe(
      "PASS",
    )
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
    const thrown = { run: async () => Promise.reject(new Error("spawn pnpm ENOENT")) }
    expect(await runRow(thrown, {})).toEqual({ status: "NOT RUN", evidence: "could not start: spawn pnpm ENOENT" })
    expect(await runRow({ live: true, run: async () => ({ status: "PASS" }) }, { live: false })).toEqual({
      status: "NOT RUN",
      evidence: "needs --live",
    })
    expect((await runRow({ waitsFor: "a review" }, {})).status).toBe("NOT RUN")
    expect(says(/0 broke a rule/)({ status: 0, output: "" }).status).toBe("NOT RUN")
    expect(readVitest({ status: 0, output: " Tests  5 skipped (5)\n" }).status).toBe("NOT RUN")
  })
})
