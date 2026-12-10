import "./test-home.ts"
import { createCanvas } from "@napi-rs/canvas"
import { writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { scratchDir } from "./fixture.ts"
import { pixelsApart, sidesOf, type History } from "./replay.ts"

const main = ["c0", "c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"]

const pullOf: Record<string, number> = {
  c0: 3187,
  c1: 3166,
  c2: 3166,
  c3: 3166,
  c4: 3166,
  c5: 3166,
  c6: 3166,
  c7: 3166,
  c8: 3190,
}

const history: History = {
  commitOf: (ref) => (ref === "pr-head" ? "p2" : ref),
  onMain: (commit) => main.includes(commit),
  parent: (commit) => main[main.indexOf(commit) - 1]!,
  forkPoint: (commit) => (main.includes(commit) ? commit : "c8"),
  pullsOf: (commit) => (pullOf[commit] === undefined ? [] : [pullOf[commit]!]),
  pull: (pr) => (pr === 3166 ? { merged: "c7", head: "x7" } : { head: "pr-head" }),
}

describe("choosing what a replay compares", () => {
  it("measures a landed pull request from the commit before its first commit, never its merge commit's parent", () => {
    expect(sidesOf({ pr: 3166 }, history, "c8")).toEqual({
      base: { label: "before pull request 3166 c0", commit: "c0" },
      head: { label: "pull request 3166 merged c7", commit: "c7" },
    })
    expect(sidesOf({ head: "c7" }, history, "c8").base.commit).toBe("c0")
  })

  it("refuses a base inside the head's own pull request and names the true base", () => {
    expect(() => sidesOf({ base: "c6", head: "c7" }, history, "c8")).toThrow(
      "--base c6 is inside pull request 3166, the same one as the head, so the replay would miss what came before it; its base is c0: run with --pr 3166",
    )
    expect(sidesOf({ base: "c0", head: "c7" }, history, "c8").base.commit).toBe("c0")
  })

  it("measures an open pull request and an off-main commit from where they left main", () => {
    expect(sidesOf({ pr: 3233 }, history, "c8")).toEqual({
      base: { label: "origin/main fork point c8", commit: "c8" },
      head: { label: "pull request 3233 head p2", commit: "p2" },
    })
    expect(sidesOf({}, history, "c8")).toEqual({
      base: { label: "origin/main fork point c8", commit: "c8" },
      head: { label: "this work tree on c8" },
    })
  })
})

const jpeg = (folder: string, name: string, grey: number): string => {
  const canvas = createCanvas(64, 36)
  const context = canvas.getContext("2d")
  context.fillStyle = `rgb(${grey} ${grey} ${grey})`
  context.fillRect(0, 0, 64, 36)
  const file = path.join(folder, name)
  writeFileSync(file, canvas.toBuffer("image/jpeg"))
  return file
}

describe("comparing two drawings", () => {
  it("counts a faint colour change as a changed slide, since the same drawing paints the same bytes", async () => {
    const folder = scratchDir("replay-pixels-")
    const was = jpeg(folder, "was.jpg", 100)
    expect(await pixelsApart(was, jpeg(folder, "same.jpg", 100))).toBe(0)
    expect(await pixelsApart(was, jpeg(folder, "faint.jpg", 110))).toBeGreaterThan(0)
  })
})
