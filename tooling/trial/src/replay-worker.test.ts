import "./test-home.ts"
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { sampleFolder } from "./cli.ts"
import { scratchDir } from "./fixture.ts"
import { readRecorded } from "./replay-record.ts"
import { replayedFile, type Replayed } from "./replay-worker.ts"

const root = path.resolve(import.meta.dirname, "..", "..", "..")

const replayOnce = (recorded: string, out: string): string => {
  execFileSync(
    process.execPath,
    [
      "--import",
      path.join(root, "apps", "api", "src", "source-hooks.ts"),
      path.join(import.meta.dirname, "replay-worker.ts"),
      "--root",
      root,
      "--recorded",
      recorded,
      "--out",
      out,
    ],
    { cwd: root, stdio: ["ignore", "ignore", "pipe"] },
  )
  return readFileSync(path.join(out, replayedFile), "utf8")
}

describe("the replay worker", () => {
  it("answers every saved call on this tree with no model and no outside connection, the same way twice", () => {
    const scratch = scratchDir("replay-worker-")
    const [sample] = readRecorded(sampleFolder).filter((each) => each.name === "column")
    const file = path.join(scratch, "recorded.json")
    writeFileSync(file, JSON.stringify([sample, { ...sample, name: "column again" }]))
    const [first, second] = replayOnce(file, path.join(scratch, "out"))
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as Replayed)
    expect(first?.error).toBeUndefined()
    expect(first?.calls.length).toBe(sample!.calls.length)
    expect(first?.pictures?.length).toBeGreaterThan(0)
    expect(existsSync(first!.pictures![0]!)).toBe(true)
    expect(second?.calls).toEqual(first?.calls)
    expect(second?.findings).toEqual(first?.findings)
    expect(readFileSync(second!.pictures![0]!)).toEqual(readFileSync(first!.pictures![0]!))
  }, 120_000)
})
