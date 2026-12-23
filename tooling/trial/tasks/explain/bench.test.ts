import "../../src/test-home.ts"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { loadTask } from "../../src/task.ts"
import { checkFacts, factsFile, isShort, kindOf, kinds, readClaims, reportOf, type AskFacts } from "./bench.ts"

const task = loadTask(path.join(import.meta.dirname, "task.json"))
const briefs = Object.entries(task.briefs ?? {})

const claim = (origin: string) => ({ claim: "48,000 passages", origin, why: "not in the brief" })

const trialFolder = (names: readonly string[], slides = 0): string => {
  const folder = mkdtempSync(path.join(homedir(), "explain-"))
  names.forEach((brief, at) => {
    const id = `0${at + 1}-${brief}-main`
    const run = path.join(folder, "runs", id, "1")
    mkdirSync(run, { recursive: true })
    writeFileSync(path.join(run, "slide.jpg"), "jpeg")
    for (let slide = 1; slide <= slides; slide += 1) writeFileSync(path.join(run, `slide-0${slide}.jpg`), "jpeg")
    writeFileSync(
      path.join(run, "record.json"),
      JSON.stringify({ id, order: at, arm: "main", brief, index: 1, attempt: 1, outcome: { kind: "done" } }),
    )
  })
  return folder
}

const answering =
  (asked: string[], costUsd = 0.1, seen: string[] = []): AskFacts =>
  async (question, pictures) => {
    asked.push(question)
    seen.push(...pictures.map((picture) => path.basename(picture)))
    return { claims: readClaims(JSON.stringify([claim("invented"), claim("brief")]))!, costUsd }
  }

describe("the explain bench", () => {
  it("holds 24 briefs, half short, spread evenly over the three kinds", () => {
    expect(briefs).toHaveLength(24)
    for (const kind of kinds) {
      const mine = briefs.filter(([name]) => kindOf(name) === kind)
      expect(mine).toHaveLength(8)
      expect(mine.filter(([, words]) => isShort(words))).toHaveLength(4)
    }
  })

  it("asks the judge about two pictures without naming whose they are", () => {
    expect(task.pictureQuestion).toContain("A.png and B.png")
    expect(task.pictureQuestion).toContain('{"pick": "A" or "B" or "tie"')
    expect(task.pictureQuestion).not.toMatch(/reference|published|AirDesign|agent/i)
  })
})

describe("the invented-facts check", () => {
  it("asks about each picture with its brief, keeps the answer and never asks twice", async () => {
    const folder = trialFolder(["tech-a", "user-b"])
    const asked: string[] = []
    const said: string[] = []
    const words = { "tech-a": "Draw a lock.", "user-b": "Draw a queue." }
    await checkFacts(folder, words, 1, answering(asked), (line) => said.push(line))
    expect(asked).toHaveLength(2)
    expect(asked[0]).toContain("Draw a lock.")
    expect(said).toContain("01-tech-a-main-1: 1 invented of 2 claims")
    expect(readFileSync(path.join(folder, "runs", "01-tech-a-main", "1", factsFile), "utf8")).toContain("48,000")
    await checkFacts(folder, words, 1, answering(asked), () => {})
    expect(asked).toHaveLength(2)
  })

  it("asks once about a whole deck, with every slide and never the contact sheet", async () => {
    const folder = trialFolder(["tech-a"], 3)
    const asked: string[] = []
    const seen: string[] = []
    await checkFacts(folder, { "tech-a": "Make a deck on locks." }, 1, answering(asked, 0.1, seen), () => {})
    expect(asked).toHaveLength(1)
    expect(asked[0]).toContain("slide-01.jpg, slide-02.jpg, slide-03.jpg")
    expect(seen).toEqual(["slide-01.jpg", "slide-02.jpg", "slide-03.jpg"])
  })

  it("stops before a call could pass its cap, and needs a cap", async () => {
    const folder = trialFolder(["tech-a", "user-b"])
    const asked: string[] = []
    const words = { "tech-a": "Draw a lock.", "user-b": "Draw a queue." }
    await expect(checkFacts(folder, words, Number.NaN, answering(asked), () => {})).rejects.toThrow("--cap")
    await expect(checkFacts(folder, words, 0.25, answering(asked), () => {})).rejects.toThrow(
      "stopped before 02-user-b",
    )
    expect(asked).toHaveLength(1)
    expect(existsSync(path.join(folder, "runs", "02-user-b-main", "1", factsFile))).toBe(false)
  })

  it("reads a list of claims and refuses an origin it does not know", () => {
    expect(readClaims(`Here it is: ${JSON.stringify([claim("known")])}`)).toEqual([claim("known")])
    expect(readClaims("[]")).toEqual([])
    expect(readClaims(JSON.stringify([claim("probably fine")]))).toBeUndefined()
    expect(readClaims("I could not read it")).toBeUndefined()
  })
})

describe("the explain report", () => {
  it("splits the judged score and the invented facts by kind and by length of brief", () => {
    const words = { "tech-a": "Draw a lock.", "user-b": "Explain the queue. ".repeat(20) }
    const table = reportOf(
      words,
      [
        { brief: "tech-a", arm: "main", invented: 3 },
        { brief: "user-b", arm: "main", invented: 0 },
      ],
      {
        round: { kind: "reference", arm: "main", refs: "refs" },
        score: {
          round: "reference",
          briefs: [
            { brief: "tech-a", builds: ["first"], counts: false },
            { brief: "user-b", builds: ["tie"], counts: true },
          ],
          n: 1,
          m: 2,
          unjudged: [],
          splits: [],
          judged: 2,
        },
      },
    )
    expect(table).toContain("| briefs | main ties or beats | invented, main |")
    expect(table).toContain("| all | 1 of 2 | 3 in 1 of 2 runs |")
    expect(table).toContain("| tech | 0 of 1 | 3 in 1 of 1 runs |")
    expect(table).toContain("| short | 0 of 1 | 3 in 1 of 1 runs |")
    expect(table).toContain("| detailed | 1 of 1 | 0 in 0 of 1 runs |")
  })

  it("sets two arms side by side, with the second arm's wins", () => {
    const table = reportOf(
      { "tech-a": "Make a deck on locks." },
      [
        { brief: "tech-a", arm: "main", invented: 2 },
        { brief: "tech-a", arm: "change", invented: 0 },
      ],
      {
        round: { kind: "arms", base: "main", other: "change" },
        score: {
          round: "arms",
          briefs: [{ brief: "tech-a", builds: ["second"], counts: true }],
          n: 1,
          m: 1,
          unjudged: [],
          splits: [],
          judged: 1,
        },
      },
    )
    expect(table).toContain("| briefs | change beats main | invented, main | invented, change |")
    expect(table).toContain("| all | 1 of 1 | 2 in 1 of 1 runs | 0 in 0 of 1 runs |")
  })
})
