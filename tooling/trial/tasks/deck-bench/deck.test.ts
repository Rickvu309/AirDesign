import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import type { RunRecord } from "../../src/attempt.ts"
import {
  armsOf,
  briefOf,
  briefText,
  firstEdit,
  firstEditReport,
  pickDeck,
  reportOf,
  sheetGrid,
  shotScripts,
  startScript,
  telemetryOf,
  type Arm,
  type Scored,
  type Scorer,
} from "./deck.ts"

const fromSource = async (): Promise<Scorer> => {
  const specifiers = ["@airdesign/agent/testing/evals", "@airdesign/doom"]
  const [evals, model] = (await Promise.all(specifiers.map((each) => import(each)))) as [Scorer, Scorer]
  return { ...model, deckBriefs: evals.deckBriefs, benchDeck: evals.benchDeck, armReport: evals.armReport }
}

const scorer = await fromSource()

const scored = (arm: string, brief: string, index: number, turns: number): Scored => ({
  arm,
  brief,
  index,
  score: { telemetry: { turns } },
})

const turnsOf = ({ name, scores }: Arm) => `${name}:${scores.map((each) => each.telemetry["turns"]).join(",")}`

describe("the deck bench task", () => {
  it("asks the agent each brief the bench scores, word for word", () => {
    const folder = path.join(import.meta.dirname, "briefs")
    expect(readdirSync(folder).toSorted()).toEqual(scorer.deckBriefs.map(({ id }) => `${id}.md`).toSorted())
    for (const brief of scorer.deckBriefs)
      expect(readFileSync(path.join(folder, `${brief.id}.md`), "utf8").trim()).toBe(briefText(brief))
  })

  it("builds a redesign brief's start deck from fresh slides and drops the blank one", () => {
    const script = startScript(scorer, briefOf(scorer, "deck-redesign").start!(), "s:3")
    expect(script.match(/insert\(\{ kind: "slide" \}\)/g)).toHaveLength(4)
    for (const title of ["Company update", "Revenue", "Customers", "Hiring"])
      expect(script).toContain(`textStyle: "title", text: "${title}"`)
    expect(script).toContain("Hiring 24 engineers")
    expect(script.split("\n").at(-1)).toBe('remove({ target: "s:3" })')
  })

  it("scores the deck the agent made, never the start deck while another exists", () => {
    const decks = [
      { deck: "start", rev: 40 },
      { deck: "small", rev: 3 },
      { deck: "made", rev: 12 },
    ]
    expect(pickDeck(decks, "start")).toBe("made")
    expect(pickDeck([{ deck: "start", rev: 40 }], "start")).toBe("start")
    expect(pickDeck(decks, undefined)).toBe("start")
    expect(pickDeck([], undefined)).toBeUndefined()
  })

  it("asks for at most four screenshots a call, in slide order", () => {
    const scripts = shotScripts(["a", "b", "c", "d", "e"])
    expect(scripts).toHaveLength(2)
    expect(scripts[1]).toBe('screenshot({ target: "e" })\nnull')
    expect(scripts[0]!.split("\n")).toHaveLength(5)
  })

  it("lays a contact sheet out so the judge's frame shows each slide largest", () => {
    const cell = { width: 1280, height: 720 }
    expect(sheetGrid(1, cell, 32)).toEqual({ columns: 1, rows: 1 })
    expect(sheetGrid(4, cell, 32)).toEqual({ columns: 2, rows: 2 })
    expect(sheetGrid(10, cell, 32)).toEqual({ columns: 3, rows: 4 })
    expect(sheetGrid(14, cell, 32)).toEqual({ columns: 4, rows: 4 })
  })

  it("compares the first arm with the second, and a noise arm's odd runs with its even runs", () => {
    const runs = [scored("main", "a", 1, 10), scored("change", "a", 1, 7), scored("main", "a", 2, 12)]
    expect(armsOf(runs, ["main", "change"]).map(turnsOf)).toEqual(["main:10,12", "change:7"])
    expect(armsOf(runs.slice(0, 1).concat(runs[2]!), ["main"]).map(turnsOf)).toEqual([
      "main odd runs:10",
      "main even runs:12",
    ])
  })

  it("reports the first edit, every brief together, then each brief alone", () => {
    const stand = { armReport: (base: Arm, other: Arm) => `${turnsOf(base)} ${turnsOf(other)}` } as Scorer
    const runs = [scored("main", "b", 1, 1), scored("change", "b", 1, 2), scored("main", "a", 1, 3)]
    const report = reportOf(stand, runs, ["main", "change"])
    expect(report.startsWith("## To the first edit")).toBe(true)
    expect(report.split("## All briefs")[1]).toBe(
      "\n\nmain:1,3 change:2\n\n## a\n\nmain:3 change:\n\n## b\n\nmain:1 change:2",
    )
  })

  it("carries the run's own counts into the bench telemetry", () => {
    const record = {
      seconds: 61.25,
      counts: { turns: 9, toolCalls: 8, tokensIn: 1000, tokensOut: 50, costUsd: 0.5 },
    } as unknown as RunRecord
    expect(telemetryOf(record)).toEqual({
      turns: 9,
      toolCalls: 8,
      ms: 61250,
      inputTokens: 1000,
      outputTokens: 50,
      cost: 0.5,
    })
  })

  it("counts requests and tokens in up to the first script that landed an edit", () => {
    const said = (id: string, input: number, use?: string) =>
      JSON.stringify({
        type: "assistant",
        message: {
          id,
          usage: { input_tokens: input, cache_read_input_tokens: 10, cache_creation_input_tokens: 1 },
          content: use === undefined ? [] : [{ type: "tool_use", id: use, name: "mcp__airdesign__airdesign_execute" }],
        },
      })
    const answered = (use: string, content: unknown) =>
      JSON.stringify({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: use, content }] } })
    const transcript = [
      said("m1", 100),
      said("m1", 100, "read"),
      answered("read", '{"ok":true,"note":"Nothing changed: the script only read the deck."}'),
      said("m2", 200, "make"),
      answered("make", '{"ok":true,"deck":"d","rev":1}'),
      said("m3", 300, "edit"),
      answered("edit", [{ type: "image" }, { type: "text", text: '{"ok":true,"rev":2,"runId":"r1"}' }]),
      said("m4", 400),
    ].join("\n")
    expect(firstEdit(transcript)).toEqual({ requests: 3, tokensIn: 633 })
    expect(firstEdit(transcript.split("\n").slice(0, 5).join("\n"))).toBeUndefined()
  })

  it("sets the first edit of the first arm against the second", () => {
    const runs = [
      { ...scored("main", "a", 1, 1), first: { requests: 4, tokensIn: 50_000 } },
      { ...scored("change", "a", 1, 1), first: { requests: 2, tokensIn: 20_000 } },
      scored("change", "a", 2, 1),
    ]
    const table = firstEditReport(runs, ["main", "change"])
    expect(table).toContain("1 and 1 runs reached one")
    expect(table).toContain("| Model requests | 4 (4-4) | 2 (2-2) | 1.000 |")
    expect(table).toContain("| Tokens in | 50000 (50000-50000) | 20000 (20000-20000) | 1.000 |")
  })
})
